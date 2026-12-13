export const WEBHOOK_EVENTS: { value: string; label: string }[] = [
  { value: 'post.published', label: 'Beitrag veröffentlicht (post.published)' },
  {
    value: 'post.published.edited',
    label: 'Veröffentlichter Beitrag geändert (post.published.edited)',
  },
  { value: 'post.updated', label: 'Beitrag geändert (post.updated)' },
  { value: 'post.unpublished', label: 'Beitrag zurückgezogen (post.unpublished)' },
  { value: 'post.added', label: 'Beitrag erstellt (post.added)' },
  { value: 'post.deleted', label: 'Beitrag gelöscht (post.deleted)' },
  { value: 'page.published', label: 'Seite veröffentlicht (page.published)' },
  {
    value: 'page.published.edited',
    label: 'Veröffentlichte Seite geändert (page.published.edited)',
  },
  { value: 'page.unpublished', label: 'Seite zurückgezogen (page.unpublished)' },
  { value: 'page.deleted', label: 'Seite gelöscht (page.deleted)' },
  { value: 'tag.added', label: 'Thema erstellt (tag.added)' },
  { value: 'tag.edited', label: 'Thema geändert (tag.edited)' },
  { value: 'tag.deleted', label: 'Thema gelöscht (tag.deleted)' },
  { value: 'site.changed', label: 'Website geändert (site.changed)' },
];

/** Webhook-Ziele müssen https nutzen. Zugangsdaten in der Adresse sind nicht erlaubt. */
export function webhookUrlProblem(raw: string): string | null {
  const v = raw.trim();
  if (!v) return 'Gib eine Ziel-URL ein.';
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return 'Die Ziel-URL ist ungültig.';
  }
  if (u.protocol !== 'https:') return 'Die Ziel-URL muss mit https:// beginnen.';
  if (u.username || u.password)
    return 'Keine Zugangsdaten in der URL. Nutze stattdessen ein Geheimnis.';
  return null;
}

/** Ghost liefert Schlüssel als «id:geheimnis». Für die Anzeige verbergen wir das Geheimnis. */
export function maskKey(secret: string): string {
  const i = secret.indexOf(':');
  return i < 0 ? '•'.repeat(24) : secret.slice(0, i + 1) + '•'.repeat(24);
}

export function integrationNameProblem(name: string): string | null {
  const t = name.trim();
  if (!t) return 'Gib einen Namen ein.';
  if (t.length > 191) return 'Der Name ist zu lang.';
  return null;
}
