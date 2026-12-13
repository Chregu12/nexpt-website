// Reine Logik für Beiträge und Seiten (ohne Angular), damit sie sich einfach testen lässt.
import type { Content, ContentStatus, ContentType } from '../../core/models';

export const STATUS_LABEL: Record<string, string> = {
  published: 'Veröffentlicht',
  draft: 'Entwurf',
  scheduled: 'Geplant',
  sent: 'Versendet',
};
export const TYPE_LABEL = {
  posts: {
    one: 'Beitrag',
    many: 'Beiträge',
    neu: 'Neuer Beitrag',
    other: 'Seite',
    otherType: 'pages' as ContentType,
  },
  pages: {
    one: 'Seite',
    many: 'Seiten',
    neu: 'Neue Seite',
    other: 'Beitrag',
    otherType: 'posts' as ContentType,
  },
};
export const ORDERS: { value: string; label: string }[] = [
  { value: 'updated_at desc', label: 'Zuletzt geändert' },
  { value: 'published_at desc', label: 'Neueste zuerst' },
  { value: 'published_at asc', label: 'Älteste zuerst' },
  { value: 'title asc', label: 'Titel A bis Z' },
  { value: 'title desc', label: 'Titel Z bis A' },
];

const KG_RE = /<!--kg-card|class="kg-/;
export const hasGhostCards = (html?: string | null) => !!html && KG_RE.test(html);

/** Zieladresse auf der Website: Seiten unter /<slug>/, Beiträge unter /blog/<slug>/. */
export const targetPath = (type: ContentType, slug: string) =>
  type === 'pages' ? `/${slug}/` : `/blog/${slug}/`;

