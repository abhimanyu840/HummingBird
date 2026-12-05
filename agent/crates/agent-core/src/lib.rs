#![forbid(unsafe_code)]

pub mod checks;
pub mod updater;

use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use agent_buffer::{BoundedSqliteBuffer, BufferError};
use agent_logs::{LogRecord, LogTailer};
use agent_metrics::{CollectedSample, MetricsError, MetricsSource};
use agent_transport::proto::{
    envelope::Payload, Envelope, LogBatch, LogRecord as ProtoLogRecord, MetricBatch, MetricKind,
    MetricSample,
};
use prost::Message;
use prost_types::Timestamp;

pub const DEFAULT_FLUSH_BATCH_LIMIT: usize = 16;

#[derive(Debug, Clone)]
pub struct AgentConfig {
    pub gateway_addr: String,
    pub domain_name: String,
    pub tenant_id: String,
    pub host_id: String,
    pub ca_cert_path: PathBuf,
    pub client_cert_path: PathBuf,
    pub client_key_path: PathBuf,
    pub buffer_path: PathBuf,
    pub interval_secs: u64,
    pub log_paths: Vec<PathBuf>,
    pub allowed_log_roots: Vec<PathBuf>,
    pub health_check: bool,
}

impl AgentConfig {
    pub fn from_env_and_args() -> Self {
        let mut cfg = Self {
            gateway_addr: env_or("HUMMINGBIRD_GATEWAY_ADDR", "https://127.0.0.1:4317"),
            domain_name: env_or("HUMMINGBIRD_DOMAIN_NAME", "localhost"),
            tenant_id: env_or(
                "HUMMINGBIRD_TENANT_ID",
                "00000000-0000-0000-0000-000000000001",
            ),
            host_id: env_or("HUMMINGBIRD_HOST_ID", "local-host"),
            ca_cert_path: PathBuf::from(env_or("HUMMINGBIRD_CA_CERT", "deploy/certs/ca.crt")),
            client_cert_path: PathBuf::from(env_or(
                "HUMMINGBIRD_CLIENT_CERT",
                "deploy/certs/agent.crt",
            )),
            client_key_path: PathBuf::from(env_or(
                "HUMMINGBIRD_CLIENT_KEY",
                "deploy/certs/agent.key",
            )),
            buffer_path: PathBuf::from(env_or("HUMMINGBIRD_BUFFER_PATH", "agent-buffer.db")),
            interval_secs: std::env::var("HUMMINGBIRD_INTERVAL_SECS")
                .ok()
                .and_then(|v| v.parse::<u64>().ok())
                .filter(|&v| v > 0)
                .unwrap_or(10),
            log_paths: env_paths("HUMMINGBIRD_LOG_PATHS"),
            allowed_log_roots: env_paths("HUMMINGBIRD_ALLOWED_LOG_ROOTS"),
            health_check: false,
        };

        let mut args = std::env::args().skip(1);
        while let Some(arg) = args.next() {
            match arg.as_str() {
                "--gateway-addr" => {
                    if let Some(val) = args.next() {
                        cfg.gateway_addr = val;
                    }
                }
                "--domain-name" => {
                    if let Some(val) = args.next() {
                        cfg.domain_name = val;
                    }
                }
                "--tenant-id" => {
                    if let Some(val) = args.next() {
                        cfg.tenant_id = val;
                    }
                }
                "--host-id" => {
                    if let Some(val) = args.next() {
                        cfg.host_id = val;
                    }
                }
                "--ca-cert" => {
                    if let Some(val) = args.next() {
                        cfg.ca_cert_path = PathBuf::from(val);
                    }
                }
                "--client-cert" => {
                    if let Some(val) = args.next() {
                        cfg.client_cert_path = PathBuf::from(val);
                    }
                }
                "--client-key" => {
                    if let Some(val) = args.next() {
                        cfg.client_key_path = PathBuf::from(val);
                    }
                }
                "--buffer-path" => {
                    if let Some(val) = args.next() {
                        cfg.buffer_path = PathBuf::from(val);
                    }
                }
                "--interval-secs" => {
                    if let Some(val) = args.next() {
                        if let Ok(secs) = val.parse::<u64>() {
                            if secs > 0 {
                                cfg.interval_secs = secs;
                            }
                        }
                    }
                }
                "--log-path" => {
                    if let Some(val) = args.next() {
                        cfg.log_paths.push(PathBuf::from(val));
                    }
                }
                "--allowed-log-root" => {
                    if let Some(val) = args.next() {
                        cfg.allowed_log_roots.push(PathBuf::from(val));
                    }
                }
                "--health-check" => {
                    cfg.health_check = true;
                }
                _ => {}
            }
        }

        cfg
    }
}

