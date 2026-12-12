#![forbid(unsafe_code)]

use std::collections::HashMap;
use std::fmt;
use std::fs::{File, OpenOptions};
#[cfg(not(unix))]
use std::io::Read;
use std::io::{BufRead, BufReader, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use agent_buffer::{BoundedSqliteBuffer, BufferError, LogOffset, LogOffsetStore};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogSeverity {
    Unspecified = 0,
    Trace = 1,
    Debug = 2,
    Info = 3,
    Warn = 4,
    Error = 5,
    Fatal = 6,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LogRecord {
    pub timestamp_ms: i64,
    pub severity: LogSeverity,
    pub source: String,
    pub body: String,
    pub attributes: HashMap<String, String>,
}

#[derive(Debug, Clone)]
pub struct LogTailerConfig {
    pub allowed_log_roots: Vec<PathBuf>,
    pub max_lines_per_tick: usize,
    pub max_line_bytes: usize,
}

impl Default for LogTailerConfig {
    fn default() -> Self {
        Self {
            allowed_log_roots: Vec::new(),
            max_lines_per_tick: 256,
            max_line_bytes: 16 * 1024,
        }
    }
}

#[derive(Debug)]
pub enum LogTailError {
    Io(std::io::Error),
    Buffer(BufferError),
    PathOutsideAllowedRoots(PathBuf),
    NoAllowedRootsConfigured,
}

impl fmt::Display for LogTailError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(err) => write!(f, "log tailer I/O error: {err}"),
            Self::Buffer(err) => write!(f, "log tailer buffer error: {err}"),
            Self::PathOutsideAllowedRoots(path) => {
                write!(
                    f,
                    "log path {} is outside configured allowed_log_roots",
                    path.display()
                )
            }
            Self::NoAllowedRootsConfigured => {
                write!(f, "no allowed_log_roots configured for log tailer")
            }
        }
    }
}

impl std::error::Error for LogTailError {}

impl From<std::io::Error> for LogTailError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

impl From<BufferError> for LogTailError {
    fn from(err: BufferError) -> Self {
        Self::Buffer(err)
    }
}

pub trait OffsetStore {
    fn get_offset(&self, path: &str) -> Result<Option<LogOffset>, BufferError>;
    fn upsert_offset(&mut self, offset: &LogOffset) -> Result<(), BufferError>;
}

impl OffsetStore for BoundedSqliteBuffer {
    fn get_offset(&self, path: &str) -> Result<Option<LogOffset>, BufferError> {
        self.get_log_offset(path)
    }

    fn upsert_offset(&mut self, offset: &LogOffset) -> Result<(), BufferError> {
        self.upsert_log_offset(offset)
    }
}

impl OffsetStore for LogOffsetStore {
    fn get_offset(&self, path: &str) -> Result<Option<LogOffset>, BufferError> {
        LogOffsetStore::get_offset(self, path)
    }

    fn upsert_offset(&mut self, offset: &LogOffset) -> Result<(), BufferError> {
        LogOffsetStore::upsert_offset(self, offset)
    }
}

pub struct LogTailer {
    canonical_roots: Vec<PathBuf>,
    max_lines_per_tick: usize,
    max_line_bytes: usize,
}

impl LogTailer {
    pub fn new(config: LogTailerConfig) -> Result<Self, LogTailError> {
        if config.allowed_log_roots.is_empty() {
            return Err(LogTailError::NoAllowedRootsConfigured);
        }
        let mut canonical_roots = Vec::with_capacity(config.allowed_log_roots.len());
        for root in config.allowed_log_roots {
            if let Ok(canon) = std::fs::canonicalize(&root) {
                canonical_roots.push(canon);
            }
        }
        if canonical_roots.is_empty() {
            return Err(LogTailError::NoAllowedRootsConfigured);
        }
        Ok(Self {
            canonical_roots,
            max_lines_per_tick: config.max_lines_per_tick.max(1),
            max_line_bytes: config.max_line_bytes.max(128),
        })
    }

