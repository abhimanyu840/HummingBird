#![forbid(unsafe_code)]

use std::fmt;
use std::path::Path;

use rusqlite::{params, Connection};

#[derive(Debug, Clone, Copy)]
pub struct BufferConfig {
    pub max_rows: usize,
    pub max_bytes: usize,
}

impl Default for BufferConfig {
    fn default() -> Self {
        Self {
            max_rows: 10_000,
            max_bytes: 16 * 1024 * 1024,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QueuedBatch {
    pub id: i64,
    pub created_at_ms: i64,
    pub payload: Vec<u8>,
}

#[derive(Debug)]
pub enum BufferError {
    Sqlite(rusqlite::Error),
    PayloadTooLarge { size: usize, max_bytes: usize },
    InvalidConfig(&'static str),
}

impl fmt::Display for BufferError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Sqlite(err) => write!(f, "sqlite buffer error: {err}"),
            Self::PayloadTooLarge { size, max_bytes } => {
                write!(
                    f,
                    "payload size {size} bytes exceeds max_bytes ({max_bytes})"
                )
            }
            Self::InvalidConfig(msg) => write!(f, "invalid buffer config: {msg}"),
        }
    }
}

impl std::error::Error for BufferError {}

impl From<rusqlite::Error> for BufferError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Sqlite(err)
    }
}

pub struct BoundedSqliteBuffer {
    conn: Connection,
    config: BufferConfig,
}

impl BoundedSqliteBuffer {
    pub fn open(path: impl AsRef<Path>, config: BufferConfig) -> Result<Self, BufferError> {
        if config.max_rows == 0 {
            return Err(BufferError::InvalidConfig("max_rows must be > 0"));
        }
        if config.max_bytes == 0 {
            return Err(BufferError::InvalidConfig("max_bytes must be > 0"));
        }
        let conn = Connection::open(path)?;
        Self::init(conn, config)
    }

    pub fn open_in_memory(config: BufferConfig) -> Result<Self, BufferError> {
        if config.max_rows == 0 {
            return Err(BufferError::InvalidConfig("max_rows must be > 0"));
        }
        if config.max_bytes == 0 {
            return Err(BufferError::InvalidConfig("max_bytes must be > 0"));
        }
        let conn = Connection::open_in_memory()?;
        Self::init(conn, config)
    }

    fn init(conn: Connection, config: BufferConfig) -> Result<Self, BufferError> {
        conn.execute_batch(
            "PRAGMA journal_mode=WAL;
             PRAGMA synchronous=NORMAL;
             PRAGMA busy_timeout=5000;
             CREATE TABLE IF NOT EXISTS queue (
                 id INTEGER PRIMARY KEY AUTOINCREMENT,
                 created_at_ms INTEGER NOT NULL,
                 payload BLOB NOT NULL
             );",
        )?;
        Ok(Self { conn, config })
    }

