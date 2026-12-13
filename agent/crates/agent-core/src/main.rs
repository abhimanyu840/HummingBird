#![forbid(unsafe_code)]

use std::time::{Duration, Instant};

use agent_buffer::{BoundedSqliteBuffer, BufferConfig};
use agent_core::{run_log_tail_once_for, run_once_multi, updater, AgentConfig, TickError};
use agent_logs::{LogTailer, LogTailerConfig};
#[cfg(feature = "local-json")]
use agent_metrics::local_json::{CombinedMetricsSource, LocalJsonSource};
use agent_metrics::{self_rss_bytes, MetricsSource, SysinfoSource};
use agent_transport::OutputSink;
#[cfg(feature = "clickhouse-http")]
use agent_transport::{ClickHouseHttpConfig, ClickHouseHttpSink};
#[cfg(feature = "native-grpc")]
use agent_transport::{ConfigClient, MtlsConfig, NativeGrpcSink};
#[cfg(feature = "file")]
use agent_transport::{FileSink, FileSinkConfig};
#[cfg(feature = "http")]
use agent_transport::{HttpSink, HttpSinkConfig};
#[cfg(feature = "kafka")]
use agent_transport::{KafkaSink, KafkaSinkConfig};
#[cfg(feature = "otlp")]
use agent_transport::{OtlpSink, OtlpSinkConfig};
#[cfg(feature = "postgres")]
use agent_transport::{PostgresSink, PostgresSinkConfig};
#[cfg(feature = "prom-remote-write")]
use agent_transport::{PromRemoteWriteConfig, PromRemoteWriteSink};
#[cfg(feature = "syslog")]
use agent_transport::{SyslogSink, SyslogSinkConfig};

#[cfg(not(feature = "native-grpc"))]
use agent_transport::{ConfigClient, MtlsConfig};

struct RemoteConfigPoller {
    tls_config: MtlsConfig,
    config_client: Option<ConfigClient>,
    current_etag: String,
}

impl RemoteConfigPoller {
    fn new(config: &AgentConfig) -> Self {
        Self {
            tls_config: MtlsConfig::new(
                config.gateway_addr.clone(),
                config.domain_name.clone(),
                config.ca_cert_path.clone(),
                config.client_cert_path.clone(),
                config.client_key_path.clone(),
            ),
            config_client: None,
            current_etag: String::new(),
        }
    }