    pub fn validate_path(&self, path: &Path) -> Result<PathBuf, LogTailError> {
        let canonical = std::fs::canonicalize(path)?;
        if self
            .canonical_roots
            .iter()
            .any(|root| canonical.starts_with(root))
        {
            Ok(canonical)
        } else {
            Err(LogTailError::PathOutsideAllowedRoots(canonical))
        }
    }

    pub fn tail_once<S: OffsetStore>(
        &self,
        targets: &[PathBuf],
        store: &mut S,
    ) -> Result<Vec<LogRecord>, LogTailError> {
        let mut records = Vec::new();
        for target in targets {
            let mut file_records = self.tail_file(target, store)?;
            records.append(&mut file_records);
        }
        Ok(records)
    }

    fn tail_file<S: OffsetStore>(
        &self,
        target: &Path,
        store: &mut S,
    ) -> Result<Vec<LogRecord>, LogTailError> {
        let canonical = self.validate_path(target)?;
        let path_key = canonical.to_string_lossy().into_owned();
        let mut file = open_shared_read(&canonical)?;
        let meta = file.metadata()?;
        let current_len = meta.len();
        let current_file_id = compute_file_id(&mut file, &meta, current_len)?;

        let saved = store.get_offset(&path_key)?;
        let start_offset = resolve_start_offset(saved.as_ref(), &current_file_id, current_len);

        file.seek(SeekFrom::Start(start_offset))?;
        let mut reader = BufReader::new(file);
        let mut new_offset = start_offset;
        let mut records = Vec::new();
        let now_ms = now_millis();

        while records.len() < self.max_lines_per_tick {
            let mut raw = Vec::new();
            let bytes_read = reader.read_until(b'\n', &mut raw)?;
            if bytes_read == 0 {
                break;
            }
            if !raw.ends_with(b"\n") {
                // Partial line currently being written; do not advance offset past it.
                break;
            }
            new_offset = new_offset.saturating_add(bytes_read as u64);

            if raw.len() > self.max_line_bytes {
                raw.truncate(self.max_line_bytes);
            }
            while matches!(raw.last(), Some(b'\n' | b'\r')) {
                raw.pop();
            }
            if raw.is_empty() {
                continue;
            }

            let body = String::from_utf8_lossy(&raw).into_owned();
            let severity = infer_severity(&body);
            records.push(LogRecord {
                timestamp_ms: now_ms,
                severity,
                source: path_key.clone(),
                body,
                attributes: HashMap::new(),
            });
        }

        store.upsert_offset(&LogOffset {
            path: path_key,
            file_id: current_file_id,
            byte_offset: new_offset,
            updated_at: now_ms,
        })?;

        Ok(records)
    }
}

pub fn resolve_start_offset(
    saved: Option<&LogOffset>,
    current_file_id: &str,
    current_len: u64,
) -> u64 {
    let Some(prev) = saved else {
        return 0;
    };
    if current_len < prev.byte_offset {
        return 0;
    }
    if is_rotated(&prev.file_id, current_file_id) {
        return 0;
    }
    prev.byte_offset
}

fn is_rotated(prev_id: &str, current_id: &str) -> bool {
    if prev_id == "pending" || current_id == "pending" {
        return false;
    }
    prev_id != current_id
}

fn open_shared_read(path: &Path) -> std::io::Result<File> {
    let mut opts = OpenOptions::new();
    opts.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        // FILE_SHARE_READ (1) | FILE_SHARE_WRITE (2) | FILE_SHARE_DELETE (4)
        opts.share_mode(0x7);
    }
    opts.open(path)
}

#[cfg(unix)]
fn compute_file_id(
    _file: &mut File,
    meta: &std::fs::Metadata,
    _current_len: u64,
) -> std::io::Result<String> {
    use std::os::unix::fs::MetadataExt;
    Ok(format!("{}:{}", meta.dev(), meta.ino()))
}

