use std::fmt::Write as _;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

use crate::proto::envelope::Payload;
use crate::proto::Envelope;
use crate::sink::{push_json_escaped, OutputSink, SinkFuture};

#[derive(Debug, Clone)]
pub struct PostgresSinkConfig {
    pub dest_id: String,
    pub dsn: String,
    pub metrics_table: String,
    pub logs_table: String,
    pub auto_create_tables: bool,
}

impl Default for PostgresSinkConfig {
    fn default() -> Self {
        Self {
            dest_id: "postgres".to_owned(),
            dsn: String::new(),
            metrics_table: "telemetry_samples".to_owned(),
            logs_table: "telemetry_logs".to_owned(),
            auto_create_tables: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedDsn {
    host: String,
    port: u16,
    user: String,
    password: String,
    database: String,
}

fn parse_postgres_dsn(dsn: &str) -> Result<ParsedDsn, String> {
    let rest = dsn
        .strip_prefix("postgres://")
        .or_else(|| dsn.strip_prefix("postgresql://"))
        .ok_or_else(|| format!("unsupported postgres DSN scheme in '{dsn}'"))?;

    let (authority, db_part) = rest
        .split_once('/')
        .ok_or_else(|| format!("missing database in postgres DSN '{dsn}'"))?;
    let database = db_part.split('?').next().unwrap_or(db_part).trim();
    if database.is_empty() {
        return Err("postgres database name must not be empty".to_owned());
    }

    let (userinfo, hostport) = match authority.rsplit_once('@') {
        Some((u, h)) => (Some(u), h),
        None => (None, authority),
    };

    let (user, password) = match userinfo {
        Some(u) => match u.split_once(':') {
            Some((usr, pw)) => (usr.to_owned(), pw.to_owned()),
            None => (u.to_owned(), String::new()),
        },
        None => ("postgres".to_owned(), String::new()),
    };

    if hostport.is_empty() {
        return Err("missing host in postgres DSN".to_owned());
    }
    let (host, port) = match hostport.rsplit_once(':') {
        Some((h, p)) => {
            let parsed = p
                .parse::<u16>()
                .map_err(|_| format!("invalid port '{p}' in postgres DSN"))?;
            (h.to_owned(), parsed)
        }
        None => (hostport.to_owned(), 5432),
    };

    Ok(ParsedDsn {
        host,
        port,
        user,
        password,
        database: database.to_owned(),
    })
}

fn validate_ident(name: &str) -> Result<(), String> {
    if name.is_empty()
        || !name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'.')
    {
        return Err(format!("invalid SQL identifier '{name}'"));
    }
    Ok(())
}

pub struct PostgresSink {
    config: PostgresSinkConfig,
    parsed: ParsedDsn,
    tables_initialized: bool,
}

impl PostgresSink {
    pub fn new(config: PostgresSinkConfig) -> Result<Self, String> {
        let parsed = parse_postgres_dsn(&config.dsn)?;
        validate_ident(&config.metrics_table)?;
        validate_ident(&config.logs_table)?;
        Ok(Self {
            config,
            parsed,
            tables_initialized: false,
        })
    }
}

impl OutputSink for PostgresSink {
    fn dest_id(&self) -> &str {
        &self.config.dest_id
    }

    fn send_batch(&mut self, _batch_id: &str, envelope: &Envelope) -> SinkFuture<'_> {
        let sql = build_batch_sql(
            &self.config.metrics_table,
            &self.config.logs_table,
            self.config.auto_create_tables && !self.tables_initialized,
            envelope,
        );
        let parsed = self.parsed.clone();
        let should_mark_init = self.config.auto_create_tables && !self.tables_initialized;
        let tables_init_flag = &mut self.tables_initialized;

        Box::pin(async move {
            let Some(sql) = sql else {
                return Ok(());
            };
            execute_simple_query(&parsed, &sql).await?;
            if should_mark_init {
                *tables_init_flag = true;
            }
            Ok(())
        })
    }
}

fn build_batch_sql(
    metrics_table: &str,
    logs_table: &str,
    include_ddl: bool,
    envelope: &Envelope,
) -> Option<String> {
    let sent_ms = envelope
        .sent_at
        .as_ref()
        .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
        .unwrap_or(0);
    let tenant_esc = escape_sql_str(&envelope.tenant_id);
    let host_esc = escape_sql_str(&envelope.host_id);

    let mut sql = String::with_capacity(512);
    if include_ddl {
        let _ = writeln!(
            sql,
            "CREATE TABLE IF NOT EXISTS {metrics_table} (tenant_id TEXT NOT NULL, host_id TEXT NOT NULL, metric_name TEXT NOT NULL, unit TEXT NOT NULL, value DOUBLE PRECISION NOT NULL, counter_value BIGINT NOT NULL, ts_ms BIGINT NOT NULL, labels JSONB NOT NULL DEFAULT '{{}}'::jsonb);"
        );
        let _ = writeln!(
            sql,
            "CREATE TABLE IF NOT EXISTS {logs_table} (tenant_id TEXT NOT NULL, host_id TEXT NOT NULL, ts_ms BIGINT NOT NULL, severity INTEGER NOT NULL, source TEXT NOT NULL, body TEXT NOT NULL);"
        );
    }

    match &envelope.payload {
        Some(Payload::Metrics(batch)) if !batch.samples.is_empty() => {
            let _ = write!(
                sql,
                "INSERT INTO {metrics_table} (tenant_id, host_id, metric_name, unit, value, counter_value, ts_ms, labels) VALUES "
            );
            for (idx, s) in batch.samples.iter().enumerate() {
                if idx > 0 {
                    sql.push(',');
                }
                let ts_ms = s
                    .timestamp
                    .as_ref()
                    .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
                    .unwrap_or(sent_ms);
                let val = if s.value.is_finite() { s.value } else { 0.0 };
                let labels_json = labels_to_json(&s.labels);
                let _ = write!(
                    sql,
                    "('{tenant_esc}','{host_esc}','{}','{}',{val},{},{ts_ms},'{}'::jsonb)",
                    escape_sql_str(&s.metric_name),
                    escape_sql_str(&s.unit),
                    s.counter_value as i64,
                    escape_sql_str(&labels_json)
                );
            }
            sql.push(';');
            Some(sql)
        }
        Some(Payload::Logs(batch)) if !batch.records.is_empty() => {
            let _ = write!(
                sql,
                "INSERT INTO {logs_table} (tenant_id, host_id, ts_ms, severity, source, body) VALUES "
            );
            for (idx, r) in batch.records.iter().enumerate() {
                if idx > 0 {
                    sql.push(',');
                }
                let ts_ms = r
                    .timestamp
                    .as_ref()
                    .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
                    .unwrap_or(sent_ms);
                let _ = write!(
                    sql,
                    "('{tenant_esc}','{host_esc}',{ts_ms},{},'{}','{}')",
                    r.severity,
                    escape_sql_str(&r.source),
                    escape_sql_str(&r.body)
                );
            }
            sql.push(';');
            Some(sql)
        }
        _ => None,
    }
}

fn escape_sql_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        if ch == '\0' {
            continue;
        }
        if ch == '\'' {
            out.push_str("''");
        } else {
            out.push(ch);
        }
    }
    out
}

