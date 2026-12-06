use std::fmt::Write as _;
use std::num::NonZeroU32;

use ring::rand::{SecureRandom, SystemRandom};
use ring::{digest, hmac, pbkdf2};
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
    let mut scram_state: Option<ScramClientState> = None;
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
                        return Err(
                            "SEC-12: MD5 postgres authentication is disabled; use SCRAM-SHA-256"
                                .to_owned(),
                        );
                    }
                    10 => {
                        // AuthenticationSASL: mechanism list ends with empty string
                        let mechs = String::from_utf8_lossy(&payload[4..]);
                        if !mechs.split('\0').any(|m| m == "SCRAM-SHA-256") {
                            return Err(format!(
                                "postgres server does not offer SCRAM-SHA-256: {mechs}"
                            ));
                        }
                        let state = ScramClientState::new(&dsn.user, &dsn.password)?;
                        let initial = state.client_first_message();
                        let frame =
                            encode_sasl_initial_response("SCRAM-SHA-256", initial.as_bytes());
                        scram_state = Some(state);
                        stream
                            .write_all(&frame)
                            .await
                            .map_err(|err| err.to_string())?;
                    }
                    11 => {
                        // AuthenticationSASLContinue
                        let server_first = String::from_utf8_lossy(&payload[4..]).into_owned();
                        let state = scram_state
                            .as_mut()
                            .ok_or_else(|| "unexpected SASLContinue".to_owned())?;
                        let client_final = state.process_server_first(&server_first)?;
                        let frame = encode_sasl_response(client_final.as_bytes());
                        stream
                            .write_all(&frame)
                            .await
                            .map_err(|err| err.to_string())?;
                    }
                    12 => {
                        // AuthenticationSASLFinal
                        let server_final = String::from_utf8_lossy(&payload[4..]).into_owned();
                        let state = scram_state
                            .as_ref()
                            .ok_or_else(|| "unexpected SASLFinal".to_owned())?;
                        state.verify_server_final(&server_final)?;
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

fn encode_sasl_initial_response(mech: &str, data: &[u8]) -> Vec<u8> {
    let body_len = mech.len() + 1 + 4 + data.len();
    let total_len = (body_len + 4) as u32;
    let mut frame = Vec::with_capacity(body_len + 5);
    frame.push(b'p');
    frame.extend_from_slice(&total_len.to_be_bytes());
    frame.extend_from_slice(mech.as_bytes());
    frame.push(0);
    frame.extend_from_slice(&(data.len() as i32).to_be_bytes());
    frame.extend_from_slice(data);
    frame
}

fn encode_sasl_response(data: &[u8]) -> Vec<u8> {
    let total_len = (data.len() + 4) as u32;
    let mut frame = Vec::with_capacity(data.len() + 5);
    frame.push(b'p');
    frame.extend_from_slice(&total_len.to_be_bytes());
    frame.extend_from_slice(data);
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

struct ScramClientState {
    user: String,
    password: String,
    client_nonce: String,
    client_first_bare: String,
    expected_server_signature: Option<Vec<u8>>,
}

impl ScramClientState {
    fn new(user: &str, password: &str) -> Result<Self, String> {
        let mut nonce_bytes = [0u8; 18];
        SystemRandom::new()
            .fill(&mut nonce_bytes)
            .map_err(|_| "SCRAM nonce RNG failed".to_owned())?;
        let client_nonce = b64_encode(&nonce_bytes);
        let safe_user = user.replace('=', "=3D").replace(',', "=2C");
        let client_first_bare = format!("n={safe_user},r={client_nonce}");
        Ok(Self {
            user: user.to_owned(),
            password: password.to_owned(),
            client_nonce,
            client_first_bare,
            expected_server_signature: None,
        })
    }

    fn client_first_message(&self) -> String {
        format!("n,,{}", self.client_first_bare)
    }

    fn process_server_first(&mut self, server_first: &str) -> Result<String, String> {
        let mut server_nonce = "";
        let mut salt_b64 = "";
        let mut iterations: u32 = 0;

        for part in server_first.split(',') {
            if let Some(v) = part.strip_prefix("r=") {
                server_nonce = v;
            } else if let Some(v) = part.strip_prefix("s=") {
                salt_b64 = v;
            } else if let Some(v) = part.strip_prefix("i=") {
                iterations = v
                    .parse::<u32>()
                    .map_err(|_| "invalid SCRAM iteration count".to_owned())?;
            }
        }

        if !server_nonce.starts_with(&self.client_nonce)
            || server_nonce.len() <= self.client_nonce.len()
        {
            return Err("invalid SCRAM server nonce".to_owned());
        }
        let iter_nz =
            NonZeroU32::new(iterations).ok_or_else(|| "SCRAM iterations must be > 0".to_owned())?;
        let salt = b64_decode(salt_b64)?;

        let mut salted_pw = [0u8; 32];
        pbkdf2::derive(
            pbkdf2::PBKDF2_HMAC_SHA256,
            iter_nz,
            &salt,
            self.password.as_bytes(),
            &mut salted_pw,
        );

        let client_key = hmac::sign(
            &hmac::Key::new(hmac::HMAC_SHA256, &salted_pw),
            b"Client Key",
        );
        let stored_key = digest::digest(&digest::SHA256, client_key.as_ref());

        let client_final_without_proof = format!("c=biws,r={server_nonce}");
        let auth_message = format!(
            "{},{server_first},{client_final_without_proof}",
            self.client_first_bare
        );

        let client_sig = hmac::sign(
            &hmac::Key::new(hmac::HMAC_SHA256, stored_key.as_ref()),
            auth_message.as_bytes(),
        );
        let mut client_proof = [0u8; 32];
        for (i, (k, s)) in client_key
            .as_ref()
            .iter()
            .zip(client_sig.as_ref().iter())
            .enumerate()
        {
            client_proof[i] = k ^ s;
        }

        let server_key = hmac::sign(
            &hmac::Key::new(hmac::HMAC_SHA256, &salted_pw),
            b"Server Key",
        );
        let server_sig = hmac::sign(
            &hmac::Key::new(hmac::HMAC_SHA256, server_key.as_ref()),
            auth_message.as_bytes(),
        );
        self.expected_server_signature = Some(server_sig.as_ref().to_vec());

        let _ = &self.user;
        Ok(format!(
            "{client_final_without_proof},p={}",
            b64_encode(&client_proof)
        ))
    }

    fn verify_server_final(&self, server_final: &str) -> Result<(), String> {
        let expected = self
            .expected_server_signature
            .as_ref()
            .ok_or_else(|| "missing expected SCRAM server signature".to_owned())?;
        let verifier_b64 = server_final
            .strip_prefix("v=")
            .ok_or_else(|| "missing SCRAM server verifier".to_owned())?;
        let actual = b64_decode(verifier_b64)?;
        if actual != *expected {
            return Err("SCRAM-SHA-256 server signature mismatch".to_owned());
        }
        Ok(())
    }
}

fn b64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((triple >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(triple & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn b64_decode(input: &str) -> Result<Vec<u8>, String> {
    let bytes = input.trim().as_bytes();
    if !bytes.len().is_multiple_of(4) {
        return Err("invalid base64 length".to_owned());
    }
    let val = |c: u8| -> Result<u32, String> {
        match c {
            b'A'..=b'Z' => Ok((c - b'A') as u32),
            b'a'..=b'z' => Ok((c - b'a' + 26) as u32),
            b'0'..=b'9' => Ok((c - b'0' + 52) as u32),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err(format!("invalid base64 byte: {c}")),
        }
    };
    let mut out = Vec::with_capacity(bytes.len() / 4 * 3);
    for chunk in bytes.chunks_exact(4) {
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        let c = if chunk[2] == b'=' { 0 } else { val(chunk[2])? };
        let d = if chunk[3] == b'=' { 0 } else { val(chunk[3])? };
        let triple = (a << 18) | (b << 12) | (c << 6) | d;
        out.push(((triple >> 16) & 0xff) as u8);
        if chunk[2] != b'=' {
            out.push(((triple >> 8) & 0xff) as u8);
        }
        if chunk[3] != b'=' {
            out.push((triple & 0xff) as u8);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::proto::{MetricBatch, MetricKind, MetricSample};
    use prost_types::Timestamp;
    use std::collections::HashMap;
    use tokio::net::TcpListener;

    #[test]
    fn scram_sha256_client_proof_and_server_verifier_roundtrip() {
        let mut state = ScramClientState::new("hb", "pw").expect("scram state");
        let first = state.client_first_message();
        assert!(first.starts_with("n,,n=hb,r="));
        let client_nonce = state.client_nonce.clone();
        let salt_b64 = b64_encode(b"saltsalt");
        let server_first = format!("r={client_nonce}srvnonce,s={salt_b64},i=4096");
        let client_final = state
            .process_server_first(&server_first)
            .expect("process server first");
        assert!(client_final.contains(",p="));
        let sig_b64 = b64_encode(state.expected_server_signature.as_ref().expect("sig"));
        state
            .verify_server_final(&format!("v={sig_b64}"))
            .expect("verify server final");
    }

    #[tokio::test(flavor = "current_thread")]
    async fn postgres_sink_rejects_md5_and_executes_scram_sha256_insert() {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind pg");
        let addr = listener.local_addr().expect("local addr");

        let server = tokio::spawn(async move {
            // 1. First connection: offer MD5 (code 5) -> client must reject
            let (mut sock1, _) = listener.accept().await.expect("accept 1");
            let mut len_buf = [0u8; 4];
            sock1.read_exact(&mut len_buf).await.expect("startup len 1");
            let len1 = u32::from_be_bytes(len_buf) as usize;
            let mut body1 = vec![0u8; len1 - 4];
            sock1.read_exact(&mut body1).await.expect("startup body 1");
            sock1
                .write_all(&[b'R', 0, 0, 0, 12, 0, 0, 0, 5, 1, 2, 3, 4])
                .await
                .expect("send auth md5");
            drop(sock1);

            // 2. Second connection: SCRAM-SHA-256 (code 10 -> 11 -> 12 -> 0 -> Z -> Q)
            let (mut sock2, _) = listener.accept().await.expect("accept 2");
            sock2.read_exact(&mut len_buf).await.expect("startup len 2");
            let len2 = u32::from_be_bytes(len_buf) as usize;
            let mut body2 = vec![0u8; len2 - 4];
            sock2.read_exact(&mut body2).await.expect("startup body 2");

            // Send AuthenticationSASL ("SCRAM-SHA-256\0\0")
            let mut sasl_msg = vec![b'R', 0, 0, 0, 23, 0, 0, 0, 10];
            sasl_msg.extend_from_slice(b"SCRAM-SHA-256\0\0");
            sock2.write_all(&sasl_msg).await.expect("send sasl");

            // Read SASLInitialResponse
            let mut hdr = [0u8; 5];
            sock2.read_exact(&mut hdr).await.expect("sasl init hdr");
            let plen = u32::from_be_bytes([hdr[1], hdr[2], hdr[3], hdr[4]]) as usize;
            let mut init_buf = vec![0u8; plen - 4];
            sock2
                .read_exact(&mut init_buf)
                .await
                .expect("sasl init body");
            let init_str = String::from_utf8_lossy(&init_buf);
            let r_pos = init_str.find("r=").expect("client nonce");
            let c_nonce = &init_str[r_pos + 2..];

            let salt = b"saltsalt";
            let server_first = format!("r={c_nonce}srv,s={},i=4096", b64_encode(salt));
            let sf_bytes = server_first.as_bytes();
            let mut cont_msg = vec![b'R'];
            cont_msg.extend_from_slice(&((8 + sf_bytes.len()) as u32).to_be_bytes());
            cont_msg.extend_from_slice(&11i32.to_be_bytes());
            cont_msg.extend_from_slice(sf_bytes);
            sock2
                .write_all(&cont_msg)
                .await
                .expect("send sasl continue");

            // Read SASLResponse
            sock2.read_exact(&mut hdr).await.expect("sasl resp hdr");
            let rlen = u32::from_be_bytes([hdr[1], hdr[2], hdr[3], hdr[4]]) as usize;
            let mut resp_buf = vec![0u8; rlen - 4];
            sock2
                .read_exact(&mut resp_buf)
                .await
                .expect("sasl resp body");
            let cf_str = String::from_utf8_lossy(&resp_buf);
            let cf_no_proof = cf_str.rsplit_once(",p=").expect("proof").0;
            let c_bare = &init_str[init_str.find("n=").expect("n=")..];
            let auth_msg = format!("{c_bare},{server_first},{cf_no_proof}");
            let mut salted_pw = [0u8; 32];
            pbkdf2::derive(
                pbkdf2::PBKDF2_HMAC_SHA256,
                NonZeroU32::new(4096).expect("nz"),
                salt,
                b"pw",
                &mut salted_pw,
            );
            let srv_key = hmac::sign(
                &hmac::Key::new(hmac::HMAC_SHA256, &salted_pw),
                b"Server Key",
            );
            let srv_sig = hmac::sign(
                &hmac::Key::new(hmac::HMAC_SHA256, srv_key.as_ref()),
                auth_msg.as_bytes(),
            );
            let srv_final = format!("v={}", b64_encode(srv_sig.as_ref()));
            let mut final_msg = vec![b'R'];
            final_msg.extend_from_slice(&((8 + srv_final.len()) as u32).to_be_bytes());
            final_msg.extend_from_slice(&12i32.to_be_bytes());
            final_msg.extend_from_slice(srv_final.as_bytes());
            // AuthOK + ReadyForQuery
            final_msg.extend_from_slice(&[b'R', 0, 0, 0, 8, 0, 0, 0, 0, b'Z', 0, 0, 0, 5, b'I']);
            sock2
                .write_all(&final_msg)
                .await
                .expect("send sasl final + ok");

            // Read Query ('Q')
            sock2.read_exact(&mut hdr).await.expect("q hdr");
            assert_eq!(hdr[0], b'Q');
            let qlen = u32::from_be_bytes([hdr[1], hdr[2], hdr[3], hdr[4]]) as usize;
            let mut q_buf = vec![0u8; qlen - 4];
            sock2.read_exact(&mut q_buf).await.expect("q body");

            sock2
                .write_all(&[b'C', 0, 0, 0, 7, b'O', b'K', 0, b'Z', 0, 0, 0, 5, b'I'])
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

        let md5_err = sink
            .send_batch("b-pg-md5", &env)
            .await
            .expect_err("MD5 must be rejected");
        assert!(md5_err.contains("SEC-12"));

        sink.send_batch("b-pg-scram", &env)
            .await
            .expect("SCRAM-SHA-256 send");
        let captured_sql = server.await.expect("server join");
        assert!(captured_sql.contains("CREATE TABLE IF NOT EXISTS telemetry_samples"));
        assert!(captured_sql.contains("INSERT INTO telemetry_samples"));
        assert!(captured_sql.contains("system.cpu.utilization"));
    }
}
