#!/usr/bin/env bash
# Admin-Center bauen, auf den Server kopieren und den Medienindex neu erzeugen. Lokal ausführen.
#   NEXPT_HOST=ghostadmin@49.13.144.227 NEXPT_KEY=~/.ssh/<schluessel> admin-app/scripts/deploy.sh
# Der Medienindex liest den Angular-Release und den Ghost-Inhalt. Nach jedem Website-Deploy erneut ausführen:
#   NEXPT_HOST=… NEXPT_KEY=… admin-app/scripts/deploy.sh --index-only
set -euo pipefail
app=$(cd "$(dirname "$0")/.." && pwd)
host=${NEXPT_HOST:?NEXPT_HOST fehlt}; key=${NEXPT_KEY:?NEXPT_KEY fehlt}
ssh_opts=(-i "$key" -o IdentitiesOnly=yes)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

if [[ ${1:-} != --index-only ]]; then
  (cd "$app" && npx ng build >/dev/null)
  tar -czf "$tmp/admin.tgz" -C "$app/dist/nexpt-admin/browser" .
  scp -q "${ssh_opts[@]}" "$tmp/admin.tgz" "$host:/tmp/nexpt-admin.tgz"
fi
scp -q "${ssh_opts[@]}" "$app/scripts/build-media-index.py" "$host:/tmp/build-media-index.py"

ssh "${ssh_opts[@]}" "$host" "sudo bash -s -- ${1:-}" <<'REMOTE'
set -euo pipefail
mode=${1:-}
if [[ $mode != --index-only ]]; then
  new=$(mktemp -d /var/www/.nexpt-admin.XXXXXX)
  tar -xzf /tmp/nexpt-admin.tgz -C "$new" --no-same-owner
  mkdir -p "$new/data"
  [ -d /var/www/nexpt-admin/data ] && cp -a /var/www/nexpt-admin/data/. "$new/data/" || true
  chmod -R a+rX "$new"
  [ -d /var/www/nexpt-admin ] && mv /var/www/nexpt-admin /var/www/.nexpt-admin.old
  mv "$new" /var/www/nexpt-admin
  rm -rf /var/www/.nexpt-admin.old /tmp/nexpt-admin.tgz
fi
mkdir -p /var/www/nexpt-admin/data
python3 /tmp/build-media-index.py --angular /var/www/nexpt-angular/current --ghost-content /opt/ghost/content --out /var/www/nexpt-admin/data/media-index.json
chmod -R a+rX /var/www/nexpt-admin/data
rm -f /tmp/build-media-index.py
REMOTE
echo "Admin-Center eingespielt: https://nexpt.ch/admin-center/"