fn labels_to_json(labels: &std::collections::HashMap<String, String>) -> String {
    let mut out = String::from("{");
    let mut pairs: Vec<(&String, &String)> = labels.iter().collect();
    pairs.sort_by(|a, b| a.0.cmp(b.0));
    for (i, (k, v)) in pairs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push('"');
        push_json_escaped(&mut out, k);
        out.push_str("\":\"");
        push_json_escaped(&mut out, v);
        out.push('"');
    }
    out.push('}');
    out
}

async fn execute_simple_query(dsn: &ParsedDsn, sql: &str) -> Result<(), String> {
    let addr = format!("{}:{}", dsn.host, dsn.port);
    let mut stream = TcpStream::connect(&addr)
        .await
        .map_err(|err| format!("postgres connect failed: {err}"))?;

    let startup = encode_startup_message(&dsn.user, &dsn.database);
    stream
        .write_all(&startup)
        .await
        .map_err(|err| err.to_string())?;

    // Authentication loop until ReadyForQuery ('Z').
    loop {
        let (tag, payload) = read_backend_message(&mut stream).await?;
        match tag {
            b'R' => {
                if payload.len() < 4 {
                    return Err("malformed postgres Auth message".to_owned());
                }
                let code = i32::from_be_bytes([payload[0], payload[1], payload[2], payload[3]]);
                match code {
                    0 => {} // AuthenticationOk
                    3 => {
                        let pw = encode_password_message(dsn.password.as_bytes());
                        stream.write_all(&pw).await.map_err(|err| err.to_string())?;
                    }
                    5 => {
                        if payload.len() < 8 {
                            return Err("missing MD5 salt from postgres".to_owned());
                        }
                        let salt: [u8; 4] = [payload[4], payload[5], payload[6], payload[7]];
                        let md5_pw = encode_md5_password(&dsn.user, &dsn.password, &salt);
                        let msg = encode_password_message(md5_pw.as_bytes());
                        stream
                            .write_all(&msg)
                            .await
                            .map_err(|err| err.to_string())?;
                    }
                    other => {
                        return Err(format!("unsupported postgres auth method: {other}"));
                    }
                }
            }
            b'Z' => break,
            b'E' => return Err(extract_pg_error(&payload)),
            _ => {}
        }
    }

    let query_msg = encode_query_message(sql);
    stream
        .write_all(&query_msg)
        .await
        .map_err(|err| err.to_string())?;

    let mut query_err: Option<String> = None;
    loop {
        let (tag, payload) = read_backend_message(&mut stream).await?;
        match tag {
            b'E' => query_err = Some(extract_pg_error(&payload)),
            b'Z' => break,
            _ => {}
        }
    }

    let _ = stream.write_all(&[b'X', 0, 0, 0, 4]).await;
    if let Some(err) = query_err {
        return Err(err);
    }
    Ok(())
}

