/** Typen für den SEO-Dienst (REST-Vertrag unter /seo-api/v1). */
export type Light = 'good' | 'ok' | 'bad' | 'none';
export type ItemStatus = 'good' | 'ok' | 'bad';
export type PageKind = 'site' | 'ghost-post' | 'ghost-page';

export interface SeoFields {
  focusKeyphrase: string;
  metaTitle: string;
  metaDescription: string;
  canonical: string;
  noindex: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
}

export interface PageScores {
  seo: Light;
  readability: Light;
  analyzedAt: string | null;
}

export interface SeoPageItem {
  key: string;
  kind: PageKind;
  url: string;
  title: string;
  status: string;
  seo: SeoFields;
  scores: PageScores;
  appliedAt: string | null;
}

export interface SeoCurrent {
  title: string;
  metaDescription: string;
  canonical: string;
  h1: number | string;
  wordCount: number;
}

export interface SeoEntry {
  key: string;
  seo: SeoFields;
  current: SeoCurrent | null;
}

export interface AnalysisItem {
  id: string;
  status: ItemStatus;
  title: string;
  text: string;
  /** Zusammengefasste Prüfungen (nur im Panel erzeugt). */
  children?: AnalysisItem[];
}

export interface AnalysisGroup {
  score: number | string | null;
  items: AnalysisItem[];
}

export interface AnalysisStats {
  words: number;
  sentences?: number;
  paragraphs?: number;
  fleschDe?: number;
  avgSentenceWords?: number;
  keyphraseCount?: number;
  keyphraseDensity?: number;
  images?: number;
  imagesWithoutAlt?: number;
  internalLinks?: number;
  externalLinks?: number;
  headings?: { h1: number; h2: number; h3: number };
}

export interface SocialCard {
  title?: string;
  description?: string;
  image?: string;
  [k: string]: string | undefined;
}

export interface AnalysisResult {
  seo: AnalysisGroup;
  readability: AnalysisGroup;
  stats: AnalysisStats;
  snippet?: { title: string; url: string; description: string };
  social?: { og?: SocialCard; twitter?: SocialCard };
}

export interface AnalyzeRequest {
  key?: string;
  url?: string;
  html?: string;
  title?: string;
  metaDescription?: string;
  slug?: string;
  focusKeyphrase?: string;
  locale?: 'de';
}

export interface ApplyTarget {
  label: string;
  url?: string;
  changed: number;
  error?: string;
}
export interface ApplyResult {
  connector: string;
  targets: ApplyTarget[];
}

export interface ConnectorInfo {
  id: string;
  title: string;
  ready: boolean;
  detail?: string;
  capabilities?: string[];
}

export interface HealthInfo {
  ok: boolean;
  version?: string;
  connectors: ConnectorInfo[];
}

export function emptySeo(): SeoFields {
  return {
    focusKeyphrase: '',
    metaTitle: '',
    metaDescription: '',
    canonical: '',
    noindex: false,
    ogTitle: '',
    ogDescription: '',
    ogImage: '',
    twitterTitle: '',
    twitterDescription: '',
    twitterImage: '',
  };
}
