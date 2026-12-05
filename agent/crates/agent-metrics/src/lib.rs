#![deny(unsafe_code)]

use std::collections::HashMap;
use std::fmt;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, PartialEq)]
pub struct CollectedSample {
    pub metric_name: String,
    pub unit: String,
    pub value: f64,
    pub timestamp_ms: i64,
    pub labels: HashMap<String, String>,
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

    use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, HANDLE, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::ProcessStatus::{
        GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS,
    };
    use windows_sys::Win32::System::Services::{
        CloseServiceHandle, EnumServicesStatusExW, OpenSCManagerW, ENUM_SERVICE_STATUS_PROCESSW,
        SC_ENUM_PROCESS_INFO, SC_MANAGER_ENUMERATE_SERVICE, SERVICE_RUNNING, SERVICE_STATE_ALL,
        SERVICE_WIN32,
    };
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows_sys::Win32::System::Threading::{
        GetSystemTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
    };

    use super::MetricsError;

    #[derive(Debug, Clone)]
    pub struct ProcessSample {
        pub pid: u32,
        pub name: String,
        pub rss_bytes: u64,
    }

    #[derive(Debug, Clone)]
    pub struct ServiceSample {
        pub name: String,
        pub running: bool,
    }

    struct HandleGuard(HANDLE);
    impl Drop for HandleGuard {
        fn drop(&mut self) {
            if self.0 != INVALID_HANDLE_VALUE && !self.0.is_null() {
                // SAFETY: Handle was opened by Win32 API and is valid until dropped.
                unsafe { CloseHandle(self.0) };
            }
        }
    }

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

