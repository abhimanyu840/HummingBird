package storage

import "embed"

// ClickHouseMigrations embeds all ClickHouse SQL migration files.
//
//go:embed all:clickhouse/migrations
var ClickHouseMigrations embed.FS

// PostgresMigrations embeds all PostgreSQL SQL migration files.
//
//go:embed all:postgres/migrations
var PostgresMigrations embed.FS
