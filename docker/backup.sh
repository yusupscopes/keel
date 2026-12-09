#!/bin/sh
# Database backups for docker-compose.prod.yml: one gzipped dump a day in /backups,
# older than BACKUP_KEEP_DAYS deleted. `backup.sh now` takes one immediately.
set -eu
set -o pipefail

dump() {
  file="/backups/db-$(date -u +%Y%m%d-%H%M%S).sql.gz"
  pg_dump --clean --if-exists --no-owner -h postgres -U keel keel | gzip > "$file.tmp"
  mv "$file.tmp" "$file"
  find /backups -name 'db-*.sql.gz' -mtime "+${BACKUP_KEEP_DAYS:-14}" -delete
  echo "[backup] wrote $file ($(du -h "$file" | cut -f1))"
}

if [ "${1:-}" = "now" ]; then
  dump
  exit 0
fi

while true; do
  # Dump when the newest backup is older than 23 hours (or there is none), then check again hourly.
  if [ -z "$(find /backups -name 'db-*.sql.gz' -mmin -1380 | head -n 1)" ]; then
    dump || echo "[backup] failed, will retry in an hour"
  fi
  sleep 3600
done