        pub fn sample_processes_and_services(
            &self,
            top_n: usize,
            watched_services: &[String],
        ) -> Result<(usize, Vec<ProcessSample>, Vec<ServiceSample>), MetricsError> {
            let (total_count, mut procs) = enumerate_processes()?;
            procs.sort_by(|a, b| b.rss_bytes.cmp(&a.rss_bytes));
            procs.truncate(top_n);
            let services = enumerate_services(watched_services, top_n);
            Ok((total_count, procs, services))
        }
    }

    fn utf16_z_to_string(slice: &[u16]) -> String {
        let len = slice.iter().position(|&c| c == 0).unwrap_or(slice.len());
        String::from_utf16_lossy(&slice[..len])
    }

    fn enumerate_processes() -> Result<(usize, Vec<ProcessSample>), MetricsError> {
        // SAFETY: Creating a process snapshot with TH32CS_SNAPPROCESS requires no pointers.
        let snap = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
        if snap == INVALID_HANDLE_VALUE {
            return Err(MetricsError::CollectionError(
                "CreateToolhelp32Snapshot failed".to_owned(),
            ));
        }
        let _guard = HandleGuard(snap);

        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        // SAFETY: `entry` has `dwSize` set and is valid for writes.
        if unsafe { Process32FirstW(snap, &mut entry) } == 0 {
            return Ok((0, Vec::new()));
        }

        let mut total = 0usize;
        let mut list = Vec::new();
        loop {
            total += 1;
            let pid = entry.th32ProcessID;
            let name = utf16_z_to_string(&entry.szExeFile);
            let rss_bytes = query_process_rss(pid).unwrap_or(0);
            list.push(ProcessSample {
                pid,
                name,
                rss_bytes,
            });
            // SAFETY: `entry` is initialized and valid for writes.
            if unsafe { Process32NextW(snap, &mut entry) } == 0 {
                break;
            }
        }
        Ok((total, list))
    }

    fn query_process_rss(pid: u32) -> Option<u64> {
        if pid == 0 {
            return None;
        }
        // SAFETY: Opening a process with limited query info for memory stats.
        let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if handle.is_null() {
            return None;
        }
        let _guard = HandleGuard(handle);
        let mut pmc = PROCESS_MEMORY_COUNTERS {
            cb: size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
            ..Default::default()
        };
        // SAFETY: `pmc` has `cb` set and `handle` is a valid process handle.
        let ok = unsafe {
            GetProcessMemoryInfo(
                handle,
                &mut pmc,
                size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
            )
        };
        if ok != 0 {
            Some(pmc.WorkingSetSize as u64)
        } else {
            None
        }
    }

    fn enumerate_services(watched_services: &[String], limit: usize) -> Vec<ServiceSample> {
        // SAFETY: Opening local SCM for read-only service enumeration.
        let scm = unsafe {
            OpenSCManagerW(
                std::ptr::null(),
                std::ptr::null(),
                SC_MANAGER_ENUMERATE_SERVICE,
            )
        };
        if scm.is_null() {
            return Vec::new();
        }

        let mut bytes_needed = 0u32;
        let mut services_returned = 0u32;
        let mut resume_handle = 0u32;

        // SAFETY: First call with null buffer to query required buffer size.
        unsafe {
            EnumServicesStatusExW(
                scm,
                SC_ENUM_PROCESS_INFO,
                SERVICE_WIN32,
                SERVICE_STATE_ALL,
                std::ptr::null_mut(),
                0,
                &mut bytes_needed,
                &mut services_returned,
                &mut resume_handle,
                std::ptr::null(),
            );
        }

        if bytes_needed == 0 {
            // SAFETY: Valid SCM handle.
            unsafe { CloseServiceHandle(scm) };
            return Vec::new();
        }

        let mut buf = vec![0u8; bytes_needed as usize];
        resume_handle = 0;
        // SAFETY: `buf` is sized to `bytes_needed` bytes.
        let ok = unsafe {
            EnumServicesStatusExW(
                scm,
                SC_ENUM_PROCESS_INFO,
                SERVICE_WIN32,
                SERVICE_STATE_ALL,
                buf.as_mut_ptr(),
                bytes_needed,
                &mut bytes_needed,
                &mut services_returned,
                &mut resume_handle,
                std::ptr::null(),
            )
        };

        let mut results = Vec::new();
        if ok != 0 {
            let elem_size = size_of::<ENUM_SERVICE_STATUS_PROCESSW>();
            let count = (services_returned as usize).min(buf.len() / elem_size);
            // SAFETY: `buf` contains `count` valid `ENUM_SERVICE_STATUS_PROCESSW` structs written by Windows.
            let entries = unsafe {
                std::slice::from_raw_parts(
                    buf.as_ptr() as *const ENUM_SERVICE_STATUS_PROCESSW,
                    count,
                )
            };
            for entry in entries {
                if entry.lpServiceName.is_null() {
                    continue;
                }
                let name = unsafe { wide_ptr_to_string(entry.lpServiceName) };
                if !watched_services.is_empty()
                    && !watched_services
                        .iter()
                        .any(|w| w.eq_ignore_ascii_case(&name))
                {
                    continue;
                }
                results.push(ServiceSample {
                    name,
                    running: entry.ServiceStatusProcess.dwCurrentState == SERVICE_RUNNING,
                });
                if watched_services.is_empty() && results.len() >= limit {
                    break;
                }
            }
        }

        // SAFETY: Valid SCM handle.
        unsafe { CloseServiceHandle(scm) };
        results
    }

    unsafe fn wide_ptr_to_string(ptr: *const u16) -> String {
        let mut len = 0usize;
        while *ptr.add(len) != 0 {
            len += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len))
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

        pub fn sample_processes_and_services(
            &self,
            top_n: usize,
            watched_services: &[String],
        ) -> Result<(usize, Vec<ProcessSample>, Vec<ServiceSample>), MetricsError> {
            let (total_count, mut procs) = enumerate_proc_processes()?;
            procs.sort_by(|a, b| b.rss_bytes.cmp(&a.rss_bytes));
            procs.truncate(top_n);
            let services = watched_services
                .iter()
                .map(|svc| {
                    let running = procs.iter().any(|p| p.name.eq_ignore_ascii_case(svc));
                    ServiceSample {
                        name: svc.clone(),
                        running,
                    }
                })
                .collect();
            Ok((total_count, procs, services))
        }
    }

    #[derive(Debug, Clone)]
    pub struct ProcessSample {
        pub pid: u32,
        pub name: String,
        pub rss_bytes: u64,
    }

    #[derive(Debug, Clone)]
    pub struct ServiceSample {
        pub name: String,
        pub running: bool,
    }

    fn enumerate_proc_processes() -> Result<(usize, Vec<ProcessSample>), MetricsError> {
        let mut total = 0usize;
        let mut list = Vec::new();
        let entries = std::fs::read_dir("/proc")
            .map_err(|err| MetricsError::CollectionError(err.to_string()))?;
        for entry in entries.flatten() {
            let file_name = entry.file_name();
            let Some(name_str) = file_name.to_str() else {
                continue;
            };
            let Ok(pid) = name_str.parse::<u32>() else {
                continue;
            };
            total += 1;
            let comm = std::fs::read_to_string(entry.path().join("comm"))
                .unwrap_or_else(|_| name_str.to_owned())
                .trim()
                .to_owned();
            let rss_bytes = std::fs::read_to_string(entry.path().join("statm"))
                .ok()
                .and_then(|s| s.split_whitespace().nth(1)?.parse::<u64>().ok())
                .map(|pages| pages.saturating_mul(4096))
                .unwrap_or(0);
            list.push(ProcessSample {
                pid,
                name: comm,
                rss_bytes,
            });
        }
        Ok((total, list))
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
    top_n_processes: usize,
    watched_services: Vec<String>,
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
            top_n_processes: 5,
            watched_services: Vec::new(),
        }
    }

    pub fn with_process_and_service_config(
        top_n_processes: usize,
        watched_services: Vec<String>,
    ) -> Self {
        Self {
            inner: platform::PlatformSource::new(),
            top_n_processes,
            watched_services,
        }
    }

    pub fn collect_process_and_service_metrics(
        &mut self,
        timestamp_ms: i64,
    ) -> Result<Vec<CollectedSample>, MetricsError> {
        let (total_count, procs, services) = self
            .inner
            .sample_processes_and_services(self.top_n_processes, &self.watched_services)?;

        let mut samples = Vec::with_capacity(1 + procs.len() + services.len());
        samples.push(CollectedSample {
            metric_name: "host.processes.count".to_owned(),
            unit: "count".to_owned(),
            value: total_count as f64,
            timestamp_ms,
            labels: HashMap::new(),
        });

        for proc in procs {
            let mut labels = HashMap::new();
            labels.insert("pid".to_owned(), proc.pid.to_string());
            labels.insert("process".to_owned(), proc.name);
            samples.push(CollectedSample {
                metric_name: "host.process.memory_bytes".to_owned(),
                unit: "bytes".to_owned(),
                value: proc.rss_bytes as f64,
                timestamp_ms,
                labels,
            });
        }

        for svc in services {
            let mut labels = HashMap::new();
            labels.insert("service".to_owned(), svc.name);
            samples.push(CollectedSample {
                metric_name: "host.service.up".to_owned(),
                unit: "boolean".to_owned(),
                value: if svc.running { 1.0 } else { 0.0 },
                timestamp_ms,
                labels,
            });
        }

        Ok(samples)
    }
}

