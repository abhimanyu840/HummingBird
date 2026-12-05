use std::collections::HashSet;
use std::path::PathBuf;

use crate::proto::envelope::Payload;
use crate::proto::{Envelope, MetricKind};
use crate::sink::{http_post_bytes, parse_http_url, OutputSink, SinkFuture};

const MAX_SEEN_SERIES: usize = 10_000;
const SERIES_NAMESPACE_UUID: [u8; 16] = [
    0x6b, 0xa7, 0xb8, 0x10, 0x9d, 0xad, 0x11, 0xd1, 0x80, 0xb4, 0x00, 0xc0, 0x4f, 0xd4, 0x30, 0xc8,
];

#[derive(Debug, Clone)]
pub struct ClickHouseHttpConfig {
    pub dest_id: String,
    pub url: String,
    pub database: String,
    pub user: Option<String>,
    pub password: Option<String>,
    pub ca_cert_path: Option<PathBuf>,
}

impl Default for ClickHouseHttpConfig {
    fn default() -> Self {
        Self {
            dest_id: "clickhouse-http".to_owned(),
            url: String::new(),
            database: "default".to_owned(),
            user: None,
            password: None,
            ca_cert_path: None,
        }
    }
}

pub struct ClickHouseHttpSink {
    config: ClickHouseHttpConfig,
    seen_series: HashSet<[u8; 16]>,
}

impl ClickHouseHttpSink {
    pub fn new(config: ClickHouseHttpConfig) -> Result<Self, String> {
        let _ = parse_http_url(&config.url)?;
        if config.database.is_empty() {
            return Err("clickhouse database must not be empty".to_owned());
        }
        Ok(Self {
            config,
            seen_series: HashSet::new(),
        })
    }

    fn build_insert_url(&self, query: &str) -> String {
        let base = self.config.url.trim_end_matches('/');
        let has_path = base
            .split_once("://")
            .is_some_and(|(_, rest)| rest.contains('/'));
        let sep = if base.contains('?') {
            "&"
        } else if has_path {
            "?"
        } else {
            "/?"
        };
        format!(
            "{base}{sep}database={}&query={}",
            percent_encode(&self.config.database),
            percent_encode(query)
        )
    }
}

impl OutputSink for ClickHouseHttpSink {
    fn dest_id(&self) -> &str {
        &self.config.dest_id
    }

    fn send_batch(&mut self, _batch_id: &str, envelope: &Envelope) -> SinkFuture<'_> {
        let tenant_uuid = parse_uuid_bytes(&envelope.tenant_id);
        let sent_ms = envelope
            .sent_at
            .as_ref()
            .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
            .unwrap_or(0);

        let mut series_buf = Vec::new();
        let mut samples_buf = Vec::new();
        let mut logs_buf = Vec::new();
        let mut events_buf = Vec::new();