    async fn poll(&mut self, tenant_id: &str, host_id: &str) {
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

fn build_sinks(config: &AgentConfig) -> Vec<Box<dyn OutputSink>> {
    let mut sinks: Vec<Box<dyn OutputSink>> = Vec::new();
    for output in &config.outputs.enabled {
        match output.as_str() {
            #[cfg(feature = "native-grpc")]
            "native-grpc" => {
                let tls = MtlsConfig::new(
                    config.gateway_addr.clone(),
                    config.domain_name.clone(),
                    config.ca_cert_path.clone(),
                    config.client_cert_path.clone(),
                    config.client_key_path.clone(),
                );
                sinks.push(Box::new(NativeGrpcSink::new(tls)));
            }
            #[cfg(feature = "file")]
            "file" => {
                if let Ok(sink) = FileSink::new(FileSinkConfig {
                    dest_id: "file".to_owned(),
                    path: config.outputs.file_path.clone(),
                    max_file_bytes: config.outputs.file_max_bytes,
                    max_rotated_files: config.outputs.file_max_rotated,
                }) {
                    sinks.push(Box::new(sink));
                }
            }
            #[cfg(feature = "syslog")]
            "syslog" => {
                if let Ok(sink) = SyslogSink::new(SyslogSinkConfig {
                    addr: config.outputs.syslog_addr.clone(),
                    tcp: config.outputs.syslog_tcp,
                    ..Default::default()
                }) {
                    sinks.push(Box::new(sink));
                }
            }
            #[cfg(feature = "http")]
            "http" if !config.outputs.http_url.is_empty() => {
                if let Ok(sink) = HttpSink::new(HttpSinkConfig {
                    dest_id: "http".to_owned(),
                    url: config.outputs.http_url.clone(),
                    bearer_token: config.outputs.http_bearer_token.clone(),
                    ca_cert_path: config.outputs.http_ca_cert_path.clone(),
                }) {
                    sinks.push(Box::new(sink));
                }
            }
            #[cfg(feature = "otlp")]
            "otlp" => {
                if !config.outputs.otlp_endpoint.is_empty() {
                    if let Ok(sink) = OtlpSink::new(OtlpSinkConfig {
                        dest_id: "otlp".to_owned(),
                        endpoint: config.outputs.otlp_endpoint.clone(),
                        bearer_token: config.outputs.otlp_bearer_token.clone(),
                        ca_cert_path: config.outputs.http_ca_cert_path.clone(),
                    }) {
                        sinks.push(Box::new(sink));
                    }
                }
            }
            #[cfg(feature = "prom-remote-write")]
            "prom-remote-write" => {
                if !config.outputs.prom_remote_write_url.is_empty() {
                    if let Ok(sink) = PromRemoteWriteSink::new(PromRemoteWriteConfig {
                        dest_id: "prom-remote-write".to_owned(),
                        url: config.outputs.prom_remote_write_url.clone(),
                        bearer_token: config.outputs.prom_bearer_token.clone(),
                        ca_cert_path: config.outputs.http_ca_cert_path.clone(),
                    }) {
                        sinks.push(Box::new(sink));
                    }
                }
            }
            #[cfg(feature = "kafka")]
            "kafka" => {
                if !config.outputs.kafka_brokers.is_empty() {
                    if let Ok(sink) = KafkaSink::new(KafkaSinkConfig {
                        dest_id: "kafka".to_owned(),
                        brokers: config.outputs.kafka_brokers.clone(),
                        topic: config.outputs.kafka_topic.clone(),
                        partition: 0,
                    }) {
                        sinks.push(Box::new(sink));
                    }
                }
            }
            #[cfg(feature = "clickhouse-http")]
            "clickhouse-http" => {
                if !config.outputs.clickhouse_url.is_empty() {
                    if let Ok(sink) = ClickHouseHttpSink::new(ClickHouseHttpConfig {
                        dest_id: "clickhouse-http".to_owned(),
                        url: config.outputs.clickhouse_url.clone(),
                        database: config.outputs.clickhouse_database.clone(),
                        user: config.outputs.clickhouse_user.clone(),
                        password: config.outputs.clickhouse_password.clone(),
                        ca_cert_path: config.outputs.http_ca_cert_path.clone(),
                    }) {
                        sinks.push(Box::new(sink));
                    }
                }
            }
            #[cfg(feature = "postgres")]
            "postgres" => {
                if !config.outputs.postgres_dsn.is_empty() {
                    if let Ok(sink) = PostgresSink::new(PostgresSinkConfig {
                        dest_id: "postgres".to_owned(),
                        dsn: config.outputs.postgres_dsn.clone(),
                        metrics_table: config.outputs.postgres_metrics_table.clone(),
                        logs_table: config.outputs.postgres_logs_table.clone(),
                        auto_create_tables: true,
                    }) {
                        sinks.push(Box::new(sink));
                    }
                }
            }
            _ => {}
        }
    }

    #[cfg(feature = "native-grpc")]
    if sinks.is_empty() {
        let tls = MtlsConfig::new(
            config.gateway_addr.clone(),
            config.domain_name.clone(),
            config.ca_cert_path.clone(),
            config.client_cert_path.clone(),
            config.client_key_path.clone(),
        );
        sinks.push(Box::new(NativeGrpcSink::new(tls)));
    }

    sinks
}

fn validate_dev_lab_sinks(config: &AgentConfig) -> Result<(), String> {
    let uses_direct_db = config
        .outputs
        .enabled
        .iter()
        .any(|m| m == "clickhouse-http" || m == "postgres");
    if !uses_direct_db {
        return Ok(());
    }
    if cfg!(not(debug_assertions)) {
        return Err(
            "SEC-11: direct DB sinks (clickhouse-http/postgres) are forbidden in release builds"
                .to_owned(),
        );
    }
    if !config.unsafe_dev_lab_db_sink {
        return Err(
            "SEC-11: direct DB sinks require --unsafe-dev-lab-db-sink (or HUMMINGBIRD_UNSAFE_DEV_LAB_DB_SINK=1) in dev-lab builds"
                .to_owned(),
        );
    }
    Ok(())
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let config = AgentConfig::from_env_and_args();
    if config.health_check {
        return Ok(());
    }
    validate_dev_lab_sinks(&config)?;

    if let Ok(exe_path) = std::env::current_exe() {
        let _ = updater::cleanup_old_binary(&exe_path);
    }

    #[cfg(not(feature = "local-json"))]
    let mut metrics =
        SysinfoSource::new().with_process_interval_ticks(config.process_interval_ticks);
    #[cfg(feature = "local-json")]
    let mut metrics = {
        let sysinfo =
            SysinfoSource::new().with_process_interval_ticks(config.process_interval_ticks);
        let urls: Vec<String> = std::env::var("HUMMINGBIRD_LOCAL_JSON_URLS")
            .unwrap_or_default()
            .split(',')
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .collect();
        let local_src = LocalJsonSource::from_urls(&urls)
            .map_err(|e| format!("invalid HUMMINGBIRD_LOCAL_JSON_URLS: {e}"))?;
        CombinedMetricsSource::new(sysinfo, local_src)
    };
    let mut buffer = BoundedSqliteBuffer::open(&config.buffer_path, BufferConfig::default())?;
    let mut sinks = build_sinks(&config);
    let mut poller = RemoteConfigPoller::new(&config);
    let tailer = if !config.allowed_log_roots.is_empty() {
        LogTailer::new(LogTailerConfig {
            allowed_log_roots: config.allowed_log_roots.clone(),
            ..Default::default()
        })
        .ok()
    } else {
        None
    };

    println!(
        "hummingbird agent-core starting: host_id={} tenant_id={} gateway={} interval={}s buffer={} outputs={}",
        config.host_id,
        config.tenant_id,
        config.gateway_addr,
        config.interval_secs,
        config.buffer_path.display(),
        config.outputs.enabled.join(",")
    );

    run_agent_loop(
        &config,
        &mut metrics,
        tailer.as_ref(),
        &mut buffer,
        &mut sinks,
        &mut poller,
    )
    .await
    .map_err(|err| format!("agent loop failed: {err:?}"))?;

    Ok(())
}

async fn run_agent_loop<M: MetricsSource>(
    config: &AgentConfig,
    metrics: &mut M,
    tailer: Option<&LogTailer>,
    buffer: &mut BoundedSqliteBuffer,
    sinks: &mut [Box<dyn OutputSink>],
    poller: &mut RemoteConfigPoller,
) -> Result<(), TickError> {
    let mut interval = tokio::time::interval(Duration::from_secs(config.interval_secs));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut tick_count: u64 = 0;

    let dest_ids: Vec<String> = sinks.iter().map(|s| s.dest_id().to_owned()).collect();
    let dest_refs: Vec<&str> = dest_ids.iter().map(String::as_str).collect();

    loop {
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {
                println!("hummingbird agent-core shutting down");
                break;
            }
            _ = interval.tick() => {
                let tick_start = Instant::now();
                let mem_over_cap = config.max_memory_mb > 0
                    && self_rss_bytes().is_some_and(|rss| rss > config.max_memory_mb * 1024 * 1024);

                if !mem_over_cap {
                    if let Some(t) = tailer {
                        let _ = run_log_tail_once_for(config, t, buffer, &dest_refs);
                    }
                }
                if let Err(err) = run_once_multi(config, metrics, buffer, sinks).await {
                    println!("hummingbird agent-core tick error: {err:?}");
                }
                tick_count = tick_count.wrapping_add(1);
                if !mem_over_cap && tick_count % 6 == 1 && config.interval_secs < 60 {
                    poller.poll(&config.tenant_id, &config.host_id).await;
                }

                if config.max_cpu_pct > 0.0 {
                    let elapsed = tick_start.elapsed();
                    let budget = Duration::from_secs_f64(
                        (config.interval_secs as f64) * (config.max_cpu_pct / 100.0),
                    );
                    if elapsed > budget {
                        let backoff = (elapsed - budget).min(Duration::from_secs(5));
                        tokio::time::sleep(backoff).await;
                    }
                }
            }
        }
    }

    Ok(())
}
