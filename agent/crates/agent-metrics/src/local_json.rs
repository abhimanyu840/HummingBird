//! Zero-dependency, loopback-only (`127.0.0.1`) HTTP/JSON local app metrics puller (`AGT-20`).

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::{CollectedSample, MetricsError, MetricsSource};

pub const MAX_RESPONSE_BYTES: usize = 1024 * 1024; // 1 MiB
pub const MAX_JSON_DEPTH: usize = 8;
pub const MAX_SAMPLES_PER_ENDPOINT: usize = 256;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(1);
const IO_TIMEOUT: Duration = Duration::from_secs(2);

#[derive(Debug, Clone)]
pub struct LocalJsonTarget {
    pub url: String,
    pub port: u16,
    pub path: String,
    pub prefix: String,
}

/// Validates and parses an HTTP loopback URL (`http://127.0.0.1:<port><path>` or `http://localhost:<port><path>`).
pub fn parse_loopback_http_url(raw: &str) -> Result<(u16, String), MetricsError> {
    let trimmed = raw.trim();
    let rest = trimmed.strip_prefix("http://").ok_or_else(|| {
        MetricsError::CollectionError(format!(
            "local-json requires http:// loopback URL: {trimmed}"
        ))
    })?;

    let (host_port, path) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };

    let (host, port_str) = host_port.rsplit_once(':').ok_or_else(|| {
        MetricsError::CollectionError(format!(
            "local-json URL must include explicit port: {trimmed}"
        ))
    })?;

    if !host.eq_ignore_ascii_case("127.0.0.1") && !host.eq_ignore_ascii_case("localhost") {
        return Err(MetricsError::CollectionError(format!(
            "local-json strictly forbids non-loopback host {host:?}"
        )));
    }

    let port: u16 = port_str.parse().map_err(|_| {
        MetricsError::CollectionError(format!("invalid port in local-json URL: {trimmed}"))
    })?;
    if port == 0 {
        return Err(MetricsError::CollectionError(
            "port 0 is invalid".to_owned(),
        ));
    }

    Ok((port, path.to_owned()))
}

/// Fetches up to `MAX_RESPONSE_BYTES` from `127.0.0.1:<port><path>` over HTTP/1.1.
pub fn fetch_loopback_json(port: u16, path: &str) -> Result<Vec<u8>, MetricsError> {
    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    let mut stream = TcpStream::connect_timeout(&addr, CONNECT_TIMEOUT)
        .map_err(|e| MetricsError::CollectionError(format!("connect 127.0.0.1:{port}: {e}")))?;
    let _ = stream.set_read_timeout(Some(IO_TIMEOUT));
    let _ = stream.set_write_timeout(Some(IO_TIMEOUT));

    let req = format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAccept: application/json\r\nConnection: close\r\n\r\n");
    stream
        .write_all(req.as_bytes())
        .map_err(|e| MetricsError::CollectionError(format!("write request: {e}")))?;

    let mut raw = Vec::with_capacity(4096);
    let mut limited = stream.take((MAX_RESPONSE_BYTES + 16384) as u64);
    limited
        .read_to_end(&mut raw)
        .map_err(|e| MetricsError::CollectionError(format!("read response: {e}")))?;

    let header_end = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or_else(|| {
            MetricsError::CollectionError("malformed HTTP response headers".to_owned())
        })?;

    let headers = String::from_utf8_lossy(&raw[..header_end]);
    let status_line = headers.lines().next().unwrap_or_default();
    if !status_line.contains(" 200 ") && !status_line.contains(" 200\r") {
        return Err(MetricsError::CollectionError(format!(
            "local-json HTTP error: {status_line}"
        )));
    }

    let body = &raw[header_end + 4..];
    let decoded = if headers
        .to_ascii_lowercase()
        .contains("transfer-encoding: chunked")
    {
        decode_chunked(body)?
    } else {
        body.to_vec()
    };

    if decoded.len() > MAX_RESPONSE_BYTES {
        return Err(MetricsError::CollectionError(format!(
            "local-json response exceeded {MAX_RESPONSE_BYTES} byte limit"
        )));
    }
    Ok(decoded)
}

