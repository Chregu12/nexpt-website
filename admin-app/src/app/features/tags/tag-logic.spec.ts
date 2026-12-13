import { describe, expect, it } from 'vitest';
import { emptyTagForm, tagPayload, tagToForm, validateTag } from './tag-logic';

describe('tag-logic', () => {
  it('validiert', () => {
    expect(validateTag(emptyTagForm())).toContain('Namen');
    expect(validateTag({ ...emptyTagForm(), name: 'A', slug: 'Ungültig Hier' })).toContain(
      'Adresse',
    );
    expect(validateTag({ ...emptyTagForm(), name: 'A', accentColor: 'rot' })).toContain(
      'Akzentfarbe',
    );
    expect(
      validateTag({ ...emptyTagForm(), name: 'A', accentColor: '#a1b2c3', slug: 'reisen' }),
    ).toBeNull();
  });
  it('baut den Datensatz', () => {
    const p = tagPayload({ ...emptyTagForm(), name: ' Reisen ', accentColor: '#a1b2c3' }, 'U');
    expect(p['name']).toBe('Reisen');
    expect(p['accent_color']).toBe('#A1B2C3');
    expect(p['description']).toBeNull();
    expect(p['slug']).toBeUndefined();
    expect(p['updated_at']).toBe('U');
  });
  it('liest Themen', () => {
    expect(tagToForm({ id: '1', name: 'N', slug: 's', description: null }).description).toBe('');
  });
});
