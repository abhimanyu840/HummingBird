use std::fmt::Write as _;
use std::fs::{self, OpenOptions};
use std::future::Future;
use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::pin::Pin;

use crate::proto::envelope::Payload;
use crate::proto::Envelope;
use crate::{ConfigClient, MtlsConfig, MtlsIngestClient};

pub type SinkFuture<'a> = Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>>;

pub trait OutputSink: Send + Sync {
    fn dest_id(&self) -> &str;
    fn send_batch(&mut self, batch_id: &str, envelope: &Envelope) -> SinkFuture<'_>;
}

pub struct NativeGrpcSink {
    dest_id: String,
    tls_config: MtlsConfig,
    ingest_client: Option<MtlsIngestClient>,
    config_client: Option<ConfigClient>,
    current_etag: String,
}

impl NativeGrpcSink {
    pub fn new(tls_config: MtlsConfig) -> Self {
        Self {
            dest_id: "native-grpc".to_owned(),
            tls_config,
            ingest_client: None,
            config_client: None,
            current_etag: String::new(),
        }
    }

    pub async fn poll_remote_config(&mut self, tenant_id: &str, host_id: &str) {
        if self.config_client.is_none() {
            if let Ok(connected) = ConfigClient::connect(&self.tls_config).await {
                self.config_client = Some(connected);
            }
        }
        if let Some(client) = self.config_client.as_mut() {
            match client
                .pull_config(tenant_id, host_id, &self.current_etag)
                .await
            {
                Ok(Some(pulled)) => {
                    self.current_etag = pulled.etag;
                }
                Ok(None) => {}
                Err(_) => {
                    self.config_client = None;
                }
            }
        }
    }
}

impl OutputSink for NativeGrpcSink {
    fn dest_id(&self) -> &str {
        &self.dest_id
    }

    fn send_batch(&mut self, batch_id: &str, envelope: &Envelope) -> SinkFuture<'_> {
        let batch_id = batch_id.to_owned();
        let envelope = envelope.clone();
        Box::pin(async move {
            if self.ingest_client.is_none() {
                let connected = MtlsIngestClient::connect(&self.tls_config)
                    .await
                    .map_err(|err| err.to_string())?;
                self.ingest_client = Some(connected);
            }

            if let Some(client) = self.ingest_client.as_mut() {
                if let Err(err) = client.ingest_batch(envelope, batch_id).await {
                    self.ingest_client = None;
                    return Err(err.to_string());
                }
            }

            Ok(())
        })
    }
}

#[derive(Debug, Clone)]
pub struct FileSinkConfig {
    pub dest_id: String,
    pub path: PathBuf,
    pub max_file_bytes: u64,
    pub max_rotated_files: usize,
}

impl Default for FileSinkConfig {
    fn default() -> Self {
        Self {
            dest_id: "file".to_owned(),
            path: PathBuf::from("hummingbird-agent.ndjson"),
            max_file_bytes: 16 * 1024 * 1024,
            max_rotated_files: 3,
        }
    }
}

pub struct FileSink {
    config: FileSinkConfig,
}

impl FileSink {
    pub fn new(config: FileSinkConfig) -> Result<Self, String> {
        if config.max_file_bytes == 0 {
            return Err("max_file_bytes must be > 0".to_owned());
        }
        if let Some(parent) = config.path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent).map_err(|err| err.to_string())?;
            }
        }
        Ok(Self { config })
    }

    fn write_ndjson(&self, batch_id: &str, envelope: &Envelope) -> Result<(), String> {
        let line = envelope_to_ndjson(batch_id, envelope);
        let bytes = line.as_bytes();

        let current_len = fs::metadata(&self.config.path)
            .map(|m| m.len())
            .unwrap_or(0);
        if current_len > 0 && current_len.saturating_add(bytes.len() as u64) > self.config.max_file_bytes
        {
            rotate_file(&self.config.path, self.config.max_rotated_files)?;
        }

        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.config.path)
            .map_err(|err| err.to_string())?;
        file.write_all(bytes).map_err(|err| err.to_string())?;
        file.flush().map_err(|err| err.to_string())?;
        Ok(())
    }
}

impl OutputSink for FileSink {
    fn dest_id(&self) -> &str {
        &self.config.dest_id
    }

    fn send_batch(&mut self, batch_id: &str, envelope: &Envelope) -> SinkFuture<'_> {
        let result = self.write_ndjson(batch_id, envelope);
        Box::pin(async move { result })
    }
}

fn rotate_file(path: &Path, max_rotated_files: usize) -> Result<(), String> {
    if max_rotated_files == 0 {
        OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(path)
            .map_err(|err| err.to_string())?;
        return Ok(());
    }

    for idx in (1..=max_rotated_files).rev() {
        let dst = rotated_path(path, idx);
        if idx == max_rotated_files && dst.exists() {
            fs::remove_file(&dst).map_err(|err| err.to_string())?;
        }
        if idx > 1 {
            let src = rotated_path(path, idx - 1);
            if src.exists() {
                fs::rename(&src, &dst).map_err(|err| err.to_string())?;
            }
        }
    }

    if path.exists() {
        let first_rotated = rotated_path(path, 1);
        fs::rename(path, &first_rotated).map_err(|err| err.to_string())?;
    }

    Ok(())
}

fn rotated_path(path: &Path, index: usize) -> PathBuf {
    let mut os = path.as_os_str().to_os_string();
    os.push(format!(".{index}"));
    PathBuf::from(os)
}

