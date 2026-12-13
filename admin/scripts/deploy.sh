#!/usr/bin/env bash
# Admin-Center auf den Server kopieren. Lokal ausführen.
#   NEXPT_HOST=ghostadmin@49.13.144.227 NEXPT_KEY=~/.ssh/<schluessel> admin/scripts/deploy.sh
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
host=${NEXPT_HOST:?NEXPT_HOST fehlt}; key=${NEXPT_KEY:?NEXPT_KEY fehlt}
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
tar -czf "$tmp/admin.tgz" -C "$repo/admin" index.html core modules assets
scp -q -i "$key" -o IdentitiesOnly=yes "$tmp/admin.tgz" "$host:/tmp/nexpt-admin.tgz"
ssh -i "$key" -o IdentitiesOnly=yes "$host" 'sudo bash -s' <<'REMOTE'
set -euo pipefail
new=$(mktemp -d /var/www/.nexpt-admin.XXXXXX)
tar -xzf /tmp/nexpt-admin.tgz -C "$new" --no-same-owner
chmod -R a+rX "$new"
[ -d /var/www/nexpt-admin ] && mv /var/www/nexpt-admin /var/www/.nexpt-admin.old
mv "$new" /var/www/nexpt-admin
rm -rf /var/www/.nexpt-admin.old /tmp/nexpt-admin.tgz
REMOTE
echo "Admin-Center eingespielt: https://nexpt.ch/admin-center/"