fn decode_chunked(mut src: &[u8]) -> Result<Vec<u8>, MetricsError> {
    let mut out = Vec::new();
    loop {
        let Some(pos) = src.windows(2).position(|w| w == b"\r\n") else {
            return Err(MetricsError::CollectionError(
                "truncated chunked body".to_owned(),
            ));
        };
        let size_line = std::str::from_utf8(&src[..pos])
            .map_err(|_| MetricsError::CollectionError("invalid chunk size".to_owned()))?
            .split(';')
            .next()
            .unwrap_or_default()
            .trim();
        let chunk_len = usize::from_str_radix(size_line, 16)
            .map_err(|_| MetricsError::CollectionError("invalid hex chunk length".to_owned()))?;
        src = &src[pos + 2..];
        if chunk_len == 0 {
            break;
        }
        if out.len() + chunk_len > MAX_RESPONSE_BYTES || src.len() < chunk_len + 2 {
            return Err(MetricsError::CollectionError(
                "chunked body exceeds limit or truncated".to_owned(),
            ));
        }
        out.extend_from_slice(&src[..chunk_len]);
        src = &src[chunk_len + 2..];
    }
    Ok(out)
}

/// Flattens numeric JSON leaves up to `MAX_JSON_DEPTH` into `CollectedSample`s.
pub fn parse_json_metrics(
    bytes: &[u8],
    prefix: &str,
    endpoint_label: &str,
    port: u16,
    timestamp_ms: i64,
) -> Result<Vec<CollectedSample>, MetricsError> {
    let text = std::str::from_utf8(bytes).map_err(|_| {
        MetricsError::CollectionError("local-json payload is not valid UTF-8".to_owned())
    })?;
    let mut parser = JsonScanner {
        bytes: text.as_bytes(),
        pos: 0,
    };
    let mut out = Vec::new();
    parser.skip_ws();
    parser.parse_value(prefix, 0, endpoint_label, port, timestamp_ms, &mut out)?;
    Ok(out)
}

