export interface NavItem {
  label: string;
  url: string;
}

export const SOCIAL_KEYS = [
  'facebook',
  'twitter',
  'linkedin',
  'instagram',
  'youtube',
  'mastodon',
  'bluesky',
  'threads',
  'tiktok',
] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];
export const SOCIAL_LABELS: Record<SocialKey, string> = {
  facebook: 'Facebook',
  twitter: 'X (Twitter)',
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  youtube: 'YouTube',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  threads: 'Threads',
  tiktok: 'TikTok',
};

export function parseNav(raw: unknown): NavItem[] {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw;
    return Array.isArray(v)
      ? v.map((x) => ({ label: String(x?.label ?? ''), url: String(x?.url ?? '') }))
      : [];
  } catch {
    return [];
  }
}

/** Entfernt ganz leere Zeilen und schreibt das JSON, das Ghost erwartet. */
export function serializeNav(items: NavItem[]): string {
  return JSON.stringify(
    items
      .filter((i) => i.label.trim() || i.url.trim())
      .map((i) => ({ label: i.label.trim(), url: i.url.trim() })),
  );
}

/** Gültig: relativ mit «/» oder «#» am Anfang, oder http(s)://, mailto:, tel:. */
export function isValidNavUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return false;
  if (/\s/.test(u)) return false;
  if (u.startsWith('/') && !u.startsWith('//')) return true;
  if (u.startsWith('#')) return true;
  if (/^https?:\/\/[^/\s]+/i.test(u)) return true;
  return /^(mailto|tel):.+/i.test(u);
}

/** Pro Zeile eine Fehlermeldung oder null. Ganz leere Zeilen sind erlaubt (sie werden verworfen). */
export function navErrors(items: NavItem[]): (string | null)[] {
  return items.map((i) => {
    if (!i.label.trim() && !i.url.trim()) return null;
    if (!i.label.trim()) return 'Gib einen Namen ein.';
    if (!i.url.trim()) return 'Gib eine Adresse ein.';
    if (!isValidNavUrl(i.url))
      return i.url.trim().startsWith('//') || !/^[a-z]+:/i.test(i.url.trim())
        ? 'Relative Adressen müssen mit / beginnen, zum Beispiel /blog/.'
        : 'Die Adresse ist ungültig.';
    return null;
  });
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [x] = copy.splice(from, 1);
  copy.splice(to, 0, x);
  return copy;
}

export function isHttpsUrl(v: string): boolean {
  return /^https:\/\/[^/\s]+/i.test(v.trim());
}
export function isHexColor(v: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(v);
}

export interface CustomSetting {
  id?: string;
  key: string;
  type: 'text' | 'select' | 'boolean' | 'color' | 'image' | string;
  description?: string;
  default?: unknown;
  value: unknown;
  options?: string[];
  group?: string;
  visibility?: string;
}