        match &envelope.payload {
            Some(Payload::Metrics(batch)) => {
                for sample in &batch.samples {
                    let series_id = derive_series_uuid(
                        &envelope.tenant_id,
                        &envelope.host_id,
                        &sample.metric_name,
                        &sample.labels,
                    );
                    if !self.seen_series.contains(&series_id) {
                        if self.seen_series.len() >= MAX_SEEN_SERIES {
                            self.seen_series.clear();
                        }
                        self.seen_series.insert(series_id);
                        let kind = match MetricKind::try_from(sample.kind) {
                            Ok(MetricKind::Counter) => "counter",
                            _ => "gauge",
                        };
                        push_ch_uuid(&mut series_buf, &tenant_uuid);
                        push_ch_uuid(&mut series_buf, &series_id);
                        push_ch_string(&mut series_buf, &envelope.host_id);
                        push_ch_string(&mut series_buf, &sample.metric_name);
                        push_ch_string(&mut series_buf, &sample.unit);
                        push_ch_string(&mut series_buf, kind);
                        push_ch_map(&mut series_buf, &sample.labels);
                        series_buf.extend_from_slice(&sent_ms.to_le_bytes());
                    }

                    let ts_ms = sample
                        .timestamp
                        .as_ref()
                        .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
                        .unwrap_or(sent_ms);
                    let value = if sample.value.is_finite() {
                        sample.value
                    } else {
                        0.0
                    };
                    push_ch_uuid(&mut samples_buf, &tenant_uuid);
                    push_ch_uuid(&mut samples_buf, &series_id);
                    samples_buf.extend_from_slice(&ts_ms.to_le_bytes());
                    samples_buf.extend_from_slice(&value.to_le_bytes());
                    samples_buf.extend_from_slice(&sample.counter_value.to_le_bytes());
                }
            }
            Some(Payload::Logs(batch)) => {
                for rec in &batch.records {
                    let ts_ms = rec
                        .timestamp
                        .as_ref()
                        .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
                        .unwrap_or(sent_ms);
                    let severity = severity_label(rec.severity);
                    push_ch_uuid(&mut logs_buf, &tenant_uuid);
                    push_ch_string(&mut logs_buf, &envelope.host_id);
                    logs_buf.extend_from_slice(&ts_ms.to_le_bytes());
                    push_ch_string(&mut logs_buf, severity);
                    push_ch_string(&mut logs_buf, &rec.source);
                    push_ch_string(&mut logs_buf, &rec.body);
                    push_ch_map(&mut logs_buf, &rec.attributes);
                }
            }
            Some(Payload::Events(batch)) => {
                for ev in &batch.events {
                    let ts_ms = ev
                        .timestamp
                        .as_ref()
                        .map(|t| t.seconds.saturating_mul(1000) + i64::from(t.nanos / 1_000_000))
                        .unwrap_or(sent_ms);
                    push_ch_uuid(&mut events_buf, &tenant_uuid);
                    push_ch_string(&mut events_buf, &ev.event_id);
                    push_ch_string(&mut events_buf, &envelope.host_id);
                    events_buf.extend_from_slice(&ts_ms.to_le_bytes());
                    push_ch_string(&mut events_buf, &ev.source);
                    push_ch_string(&mut events_buf, &ev.event_type);
                    push_ch_string(&mut events_buf, &ev.severity);
                    push_ch_string(&mut events_buf, &ev.summary);
                    push_ch_map(&mut events_buf, &ev.attributes);
                }
            }
            Some(Payload::Heartbeat(_)) | None => {}
        }

        let series_url = self.build_insert_url(
            "INSERT INTO metrics_series (tenant_id, series_id, host_id, metric_name, unit, kind, labels, updated_at) FORMAT RowBinary",
        );
        let samples_url = self.build_insert_url(
            "INSERT INTO metrics_samples (tenant_id, series_id, timestamp, value, counter_value) FORMAT RowBinary",
        );
        let logs_url = self.build_insert_url(
            "INSERT INTO logs (tenant_id, host_id, timestamp, severity, source, body, attributes) FORMAT RowBinary",
        );
        let events_url = self.build_insert_url(
            "INSERT INTO events (tenant_id, event_id, host_id, timestamp, source, event_type, severity, summary, attributes) FORMAT RowBinary",
        );

        let user = self.config.user.clone();
        let password = self.config.password.clone();
        let ca = self.config.ca_cert_path.clone();

        Box::pin(async move {
            let mut headers: Vec<(&str, &str)> = Vec::new();
            if let Some(u) = user.as_deref().filter(|s| !s.is_empty()) {
                headers.push(("X-ClickHouse-User", u));
            }
            if let Some(p) = password.as_deref().filter(|s| !s.is_empty()) {
                headers.push(("X-ClickHouse-Key", p));
            }

            if !series_buf.is_empty() {
                http_post_bytes(
                    &series_url,
                    "application/octet-stream",
                    None,
                    ca.as_deref(),
                    &headers,
                    series_buf,
                )
                .await?;
            }
            if !samples_buf.is_empty() {
                http_post_bytes(
                    &samples_url,
                    "application/octet-stream",
                    None,
                    ca.as_deref(),
                    &headers,
                    samples_buf,
                )
                .await?;
            }
            if !logs_buf.is_empty() {
                http_post_bytes(
                    &logs_url,
                    "application/octet-stream",
                    None,
                    ca.as_deref(),
                    &headers,
                    logs_buf,
                )
                .await?;
            }
            if !events_buf.is_empty() {
                http_post_bytes(
                    &events_url,
                    "application/octet-stream",
                    None,
                    ca.as_deref(),
                    &headers,
                    events_buf,
                )
                .await?;
            }
            Ok(())
        })
    }
}

fn severity_label(sev: i32) -> &'static str {
    match sev {
        1 => "debug",
        2 => "info",
        3 => "warn",
        4 => "error",
        5 => "critical",
        _ => "unspecified",
    }
}