    pub fn enqueue(&mut self, created_at_ms: i64, payload: &[u8]) -> Result<i64, BufferError> {
        if payload.len() > self.config.max_bytes {
            return Err(BufferError::PayloadTooLarge {
                size: payload.len(),
                max_bytes: self.config.max_bytes,
            });
        }

        let tx = self.conn.transaction()?;
        let (mut count, mut total_bytes): (i64, i64) = tx.query_row(
            "SELECT COUNT(*), COALESCE(SUM(LENGTH(payload)), 0) FROM queue",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;

        let max_rows = self.config.max_rows as i64;
        let max_bytes = self.config.max_bytes as i64;
        let payload_len = payload.len() as i64;

        while count >= max_rows || total_bytes + payload_len > max_bytes {
            let oldest: Option<(i64, i64)> = {
                let mut stmt =
                    tx.prepare("SELECT id, LENGTH(payload) FROM queue ORDER BY id ASC LIMIT 1")?;
                let mut rows = stmt.query([])?;
                if let Some(row) = rows.next()? {
                    Some((row.get(0)?, row.get(1)?))
                } else {
                    None
                }
            };

            let Some((oldest_id, oldest_len)) = oldest else {
                break;
            };

            tx.execute("DELETE FROM queue WHERE id = ?1", params![oldest_id])?;
            count -= 1;
            total_bytes -= oldest_len;
        }

        tx.execute(
            "INSERT INTO queue (created_at_ms, payload) VALUES (?1, ?2)",
            params![created_at_ms, payload],
        )?;
        let row_id = tx.last_insert_rowid();
        tx.commit()?;
        Ok(row_id)
    }

    pub fn peek_batch(&self, limit: usize) -> Result<Vec<QueuedBatch>, BufferError> {
        if limit == 0 {
            return Ok(Vec::new());
        }
        let mut stmt = self
            .conn
            .prepare("SELECT id, created_at_ms, payload FROM queue ORDER BY id ASC LIMIT ?1")?;
        let rows = stmt.query_map(params![limit as i64], |row| {
            Ok(QueuedBatch {
                id: row.get(0)?,
                created_at_ms: row.get(1)?,
                payload: row.get(2)?,
            })
        })?;

        let mut batches = Vec::new();
        for row in rows {
            batches.push(row?);
        }
        Ok(batches)
    }

    pub fn ack_batch(&mut self, ids: &[i64]) -> Result<usize, BufferError> {
        if ids.is_empty() {
            return Ok(0);
        }
        let tx = self.conn.transaction()?;
        let mut deleted = 0usize;
        {
            let mut stmt = tx.prepare("DELETE FROM queue WHERE id = ?1")?;
            for id in ids {
                deleted += stmt.execute(params![id])?;
            }
        }
        tx.commit()?;
        Ok(deleted)
    }

    pub fn len(&self) -> Result<usize, BufferError> {
        let count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM queue", [], |row| row.get(0))?;
        Ok(count.max(0) as usize)
    }

    pub fn is_empty(&self) -> Result<bool, BufferError> {
        Ok(self.len()? == 0)
    }

    pub fn total_bytes(&self) -> Result<usize, BufferError> {
        let total: i64 = self.conn.query_row(
            "SELECT COALESCE(SUM(LENGTH(payload)), 0) FROM queue",
            [],
            |row| row.get(0),
        )?;
        Ok(total.max(0) as usize)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evicts_oldest_rows_when_exceeding_max_rows() {
        let mut buf = BoundedSqliteBuffer::open_in_memory(BufferConfig {
            max_rows: 3,
            max_bytes: 1024,
        })
        .expect("open in-memory buffer");

        for i in 1..=5 {
            let payload = format!("batch-{i}");
            buf.enqueue(i as i64 * 1000, payload.as_bytes())
                .expect("enqueue batch");
        }

        assert_eq!(buf.len().expect("len"), 3);
        let remaining = buf.peek_batch(10).expect("peek");
        let payloads: Vec<String> = remaining
            .into_iter()
            .map(|b| String::from_utf8(b.payload).expect("utf8"))
            .collect();
        assert_eq!(payloads, vec!["batch-3", "batch-4", "batch-5"]);
    }

    #[test]
    fn evicts_oldest_rows_when_exceeding_max_bytes() {
        let mut buf = BoundedSqliteBuffer::open_in_memory(BufferConfig {
            max_rows: 100,
            max_bytes: 10,
        })
        .expect("open in-memory buffer");

        buf.enqueue(1, b"aaaa").expect("enqueue 1"); // 4 bytes
        buf.enqueue(2, b"bbbb").expect("enqueue 2"); // 8 bytes
        buf.enqueue(3, b"ccccc").expect("enqueue 3"); // 5 bytes -> evicts aaaa (4), leaves bbbb + ccccc = 9 bytes

        assert!(buf.total_bytes().expect("total_bytes") <= 10);
        let remaining = buf.peek_batch(10).expect("peek");
        let payloads: Vec<&[u8]> = remaining.iter().map(|b| b.payload.as_slice()).collect();
        assert_eq!(payloads, vec![b"bbbb".as_slice(), b"ccccc".as_slice()]);
    }

    #[test]
    fn peek_and_ack_deletes_only_acknowledged_ids() {
        let mut buf = BoundedSqliteBuffer::open_in_memory(BufferConfig::default())
            .expect("open in-memory buffer");

        let id1 = buf.enqueue(100, b"first").expect("enqueue 1");
        let id2 = buf.enqueue(200, b"second").expect("enqueue 2");
        let id3 = buf.enqueue(300, b"third").expect("enqueue 3");

        let peeked = buf.peek_batch(2).expect("peek 2");
        assert_eq!(peeked.len(), 2);
        assert_eq!(peeked[0].id, id1);
        assert_eq!(peeked[1].id, id2);

        let acked = buf.ack_batch(&[id1, id2]).expect("ack 2");
        assert_eq!(acked, 2);

        let remaining = buf.peek_batch(10).expect("peek remaining");
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, id3);
        assert_eq!(remaining[0].payload, b"third");
    }
}