struct JsonScanner<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> JsonScanner<'a> {
    fn skip_ws(&mut self) {
        while self.pos < self.bytes.len()
            && matches!(self.bytes[self.pos], b' ' | b'\t' | b'\r' | b'\n')
        {
            self.pos += 1;
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn parse_value(
        &mut self,
        path: &str,
        depth: usize,
        endpoint: &str,
        port: u16,
        ts_ms: i64,
        out: &mut Vec<CollectedSample>,
    ) -> Result<(), MetricsError> {
        if depth > MAX_JSON_DEPTH {
            return Err(MetricsError::CollectionError(format!(
                "local-json nesting exceeded max depth {MAX_JSON_DEPTH}"
            )));
        }
        self.skip_ws();
        let b = self
            .peek()
            .ok_or_else(|| MetricsError::CollectionError("unexpected EOF in JSON".to_owned()))?;
        match b {
            b'{' => self.parse_object(path, depth, endpoint, port, ts_ms, out),
            b'[' => self.parse_array(path, depth, endpoint, port, ts_ms, out),
            b'"' => {
                let _ = self.parse_string()?;
                Ok(())
            }
            b't' | b'f' => self.parse_bool_into_sample(path, endpoint, port, ts_ms, out),
            b'n' => {
                if self.bytes[self.pos..].starts_with(b"null") {
                    self.pos += 4;
                    Ok(())
                } else {
                    Err(MetricsError::CollectionError(
                        "invalid literal in JSON".to_owned(),
                    ))
                }
            }
            b'-' | b'0'..=b'9' => self.parse_number_into_sample(path, endpoint, port, ts_ms, out),
            other => Err(MetricsError::CollectionError(format!(
                "unexpected JSON byte {other}"
            ))),
        }
    }

    fn parse_object(
        &mut self,
        prefix: &str,
        depth: usize,
        endpoint: &str,
        port: u16,
        ts_ms: i64,
        out: &mut Vec<CollectedSample>,
    ) -> Result<(), MetricsError> {
        self.pos += 1; // '{'
        self.skip_ws();
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(());
        }
        loop {
            self.skip_ws();
            let key = self.parse_string()?;
            self.skip_ws();
            if self.peek() != Some(b':') {
                return Err(MetricsError::CollectionError(
                    "expected ':' in JSON object".to_owned(),
                ));
            }
            self.pos += 1;
            let clean_key = sanitize_segment(&key);
            let next_path = if clean_key.is_empty() {
                prefix.to_owned()
            } else if prefix.is_empty() {
                clean_key
            } else {
                format!("{prefix}.{clean_key}")
            };
            self.parse_value(&next_path, depth + 1, endpoint, port, ts_ms, out)?;
            self.skip_ws();
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(());
                }
                _ => {
                    return Err(MetricsError::CollectionError(
                        "expected ',' or '}' in JSON object".to_owned(),
                    ))
                }
            }
        }
    }

    fn parse_array(
        &mut self,
        prefix: &str,
        depth: usize,
        endpoint: &str,
        port: u16,
        ts_ms: i64,
        out: &mut Vec<CollectedSample>,
    ) -> Result<(), MetricsError> {
        self.pos += 1; // '['
        self.skip_ws();
        if self.peek() == Some(b']') {
            self.pos += 1;
            return Ok(());
        }
        let mut idx = 0usize;
        loop {
            let next_path = format!("{prefix}.{idx}");
            self.parse_value(&next_path, depth + 1, endpoint, port, ts_ms, out)?;
            idx += 1;
            self.skip_ws();
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b']') => {
                    self.pos += 1;
                    return Ok(());
                }
                _ => {
                    return Err(MetricsError::CollectionError(
                        "expected ',' or ']' in JSON array".to_owned(),
                    ))
                }
            }
        }
    }

    fn parse_string(&mut self) -> Result<String, MetricsError> {
        if self.peek() != Some(b'"') {
            return Err(MetricsError::CollectionError("expected '\"'".to_owned()));
        }
        self.pos += 1;
        let mut s = String::new();
        while self.pos < self.bytes.len() {
            let b = self.bytes[self.pos];
            self.pos += 1;
            if b == b'"' {
                return Ok(s);
            }
            if b == b'\\' {
                if self.pos >= self.bytes.len() {
                    return Err(MetricsError::CollectionError(
                        "unterminated escape".to_owned(),
                    ));
                }
                let esc = self.bytes[self.pos];
                self.pos += 1;
                match esc {
                    b'"' | b'\\' | b'/' => s.push(esc as char),
                    b'n' => s.push('\n'),
                    b'r' => s.push('\r'),
                    b't' => s.push('\t'),
                    _ => {}
                }
            } else {
                s.push(b as char);
            }
        }
        Err(MetricsError::CollectionError(
            "unterminated JSON string".to_owned(),
        ))
    }

    fn parse_bool_into_sample(
        &mut self,
        path: &str,
        endpoint: &str,
        port: u16,
        ts_ms: i64,
        out: &mut Vec<CollectedSample>,
    ) -> Result<(), MetricsError> {
        let val = if self.bytes[self.pos..].starts_with(b"true") {
            self.pos += 4;
            1.0
        } else if self.bytes[self.pos..].starts_with(b"false") {
            self.pos += 5;
            0.0
        } else {
            return Err(MetricsError::CollectionError(
                "invalid boolean in JSON".to_owned(),
            ));
        };
        push_sample(path, val, endpoint, port, ts_ms, out);
        Ok(())
    }

    fn parse_number_into_sample(
        &mut self,
        path: &str,
        endpoint: &str,
        port: u16,
        ts_ms: i64,
        out: &mut Vec<CollectedSample>,
    ) -> Result<(), MetricsError> {
        let start = self.pos;
        while self.pos < self.bytes.len()
            && matches!(
                self.bytes[self.pos],
                b'-' | b'+' | b'.' | b'e' | b'E' | b'0'..=b'9'
            )
        {
            self.pos += 1;
        }
        let num_str = std::str::from_utf8(&self.bytes[start..self.pos])
            .map_err(|_| MetricsError::CollectionError("invalid number bytes".to_owned()))?;
        let val: f64 = num_str.parse().map_err(|_| {
            MetricsError::CollectionError(format!("invalid JSON number {num_str:?}"))
        })?;
        if val.is_finite() {
            push_sample(path, val, endpoint, port, ts_ms, out);
        }
        Ok(())
    }
}

fn push_sample(
    path: &str,
    val: f64,
    endpoint: &str,
    port: u16,
    ts_ms: i64,
    out: &mut Vec<CollectedSample>,
) {
    if out.len() >= MAX_SAMPLES_PER_ENDPOINT || path.is_empty() {
        return;
    }
    let mut labels = HashMap::with_capacity(2);
    labels.insert("endpoint".to_owned(), endpoint.to_owned());
    labels.insert("port".to_owned(), port.to_string());
    out.push(CollectedSample {
        metric_name: path.to_owned(),
        unit: String::new(),
        value: val,
        timestamp_ms: ts_ms,
        labels,
    });
}