pub fn push_ch_uuid(buf: &mut Vec<u8>, uuid: &[u8; 16]) {
    // ClickHouse RowBinary encodes UUID as two little-endian UInt64 halves.
    for &b in uuid[..8].iter().rev() {
        buf.push(b);
    }
    for &b in uuid[8..16].iter().rev() {
        buf.push(b);
    }
}

fn push_varuint(buf: &mut Vec<u8>, mut val: usize) {
    while val >= 0x80 {
        buf.push(((val as u8) & 0x7f) | 0x80);
        val >>= 7;
    }
    buf.push(val as u8);
}

fn push_ch_string(buf: &mut Vec<u8>, s: &str) {
    push_varuint(buf, s.len());
    buf.extend_from_slice(s.as_bytes());
}

fn push_ch_map(buf: &mut Vec<u8>, map: &std::collections::HashMap<String, String>) {
    push_varuint(buf, map.len());
    let mut pairs: Vec<(&String, &String)> = map.iter().collect();
    pairs.sort_by(|a, b| a.0.cmp(b.0));
    for (k, v) in pairs {
        push_ch_string(buf, k);
        push_ch_string(buf, v);
    }
}

pub fn parse_uuid_bytes(s: &str) -> [u8; 16] {
    let mut hex = [0u8; 32];
    let mut n = 0usize;
    for b in s.bytes() {
        if b == b'-' {
            continue;
        }
        if n < 32 && b.is_ascii_hexdigit() {
            hex[n] = b;
            n += 1;
        }
    }
    if n != 32 {
        return [0u8; 16];
    }
    let mut out = [0u8; 16];
    for i in 0..16 {
        let hi = hex_nibble(hex[i * 2]);
        let lo = hex_nibble(hex[i * 2 + 1]);
        out[i] = (hi << 4) | lo;
    }
    out
}

fn hex_nibble(b: u8) -> u8 {
    match b {
        b'0'..=b'9' => b - b'0',
        b'a'..=b'f' => b - b'a' + 10,
        b'A'..=b'F' => b - b'A' + 10,
        _ => 0,
    }
}

pub fn derive_series_uuid(
    tenant_id: &str,
    host_id: &str,
    metric_name: &str,
    labels: &std::collections::HashMap<String, String>,
) -> [u8; 16] {
    let mut key = String::with_capacity(tenant_id.len() + host_id.len() + metric_name.len() + 16);
    key.push_str(tenant_id);
    key.push('|');
    key.push_str(host_id);
    key.push('|');
    key.push_str(metric_name);
    key.push('|');

    if !labels.is_empty() {
        let mut keys: Vec<&String> = labels.keys().collect();
        keys.sort();
        for (i, k) in keys.iter().enumerate() {
            if i > 0 {
                key.push(',');
            }
            key.push_str(k);
            key.push('=');
            if let Some(v) = labels.get(*k) {
                key.push_str(v);
            }
        }
    }

    let mut msg = Vec::with_capacity(16 + key.len());
    msg.extend_from_slice(&SERIES_NAMESPACE_UUID);
    msg.extend_from_slice(key.as_bytes());
    let digest = sha1_digest(&msg);

    let mut uuid = [0u8; 16];
    uuid.copy_from_slice(&digest[..16]);
    uuid[6] = (uuid[6] & 0x0f) | 0x50; // version 5
    uuid[8] = (uuid[8] & 0x3f) | 0x80; // RFC 4122 variant
    uuid
}

