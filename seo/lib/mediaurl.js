// Normalisiert Bildadressen zu einem Schlüssel ohne Host, ohne Query und ohne
// Ghost-Grössen-/Formatvarianten: "/content/images/2026/10/x.png".
export function normalizeMediaUrl(input) {
  if (typeof input !== 'string') return '';
  let u = input.trim();
  if (!u || u.startsWith('data:') || u.startsWith('blob:')) return u;
  u = u.replace(/^__GHOST_URL__/, '');
  u = u.replace(/^(?:https?:)?\/\/[^/]+/i, '');
  u = u.replace(/[?#].*$/, '');
  u = u.replace(/\/size\/w\d+(?:h\d+)?\//, '/').replace(/\/format\/[a-z0-9]+\//i, '/');
  try {
    u = decodeURI(u);
  } catch {
    /* unverändert lassen */
  }
  if (u && !u.startsWith('/')) u = '/' + u;
  return u;
}

// Zerlegt ein srcset-Attribut in die enthaltenen Adressen.
export function srcsetUrls(srcset) {
  if (typeof srcset !== 'string') return [];
  return srcset
    .split(',')
    .map((part) => part.trim().split(/\s+/)[0])
    .filter(Boolean);
}
