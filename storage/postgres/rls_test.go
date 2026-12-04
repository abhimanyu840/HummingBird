package postgres_test

import (
	"context"
	"database/sql"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	_ "github.com/jackc/pgx/v5/stdlib"
)

const (
	defaultPGMigrateDSN = "postgres://hummingbird_migrator:dev_migrator_pw@127.0.0.1:5432/hummingbird?sslmode=disable"
	defaultPGAppDSN     = "postgres://hummingbird_app:dev_app_pw@127.0.0.1:5432/hummingbird?sslmode=disable"
)

func openPostgres(t *testing.T, envKey, fallback string) *sql.DB {
	t.Helper()

	dsn := os.Getenv(envKey)
	if dsn == "" {
		if testing.Short() {
			t.Skipf("skipping PostgreSQL integration test in -short mode without %s", envKey)
		}
		dsn = fallback
	}

	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatalf("open postgres (%s): %v", envKey, err)
	}
	t.Cleanup(func() { _ = db.Close() })

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		t.Fatalf("ping postgres (%s): %v", envKey, err)
	}
	return db
}

func TestPGVectorHNSWExists(t *testing.T) {
	db := openPostgres(t, "HUMMINGBIRD_PG_MIGRATE_DSN", defaultPGMigrateDSN)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var extCount int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM pg_extension WHERE extname = 'vector'`).Scan(&extCount); err != nil {
		t.Fatalf("query pg_extension: %v", err)
	}
	if extCount != 1 {
		t.Fatalf("expected vector extension to be installed, got count=%d", extCount)
	}

	var idxCount int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM pg_indexes WHERE tablename = 'rag_documents' AND indexname = 'idx_rag_documents_hnsw'`).Scan(&idxCount); err != nil {
		t.Fatalf("query pg_indexes: %v", err)
	}
	if idxCount != 1 {
		t.Fatalf("expected idx_rag_documents_hnsw index on rag_documents, got count=%d", idxCount)
	}
}

func TestRLSBlocksUnsetTenant(t *testing.T) {
	appDB := openPostgres(t, "HUMMINGBIRD_PG_APP_DSN", defaultPGAppDSN)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	var count int
	if err := appDB.QueryRowContext(ctx, `SELECT count(*) FROM entities`).Scan(&count); err != nil {
		t.Fatalf("select entities without app.tenant_id: %v", err)
	}
	if count != 0 {
		t.Fatalf("expected 0 rows when app.tenant_id is unset, got %d", count)
	}

	tx, err := appDB.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("begin tx: %v", err)
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `SELECT set_config('app.tenant_id', $1, true)`, ""); err != nil {
		t.Fatalf("set empty app.tenant_id: %v", err)
	}

	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM entities`).Scan(&count); err != nil {
		t.Fatalf("select entities with empty app.tenant_id: %v", err)
	}
	if count != 0 {
		t.Fatalf("expected 0 rows when app.tenant_id is empty, got %d", count)
	}

	_, err = tx.ExecContext(
		ctx,
		`INSERT INTO entities (id, tenant_id, entity_type, external_id, name) VALUES ($1, $2, $3, $4, $5)`,
		uuid.NewString(), uuid.NewString(), "host", "unset-host", "unset-host",
	)
	if err == nil {
		t.Fatal("expected RLS error on INSERT when app.tenant_id is empty, got nil")
	}
}

func TestRLSCrossTenantIsolation(t *testing.T) {
	migratorDB := openPostgres(t, "HUMMINGBIRD_PG_MIGRATE_DSN", defaultPGMigrateDSN)
	appDB := openPostgres(t, "HUMMINGBIRD_PG_APP_DSN", defaultPGAppDSN)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	tenantA := uuid.NewString()
	tenantB := uuid.NewString()
	entityA := uuid.NewString()
	entityB := uuid.NewString()

	t.Cleanup(func() {
		cleanCtx, cleanCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanCancel()
		_, _ = migratorDB.ExecContext(cleanCtx, `DELETE FROM tenants WHERE id IN ($1, $2)`, tenantA, tenantB)
	})

	if _, err := migratorDB.ExecContext(ctx, `INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)`,
		tenantA, "Tenant A", "tenant-a-"+tenantA[:8],
		tenantB, "Tenant B", "tenant-b-"+tenantB[:8],
	); err != nil {
		t.Fatalf("migrator insert tenants: %v", err)
	}

	if _, err := migratorDB.ExecContext(ctx, `INSERT INTO entities (id, tenant_id, entity_type, external_id, name) VALUES ($1, $2, 'host', 'ext-a', 'Host A'), ($3, $4, 'host', 'ext-b', 'Host B')`,
		entityA, tenantA, entityB, tenantB,
	); err != nil {
		t.Fatalf("migrator insert entities: %v", err)
	}

	tx, err := appDB.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("begin app tx: %v", err)
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `SELECT set_config('app.tenant_id', $1, true)`, tenantA); err != nil {
		t.Fatalf("set_config tenantA: %v", err)
	}

	var visibleCount int
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM entities WHERE id = $1`, entityA).Scan(&visibleCount); err != nil {
		t.Fatalf("select tenantA entity: %v", err)
	}
	if visibleCount != 1 {
		t.Fatalf("expected Tenant A to see its own entity, got count=%d", visibleCount)
	}

	var leakedCount int
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM entities WHERE id = $1`, entityB).Scan(&leakedCount); err != nil {
		t.Fatalf("select tenantB entity: %v", err)
	}
	if leakedCount != 0 {
		t.Fatalf("cross-tenant leak: Tenant A saw %d rows belonging to Tenant B", leakedCount)
	}

	res, err := tx.ExecContext(ctx, `UPDATE entities SET name = 'pwned' WHERE id = $1`, entityB)
	if err != nil {
		t.Fatalf("update tenantB entity: %v", err)
	}
	if n, _ := res.RowsAffected(); n != 0 {
		t.Fatalf("cross-tenant UPDATE affected %d rows, want 0", n)
	}

	res, err = tx.ExecContext(ctx, `DELETE FROM entities WHERE id = $1`, entityB)
	if err != nil {
		t.Fatalf("delete tenantB entity: %v", err)
	}
	if n, _ := res.RowsAffected(); n != 0 {
		t.Fatalf("cross-tenant DELETE affected %d rows, want 0", n)
	}

	_, err = tx.ExecContext(ctx, `INSERT INTO entities (id, tenant_id, entity_type, external_id, name) VALUES ($1, $2, 'host', 'spoof', 'Spoof')`,
		uuid.NewString(), tenantB,
	)
	if err == nil {
		t.Fatal("expected RLS error when Tenant A attempts to INSERT with Tenant B's tenant_id, got nil")
	}
}
