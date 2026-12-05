#![forbid(unsafe_code)]

use std::fmt;
use std::path::PathBuf;
use std::time::Duration;

use tonic::transport::{Certificate, Channel, ClientTlsConfig, Endpoint, Identity};

pub mod proto {
    tonic::include_proto!("hummingbird.ingest.v1");
}

use proto::ingest_service_client::IngestServiceClient;
use proto::{Envelope, IngestBatchRequest, IngestBatchResponse};

#[derive(Debug, Clone)]
pub struct MtlsConfig {
    pub endpoint: String,
    pub domain_name: String,
    pub ca_pem_path: PathBuf,
    pub cert_pem_path: PathBuf,
    pub key_pem_path: PathBuf,
    pub connect_timeout: Duration,
    pub request_timeout: Duration,
}

impl MtlsConfig {
    pub fn new(
        endpoint: impl Into<String>,
        domain_name: impl Into<String>,
        ca_pem_path: impl Into<PathBuf>,
        cert_pem_path: impl Into<PathBuf>,
        key_pem_path: impl Into<PathBuf>,
    ) -> Self {
        Self {
            endpoint: endpoint.into(),
            domain_name: domain_name.into(),
            ca_pem_path: ca_pem_path.into(),
            cert_pem_path: cert_pem_path.into(),
            key_pem_path: key_pem_path.into(),
            connect_timeout: Duration::from_secs(5),
            request_timeout: Duration::from_secs(5),
        }
    }
}

#[derive(Debug)]
pub enum TransportError {
    Io(std::io::Error),
    TonicTransport(tonic::transport::Error),
    TonicStatus(tonic::Status),
}

impl fmt::Display for TransportError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(err) => write!(f, "transport I/O error: {err}"),
            Self::TonicTransport(err) => write!(f, "gRPC transport error: {err}"),
            Self::TonicStatus(status) => write!(f, "gRPC status error: {status}"),
        }
    }
}

impl std::error::Error for TransportError {}

impl From<std::io::Error> for TransportError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

impl From<tonic::transport::Error> for TransportError {
    fn from(err: tonic::transport::Error) -> Self {
        Self::TonicTransport(err)
    }
}

impl From<tonic::Status> for TransportError {
    fn from(err: tonic::Status) -> Self {
        Self::TonicStatus(err)
    }
}

pub struct MtlsIngestClient {
    client: IngestServiceClient<Channel>,
}

impl MtlsIngestClient {
    pub async fn connect(cfg: &MtlsConfig) -> Result<Self, TransportError> {
        let ca_pem = std::fs::read(&cfg.ca_pem_path)?;
        let cert_pem = std::fs::read(&cfg.cert_pem_path)?;
        let key_pem = std::fs::read(&cfg.key_pem_path)?;

        let tls = ClientTlsConfig::new()
            .ca_certificate(Certificate::from_pem(ca_pem))
            .identity(Identity::from_pem(cert_pem, key_pem))
            .domain_name(&cfg.domain_name);

        let channel = Endpoint::from_shared(cfg.endpoint.clone())?
            .tls_config(tls)?
            .connect_timeout(cfg.connect_timeout)
            .timeout(cfg.request_timeout)
            .connect()
            .await?;

        Ok(Self {
            client: IngestServiceClient::new(channel),
        })
    }

    pub async fn ingest_batch(
        &mut self,
        envelope: Envelope,
        batch_id: String,
    ) -> Result<IngestBatchResponse, TransportError> {
        let request = IngestBatchRequest {
            envelope: Some(envelope),
            batch_id,
        };
        let response = self.client.ingest_batch(request).await?;
        Ok(response.into_inner())
    }
}