fn env_paths(key: &str) -> Vec<PathBuf> {
    std::env::var(key)
        .ok()
        .map(|v| {
            v.split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(PathBuf::from)
                .collect()
        })
        .unwrap_or_default()
}

fn env_or(key: &str, default: &str) -> String {
    std::env::var(key)
        .ok()
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| default.to_owned())
}

pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn millis_to_timestamp(ms: i64) -> Timestamp {
    let clamped = ms.max(0);
    Timestamp {
        seconds: clamped / 1000,
        nanos: ((clamped % 1000) * 1_000_000) as i32,
    }
}

pub fn build_envelope(tenant_id: &str, host_id: &str, samples: Vec<CollectedSample>) -> Envelope {
    let sent_ms = samples
        .first()
        .map(|s| s.timestamp_ms)
        .unwrap_or_else(now_millis);

    let proto_samples = samples
        .into_iter()
        .map(|s| MetricSample {
            metric_name: s.metric_name,
            unit: s.unit,
            kind: MetricKind::Gauge as i32,
            labels: s.labels,
            timestamp: Some(millis_to_timestamp(s.timestamp_ms)),
            value: s.value,
            counter_value: 0,
        })
        .collect();

    Envelope {
        tenant_id: tenant_id.to_owned(),
        host_id: host_id.to_owned(),
        schema_version: 1,
        sent_at: Some(millis_to_timestamp(sent_ms)),
        payload: Some(Payload::Metrics(MetricBatch {
            samples: proto_samples,
        })),
    }
}

pub fn build_log_envelope(tenant_id: &str, host_id: &str, records: Vec<LogRecord>) -> Envelope {
    let sent_ms = records
        .first()
        .map(|r| r.timestamp_ms)
        .unwrap_or_else(now_millis);

    let proto_records = records
        .into_iter()
        .map(|r| ProtoLogRecord {
            timestamp: Some(millis_to_timestamp(r.timestamp_ms)),
            severity: r.severity as i32,
            source: r.source,
            body: r.body,
            attributes: r.attributes,
        })
        .collect();

    Envelope {
        tenant_id: tenant_id.to_owned(),
        host_id: host_id.to_owned(),
        schema_version: 1,
        sent_at: Some(millis_to_timestamp(sent_ms)),
        payload: Some(Payload::Logs(LogBatch {
            records: proto_records,
        })),
    }
}

pub fn run_log_tail_once(
    config: &AgentConfig,
    tailer: &LogTailer,
    buffer: &mut BoundedSqliteBuffer,
) -> usize {
    if config.log_paths.is_empty() {
        return 0;
    }
    let Ok(records) = tailer.tail_once(&config.log_paths, buffer) else {
        return 0;
    };
    if records.is_empty() {
        return 0;
    }
    let count = records.len();
    let created_at_ms = records[0].timestamp_ms;
    let envelope = build_log_envelope(&config.tenant_id, &config.host_id, records);
    let bytes = envelope.encode_to_vec();
    let _ = buffer.enqueue(created_at_ms, &bytes);
    count
}

pub type ShipFuture<'a> = Pin<Box<dyn Future<Output = Result<(), String>> + 'a>>;

pub trait BatchShipper {
    fn ship(&mut self, batch_id: String, envelope: Envelope) -> ShipFuture<'_>;
}

#[derive(Debug)]
pub enum TickError {
    Metrics(MetricsError),
    Buffer(BufferError),
}

impl From<MetricsError> for TickError {
    fn from(err: MetricsError) -> Self {
        Self::Metrics(err)
    }
}

