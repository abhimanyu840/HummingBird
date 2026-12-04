-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS metrics_series
(
    tenant_id   UUID,
    series_id   UUID,
    host_id     String,
    metric_name LowCardinality(String),
    unit        LowCardinality(String),
    kind        LowCardinality(String),
    labels      Map(LowCardinality(String), String),
    updated_at  DateTime64(3, 'UTC') DEFAULT now64(3)
)
ENGINE = ReplacingMergeTree(updated_at)
ORDER BY (tenant_id, metric_name, series_id);

CREATE TABLE IF NOT EXISTS metrics_samples
(
    tenant_id     UUID,
    series_id     UUID,
    timestamp     DateTime64(3, 'UTC') CODEC(Delta(8), ZSTD(1)),
    value         Float64 CODEC(Gorilla, ZSTD(1)),
    counter_value UInt64 CODEC(Delta(8), ZSTD(1))
)
ENGINE = MergeTree()
PARTITION BY toYYYYMMDD(timestamp)
ORDER BY (tenant_id, series_id, timestamp)
TTL toDateTime(timestamp) + INTERVAL 30 DAY DELETE;

CREATE TABLE IF NOT EXISTS metrics_1m
(
    tenant_id    UUID,
    series_id    UUID,
    window_start DateTime('UTC') CODEC(Delta(4), ZSTD(1)),
    min_val      AggregateFunction(min, Float64),
    max_val      AggregateFunction(max, Float64),
    avg_val      AggregateFunction(avg, Float64),
    sample_count AggregateFunction(count, Float64)
)
ENGINE = AggregatingMergeTree()
PARTITION BY toYYYYMM(window_start)
ORDER BY (tenant_id, series_id, window_start)
TTL window_start + INTERVAL 90 DAY DELETE;

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_metrics_samples_to_1m
TO metrics_1m AS
SELECT
    tenant_id,
    series_id,
    toStartOfInterval(timestamp, INTERVAL 1 MINUTE) AS window_start,
    minState(value) AS min_val,
    maxState(value) AS max_val,
    avgState(value) AS avg_val,
    countState(value) AS sample_count
FROM metrics_samples
GROUP BY tenant_id, series_id, window_start;

CREATE TABLE IF NOT EXISTS metrics_5m
(
    tenant_id    UUID,
    series_id    UUID,
    window_start DateTime('UTC') CODEC(Delta(4), ZSTD(1)),
    min_val      AggregateFunction(min, Float64),
    max_val      AggregateFunction(max, Float64),
    avg_val      AggregateFunction(avg, Float64),
    sample_count AggregateFunction(count, Float64)
)
ENGINE = AggregatingMergeTree()
PARTITION BY toYYYYMM(window_start)
ORDER BY (tenant_id, series_id, window_start)
TTL window_start + INTERVAL 180 DAY DELETE;

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_metrics_1m_to_5m
TO metrics_5m AS
SELECT
    tenant_id,
    series_id,
    toStartOfInterval(window_start, INTERVAL 5 MINUTE) AS window_start,
    minMergeState(min_val) AS min_val,
    maxMergeState(max_val) AS max_val,
    avgMergeState(avg_val) AS avg_val,
    countMergeState(sample_count) AS sample_count
FROM metrics_1m
GROUP BY tenant_id, series_id, window_start;

CREATE TABLE IF NOT EXISTS metrics_1h
(
    tenant_id    UUID,
    series_id    UUID,
    window_start DateTime('UTC') CODEC(Delta(4), ZSTD(1)),
    min_val      AggregateFunction(min, Float64),
    max_val      AggregateFunction(max, Float64),
    avg_val      AggregateFunction(avg, Float64),
    sample_count AggregateFunction(count, Float64)
)
ENGINE = AggregatingMergeTree()
PARTITION BY toYYYYMM(window_start)
ORDER BY (tenant_id, series_id, window_start)
TTL window_start + INTERVAL 365 DAY DELETE;

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_metrics_5m_to_1h
TO metrics_1h AS
SELECT
    tenant_id,
    series_id,
    toStartOfInterval(window_start, INTERVAL 1 HOUR) AS window_start,
    minMergeState(min_val) AS min_val,
    maxMergeState(max_val) AS max_val,
    avgMergeState(avg_val) AS avg_val,
    countMergeState(sample_count) AS sample_count
FROM metrics_5m
GROUP BY tenant_id, series_id, window_start;

-- +goose Down
DROP VIEW IF EXISTS mv_metrics_5m_to_1h;
DROP TABLE IF EXISTS metrics_1h;
DROP VIEW IF EXISTS mv_metrics_1m_to_5m;
DROP TABLE IF EXISTS metrics_5m;
DROP VIEW IF EXISTS mv_metrics_samples_to_1m;
DROP TABLE IF EXISTS metrics_1m;
DROP TABLE IF EXISTS metrics_samples;
DROP TABLE IF EXISTS metrics_series;
