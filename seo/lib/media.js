// Normalisierung von Bildadressen und Bereinigung von Medien-Metadaten.

/** "/content/images/size/w600/2026/10/x.png", "https://nexpt.ch/assets/x.webp?v=1", "__GHOST_URL__/content/..." -> Pfad ohne Host/Grössenvariante. */
export function normalizeMediaUrl(input) {
  if (typeof input !== 'string') return null;
  let u = input.trim();
  if (!u || u.length > 600) return null;
  u = u.replace(/^__GHOST_URL__/, '');
  u = u.replace(/^(https?:)?\/\/[^/]+/i, '');
  u = u.split('#')[0].split('?')[0];
  try { u = decodeURI(u); } catch { /* unverändert */ }
  if (!u.startsWith('/') || u.startsWith('//')) return null;
  if (/[\u0000-\u001f<>"\\]/.test(u) || u.includes('..')) return null;
  u = u.replace(/\/size\/w\d+(h\d+)?\//g, '/').replace(/\/format\/(webp|avif|png|jpe?g)\//g, '/');
  u = u.replace(/\/{2,}/g, '/');
  return u;
}

export const MEDIA_LIMITS = { alt: 300, title: 120, caption: 500, description: 1000 };

export function stripTags(s) {
  return String(s ?? '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[ \t]+/g, ' ').trim();
}

export function cleanMediaMeta(body) {
  const out = {};
  for (const [f, max] of Object.entries(MEDIA_LIMITS)) {
    const v = body[f];
    if (v !== undefined && typeof v !== 'string') return { error: `${f} muss Text sein` };
    const c = stripTags(v ?? '');
    if ([...c].length > max) return { error: `${f} ist zu lang (höchstens ${max} Zeichen)` };
    out[f] = c;
  }
  return { value: out };
}