async fn read_backend_message(stream: &mut TcpStream) -> Result<(u8, Vec<u8>), String> {
    let mut header = [0u8; 5];
    stream
        .read_exact(&mut header)
        .await
        .map_err(|err| format!("postgres read header failed: {err}"))?;
    let tag = header[0];
    let len = u32::from_be_bytes([header[1], header[2], header[3], header[4]]) as usize;
    if !(4..=16 * 1024 * 1024).contains(&len) {
        return Err(format!("invalid postgres frame length: {len}"));
    }
    let mut payload = vec![0u8; len - 4];
    if !payload.is_empty() {
        stream
            .read_exact(&mut payload)
            .await
            .map_err(|err| format!("postgres read payload failed: {err}"))?;
    }
    Ok((tag, payload))
}

fn encode_startup_message(user: &str, database: &str) -> Vec<u8> {
    let mut body = Vec::with_capacity(64);
    body.extend_from_slice(&196_608u32.to_be_bytes()); // protocol 3.0
    body.extend_from_slice(b"user\0");
    body.extend_from_slice(user.as_bytes());
    body.push(0);
    body.extend_from_slice(b"database\0");
    body.extend_from_slice(database.as_bytes());
    body.push(0);
    body.push(0);

    let total_len = (body.len() + 4) as u32;
    let mut frame = Vec::with_capacity(body.len() + 4);
    frame.extend_from_slice(&total_len.to_be_bytes());
    frame.extend_from_slice(&body);
    frame
}

fn encode_password_message(secret: &[u8]) -> Vec<u8> {
    let len = (secret.len() + 5) as u32;
    let mut frame = Vec::with_capacity(secret.len() + 6);
    frame.push(b'p');
    frame.extend_from_slice(&len.to_be_bytes());
    frame.extend_from_slice(secret);
    frame.push(0);
    frame
}

fn encode_query_message(sql: &str) -> Vec<u8> {
    let len = (sql.len() + 5) as u32;
    let mut frame = Vec::with_capacity(sql.len() + 6);
    frame.push(b'Q');
    frame.extend_from_slice(&len.to_be_bytes());
    frame.extend_from_slice(sql.as_bytes());
    frame.push(0);
    frame
}

fn extract_pg_error(payload: &[u8]) -> String {
    let mut idx = 0usize;
    while idx < payload.len() {
        let code = payload[idx];
        idx += 1;
        if code == 0 {
            break;
        }
        let end = payload[idx..]
            .iter()
            .position(|&b| b == 0)
            .map(|p| idx + p)
            .unwrap_or(payload.len());
        if code == b'M' {
            return format!(
                "postgres error: {}",
                String::from_utf8_lossy(&payload[idx..end])
            );
        }
        idx = (end + 1).min(payload.len());
    }
    "postgres error".to_owned()
}

