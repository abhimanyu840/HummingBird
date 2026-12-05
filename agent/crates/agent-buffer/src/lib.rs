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

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LogOffset {
    pub path: String,
    pub file_id: String,
    pub byte_offset: u64,
    pub updated_at: i64,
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
        init_schema(&conn)?;
        Ok(Self { conn, config })
    }

    pub fn enqueue(&mut self, created_at_ms: i64, payload: &[u8]) -> Result<i64, BufferError> {
        self.enqueue_for("native-grpc", created_at_ms, payload)
    }

    pub fn enqueue_for(
        &mut self,
        dest_id: &str,
        created_at_ms: i64,
        payload: &[u8],
    ) -> Result<i64, BufferError> {
        if dest_id.is_empty() {
            return Err(BufferError::InvalidConfig("dest_id must not be empty"));
        }
        if payload.len() > self.config.max_bytes {
            return Err(BufferError::PayloadTooLarge {
                size: payload.len(),
                max_bytes: self.config.max_bytes,
            });
        }

        let tx = self.conn.transaction()?;
        let (mut count, mut total_bytes): (i64, i64) = tx.query_row(
            "SELECT COUNT(*), COALESCE(SUM(LENGTH(payload)), 0) FROM queue WHERE dest_id = ?1",
            params![dest_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;

        let max_rows = self.config.max_rows as i64;
        let max_bytes = self.config.max_bytes as i64;
        let payload_len = payload.len() as i64;

        while count >= max_rows || total_bytes + payload_len > max_bytes {
            let oldest: Option<(i64, i64)> = {
                let mut stmt = tx.prepare(
                    "SELECT id, LENGTH(payload) FROM queue WHERE dest_id = ?1 ORDER BY id ASC LIMIT 1",
                )?;
                let mut rows = stmt.query(params![dest_id])?;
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
            "INSERT INTO queue (dest_id, created_at_ms, payload) VALUES (?1, ?2, ?3)",
            params![dest_id, created_at_ms, payload],
        )?;
        let row_id = tx.last_insert_rowid();
        tx.commit()?;
        Ok(row_id)
    }

    pub fn peek_batch(&self, limit: usize) -> Result<Vec<QueuedBatch>, BufferError> {
        self.peek_batch_for("native-grpc", limit)
    }

    pub fn peek_batch_for(
        &self,
        dest_id: &str,
        limit: usize,
    ) -> Result<Vec<QueuedBatch>, BufferError> {
        if limit == 0 {
            return Ok(Vec::new());
        }
        let mut stmt = self.conn.prepare(
            "SELECT id, created_at_ms, payload FROM queue WHERE dest_id = ?1 ORDER BY id ASC LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![dest_id, limit as i64], |row| {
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
        self.len_for("native-grpc")
    }

    pub fn len_for(&self, dest_id: &str) -> Result<usize, BufferError> {
        let count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM queue WHERE dest_id = ?1",
            params![dest_id],
            |row| row.get(0),
        )?;
        Ok(count.max(0) as usize)
    }

    pub fn is_empty(&self) -> Result<bool, BufferError> {
        Ok(self.len()? == 0)
    }

    pub fn total_bytes(&self) -> Result<usize, BufferError> {
        self.total_bytes_for("native-grpc")
    }

    pub fn total_bytes_for(&self, dest_id: &str) -> Result<usize, BufferError> {
        let total: i64 = self.conn.query_row(
            "SELECT COALESCE(SUM(LENGTH(payload)), 0) FROM queue WHERE dest_id = ?1",
            params![dest_id],
            |row| row.get(0),
        )?;
        Ok(total.max(0) as usize)
    }

    pub fn get_log_offset(&self, path: &str) -> Result<Option<LogOffset>, BufferError> {
        get_log_offset_conn(&self.conn, path)
    }

    pub fn upsert_log_offset(&mut self, offset: &LogOffset) -> Result<(), BufferError> {
        upsert_log_offset_conn(&self.conn, offset)
    }

    pub fn delete_log_offset(&mut self, path: &str) -> Result<usize, BufferError> {
        let deleted = self
            .conn
            .execute("DELETE FROM log_offsets WHERE path = ?1", params![path])?;
        Ok(deleted)
    }
}

pub struct LogOffsetStore {
    conn: Connection,
}

impl LogOffsetStore {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, BufferError> {
        let conn = Connection::open(path)?;
        init_schema(&conn)?;
        Ok(Self { conn })
    }

    pub fn open_in_memory() -> Result<Self, BufferError> {
        let conn = Connection::open_in_memory()?;
        init_schema(&conn)?;
        Ok(Self { conn })
    }

    pub fn get_offset(&self, path: &str) -> Result<Option<LogOffset>, BufferError> {
        get_log_offset_conn(&self.conn, path)
    }

    pub fn upsert_offset(&mut self, offset: &LogOffset) -> Result<(), BufferError> {
        upsert_log_offset_conn(&self.conn, offset)
    }
}

fn init_schema(conn: &Connection) -> Result<(), BufferError> {
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA synchronous=NORMAL;
         PRAGMA busy_timeout=5000;
         CREATE TABLE IF NOT EXISTS queue (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             dest_id TEXT NOT NULL DEFAULT 'native-grpc',
             created_at_ms INTEGER NOT NULL,
             payload BLOB NOT NULL
         );
         CREATE TABLE IF NOT EXISTS log_offsets (
             path TEXT PRIMARY KEY,
             file_id TEXT NOT NULL,
             byte_offset INTEGER NOT NULL,
             updated_at INTEGER NOT NULL
         );",
    )?;

    let has_dest_id: bool = conn
        .prepare("PRAGMA table_info(queue)")?
        .query_map([], |row| row.get::<_, String>(1))?
        .filter_map(Result::ok)
        .any(|col| col == "dest_id");
    if !has_dest_id {
        conn.execute_batch(
            "ALTER TABLE queue ADD COLUMN dest_id TEXT NOT NULL DEFAULT 'native-grpc';",
        )?;
    }
    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_queue_dest_id ON queue(dest_id, id);",
    )?;
    Ok(())
}

