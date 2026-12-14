import { describe, expect, it } from 'vitest';
import {
  buildListFilter,
  buildPayload,
  draftKey,
  emptyForm,
  formFromContent,
  hasGhostCards,
  parseDraft,
  readingMinutes,
  seoLevel,
  slugify,
  targetPath,
  toLocalInput,
  fromLocalInput,
  validateForm,
  wordCount,
  nqlQuote,
} from './content-logic';

const form = (p: Partial<ReturnType<typeof emptyForm>> = {}) => ({
  ...emptyForm(),
  title: 'Hallo',
  authors: ['a1'],
  ...p,
});

describe('content-logic', () => {
  it('erkennt Ghost-Karten', () => {
    expect(hasGhostCards('<p>x</p><!--kg-card-begin: html-->')).toBe(true);
    expect(hasGhostCards('<figure class="kg-card kg-image-card">')).toBe(true);
    expect(hasGhostCards('<p>Text</p>')).toBe(false);
  });
  it('zählt Wörter und Lesezeit', () => {
    expect(wordCount('<p>Eins <b>zwei</b></p><p>drei&nbsp;vier</p>')).toBe(4);
    expect(wordCount('')).toBe(0);
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(50)).toBe(1);
    expect(readingMinutes(1000)).toBe(5);
  });
  it('erzeugt Slugs mit Umlauten', () => {
    expect(slugify('Grüezi Wörld, Straße!')).toBe('grueezi-woerld-strasse');
  });
  it('trennt Zieladressen', () => {
    expect(targetPath('pages', 'kontakt')).toBe('/kontakt/');
    expect(targetPath('posts', 'hallo')).toBe('/blog/hallo/');
  });
  it('wandelt lokale Zeit um', () => {
    const iso = '2026-05-04T10:30:00.000Z';
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(toLocalInput(null)).toBe('');
  });
  it('bewertet SEO-Längen', () => {
    expect(seoLevel(0, 60)).toBe('empty');
    expect(seoLevel(30, 60)).toBe('ok');
    expect(seoLevel(58, 60)).toBe('warn');
    expect(seoLevel(70, 60)).toBe('bad');
  });
  it('baut Listenfilter und maskiert Anführungszeichen', () => {
    expect(buildListFilter({ status: '', tag: '', author: '', q: '' })).toBe(
      'status:[published,draft,scheduled]',
    );
    expect(buildListFilter({ status: 'draft', tag: 'reisen', author: 'ich', q: "it's" })).toBe(
      "status:draft+tag:'reisen'+authors:'ich'+title:~'it\\'s'",
    );
    expect(nqlQuote("a'b")).toBe("'a\\'b'");
  });
  it('validiert das Formular', () => {
    expect(validateForm(form({ title: ' ' }), 'posts')).toContain('Titel');
    expect(validateForm(form({ authors: [] }), 'posts')).toContain('Autor');
    expect(validateForm(form({ status: 'scheduled' }), 'posts')).toContain('Datum');
    expect(
      validateForm(form({ status: 'scheduled', publishedAt: '2000-01-01T10:00' }), 'posts'),
    ).toContain('Zukunft');
    expect(validateForm(form({ slug: 'Falsch Hier' }), 'posts')).toContain('Adresse');
    expect(validateForm(form({ canonicalUrl: 'x' }), 'posts')).toContain('https');
    expect(validateForm(form(), 'posts')).toBeNull();
  });
  it('sendet HTML nur bei Änderung', () => {
    const f = form({ html: '<p>x</p>', tags: [{ id: 't1', name: 'A' }, { name: 'Neu' }] });
    expect(buildPayload(f, { type: 'posts', htmlTouched: false })['html']).toBeUndefined();
    expect(buildPayload(f, { type: 'posts', htmlTouched: true })['html']).toBe('<p>x</p>');
    expect(buildPayload(f, { type: 'posts', htmlTouched: false })['tags']).toEqual([
      { id: 't1' },
      { name: 'Neu' },
    ]);
    expect(buildPayload(f, { type: 'pages', htmlTouched: false })['tags']).toBeUndefined();
    expect(
      buildPayload(f, { type: 'posts', htmlTouched: false, updatedAt: 'U' })['updated_at'],
    ).toBe('U');
  });
  it('leere Felder werden null, Alt-Text nur mit Bild', () => {
    const p = buildPayload(form({ featureImageAlt: 'alt', excerpt: ' ' }), {
      type: 'posts',
      htmlTouched: false,
    });
    expect(p['custom_excerpt']).toBeNull();
    expect(p['feature_image_alt']).toBeNull();
    expect(p['slug']).toBeUndefined();
  });
  it('sendet Datum bei Veröffentlicht nur bei Änderung', () => {
    const base = form({ status: 'published', publishedAt: '2026-01-01T10:00' });
    expect(
      buildPayload(base, { type: 'posts', htmlTouched: false, baseline: base })['published_at'],
    ).toBeUndefined();
    expect(
      buildPayload(
        { ...base, publishedAt: '2026-01-02T10:00' },
        { type: 'posts', htmlTouched: false, baseline: base },
      )['published_at'],
    ).toBeTruthy();
  });
  it('liest Zwischenspeicher robust', () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft('kaputt')).toBeNull();
    expect(parseDraft(JSON.stringify({ at: 1, base: 'x', form: { title: 'T' } }))?.form.slug).toBe(
      '',
    );
    expect(draftKey('posts', null)).toBe('nx-admin-draft:posts:new');
  });
  it('übernimmt Felder aus Ghost', () => {
    const f = formFromContent({
      id: '1',
      title: 'T',
      slug: 's',
      status: 'draft',
      updated_at: 'u',
      tags: [{ id: 't', name: 'N', slug: 'n' }],
      authors: [{ id: 'a', name: 'A', slug: 'a' }],
      meta_title: 'M',
    });
    expect(f.tags[0].id).toBe('t');
    expect(f.authors).toEqual(['a']);
    expect(f.metaTitle).toBe('M');
  });
});
