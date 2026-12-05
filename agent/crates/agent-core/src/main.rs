#![forbid(unsafe_code)]

use std::time::Duration;

use agent_buffer::{BoundedSqliteBuffer, BufferConfig};
use agent_core::{
    run_log_tail_once, run_once, updater, AgentConfig, BatchShipper, ShipFuture, TickError,
};
use agent_logs::{LogTailer, LogTailerConfig};
use agent_metrics::SysinfoSource;
use agent_transport::proto::Envelope;
use agent_transport::{ConfigClient, MtlsConfig, MtlsIngestClient};

struct LazyMtlsShipper {
    tls_config: MtlsConfig,
    ingest_client: Option<MtlsIngestClient>,
    config_client: Option<ConfigClient>,
    current_etag: String,
}

impl LazyMtlsShipper {
    fn new(config: &AgentConfig) -> Self {
        Self {
            tls_config: MtlsConfig::new(
                config.gateway_addr.clone(),
                config.domain_name.clone(),
                config.ca_cert_path.clone(),
                config.client_cert_path.clone(),
                config.client_key_path.clone(),
            ),
            ingest_client: None,
            config_client: None,
            current_etag: String::new(),
        }
    }

    async fn poll_remote_config(&mut self, tenant_id: &str, host_id: &str) {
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

impl BatchShipper for LazyMtlsShipper {
    fn ship(&mut self, batch_id: String, envelope: Envelope) -> ShipFuture<'_> {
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

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let config = AgentConfig::from_env_and_args();
    if config.health_check {
        return Ok(());
    }

    if let Ok(exe_path) = std::env::current_exe() {
        let _ = updater::cleanup_old_binary(&exe_path);
    }

    let mut metrics = SysinfoSource::new();
    let mut buffer = BoundedSqliteBuffer::open(&config.buffer_path, BufferConfig::default())?;
    let mut shipper = LazyMtlsShipper::new(&config);
    let tailer = if !config.allowed_log_roots.is_empty() {
        LogTailer::new(LogTailerConfig {
            allowed_log_roots: config.allowed_log_roots.clone(),
            ..Default::default()
        })
        .ok()
    } else {
        None
    };

    run_agent_loop(
        &config,
        &mut metrics,
        tailer.as_ref(),
        &mut buffer,
        &mut shipper,
    )
    .await
    .map_err(|err| format!("agent loop failed: {err:?}"))?;

    Ok(())
}

async fn run_agent_loop(
    config: &AgentConfig,
    metrics: &mut SysinfoSource,
    tailer: Option<&LogTailer>,
    buffer: &mut BoundedSqliteBuffer,
    shipper: &mut LazyMtlsShipper,
) -> Result<(), TickError> {
    let mut interval = tokio::time::interval(Duration::from_secs(config.interval_secs));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut tick_count: u64 = 0;

    loop {
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {
                break;
            }
            _ = interval.tick() => {
                if let Some(t) = tailer {
                    let _ = run_log_tail_once(config, t, buffer);
                }
                let _ = run_once(config, metrics, buffer, shipper).await;
                tick_count = tick_count.wrapping_add(1);
                if tick_count % 6 == 1 && config.interval_secs < 60 {
                    shipper.poll_remote_config(&config.tenant_id, &config.host_id).await;
                }
            }
        }
    }

    Ok(())
}
