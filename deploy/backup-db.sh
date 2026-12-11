#!/usr/bin/env bash
# Daily database dump on the VPS. Cron (crontab -e of the deploy user):
#   30 3 * * * /opt/xapierdalai/backup-db.sh >> /opt/xapierdalai/backups/backup.log 2>&1
# Keeps 14 days in /opt/xapierdalai/backups. These copies sit on the same disk – also copy them
# off the VPS (e.g. rclone to object storage), see deploy/README.md.
# Restore: gunzip -c backups/<file>.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U xapierdalai -d xapierdalai
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p backups
stamp=$(date +%Y-%m-%d_%H%M)
docker compose -f docker-compose.prod.yml exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' \
  | gzip > "backups/xapierdalai_$stamp.sql.gz.part"
mv "backups/xapierdalai_$stamp.sql.gz.part" "backups/xapierdalai_$stamp.sql.gz"
find backups -name 'xapierdalai_*.sql.gz' -mtime +14 -delete
echo "$(date -Iseconds) backup ok: xapierdalai_$stamp.sql.gz"
