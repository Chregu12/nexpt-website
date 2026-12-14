#!/usr/bin/env bash
set -euo pipefail
umask 022

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

release_id=${1:?Release identifier required}
archive_checksum=${2:?Release checksum required}
[[ "$release_id" =~ ^[0-9a-f]{40}-[0-9]+-[0-9]+$ ]] || fail "Invalid release identifier"
[[ "$archive_checksum" =~ ^[0-9a-f]{64}$ ]] || fail "Invalid archive checksum"

deploy_root=${NEXPT_ANGULAR_ROOT:-/var/www/nexpt-angular}
site_url=${NEXPT_ANGULAR_SITE_URL:-https://nexpt.ch}
archive="$deploy_root/.upload-$release_id.tar.gz"
release_dir="$deploy_root/releases/$release_id"
bundles_dir="$deploy_root/bundles"
current_link="$deploy_root/current"

exec 9>"$deploy_root/.deploy.lock"
flock -w 45 9
stage_dir=$(mktemp -d "$deploy_root/.release.XXXXXXXX")

cleanup() {
  local status=$?
  if (( status != 0 )) && [[ $(readlink -- "$current_link") == "$release_dir" ]]; then
    if mv -Tf -- "$stage_dir/previous" "$current_link"; then
      printf 'Restored the previous Nexpt Angular release.\n' >&2
    else
      printf 'Could not restore the previous release. Inspect %s and %s.\n' "$current_link" "$stage_dir" >&2
      exit "$status"
    fi
  fi
  rm -f -- "$archive"
  rm -rf -- "$stage_dir"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

[[ -L "$current_link" && -d "$current_link" ]] || fail "An active Nexpt Angular release is required"
[[ ! -e "$release_dir" && ! -L "$release_dir" ]] || fail "Release already exists"
ln -s -- "$(readlink -- "$current_link")" "$stage_dir/previous"

printf '%s  %s\n' "$archive_checksum" "$archive" | sha256sum --check
site_dir="$stage_dir/site"
mkdir -- "$site_dir"
tar -xzf "$archive" -C "$site_dir" --no-same-owner --no-same-permissions

public_files=(
  home/index.html
  work/funktionen/index.html
  work/hr/index.html
  work/outline/index.html
  work/integration/index.html
  work/einsatzbereiche/index.html
  work/faq/index.html
  work/wer-wir-sind/index.html
  work/kontakt/index.html
  work/kontakt/danke/index.html
  work/arbeitsweise/index.html
  work/entwicklung/index.html
  playbook/uomf-playbook.pdf
  llms.txt
  llms-full.txt
  sitemap-pages.xml
  sitemap.xml
  search-index.json
  knowledge-base.json
)
for path in "${public_files[@]}"; do
  [[ -s "$site_dir/$path" ]] || fail "Release file missing: $path"
done

shopt -s nullglob
entry_scripts=("$site_dir"/main-*.js)
entry_styles=("$site_dir"/styles-*.css)
(( ${#entry_scripts[@]} && ${#entry_styles[@]} )) || fail "Angular entry bundles missing"

mkdir -p -- "$deploy_root/releases" "$bundles_dir"
for bundle in "${entry_scripts[@]}" "$site_dir"/chunk-*.js "${entry_styles[@]}"; do
  destination="$bundles_dir/${bundle##*/}"
  if [[ -e "$destination" ]]; then
    cmp -s -- "$bundle" "$destination" || fail "Existing bundle has different content: ${bundle##*/}"
  else
    install -m 0644 -- "$bundle" "$stage_dir/bundle"
    mv -T -- "$stage_dir/bundle" "$destination"
  fi
done

mv -T -- "$site_dir" "$release_dir"
ln -s -- "$release_dir" "$stage_dir/next"
mv -Tf -- "$stage_dir/next" "$current_link"

for path in "${public_files[@]}" "${entry_scripts[@]##*/}" "${entry_styles[@]##*/}"; do
  url_path=${path%index.html}
  if [[ "$path" == home/index.html ]]; then url_path=home; fi
  url="${site_url%/}/$url_path?deploy=$release_id"
  curl --fail --silent --show-error --compressed --max-time 10 --retry 2 \
    --header 'Cache-Control: no-cache' --output "$stage_dir/public-response" "$url"
  cmp -s -- "$release_dir/$path" "$stage_dir/public-response" || fail "Live content differs: $url"
done

# Best effort: gespeicherte SEO-Overrides auf den neuen Release anwenden.
# Darf den Release nicht scheitern lassen (Container fehlt, Dienst gestoppt, Zeitlimit).
if command -v docker >/dev/null 2>&1; then
  # Der SEO-Dienst läuft als UID 10001 und muss die HTML-Dateien des neuen Releases schreiben dürfen.
  chown -R 10001:10001 -- "$release_dir" 2>/dev/null || true
  seo_output=$(timeout 60 docker exec nexpt-seo node cli.js apply-website 2>&1 | tail -n 5) || true
  printf 'SEO apply-website: %s\n' "${seo_output:-no output}"
fi || true

printf 'Nexpt Angular release %s is live.\n' "$release_id"
