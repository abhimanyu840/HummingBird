-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS logs
(
    tenant_id  UUID,
    host_id    String,
    timestamp  DateTime64(3, 'UTC') CODEC(Delta(8), ZSTD(1)),
    severity   LowCardinality(String),
    source     String,
    body       String CODEC(ZSTD(1)),
    attributes Map(String, String)
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (tenant_id, host_id, timestamp)
TTL toDateTime(timestamp) + INTERVAL 30 DAY DELETE;

CREATE TABLE IF NOT EXISTS events
(
    tenant_id  UUID,
    event_id   String,
    host_id    String,
    timestamp  DateTime64(3, 'UTC') CODEC(Delta(8), ZSTD(1)),
    source     String,
    event_type LowCardinality(String),
    severity   LowCardinality(String),
    summary    String CODEC(ZSTD(1)),
    attributes Map(String, String)
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (tenant_id, host_id, timestamp)
TTL toDateTime(timestamp) + INTERVAL 30 DAY DELETE;

-- +goose Down
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS logs;
