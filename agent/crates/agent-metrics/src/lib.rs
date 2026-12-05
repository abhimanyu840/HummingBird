#![deny(unsafe_code)]

use std::fmt;
use std::time::{SystemTime, UNIX_EPOCH};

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
    CollectionError(String),
}

impl fmt::Display for MetricsError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::ClockError(msg) => write!(f, "system clock error: {msg}"),
            Self::CollectionError(msg) => write!(f, "metrics collection error: {msg}"),
        }
    }
}

impl std::error::Error for MetricsError {}

pub trait MetricsSource: Send {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError>;
}

#[cfg(target_os = "windows")]
mod platform {
    #![allow(unsafe_code)]

    use std::mem::size_of;

    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows_sys::Win32::System::Threading::GetSystemTimes;

    use super::MetricsError;

    #[derive(Debug, Clone, Copy, Default)]
    struct CpuTimes {
        idle: u64,
        kernel: u64,
        user: u64,
    }

    pub struct PlatformSource {
        prev_cpu: Option<CpuTimes>,
    }

    impl PlatformSource {
        pub fn new() -> Self {
            let prev_cpu = read_cpu_times().ok();
            Self { prev_cpu }
        }

        pub fn sample_cpu_and_memory(&mut self) -> Result<(f64, f64), MetricsError> {
            let current = read_cpu_times()?;
            let cpu_pct = match self.prev_cpu {
                Some(prev) => {
                    let idle_delta = current.idle.saturating_sub(prev.idle);
                    let kernel_delta = current.kernel.saturating_sub(prev.kernel);
                    let user_delta = current.user.saturating_sub(prev.user);
                    let total_delta = kernel_delta.saturating_add(user_delta);
                    if total_delta > 0 {
                        let busy = total_delta.saturating_sub(idle_delta);
                        ((busy as f64 / total_delta as f64) * 100.0).clamp(0.0, 100.0)
                    } else {
                        0.0
                    }
                }
                None => 0.0,
            };
            self.prev_cpu = Some(current);

            let mem_pct = read_memory_utilization()?;
            Ok((cpu_pct, mem_pct))
        }
    }

    fn filetime_to_u64(ft: FILETIME) -> u64 {
        (u64::from(ft.dwHighDateTime) << 32) | u64::from(ft.dwLowDateTime)
    }

    fn read_cpu_times() -> Result<CpuTimes, MetricsError> {
        let mut idle = FILETIME::default();
        let mut kernel = FILETIME::default();
        let mut user = FILETIME::default();

        // SAFETY: All three pointers point to valid stack-allocated FILETIME structs.
        let ok = unsafe { GetSystemTimes(&mut idle, &mut kernel, &mut user) };
        if ok == 0 {
            return Err(MetricsError::CollectionError(
                "GetSystemTimes failed".to_owned(),
            ));
        }

        Ok(CpuTimes {
            idle: filetime_to_u64(idle),
            kernel: filetime_to_u64(kernel),
            user: filetime_to_u64(user),
        })
    }

    fn read_memory_utilization() -> Result<f64, MetricsError> {
        let mut status = MEMORYSTATUSEX {
            dwLength: size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };

        // SAFETY: `status` has `dwLength` initialized to `size_of::<MEMORYSTATUSEX>()` and is valid for writes.
        let ok = unsafe { GlobalMemoryStatusEx(&mut status) };
        if ok == 0 {
            return Err(MetricsError::CollectionError(
                "GlobalMemoryStatusEx failed".to_owned(),
            ));
        }

        if status.ullTotalPhys > 0 {
            let used = status.ullTotalPhys.saturating_sub(status.ullAvailPhys);
            Ok(((used as f64 / status.ullTotalPhys as f64) * 100.0).clamp(0.0, 100.0))
        } else {
            Ok(0.0)
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::MetricsError;

    #[derive(Debug, Clone, Copy, Default)]
    struct ProcCpuTimes {
        idle: u64,
        total: u64,
    }

    pub struct PlatformSource {
        prev_cpu: Option<ProcCpuTimes>,
    }

    impl PlatformSource {
        pub fn new() -> Self {
            let prev_cpu = read_proc_stat().ok();
            Self { prev_cpu }
        }

        pub fn sample_cpu_and_memory(&mut self) -> Result<(f64, f64), MetricsError> {
            let current = read_proc_stat()?;
            let cpu_pct = match self.prev_cpu {
                Some(prev) => {
                    let total_delta = current.total.saturating_sub(prev.total);
                    let idle_delta = current.idle.saturating_sub(prev.idle);
                    if total_delta > 0 {
                        let busy = total_delta.saturating_sub(idle_delta);
                        ((busy as f64 / total_delta as f64) * 100.0).clamp(0.0, 100.0)
                    } else {
                        0.0
                    }
                }
                None => 0.0,
            };
            self.prev_cpu = Some(current);

            let mem_pct = read_proc_meminfo()?;
            Ok((cpu_pct, mem_pct))
        }
    }

    fn read_proc_stat() -> Result<ProcCpuTimes, MetricsError> {
        let content = std::fs::read_to_string("/proc/stat")
            .map_err(|err| MetricsError::CollectionError(err.to_string()))?;
        let line = content
            .lines()
            .next()
            .ok_or_else(|| MetricsError::CollectionError("empty /proc/stat".to_owned()))?;
        let mut parts = line.split_whitespace();
        let _label = parts.next();
        let values: Vec<u64> = parts.filter_map(|p| p.parse::<u64>().ok()).collect();
        if values.len() < 4 {
            return Err(MetricsError::CollectionError(
                "unexpected /proc/stat format".to_owned(),
            ));
        }
        let idle = values[3].saturating_add(values.get(4).copied().unwrap_or(0));
        let total: u64 = values.iter().sum();
        Ok(ProcCpuTimes { idle, total })
    }

    fn read_proc_meminfo() -> Result<f64, MetricsError> {
        let content = std::fs::read_to_string("/proc/meminfo")
            .map_err(|err| MetricsError::CollectionError(err.to_string()))?;
        let mut total_kb: Option<u64> = None;
        let mut avail_kb: Option<u64> = None;
        for line in content.lines() {
            if let Some(rest) = line.strip_prefix("MemTotal:") {
                total_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|v| v.parse::<u64>().ok());
            } else if let Some(rest) = line.strip_prefix("MemAvailable:") {
                avail_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|v| v.parse::<u64>().ok());
            }
        }
        match (total_kb, avail_kb) {
            (Some(total), Some(avail)) if total > 0 => {
                let used = total.saturating_sub(avail);
                Ok(((used as f64 / total as f64) * 100.0).clamp(0.0, 100.0))
            }
            _ => Err(MetricsError::CollectionError(
                "missing MemTotal/MemAvailable in /proc/meminfo".to_owned(),
            )),
        }
    }
}

pub struct NativeMetricsSource {
    inner: platform::PlatformSource,
}

pub type SysinfoSource = NativeMetricsSource;

impl Default for NativeMetricsSource {
    fn default() -> Self {
        Self::new()
    }
}

impl NativeMetricsSource {
    pub fn new() -> Self {
        Self {
            inner: platform::PlatformSource::new(),
        }
    }
}

impl MetricsSource for NativeMetricsSource {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError> {
        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|err| MetricsError::ClockError(err.to_string()))?
            .as_millis() as i64;

        let (cpu_pct, mem_pct) = self.inner.sample_cpu_and_memory()?;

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
        let mut source = NativeMetricsSource::new();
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
