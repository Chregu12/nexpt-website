// Schmale Typen für die Ghost-Admin-API. Felder, die nur selten gebraucht werden, bleiben optional.
export interface Tag {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  feature_image?: string | null;
  accent_color?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  updated_at?: string;
  count?: { posts: number };
}
export interface Author {
  id: string;
  name: string;
  slug: string;
  email?: string;
  profile_image?: string | null;
  bio?: string | null;
  website?: string | null;
  status?: string;
  last_seen?: string | null;
  roles?: { id: string; name: string }[];
  count?: { posts: number };
}
export type ContentStatus = 'published' | 'draft' | 'scheduled' | 'sent';
export interface Content {
  id: string;
  uuid?: string;
  title: string;
  slug: string;
  status: ContentStatus;
  html?: string | null;
  url?: string;
  custom_excerpt?: string | null;
  feature_image?: string | null;
  feature_image_alt?: string | null;
  feature_image_caption?: string | null;
  featured?: boolean;
  visibility?: string;
  published_at?: string | null;
  updated_at: string;
  created_at?: string;
  tags?: Tag[];
  authors?: Author[];
  primary_tag?: Tag | null;
  meta_title?: string | null;
  meta_description?: string | null;
  canonical_url?: string | null;
  og_image?: string | null;
  og_title?: string | null;
  og_description?: string | null;
  twitter_image?: string | null;
  twitter_title?: string | null;
  twitter_description?: string | null;
  codeinjection_head?: string | null;
  codeinjection_foot?: string | null;
  custom_template?: string | null;
  reading_time?: number;
}
export interface Setting {
  key: string;
  value: unknown;
}
export type ContentType = 'posts' | 'pages';