fn get_log_offset_conn(conn: &Connection, path: &str) -> Result<Option<LogOffset>, BufferError> {
    let mut stmt = conn.prepare(
        "SELECT path, file_id, byte_offset, updated_at FROM log_offsets WHERE path = ?1",
    )?;
    let mut rows = stmt.query(params![path])?;
    if let Some(row) = rows.next()? {
        let byte_offset: i64 = row.get(2)?;
        Ok(Some(LogOffset {
            path: row.get(0)?,
            file_id: row.get(1)?,
            byte_offset: byte_offset.max(0) as u64,
            updated_at: row.get(3)?,
        }))
    } else {
        Ok(None)
    }
}

fn upsert_log_offset_conn(conn: &Connection, offset: &LogOffset) -> Result<(), BufferError> {
    let byte_offset = i64::try_from(offset.byte_offset).unwrap_or(i64::MAX);
    conn.execute(
        "INSERT INTO log_offsets (path, file_id, byte_offset, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(path) DO UPDATE SET
             file_id = excluded.file_id,
             byte_offset = excluded.byte_offset,
             updated_at = excluded.updated_at",
        params![offset.path, offset.file_id, byte_offset, offset.updated_at],
    )?;
    Ok(())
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

    #[test]
    fn persists_and_updates_log_offsets() {
        let mut store = LogOffsetStore::open_in_memory().expect("open offset store");
        assert_eq!(
            store.get_offset("/var/log/app.log").expect("get missing"),
            None
        );

        let initial = LogOffset {
            path: "/var/log/app.log".to_owned(),
            file_id: "1:100".to_owned(),
            byte_offset: 512,
            updated_at: 1_700_000_000_000,
        };
        store.upsert_offset(&initial).expect("upsert initial");

        let loaded = store
            .get_offset("/var/log/app.log")
            .expect("get initial")
            .expect("offset present");
        assert_eq!(loaded, initial);

        let rotated = LogOffset {
            path: "/var/log/app.log".to_owned(),
            file_id: "1:101".to_owned(),
            byte_offset: 0,
            updated_at: 1_700_000_005_000,
        };
        store.upsert_offset(&rotated).expect("upsert rotated");

        let reloaded = store
            .get_offset("/var/log/app.log")
            .expect("get rotated")
            .expect("rotated offset present");
        assert_eq!(reloaded, rotated);
    }

    #[test]
    fn isolates_eviction_and_peeking_by_dest_id() {
        let mut buf = BoundedSqliteBuffer::open_in_memory(BufferConfig {
            max_rows: 2,
            max_bytes: 1024,
        })
        .expect("open in-memory buffer");

        buf.enqueue_for("native-grpc", 100, b"grpc-1")
            .expect("grpc 1");
        buf.enqueue_for("native-grpc", 200, b"grpc-2")
            .expect("grpc 2");

        // Enqueue 4 batches into kafka; only kafka should evict down to 2 rows.
        for i in 1..=4 {
            let payload = format!("kafka-{i}");
            buf.enqueue_for("kafka", i as i64 * 1000, payload.as_bytes())
                .expect("kafka enqueue");
        }

        assert_eq!(buf.len_for("native-grpc").expect("grpc len"), 2);
        assert_eq!(buf.len_for("kafka").expect("kafka len"), 2);

        let grpc_batches = buf.peek_batch_for("native-grpc", 10).expect("peek grpc");
        let grpc_payloads: Vec<&[u8]> = grpc_batches.iter().map(|b| b.payload.as_slice()).collect();
        assert_eq!(
            grpc_payloads,
            vec![b"grpc-1".as_slice(), b"grpc-2".as_slice()]
        );

        let kafka_batches = buf.peek_batch_for("kafka", 10).expect("peek kafka");
        let kafka_payloads: Vec<String> = kafka_batches
            .into_iter()
            .map(|b| String::from_utf8(b.payload).expect("utf8"))
            .collect();
        assert_eq!(kafka_payloads, vec!["kafka-3", "kafka-4"]);
    }
}
