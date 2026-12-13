#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
TARGET_FILE="${BACKUP_DIR}/ultranote_${TIMESTAMP}.sql.gz"
TMP_FILE="${TARGET_FILE}.tmp"

mkdir -p "${BACKUP_DIR}"

if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "${DATABASE_URL}" --no-owner --no-acl | gzip -c > "${TMP_FILE}"
else
  PGHOST="${PGHOST:-localhost}"
  PGPORT="${PGPORT:-5432}"
  PGUSER="${PGUSER:-ultranote}"
  PGDATABASE="${PGDATABASE:-ultranote}"
  pg_dump -h "${PGHOST}" -p "${PGPORT}" -U "${PGUSER}" -d "${PGDATABASE}" --no-owner --no-acl | gzip -c > "${TMP_FILE}"
fi

mv "${TMP_FILE}" "${TARGET_FILE}"
chmod 600 "${TARGET_FILE}"

find "${BACKUP_DIR}" -type f -name "*.sql.gz" -mtime +"${BACKUP_RETENTION_DAYS}" -delete

echo "Backup completed: ${TARGET_FILE}"
