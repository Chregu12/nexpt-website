import type { Tag } from '../../core/models';
import { slugify } from '../posts/content-logic';

export interface TagForm {
  name: string;
  slug: string;
  description: string;
  featureImage: string;
  accentColor: string;
  metaTitle: string;
  metaDescription: string;
}

export const emptyTagForm = (): TagForm => ({
  name: '',
  slug: '',
  description: '',
  featureImage: '',
  accentColor: '',
  metaTitle: '',
  metaDescription: '',
});

export const tagToForm = (t: Tag): TagForm => ({
  name: t.name,
  slug: t.slug,
  description: t.description ?? '',
  featureImage: t.feature_image ?? '',
  accentColor: t.accent_color ?? '',
  metaTitle: t.meta_title ?? '',
  metaDescription: t.meta_description ?? '',
});

export function validateTag(f: TagForm): string | null {
  if (!f.name.trim()) return 'Bitte gib einen Namen ein.';
  if (f.slug && slugify(f.slug) !== f.slug)
    return 'Die Adresse darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten.';
  if (f.accentColor && !/^#[0-9a-f]{6}$/i.test(f.accentColor))
    return 'Die Akzentfarbe muss wie #1a2b3c aussehen.';
  if (f.description.length > 500) return 'Die Beschreibung darf höchstens 500 Zeichen lang sein.';
  if (f.metaTitle.length > 300) return 'Der Meta-Titel darf höchstens 300 Zeichen lang sein.';
  if (f.metaDescription.length > 500)
    return 'Die Meta-Beschreibung darf höchstens 500 Zeichen lang sein.';
  return null;
}

const n = (s: string) => (s.trim() ? s.trim() : null);
export function tagPayload(f: TagForm, updatedAt?: string): Record<string, unknown> {
  const rec: Record<string, unknown> = {
    name: f.name.trim(),
    description: n(f.description),
    feature_image: n(f.featureImage),
    accent_color: f.accentColor.trim() ? f.accentColor.trim().toUpperCase() : null,
    meta_title: n(f.metaTitle),
    meta_description: n(f.metaDescription),
  };
  if (f.slug.trim()) rec['slug'] = f.slug.trim();
  if (updatedAt) rec['updated_at'] = updatedAt;
  return rec;
}