fn sanitize_segment(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter_map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                Some(c)
            } else if c == ' ' || c == '.' || c == '/' {
                Some('_')
            } else {
                None
            }
        })
        .collect()
}

/// Polls configured `127.0.0.1` HTTP JSON endpoints and implements `MetricsSource`.
pub struct LocalJsonSource {
    targets: Vec<LocalJsonTarget>,
}

impl LocalJsonSource {
    pub fn from_urls(urls: &[String]) -> Result<Self, MetricsError> {
        let mut targets = Vec::with_capacity(urls.len());
        for raw in urls {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            let (port, path) = parse_loopback_http_url(trimmed)?;
            targets.push(LocalJsonTarget {
                url: trimmed.to_owned(),
                port,
                path,
                prefix: "app.local".to_owned(),
            });
        }
        Ok(Self { targets })
    }
}

impl MetricsSource for LocalJsonSource {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError> {
        let ts_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| MetricsError::ClockError(e.to_string()))?
            .as_millis() as i64;
        let mut all = Vec::new();
        for t in &self.targets {
            if let Ok(body) = fetch_loopback_json(t.port, &t.path) {
                if let Ok(mut samples) =
                    parse_json_metrics(&body, &t.prefix, &t.path, t.port, ts_ms)
                {
                    all.append(&mut samples);
                }
            }
        }
        Ok(all)
    }
}

/// Combines two `MetricsSource` implementations (e.g. `SysinfoSource` + `LocalJsonSource`).
pub struct CombinedMetricsSource<A, B> {
    primary: A,
    secondary: B,
}

impl<A, B> CombinedMetricsSource<A, B> {
    pub fn new(primary: A, secondary: B) -> Self {
        Self { primary, secondary }
    }
}

impl<A: MetricsSource, B: MetricsSource> MetricsSource for CombinedMetricsSource<A, B> {
    fn collect(&mut self) -> Result<Vec<CollectedSample>, MetricsError> {
        let mut samples = self.primary.collect()?;
        if let Ok(mut extra) = self.secondary.collect() {
            samples.append(&mut extra);
        }
        Ok(samples)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn rejects_non_loopback_and_non_http_urls() {
        assert!(parse_loopback_http_url("http://10.0.0.5:8080/metrics").is_err());
        assert!(parse_loopback_http_url("http://169.254.169.254:80/latest").is_err());
        assert!(parse_loopback_http_url("https://127.0.0.1:8080/metrics").is_err());
        assert!(parse_loopback_http_url("http://127.0.0.1/no-port").is_err());
        let (port, path) =
            parse_loopback_http_url("http://127.0.0.1:9100/app/stats").expect("valid");
        assert_eq!(port, 9100);
        assert_eq!(path, "/app/stats");
    }

    #[test]
    fn rejects_deeply_nested_json() {
        let deep = format!("{{\"a\":{}}}", "{\"b\":".repeat(12) + "1" + &"}".repeat(12));
        let err = parse_json_metrics(deep.as_bytes(), "app.local", "/m", 9100, 1000).unwrap_err();
        assert!(err.to_string().contains("max depth"));
    }

    #[test]
    fn fetches_and_parses_loopback_http_json() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind loopback");
        let port = listener.local_addr().expect("addr").port();
        let handle = thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let mut buf = [0u8; 512];
                let _ = stream.read(&mut buf);
                let body = r#"{"queue_depth":14,"iops":{"read":1200,"write":450},"healthy":true}"#;
                let resp = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                let _ = stream.write_all(resp.as_bytes());
            }
        });

        let mut src =
            LocalJsonSource::from_urls(&[format!("http://127.0.0.1:{port}/metrics.json")])
                .expect("source");
        let samples = src.collect().expect("collect");
        handle.join().expect("join");

        assert_eq!(samples.len(), 4);
        assert!(samples
            .iter()
            .any(|s| s.metric_name == "app.local.queue_depth" && s.value == 14.0));
        assert!(samples
            .iter()
            .any(|s| s.metric_name == "app.local.iops.read" && s.value == 1200.0));
        assert!(samples
            .iter()
            .any(|s| s.metric_name == "app.local.healthy" && s.value == 1.0));
    }
}