impl MetricsSource for NativeMetricsSource {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError> {
        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|err| MetricsError::ClockError(err.to_string()))?
            .as_millis() as i64;

        let (cpu_pct, mem_pct) = self.inner.sample_cpu_and_memory()?;

        let mut samples = vec![
            CollectedSample {
                metric_name: "system.cpu.utilization".to_owned(),
                unit: "percent".to_owned(),
                value: cpu_pct,
                timestamp_ms,
                labels: HashMap::new(),
            },
            CollectedSample {
                metric_name: "system.memory.utilization".to_owned(),
                unit: "percent".to_owned(),
                value: mem_pct,
                timestamp_ms,
                labels: HashMap::new(),
            },
        ];

        if let Ok(mut proc_samples) = self.collect_process_and_service_metrics(timestamp_ms) {
            samples.append(&mut proc_samples);
        }

        Ok(samples)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emits_cpu_and_memory_utilization_in_range() {
        let mut source = NativeMetricsSource::new();
        let samples = source.collect().expect("collect metrics");
        assert!(samples.len() >= 3);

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

        let proc_count = samples
            .iter()
            .find(|s| s.metric_name == "host.processes.count")
            .expect("process count present");
        assert!(proc_count.value >= 1.0);
    }

    #[test]
    fn collect_process_and_service_metrics_is_bounded() {
        let mut source = NativeMetricsSource::with_process_and_service_config(3, Vec::new());
        let samples = source
            .collect_process_and_service_metrics(1_700_000_000_000)
            .expect("collect process/service metrics");
        let proc_mem_count = samples
            .iter()
            .filter(|s| s.metric_name == "host.process.memory_bytes")
            .count();
        assert!(proc_mem_count <= 3);
    }
}