impl From<BufferError> for TickError {
    fn from(err: BufferError) -> Self {
        Self::Buffer(err)
    }
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct TickReport {
    pub collected_samples: usize,
    pub shipped_batches: usize,
    pub buffered_batches: usize,
}

pub async fn run_once<M, S>(
    config: &AgentConfig,
    metrics: &mut M,
    buffer: &mut BoundedSqliteBuffer,
    shipper: &mut S,
) -> Result<TickReport, TickError>
where
    M: MetricsSource,
    S: BatchShipper,
{
    let samples = metrics.collect()?;
    let collected_samples = samples.len();

    if !samples.is_empty() {
        let created_at_ms = samples[0].timestamp_ms;
        let envelope = build_envelope(&config.tenant_id, &config.host_id, samples);
        let bytes = envelope.encode_to_vec();
        buffer.enqueue(created_at_ms, &bytes)?;
    }

    let pending = buffer.peek_batch(DEFAULT_FLUSH_BATCH_LIMIT)?;
    let mut acked_ids = Vec::new();

    for batch in pending {
        match Envelope::decode(batch.payload.as_slice()) {
            Ok(envelope) => {
                let batch_id = format!("{}-{}", config.host_id, batch.id);
                match shipper.ship(batch_id, envelope).await {
                    Ok(()) => acked_ids.push(batch.id),
                    Err(_) => break,
                }
            }
            Err(_) => {
                // Drop corrupted protobuf payload from queue so it cannot wedge the buffer.
                acked_ids.push(batch.id);
            }
        }
    }

    let shipped_batches = buffer.ack_batch(&acked_ids)?;
    let buffered_batches = buffer.len()?;

    Ok(TickReport {
        collected_samples,
        shipped_batches,
        buffered_batches,
    })
}

pub async fn run_loop<M, S>(
    config: &AgentConfig,
    metrics: &mut M,
    buffer: &mut BoundedSqliteBuffer,
    shipper: &mut S,
) -> Result<(), TickError>
where
    M: MetricsSource,
    S: BatchShipper,
{
    let mut interval = tokio::time::interval(Duration::from_secs(config.interval_secs));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

    loop {
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {
                break;
            }
            _ = interval.tick() => {
                let _ = run_once(config, metrics, buffer, shipper).await;
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_buffer::BufferConfig;
    use std::collections::HashMap;

    struct FakeMetrics {
        next_ts: i64,
    }

    impl MetricsSource for FakeMetrics {
        fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError> {
            self.next_ts += 1000;
            Ok(vec![CollectedSample {
                metric_name: "system.cpu.utilization".to_owned(),
                unit: "percent".to_owned(),
                value: (self.next_ts / 1000) as f64,
                timestamp_ms: self.next_ts,
                labels: HashMap::new(),
            }])
        }
    }

    struct MockShipper {
        fail: bool,
        shipped_timestamps_ms: Vec<i64>,
    }

    impl BatchShipper for MockShipper {
        fn ship(&mut self, _batch_id: String, envelope: Envelope) -> ShipFuture<'_> {
            Box::pin(async move {
                if self.fail {
                    return Err("simulated transport offline".to_owned());
                }
                if let Some(Payload::Metrics(batch)) = envelope.payload {
                    for sample in batch.samples {
                        if let Some(ts) = sample.timestamp {
                            self.shipped_timestamps_ms.push(ts.seconds * 1000);
                        }
                    }
                }
                Ok(())
            })
        }
    }

    #[tokio::test(flavor = "current_thread")]
    async fn tick_buffers_on_failure_and_drains_oldest_first_on_recovery() {
        let config = AgentConfig::from_env_and_args();
        let mut metrics = FakeMetrics { next_ts: 0 };
        let mut buffer = BoundedSqliteBuffer::open_in_memory(BufferConfig::default())
            .expect("open in-memory buffer");
        let mut shipper = MockShipper {
            fail: true,
            shipped_timestamps_ms: Vec::new(),
        };

        let r1 = run_once(&config, &mut metrics, &mut buffer, &mut shipper)
            .await
            .expect("tick 1");
        assert_eq!(r1.shipped_batches, 0);
        assert_eq!(r1.buffered_batches, 1);

        let r2 = run_once(&config, &mut metrics, &mut buffer, &mut shipper)
            .await
            .expect("tick 2");
        assert_eq!(r2.shipped_batches, 0);
        assert_eq!(r2.buffered_batches, 2);

        // Transport recovers; tick 3 collects one more and drains all 3 oldest-first.
        shipper.fail = false;
        let r3 = run_once(&config, &mut metrics, &mut buffer, &mut shipper)
            .await
            .expect("tick 3");
        assert_eq!(r3.shipped_batches, 3);
        assert_eq!(r3.buffered_batches, 0);
        assert_eq!(shipper.shipped_timestamps_ms, vec![1000, 2000, 3000]);
    }
}
