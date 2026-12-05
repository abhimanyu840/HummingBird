#![forbid(unsafe_code)]

use std::fmt;
use std::time::{SystemTime, UNIX_EPOCH};

use sysinfo::{CpuRefreshKind, MemoryRefreshKind, RefreshKind, System};

#[derive(Debug, Clone, PartialEq)]
pub struct CollectedSample {
    pub metric_name: String,
    pub unit: String,
    pub value: f64,
    pub timestamp_ms: i64,
}

#[derive(Debug)]
pub enum MetricsError {
    ClockError(String),
}

impl fmt::Display for MetricsError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::ClockError(msg) => write!(f, "system clock error: {msg}"),
        }
    }
}

impl std::error::Error for MetricsError {}

pub trait MetricsSource: Send {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError>;
}

pub struct SysinfoSource {
    system: System,
}

impl Default for SysinfoSource {
    fn default() -> Self {
        Self::new()
    }
}

impl SysinfoSource {
    pub fn new() -> Self {
        let specifics = RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::nothing().with_cpu_usage())
            .with_memory(MemoryRefreshKind::nothing().with_ram());
        let mut system = System::new_with_specifics(specifics);
        system.refresh_cpu_usage();
        system.refresh_memory();
        Self { system }
    }
}

impl MetricsSource for SysinfoSource {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError> {
        self.system.refresh_cpu_usage();
        self.system.refresh_memory();

        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|err| MetricsError::ClockError(err.to_string()))?
            .as_millis() as i64;

        let raw_cpu = f64::from(self.system.global_cpu_usage());
        let cpu_pct = if raw_cpu.is_finite() {
            raw_cpu.clamp(0.0, 100.0)
        } else {
            0.0
        };

        let total_mem = self.system.total_memory();
        let used_mem = self.system.used_memory();
        let mem_pct = if total_mem > 0 {
            ((used_mem as f64 / total_mem as f64) * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        };

        Ok(vec![
            CollectedSample {
                metric_name: "system.cpu.utilization".to_owned(),
                unit: "percent".to_owned(),
                value: cpu_pct,
                timestamp_ms,
            },
            CollectedSample {
                metric_name: "system.memory.utilization".to_owned(),
                unit: "percent".to_owned(),
                value: mem_pct,
                timestamp_ms,
            },
        ])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emits_cpu_and_memory_utilization_in_range() {
        let mut source = SysinfoSource::new();
        let samples = source.collect().expect("collect metrics");
        assert_eq!(samples.len(), 2);

        let cpu = samples
            .iter()
            .find(|s| s.metric_name == "system.cpu.utilization")
            .expect("cpu metric present");
        assert_eq!(cpu.unit, "percent");
        assert!(cpu.value.is_finite());
        assert!((0.0..=100.0).contains(&cpu.value));
        assert!(cpu.timestamp_ms > 0);

        let mem = samples
            .iter()
            .find(|s| s.metric_name == "system.memory.utilization")
            .expect("memory metric present");
        assert_eq!(mem.unit, "percent");
        assert!(mem.value.is_finite());
        assert!((0.0..=100.0).contains(&mem.value));
        assert!(mem.timestamp_ms > 0);
    }
}