#[cfg(not(unix))]
fn compute_file_id(
    file: &mut File,
    _meta: &std::fs::Metadata,
    current_len: u64,
) -> std::io::Result<String> {
    if current_len < 256 {
        return Ok("pending".to_owned());
    }
    file.seek(SeekFrom::Start(0))?;
    let mut buf = [0u8; 256];
    file.read_exact(&mut buf)?;
    Ok(format!("hdr:{:016x}", fnv1a_64(&buf)))
}

#[cfg(not(unix))]
fn fnv1a_64(data: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in data {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn infer_severity(line: &str) -> LogSeverity {
    let upper = line.to_ascii_uppercase();
    if upper.contains("FATAL") || upper.contains("PANIC") {
        LogSeverity::Fatal
    } else if upper.contains("ERROR") || upper.contains("ERR ") {
        LogSeverity::Error
    } else if upper.contains("WARN") {
        LogSeverity::Warn
    } else if upper.contains("DEBUG") {
        LogSeverity::Debug
    } else if upper.contains("TRACE") {
        LogSeverity::Trace
    } else {
        LogSeverity::Info
    }
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("hb-logs-{name}-{nanos}"));
        std::fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    #[test]
    fn rejects_path_outside_allowed_log_roots() {
        let allowed_dir = temp_dir("allowed");
        let outside_dir = temp_dir("outside");
        let outside_file = outside_dir.join("secret.log");
        std::fs::write(&outside_file, "SECRET\n").expect("write outside file");

        let tailer = LogTailer::new(LogTailerConfig {
            allowed_log_roots: vec![allowed_dir.clone()],
            ..Default::default()
        })
        .expect("create tailer");

        let mut store = LogOffsetStore::open_in_memory().expect("open store");
        let err = tailer
            .tail_once(std::slice::from_ref(&outside_file), &mut store)
            .expect_err("must reject path outside allowed_log_roots");
        assert!(matches!(err, LogTailError::PathOutsideAllowedRoots(_)));

        let _ = std::fs::remove_dir_all(&allowed_dir);
        let _ = std::fs::remove_dir_all(&outside_dir);
    }

    #[test]
    fn tails_appends_and_resets_on_truncation_and_rotation() {
        let root = temp_dir("rotate");
        let log_path = root.join("app.log");
        {
            let mut f = File::create(&log_path).expect("create log");
            for i in 0..10 {
                writeln!(
                    f,
                    "INFO initial-line-{i:02} padding-to-exceed-256-bytes-easily"
                )
                .expect("write");
            }
        }

        let tailer = LogTailer::new(LogTailerConfig {
            allowed_log_roots: vec![root.clone()],
            max_lines_per_tick: 100,
            max_line_bytes: 4096,
        })
        .expect("create tailer");
        let mut store = LogOffsetStore::open_in_memory().expect("open store");

        let first = tailer
            .tail_once(std::slice::from_ref(&log_path), &mut store)
            .expect("first tail");
        assert_eq!(first.len(), 10);

        // Second tick with no new lines emits nothing.
        let second = tailer
            .tail_once(std::slice::from_ref(&log_path), &mut store)
            .expect("second tail");
        assert!(second.is_empty());

        // Append a new line; only the new line is emitted.
        {
            let mut f = OpenOptions::new()
                .append(true)
                .open(&log_path)
                .expect("open append");
            writeln!(f, "ERROR database connection lost").expect("append");
        }
        let third = tailer
            .tail_once(std::slice::from_ref(&log_path), &mut store)
            .expect("third tail");
        assert_eq!(third.len(), 1);
        assert_eq!(third[0].severity, LogSeverity::Error);
        assert!(third[0].body.contains("database connection lost"));

        // Simulate rotation/truncation: overwrite with shorter content and different header.
        {
            let mut f = File::create(&log_path).expect("truncate/rotate");
            writeln!(f, "WARN rotated file started").expect("write rotated");
        }
        let fourth = tailer
            .tail_once(std::slice::from_ref(&log_path), &mut store)
            .expect("fourth tail");
        assert_eq!(fourth.len(), 1);
        assert_eq!(fourth[0].severity, LogSeverity::Warn);
        assert!(fourth[0].body.contains("rotated file started"));

        let _ = std::fs::remove_dir_all(&root);
    }
}
