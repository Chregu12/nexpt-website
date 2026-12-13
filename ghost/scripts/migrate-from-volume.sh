#!/usr/bin/env bash
# Einmalig, auf dem Server als root: Ghost aus dem Docker-Volume «ghost_content» in die getrennte
# Struktur unter /opt/ghost überführen. Vorher Backup, danach bleibt das alte Volume unberührt liegen.
# Verwendung: sudo bash migrate-from-volume.sh <pfad-zu-ghost/>
set -euo pipefail
src=${1:?Pfad zum entpackten ghost/-Ordner}
root=/opt/ghost
stamp=$(date +%Y%m%d-%H%M%S)
cd "$root"
set -a; . ./.env; set +a

mkdir -p backups
docker exec ghost-db-1 sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction ghost' | gzip > "backups/ghost-db-pre-split-$stamp.sql.gz"
tar -czf "backups/ghost-content-pre-split-$stamp.tgz" -C /var/lib/docker/volumes/ghost_content/_data .
cp compose.yaml "backups/compose.before-split-$stamp.yaml"

mkdir -p content custom/themes custom/settings
# Inhalt: alles ausser Themes und Routen (die kommen aus custom/)
for d in apps data files images logs media public; do
  [ -d "/var/lib/docker/volumes/ghost_content/_data/$d" ] && cp -a "/var/lib/docker/volumes/ghost_content/_data/$d" content/
done
mkdir -p content/themes content/settings
chown -R 1000:1000 content

cp -a "$src/routes.yaml" custom/routes.yaml
rm -rf custom/themes/nexpt-blog
cp -a "$src/../themes/nexpt-blog" custom/themes/nexpt-blog
# UID 1000 = Nutzer «node» im Ghost-Image. Gehört die Anpassung ihm, will der Entrypoint nichts mehr
# umschreiben (das würde an den schreibgeschützten Mounts scheitern). Schreiben kann Ghost trotzdem nicht.
chown -R 1000:1000 custom
find custom -type d -exec chmod 755 {} +; find custom -type f -exec chmod 644 {} +
echo "Struktur bereit. Backup: backups/*-$stamp*"
