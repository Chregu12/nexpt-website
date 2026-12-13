#!/usr/bin/env bash
# Anpassung (Theme + Routen) aus Git auf den Server bringen und Ghost neu starten.
# Inhalt und Datenbank werden nicht berührt. Lokal ausführen, nicht auf dem Server.
#   NEXPT_SSH="ssh -i ~/.ssh/key" NEXPT_HOST=ghostadmin@host ghost/scripts/deploy-custom.sh
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
host=${NEXPT_HOST:?NEXPT_HOST fehlt, z.B. ghostadmin@49.13.144.227}
key=${NEXPT_KEY:?NEXPT_KEY fehlt, Pfad zum SSH-Schlüssel}
ssh_opts=(-i "$key" -o IdentitiesOnly=yes)
stamp=$(date +%Y%m%d-%H%M%S)

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/custom/themes"
cp "$repo/ghost/routes.yaml" "$tmp/custom/routes.yaml"
cp -R "$repo/themes/nexpt-blog" "$tmp/custom/themes/nexpt-blog"
tar -czf "$tmp/custom.tgz" -C "$tmp" custom
scp -q "${ssh_opts[@]}" "$tmp/custom.tgz" "$host:/tmp/nexpt-custom.tgz"

ssh "${ssh_opts[@]}" "$host" "sudo bash -s" <<REMOTE
set -euo pipefail
cd /opt/ghost
tar -czf backups/custom-before-$stamp.tgz custom
rm -rf custom.new && mkdir custom.new
tar -xzf /tmp/nexpt-custom.tgz -C custom.new --strip-components=1
chown -R 1000:1000 custom.new
# Verzeichnisse, die in Containern gemountet sind, bleiben dieselben Inodes: Inhalt ersetzen, nicht den Ordner.
rsync -a --delete custom.new/ custom/
rm -rf custom.new /tmp/nexpt-custom.tgz
docker compose up -d --force-recreate ghost
REMOTE
echo "Anpassung eingespielt. Prüfung: https://nexpt.ch/blog/"
