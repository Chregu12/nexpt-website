#!/usr/bin/env bash
# Auf dem Server als root: Ghost-Kern auf eine neue Version heben.
#   sudo /opt/ghost/scripts/update-core.sh 6.84.0
# Zurück: dieselbe Version-Zeile in .env auf die alte Nummer setzen und «docker compose up -d».
# Beachte: Datenbank-Migrationen laufen nur vorwärts. Für einen Rückschritt das Backup einspielen.
set -euo pipefail
version=${1:?Version, z.B. 6.84.0}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Ungültige Version" >&2; exit 1; }
cd /opt/ghost
bash "$(dirname "$0")/backup.sh"
sed -i "s/^GHOST_VERSION=.*/GHOST_VERSION=$version/" .env
docker compose pull ghost
docker compose up -d ghost
sleep 20
curl -fsS -o /dev/null http://127.0.0.1:2368/blog/ && echo "Ghost $version läuft."
