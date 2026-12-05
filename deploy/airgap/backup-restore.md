# Hummingbird Air-Gapped Backup & Restore Runbook

This runbook covers offline backup and disaster-recovery procedures for Hummingbird's stateful stores inside a disconnected Kubernetes / OpenShift cluster.

---

## 1. ClickHouse (`metrics_samples`, `logs`, `events`, rollups)

### Backup (Online, Consistent)
```bash
NAMESPACE=hummingbird
BACKUP_DATE=$(date -u +%Y%m%dT%H%M%SZ)

kubectl -n "${NAMESPACE}" exec statefulset/hummingbird-clickhouse -- \
  clickhouse-client --query "BACKUP DATABASE hummingbird TO Disk('backups', 'hummingbird-${BACKUP_DATE}.zip')"
```
Copy the archive out of the ClickHouse backup volume to air-gapped offline storage:
```bash
kubectl -n "${NAMESPACE}" cp \
  hummingbird-clickhouse-0:/var/lib/clickhouse/backups/hummingbird-${BACKUP_DATE}.zip \
  "./hummingbird-ch-${BACKUP_DATE}.zip"
sha256sum "./hummingbird-ch-${BACKUP_DATE}.zip" > "./hummingbird-ch-${BACKUP_DATE}.zip.sha256"
```

### Restore
```bash
sha256sum -c "./hummingbird-ch-${BACKUP_DATE}.zip.sha256"
kubectl -n "${NAMESPACE}" cp \
  "./hummingbird-ch-${BACKUP_DATE}.zip" \
  hummingbird-clickhouse-0:/var/lib/clickhouse/backups/hummingbird-${BACKUP_DATE}.zip
kubectl -n "${NAMESPACE}" exec statefulset/hummingbird-clickhouse -- \
  clickhouse-client --query "RESTORE DATABASE hummingbird FROM Disk('backups', 'hummingbird-${BACKUP_DATE}.zip')"
```

---

## 2. PostgreSQL + pgvector (`tenants`, `hosts`, `alerts`, `incidents`, `topology`, `embeddings`)

### Backup (`pg_dump` custom format)
```bash
NAMESPACE=hummingbird
BACKUP_DATE=$(date -u +%Y%m%dT%H%M%SZ)

kubectl -n "${NAMESPACE}" exec statefulset/hummingbird-postgres -- \
  pg_dump -U hummingbird_app -d hummingbird -Fc --no-owner > "./hummingbird-pg-${BACKUP_DATE}.dump"
sha256sum "./hummingbird-pg-${BACKUP_DATE}.dump" > "./hummingbird-pg-${BACKUP_DATE}.dump.sha256"
```

### Restore
```bash
sha256sum -c "./hummingbird-pg-${BACKUP_DATE}.dump.sha256"
kubectl -n "${NAMESPACE}" exec -i statefulset/hummingbird-postgres -- \
  pg_restore -U hummingbird_app -d hummingbird --clean --if-exists < "./hummingbird-pg-${BACKUP_DATE}.dump"
```

---

## 3. SeaweedFS (S3 Object Store for Cold Archives & Agent Bundles)

*(Standard profile only; skipped in `lite` profile.)*

### Backup
1. Quiesce cold-tier writes or snapshot the PVC (`seaweedfs-data`).
2. Copy `/data` or sync the S3 buckets (`hummingbird-archives`, `hummingbird-models`) to offline media:
```bash
kubectl -n "${NAMESPACE}" exec statefulset/hummingbird-seaweedfs -- \
  tar -czf - /data > "./hummingbird-seaweedfs-${BACKUP_DATE}.tar.gz"
sha256sum "./hummingbird-seaweedfs-${BACKUP_DATE}.tar.gz" > "./hummingbird-seaweedfs-${BACKUP_DATE}.tar.gz.sha256"
```

### Restore
```bash
sha256sum -c "./hummingbird-seaweedfs-${BACKUP_DATE}.tar.gz.sha256"
kubectl -n "${NAMESPACE}" scale statefulset/hummingbird-seaweedfs --replicas=0
# Mount PVC or restore /data before scaling back to 1
kubectl -n "${NAMESPACE}" scale statefulset/hummingbird-seaweedfs --replicas=1
```
