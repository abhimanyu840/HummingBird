#![forbid(unsafe_code)]

use agent_buffer::{BoundedSqliteBuffer, BufferConfig};
use agent_core::{run_loop, AgentConfig, BatchShipper, ShipFuture};
use agent_metrics::SysinfoSource;
use agent_transport::proto::Envelope;
use agent_transport::{MtlsConfig, MtlsIngestClient};

struct LazyMtlsShipper {
    tls_config: MtlsConfig,
    client: Option<MtlsIngestClient>,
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
            client: None,
        }
    }
}

impl BatchShipper for LazyMtlsShipper {
    fn ship(&mut self, batch_id: String, envelope: Envelope) -> ShipFuture<'_> {
        Box::pin(async move {
            if self.client.is_none() {
                let connected = MtlsIngestClient::connect(&self.tls_config)
                    .await
                    .map_err(|err| err.to_string())?;
                self.client = Some(connected);
            }

            if let Some(client) = self.client.as_mut() {
                if let Err(err) = client.ingest_batch(envelope, batch_id).await {
                    self.client = None;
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
    let mut metrics = SysinfoSource::new();
    let mut buffer = BoundedSqliteBuffer::open(&config.buffer_path, BufferConfig::default())?;
    let mut shipper = LazyMtlsShipper::new(&config);

    run_loop(&config, &mut metrics, &mut buffer, &mut shipper)
        .await
        .map_err(|err| format!("agent loop failed: {err:?}"))?;

    Ok(())
}