pub fn encode_md5_password(user: &str, password: &str, salt: &[u8; 4]) -> String {
    let mut inner_in = Vec::with_capacity(password.len() + user.len());
    inner_in.extend_from_slice(password.as_bytes());
    inner_in.extend_from_slice(user.as_bytes());
    let inner_hex = md5_hex(&inner_in);

    let mut outer_in = Vec::with_capacity(36);
    outer_in.extend_from_slice(inner_hex.as_bytes());
    outer_in.extend_from_slice(salt);
    let outer_hex = md5_hex(&outer_in);
    format!("md5{outer_hex}")
}

fn md5_hex(data: &[u8]) -> String {
    const S: [u32; 64] = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5,
        9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10,
        15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K: [u32; 64] = [
        0xd76a_a478,
        0xe8c7_b756,
        0x2420_70db,
        0xc1bd_ceee,
        0xf57c_0faf,
        0x4787_c62a,
        0xa830_4613,
        0xfd46_9501,
        0x6980_98d8,
        0x8b44_f7af,
        0xffff_5bb1,
        0x895c_d7be,
        0x6b90_1122,
        0xfd98_7193,
        0xa679_438e,
        0x49b4_0821,
        0xf61e_2562,
        0xc040_b340,
        0x265e_5a51,
        0xe9b6_c7aa,
        0xd62f_105d,
        0x0244_1453,
        0xd8a1_e681,
        0xe7d3_fbc8,
        0x21e1_cde6,
        0xc337_07d6,
        0xf4d5_0d87,
        0x455a_14ed,
        0xa9e3_e905,
        0xfcef_a3f8,
        0x676f_02d9,
        0x8d2a_4c8a,
        0xfffa_3942,
        0x8771_f681,
        0x6d9d_6122,
        0xfde5_380c,
        0xa4be_ea44,
        0x4bde_cfa9,
        0xf6bb_4b60,
        0xbebf_bc70,
        0x289b_7ec6,
        0xeaa1_27fa,
        0xd4ef_3085,
        0x0488_1d05,
        0xd9d4_d039,
        0xe6db_99e5,
        0x1fa2_7cf8,
        0xc4ac_5665,
        0xf429_2244,
        0x432a_ff97,
        0xab94_23a7,
        0xfc93_a039,
        0x655b_59c3,
        0x8f0c_cc92,
        0xffef_f47d,
        0x8584_5dd1,
        0x6fa8_7e4f,
        0xfe2c_e6e0,
        0xa301_4314,
        0x4e08_11a1,
        0xf753_7e82,
        0xbd3a_f235,
        0x2ad7_d2bb,
        0xeb86_d391,
    ];

    let mut a0: u32 = 0x6745_2301;
    let mut b0: u32 = 0xefcd_ab89;
    let mut c0: u32 = 0x98ba_dcfe;
    let mut d0: u32 = 0x1032_5476;

    let bit_len = (data.len() as u64).saturating_mul(8);
    let mut padded = data.to_vec();
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_le_bytes());

    for chunk in padded.chunks_exact(64) {
        let mut m = [0u32; 16];
        for i in 0..16 {
            m[i] = u32::from_le_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        let (mut a, mut b, mut c, mut d) = (a0, b0, c0, d0);
        for i in 0..64 {
            let (f, g) = match i {
                0..=15 => ((b & c) | ((!b) & d), i),
                16..=31 => ((d & b) | ((!d) & c), (5 * i + 1) % 16),
                32..=47 => (b ^ c ^ d, (3 * i + 5) % 16),
                _ => (c ^ (b | (!d)), (7 * i) % 16),
            };
            let temp = d;
            d = c;
            c = b;
            b = b.wrapping_add(
                a.wrapping_add(f)
                    .wrapping_add(K[i])
                    .wrapping_add(m[g])
                    .rotate_left(S[i]),
            );
            a = temp;
        }
        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }

    let mut digest = [0u8; 16];
    digest[0..4].copy_from_slice(&a0.to_le_bytes());
    digest[4..8].copy_from_slice(&b0.to_le_bytes());
    digest[8..12].copy_from_slice(&c0.to_le_bytes());
    digest[12..16].copy_from_slice(&d0.to_le_bytes());

    let mut hex = String::with_capacity(32);
    for b in digest {
        let _ = write!(hex, "{b:02x}");
    }
    hex
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::proto::{MetricBatch, MetricKind, MetricSample};
    use prost_types::Timestamp;
    use std::collections::HashMap;
    use tokio::net::TcpListener;

    #[test]
    fn md5_password_matches_rfc_vector() {
        // RFC 1321 MD5("") = d41d8cd98f00b204e9800998ecf8427e
        assert_eq!(md5_hex(b""), "d41d8cd98f00b204e9800998ecf8427e");
        let pw = encode_md5_password("postgres", "secret", &[1, 2, 3, 4]);
        assert!(pw.starts_with("md5"));
        assert_eq!(pw.len(), 35);
    }

    #[tokio::test(flavor = "current_thread")]
    async fn postgres_sink_performs_md5_auth_and_inserts_metrics() {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind pg");
        let addr = listener.local_addr().expect("local addr");

        let server = tokio::spawn(async move {
            let (mut sock, _) = listener.accept().await.expect("accept");
            // Read StartupMessage
            let mut len_buf = [0u8; 4];
            sock.read_exact(&mut len_buf).await.expect("startup len");
            let len = u32::from_be_bytes(len_buf) as usize;
            let mut body = vec![0u8; len - 4];
            sock.read_exact(&mut body).await.expect("startup body");

            // Request MD5 password
            sock.write_all(&[b'R', 0, 0, 0, 12, 0, 0, 0, 5, 1, 2, 3, 4])
                .await
                .expect("send auth md5");

            // Read PasswordMessage
            let mut hdr = [0u8; 5];
            sock.read_exact(&mut hdr).await.expect("pw hdr");
            assert_eq!(hdr[0], b'p');
            let plen = u32::from_be_bytes([hdr[1], hdr[2], hdr[3], hdr[4]]) as usize;
            let mut pw_buf = vec![0u8; plen - 4];
            sock.read_exact(&mut pw_buf).await.expect("pw body");

            // AuthOK + ReadyForQuery
            sock.write_all(&[b'R', 0, 0, 0, 8, 0, 0, 0, 0, b'Z', 0, 0, 0, 5, b'I'])
                .await
                .expect("send auth ok + ready");

            // Read Query ('Q')
            sock.read_exact(&mut hdr).await.expect("q hdr");
            assert_eq!(hdr[0], b'Q');
            let qlen = u32::from_be_bytes([hdr[1], hdr[2], hdr[3], hdr[4]]) as usize;
            let mut q_buf = vec![0u8; qlen - 4];
            sock.read_exact(&mut q_buf).await.expect("q body");

            // CommandComplete + ReadyForQuery
            sock.write_all(&[b'C', 0, 0, 0, 7, b'O', b'K', 0, b'Z', 0, 0, 0, 5, b'I'])
                .await
                .expect("send cmd complete");

            String::from_utf8_lossy(&q_buf).into_owned()
        });

        let mut sink = PostgresSink::new(PostgresSinkConfig {
            dest_id: "postgres".to_owned(),
            dsn: format!("postgres://hb:pw@{addr}/hummingbird"),
            ..Default::default()
        })
        .expect("pg sink");

        let env = Envelope {
            tenant_id: "t1".to_owned(),
            host_id: "h1".to_owned(),
            schema_version: 1,
            sent_at: Some(Timestamp {
                seconds: 1_700_000_000,
                nanos: 0,
            }),
            payload: Some(Payload::Metrics(MetricBatch {
                samples: vec![MetricSample {
                    metric_name: "system.cpu.utilization".to_owned(),
                    unit: "percent".to_owned(),
                    kind: MetricKind::Gauge as i32,
                    labels: HashMap::new(),
                    timestamp: Some(Timestamp {
                        seconds: 1_700_000_000,
                        nanos: 0,
                    }),
                    value: 12.5,
                    counter_value: 0,
                }],
            })),
        };

        sink.send_batch("b-pg", &env).await.expect("send pg");
        let captured_sql = server.await.expect("server join");
        assert!(captured_sql.contains("CREATE TABLE IF NOT EXISTS telemetry_samples"));
        assert!(captured_sql.contains("INSERT INTO telemetry_samples"));
        assert!(captured_sql.contains("system.cpu.utilization"));
    }
}