export function plainText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&[a-z0-9#]+;/gi, 'x')
    .replace(/\s+/g, ' ')
    .trim();
}
export function wordCount(html: string): number {
  const t = plainText(html || '');
  return t ? t.split(' ').length : 0;
}
/** Lesezeit in Minuten bei 200 Wörtern pro Minute; 0 bei leerem Text. */
export function readingMinutes(words: number): number {
  return words <= 0 ? 0 : Math.max(1, Math.round(words / 200));
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const isSafeUrl = (u: string) => /^(https?:\/\/|\/|mailto:|#)/i.test(u.trim());
export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const pad = (n: number) => String(n).padStart(2, '0');
/** ISO-Zeit in Ortszeit für <input type="datetime-local">. */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

/** Länge eines SEO-Feldes bewerten: ok, nah am Limit oder zu lang. */
export function seoLevel(len: number, max: number): 'empty' | 'ok' | 'warn' | 'bad' {
  if (len === 0) return 'empty';
  if (len > max) return 'bad';
  return len > max * 0.9 ? 'warn' : 'ok';
}

// ---- Liste: NQL-Filter ----
export const nqlQuote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
export interface ListFilter {
  status: string;
  tag: string;
  author: string;
  q: string;
}
export function buildListFilter(f: ListFilter): string {
  const parts = [f.status ? `status:${f.status}` : 'status:[published,draft,scheduled]'];
  if (f.tag) parts.push(`tag:${nqlQuote(f.tag)}`);
  if (f.author) parts.push(`authors:${nqlQuote(f.author)}`);
  if (f.q.trim()) parts.push(`title:~${nqlQuote(f.q.trim())}`);
  return parts.join('+');
}

// ---- Editor ----
export interface TagRef {
  id?: string;
  name: string;
  slug?: string;
}
export interface EditorForm {
  title: string;
  slug: string;
  status: ContentStatus;
  publishedAt: string;
  excerpt: string;
  featureImage: string;
  featureImageAlt: string;
  featureImageCaption: string;
  featured: boolean;
  visibility: string;
  tags: TagRef[];
  authors: string[];
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogImage: string;
  ogTitle: string;
  ogDescription: string;
  twitterImage: string;
  twitterTitle: string;
  twitterDescription: string;
  codeHead: string;
  codeFoot: string;
  template: string;
  html: string;
}

export function emptyForm(): EditorForm {
  return {
    title: '',
    slug: '',
    status: 'draft',
    publishedAt: '',
    excerpt: '',
    featureImage: '',
    featureImageAlt: '',
    featureImageCaption: '',
    featured: false,
    visibility: 'public',
    tags: [],
    authors: [],
    metaTitle: '',
    metaDescription: '',
    canonicalUrl: '',
    ogImage: '',
    ogTitle: '',
    ogDescription: '',
    twitterImage: '',
    twitterTitle: '',
    twitterDescription: '',
    codeHead: '',
    codeFoot: '',
    template: '',
    html: '',
  };
}

export function formFromContent(c: Content): EditorForm {
  return {
    title: c.title ?? '',
    slug: c.slug ?? '',
    status: c.status,
    publishedAt: c.status === 'draft' ? '' : toLocalInput(c.published_at),
    excerpt: c.custom_excerpt ?? '',
    featureImage: c.feature_image ?? '',
    featureImageAlt: c.feature_image_alt ?? '',
    featureImageCaption: c.feature_image_caption ?? '',
    featured: !!c.featured,
    visibility: c.visibility || 'public',
    tags: (c.tags ?? []).map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
    authors: (c.authors ?? []).map((a) => a.id),
    metaTitle: c.meta_title ?? '',
    metaDescription: c.meta_description ?? '',
    canonicalUrl: c.canonical_url ?? '',
    ogImage: c.og_image ?? '',
    ogTitle: c.og_title ?? '',
    ogDescription: c.og_description ?? '',
    twitterImage: c.twitter_image ?? '',
    twitterTitle: c.twitter_title ?? '',
    twitterDescription: c.twitter_description ?? '',
    codeHead: c.codeinjection_head ?? '',
    codeFoot: c.codeinjection_foot ?? '',
    template: c.custom_template ?? '',
    html: c.html ?? '',
  };
}

/** Gibt eine Fehlermeldung zurück oder null, wenn das Formular gespeichert werden darf. */
export function validateForm(f: EditorForm, type: ContentType): string | null {
  if (!f.title.trim()) return 'Bitte gib einen Titel ein.';
  if (f.status === 'scheduled') {
    if (!f.publishedAt) return 'Für «Geplant» brauchst du ein Datum.';
    if (new Date(f.publishedAt).getTime() <= Date.now())
      return 'Das Datum für «Geplant» muss in der Zukunft liegen.';
  }
  if (f.slug && slugify(f.slug) !== f.slug)
    return 'Die Adresse darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten.';
  if (f.canonicalUrl && !/^https?:\/\//i.test(f.canonicalUrl))
    return 'Die kanonische Adresse muss mit https:// beginnen.';
  if (!f.authors.length)
    return `Wähle mindestens einen Autor für ${type === 'pages' ? 'die Seite' : 'den Beitrag'}.`;
  return null;
}

const n = (s: string) => (s.trim() ? s.trim() : null);

export interface PayloadOpts {
  type: ContentType;
  htmlTouched: boolean;
  baseline?: EditorForm | null;
  updatedAt?: string;
}
/** Baut den Datensatz für POST/PUT. HTML kommt nur mit, wenn der Text geändert wurde. */
export function buildPayload(f: EditorForm, o: PayloadOpts): Record<string, unknown> {
  const rec: Record<string, unknown> = {
    title: f.title.trim(),
    custom_excerpt: n(f.excerpt),
    feature_image: n(f.featureImage),
    feature_image_alt: f.featureImage ? n(f.featureImageAlt) : null,
    feature_image_caption: f.featureImage ? n(f.featureImageCaption) : null,
    featured: f.featured,
    visibility: f.visibility,
    authors: f.authors.map((id) => ({ id })),
    meta_title: n(f.metaTitle),
    meta_description: n(f.metaDescription),
    canonical_url: n(f.canonicalUrl),
    og_image: n(f.ogImage),
    og_title: n(f.ogTitle),
    og_description: n(f.ogDescription),
    twitter_image: n(f.twitterImage),
    twitter_title: n(f.twitterTitle),
    twitter_description: n(f.twitterDescription),
    codeinjection_head: n(f.codeHead),
    codeinjection_foot: n(f.codeFoot),
    custom_template: n(f.template),
  };
  if (f.slug.trim()) rec['slug'] = f.slug.trim();
  if (f.status !== 'sent') rec['status'] = f.status;
  if (f.status === 'scheduled') rec['published_at'] = fromLocalInput(f.publishedAt);
  else if (f.status === 'published' && f.publishedAt && f.publishedAt !== o.baseline?.publishedAt)
    rec['published_at'] = fromLocalInput(f.publishedAt);
  if (o.type === 'posts') rec['tags'] = f.tags.map((t) => (t.id ? { id: t.id } : { name: t.name }));
  if (o.htmlTouched) rec['html'] = f.html;
  if (o.updatedAt) rec['updated_at'] = o.updatedAt;
  return rec;
}

// ---- Lokaler Zwischenspeicher ----
export interface LocalDraft {
  at: number;
  base: string;
  form: EditorForm;
}
export const draftKey = (type: ContentType, id: string | null | undefined) =>
  `nx-admin-draft:${type}:${id || 'new'}`;
export function parseDraft(raw: string | null): LocalDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as LocalDraft;
    return d && typeof d.at === 'number' && d.form && typeof d.form.title === 'string'
      ? { ...d, form: { ...emptyForm(), ...d.form } }
      : null;
  } catch {
    return null;
  }
}