pub fn envelope_to_ndjson(batch_id: &str, envelope: &Envelope) -> String {
    let mut out = String::with_capacity(256);
    let sent_at_ms = envelope
        .sent_at
        .as_ref()
        .map(|ts| ts.seconds.saturating_mul(1000) + i64::from(ts.nanos / 1_000_000))
        .unwrap_or(0);

    out.push_str("{\"batch_id\":\"");
    push_json_escaped(&mut out, batch_id);
    out.push_str("\",\"tenant_id\":\"");
    push_json_escaped(&mut out, &envelope.tenant_id);
    out.push_str("\",\"host_id\":\"");
    push_json_escaped(&mut out, &envelope.host_id);
    let _ = write!(out, "\",\"sent_at_ms\":{sent_at_ms}");

    match &envelope.payload {
        Some(Payload::Metrics(batch)) => {
            out.push_str(",\"kind\":\"metrics\",\"samples\":[");
            for (idx, sample) in batch.samples.iter().enumerate() {
                if idx > 0 {
                    out.push(',');
                }
                let ts_ms = sample
                    .timestamp
                    .as_ref()
                    .map(|ts| ts.seconds.saturating_mul(1000) + i64::from(ts.nanos / 1_000_000))
                    .unwrap_or(sent_at_ms);
                out.push_str("{\"name\":\"");
                push_json_escaped(&mut out, &sample.metric_name);
                out.push_str("\",\"unit\":\"");
                push_json_escaped(&mut out, &sample.unit);
                let _ = write!(
                    out,
                    "\",\"value\":{},\"counter_value\":{},\"timestamp_ms\":{},\"labels\":{{",
                    if sample.value.is_finite() {
                        sample.value
                    } else {
                        0.0
                    },
                    sample.counter_value,
                    ts_ms
                );
                let mut first_label = true;
                for (k, v) in &sample.labels {
                    if !first_label {
                        out.push(',');
                    }
                    first_label = false;
                    out.push('"');
                    push_json_escaped(&mut out, k);
                    out.push_str("\":\"");
                    push_json_escaped(&mut out, v);
                    out.push('"');
                }
                out.push_str("}}");
            }
            out.push(']');
        }
        Some(Payload::Logs(batch)) => {
            out.push_str(",\"kind\":\"logs\",\"records\":[");
            for (idx, rec) in batch.records.iter().enumerate() {
                if idx > 0 {
                    out.push(',');
                }
                let ts_ms = rec
                    .timestamp
                    .as_ref()
                    .map(|ts| ts.seconds.saturating_mul(1000) + i64::from(ts.nanos / 1_000_000))
                    .unwrap_or(sent_at_ms);
                out.push_str("{\"source\":\"");
                push_json_escaped(&mut out, &rec.source);
                out.push_str("\",\"body\":\"");
                push_json_escaped(&mut out, &rec.body);
                let _ = write!(
                    out,
                    "\",\"severity\":{},\"timestamp_ms\":{}}}",
                    rec.severity, ts_ms
                );
            }
            out.push(']');
        }
        Some(Payload::Events(_)) => {
            out.push_str(",\"kind\":\"events\"");
        }
        Some(Payload::Heartbeat(_)) => {
            out.push_str(",\"kind\":\"heartbeat\"");
        }
        None => {
            out.push_str(",\"kind\":\"empty\"");
        }
    }

    out.push_str("}\n");
    out
}

pub fn push_json_escaped(out: &mut String, input: &str) {
    for ch in input.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::proto::{MetricBatch, MetricKind, MetricSample};
    use prost_types::Timestamp;
    use std::collections::HashMap;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn sample_envelope(metric_name: &str) -> Envelope {
        let mut labels = HashMap::new();
        labels.insert("env".to_owned(), "prod".to_owned());
        Envelope {
            tenant_id: "tenant-1".to_owned(),
            host_id: "host-1".to_owned(),
            schema_version: 1,
            sent_at: Some(Timestamp {
                seconds: 1_700_000_000,
                nanos: 0,
            }),
            payload: Some(Payload::Metrics(MetricBatch {
                samples: vec![MetricSample {
                    metric_name: metric_name.to_owned(),
                    unit: "percent".to_owned(),
                    kind: MetricKind::Gauge as i32,
                    labels,
                    timestamp: Some(Timestamp {
                        seconds: 1_700_000_000,
                        nanos: 0,
                    }),
                    value: 42.5,
                    counter_value: 0,
                }],
            })),
        }
    }

    #[tokio::test(flavor = "current_thread")]
    async fn file_sink_writes_ndjson_and_rotates_on_max_bytes() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("hb-filesink-{nanos}"));
        let path = dir.join("metrics.ndjson");

        let mut sink = FileSink::new(FileSinkConfig {
            dest_id: "file".to_owned(),
            path: path.clone(),
            max_file_bytes: 180,
            max_rotated_files: 2,
        })
        .expect("create file sink");

        let env1 = sample_envelope("cpu.util");
        sink.send_batch("b1", &env1).await.expect("write 1");
        let env2 = sample_envelope("mem.util");
        sink.send_batch("b2", &env2).await.expect("write 2");

        let active = fs::read_to_string(&path).expect("read active file");
        let rotated = fs::read_to_string(rotated_path(&path, 1)).expect("read rotated .1");
        assert!(rotated.contains("cpu.util"));
        assert!(active.contains("mem.util"));

        let _ = fs::remove_dir_all(&dir);
    }
}