fn sha1_digest(data: &[u8]) -> [u8; 20] {
    let mut h0: u32 = 0x6745_2301;
    let mut h1: u32 = 0xefcd_ab89;
    let mut h2: u32 = 0x98ba_dcfe;
    let mut h3: u32 = 0x1032_5476;
    let mut h4: u32 = 0xc3d2_e1f0;

    let bit_len = (data.len() as u64).saturating_mul(8);
    let mut padded = data.to_vec();
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.chunks_exact(64) {
        let mut w = [0u32; 80];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..80 {
            w[i] = (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1);
        }

        let (mut a, mut b, mut c, mut d, mut e) = (h0, h1, h2, h3, h4);
        for (i, &word) in w.iter().enumerate() {
            let (f, k) = match i {
                0..=19 => ((b & c) | ((!b) & d), 0x5a82_7999u32),
                20..=39 => (b ^ c ^ d, 0x6ed9_eba1u32),
                40..=59 => ((b & c) | (b & d) | (c & d), 0x8f1b_bcdc),
                _ => (b ^ c ^ d, 0xca62_c1d6),
            };
            let temp = a
                .rotate_left(5)
                .wrapping_add(f)
                .wrapping_add(e)
                .wrapping_add(k)
                .wrapping_add(word);
            e = d;
            d = c;
            c = b.rotate_left(30);
            b = a;
            a = temp;
        }

        h0 = h0.wrapping_add(a);
        h1 = h1.wrapping_add(b);
        h2 = h2.wrapping_add(c);
        h3 = h3.wrapping_add(d);
        h4 = h4.wrapping_add(e);
    }

    let mut out = [0u8; 20];
    out[0..4].copy_from_slice(&h0.to_be_bytes());
    out[4..8].copy_from_slice(&h1.to_be_bytes());
    out[8..12].copy_from_slice(&h2.to_be_bytes());
    out[12..16].copy_from_slice(&h3.to_be_bytes());
    out[16..20].copy_from_slice(&h4.to_be_bytes());
    out
}

fn percent_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 16);
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(char::from(b));
            }
            _ => {
                let _ = std::fmt::Write::write_fmt(&mut out, format_args!("%{:02X}", b));
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::proto::{MetricBatch, MetricSample};
    use prost_types::Timestamp;
    use std::collections::HashMap;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[test]
    fn uuid_v5_series_id_and_rowbinary_layout_are_deterministic() {
        let mut labels = HashMap::new();
        labels.insert("env".to_owned(), "prod".to_owned());
        let id1 = derive_series_uuid(
            "00000000-0000-0000-0000-000000000001",
            "host-1",
            "system.cpu.utilization",
            &labels,
        );
        let id2 = derive_series_uuid(
            "00000000-0000-0000-0000-000000000001",
            "host-1",
            "system.cpu.utilization",
            &labels,
        );
        assert_eq!(id1, id2);
        assert_eq!(id1[6] >> 4, 5);

        let uuid = parse_uuid_bytes("61f0c404-5cb3-11e7-907b-a6006ad3dba0");
        let mut buf = Vec::new();
        push_ch_uuid(&mut buf, &uuid);
        assert_eq!(
            buf,
            vec![
                0xe7, 0x11, 0xb3, 0x5c, 0x04, 0xc4, 0xf0, 0x61, 0xa0, 0xdb, 0xd3, 0x6a, 0x00, 0xa6,
                0x7b, 0x90
            ]
        );
    }

    #[tokio::test(flavor = "current_thread")]
    async fn clickhouse_http_sink_posts_series_and_samples_rowbinary() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind tcp");
        let addr = listener.local_addr().expect("local addr");

        let server = tokio::spawn(async move {
            let mut requests = Vec::new();
            for _ in 0..2 {
                let (mut sock, _) = listener.accept().await.expect("accept");
                let mut buf = vec![0u8; 8192];
                let n = sock.read(&mut buf).await.expect("read");
                requests.push(buf[..n].to_vec());
                sock.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n")
                    .await
                    .expect("write");
            }
            requests
        });

        let mut sink = ClickHouseHttpSink::new(ClickHouseHttpConfig {
            dest_id: "clickhouse-http".to_owned(),
            url: format!("http://{addr}/"),
            database: "hummingbird".to_owned(),
            user: Some("default".to_owned()),
            password: Some("secret".to_owned()),
            ca_cert_path: None,
        })
        .expect("clickhouse sink");

        let env = Envelope {
            tenant_id: "00000000-0000-0000-0000-000000000001".to_owned(),
            host_id: "host-1".to_owned(),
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
                    value: 55.5,
                    counter_value: 0,
                }],
            })),
        };

        sink.send_batch("b-ch", &env).await.expect("send batch");
        let reqs = server.await.expect("join server");
        assert_eq!(reqs.len(), 2);
        let req0 = String::from_utf8_lossy(&reqs[0]);
        let req1 = String::from_utf8_lossy(&reqs[1]);
        assert!(req0.contains("metrics_series"));
        assert!(req0.contains("FORMAT%20RowBinary"));
        assert!(req0
            .to_ascii_lowercase()
            .contains("x-clickhouse-user: default"));
        assert!(req1.contains("metrics_samples"));
    }
}
