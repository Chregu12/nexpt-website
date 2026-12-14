#!/usr/bin/env bash
# Auf dem Server als root: Datenbank und Inhalt sichern. Anpassung und Kern brauchen kein Backup,
# sie liegen in Git beziehungsweise im Docker-Image.
set -euo pipefail
cd /opt/ghost
set -a; . ./.env; set +a
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p backups
docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction ghost' | gzip > "backups/db-$stamp.sql.gz"
tar -czf "backups/content-$stamp.tgz" -C content .
# Nur die letzten 14 Sicherungen je Art behalten
for kind in db content; do ls -1t backups/$kind-* 2>/dev/null | tail -n +15 | xargs -r rm --; done
echo "Backup: backups/db-$stamp.sql.gz, backups/content-$stamp.tgz"
