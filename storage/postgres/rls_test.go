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

func TestRLSPhase4TopologyCorrelation(t *testing.T) {
	migratorDB := openPostgres(t, "HUMMINGBIRD_PG_MIGRATE_DSN", defaultPGMigrateDSN)
	appDB := openPostgres(t, "HUMMINGBIRD_PG_APP_DSN", defaultPGAppDSN)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	// 1. Unset / empty app.tenant_id must return 0 rows and reject INSERTs.
	for _, table := range []string{"incident_alerts", "connector_watermarks"} {
		var count int
		if err := appDB.QueryRowContext(ctx, `SELECT count(*) FROM `+table).Scan(&count); err != nil {
			t.Fatalf("select %s without app.tenant_id: %v", table, err)
		}
		if count != 0 {
			t.Fatalf("expected 0 rows in %s when app.tenant_id is unset, got %d", table, count)
		}
	}

	unsetTx, err := appDB.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("begin unset tx: %v", err)
	}
	if _, err := unsetTx.ExecContext(ctx, `SELECT set_config('app.tenant_id', $1, true)`, ""); err != nil {
		_ = unsetTx.Rollback()
		t.Fatalf("set empty app.tenant_id: %v", err)
	}
	if _, err := unsetTx.ExecContext(
		ctx,
		`INSERT INTO connector_watermarks (id, tenant_id, connector_kind, connector_name) VALUES ($1, $2, 'servicenow', 'unset-sn')`,
		uuid.NewString(), uuid.NewString(),
	); err == nil {
		_ = unsetTx.Rollback()
		t.Fatal("expected RLS error on connector_watermarks INSERT when app.tenant_id is empty, got nil")
	}
	_ = unsetTx.Rollback()

	unsetAlertTx, err := appDB.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("begin unset alert tx: %v", err)
	}
	if _, err := unsetAlertTx.ExecContext(ctx, `SELECT set_config('app.tenant_id', $1, true)`, ""); err != nil {
		_ = unsetAlertTx.Rollback()
		t.Fatalf("set empty app.tenant_id for incident_alerts: %v", err)
	}
	if _, err := unsetAlertTx.ExecContext(
		ctx,
		`INSERT INTO incident_alerts (id, tenant_id, incident_id, host_id, metric_name) VALUES ($1, $2, $3, 'host-unset', 'cpu.usage')`,
		uuid.NewString(), uuid.NewString(), uuid.NewString(),
	); err == nil {
		_ = unsetAlertTx.Rollback()
		t.Fatal("expected RLS error on incident_alerts INSERT when app.tenant_id is empty, got nil")
	}
	_ = unsetAlertTx.Rollback()

	// 2. Cross-tenant isolation between Tenant A and Tenant B.
	tenantA := uuid.NewString()
	tenantB := uuid.NewString()
	incidentA := uuid.NewString()
	incidentB := uuid.NewString()
	alertA := uuid.NewString()
	alertB := uuid.NewString()
	wmA := uuid.NewString()
	wmB := uuid.NewString()

	t.Cleanup(func() {
		cleanCtx, cleanCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanCancel()
		_, _ = migratorDB.ExecContext(cleanCtx, `DELETE FROM tenants WHERE id IN ($1, $2)`, tenantA, tenantB)
	})

	if _, err := migratorDB.ExecContext(ctx,
		`INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)`,
		tenantA, "Phase4 Tenant A", "p4-tenant-a-"+tenantA[:8],
		tenantB, "Phase4 Tenant B", "p4-tenant-b-"+tenantB[:8],
	); err != nil {
		t.Fatalf("migrator insert tenants: %v", err)
	}

	if _, err := migratorDB.ExecContext(ctx,
		`INSERT INTO incidents (id, tenant_id, title, status, severity) VALUES ($1, $2, 'Inc A', 'open', 'warning'), ($3, $4, 'Inc B', 'open', 'critical')`,
		incidentA, tenantA, incidentB, tenantB,
	); err != nil {
		t.Fatalf("migrator insert incidents: %v", err)
	}

	if _, err := migratorDB.ExecContext(ctx,
		`INSERT INTO incident_alerts (id, tenant_id, incident_id, host_id, metric_name, severity) VALUES ($1, $2, $3, 'host-a', 'cpu.usage', 'warning'), ($4, $5, $6, 'host-b', 'cpu.usage', 'critical')`,
		alertA, tenantA, incidentA, alertB, tenantB, incidentB,
	); err != nil {
		t.Fatalf("migrator insert incident_alerts: %v", err)
	}

	if _, err := migratorDB.ExecContext(ctx,
		`INSERT INTO connector_watermarks (id, tenant_id, connector_kind, connector_name, records_synced) VALUES ($1, $2, 'servicenow', 'sn-a', 3), ($3, $4, 'servicenow', 'sn-b', 5)`,
		wmA, tenantA, wmB, tenantB,
	); err != nil {
		t.Fatalf("migrator insert connector_watermarks: %v", err)
	}

	tx, err := appDB.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("begin app tx: %v", err)
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `SELECT set_config('app.tenant_id', $1, true)`, tenantA); err != nil {
		t.Fatalf("set_config tenantA: %v", err)
	}

	var ownAlerts, leakedAlerts int
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM incident_alerts WHERE id = $1`, alertA).Scan(&ownAlerts); err != nil {
		t.Fatalf("select tenantA incident_alert: %v", err)
	}
	if ownAlerts != 1 {
		t.Fatalf("expected Tenant A to see 1 own incident_alert, got %d", ownAlerts)
	}
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM incident_alerts WHERE id = $1`, alertB).Scan(&leakedAlerts); err != nil {
		t.Fatalf("select tenantB incident_alert: %v", err)
	}
	if leakedAlerts != 0 {
		t.Fatalf("cross-tenant leak: Tenant A saw %d incident_alerts from Tenant B", leakedAlerts)
	}

	var ownWMs, leakedWMs int
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM connector_watermarks WHERE id = $1`, wmA).Scan(&ownWMs); err != nil {
		t.Fatalf("select tenantA connector_watermark: %v", err)
	}
	if ownWMs != 1 {
		t.Fatalf("expected Tenant A to see 1 own connector_watermark, got %d", ownWMs)
	}
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM connector_watermarks WHERE id = $1`, wmB).Scan(&leakedWMs); err != nil {
		t.Fatalf("select tenantB connector_watermark: %v", err)
	}
	if leakedWMs != 0 {
		t.Fatalf("cross-tenant leak: Tenant A saw %d connector_watermarks from Tenant B", leakedWMs)
	}

	res, err := tx.ExecContext(ctx, `UPDATE incident_alerts SET host_id = 'pwned' WHERE id = $1`, alertB)
	if err != nil {
		t.Fatalf("update tenantB incident_alert: %v", err)
	}
	if n, _ := res.RowsAffected(); n != 0 {
		t.Fatalf("cross-tenant UPDATE on incident_alerts affected %d rows, want 0", n)
	}

	res, err = tx.ExecContext(ctx, `DELETE FROM connector_watermarks WHERE id = $1`, wmB)
	if err != nil {
		t.Fatalf("delete tenantB connector_watermark: %v", err)
	}
	if n, _ := res.RowsAffected(); n != 0 {
		t.Fatalf("cross-tenant DELETE on connector_watermarks affected %d rows, want 0", n)
	}

	if _, err := tx.ExecContext(ctx,
		`INSERT INTO connector_watermarks (id, tenant_id, connector_kind, connector_name) VALUES ($1, $2, 'servicenow', 'spoof-sn')`,
		uuid.NewString(), tenantB,
	); err == nil {
		t.Fatal("expected RLS error when Tenant A attempts to INSERT connector_watermarks for Tenant B, got nil")
	}

	if _, err := tx.ExecContext(ctx,
		`INSERT INTO incident_alerts (id, tenant_id, incident_id, host_id, metric_name) VALUES ($1, $2, $3, 'spoof-host', 'cpu.usage')`,
		uuid.NewString(), tenantB, incidentB,
	); err == nil {
		t.Fatal("expected RLS error when Tenant A attempts to INSERT incident_alerts for Tenant B, got nil")
	}
}
