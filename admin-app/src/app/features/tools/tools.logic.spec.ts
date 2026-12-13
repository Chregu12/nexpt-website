import { describe, it, expect } from 'vitest';
import { exportFileName, parseActions, parseThemes } from './tools.logic';

describe('tools.logic', () => {
  it('liest Themes mit Meldungen', () => {
    const t = parseThemes({
      themes: [
        {
          name: 'a',
          active: true,
          package: { version: '1.0' },
          warnings: [{ rule: 'R', details: 'Text <code>x</code>' }],
        },
        { name: 'b' },
      ],
    });
    expect(t[0].messages).toEqual([{ level: 'warning', text: 'R: Text x' }]);
    expect(t[1].active).toBe(false);
    expect(parseThemes(null)).toEqual([]);
  });
  it('liest Aktionen', () => {
    const a = parseActions({
      actions: [
        {
          id: '1',
          event: 'deleted',
          resource_type: 'post',
          context: '{"primary_name":"Titel"}',
          created_at: 'x',
          actor: { name: 'Anna' },
        },
      ],
    });
    expect(a[0]).toMatchObject({
      event: 'gelöscht',
      type: 'Beitrag',
      name: 'Titel',
      actor: 'Anna',
    });
  });
  it('Dateiname', () => {
    expect(exportFileName(new Date('2026-12-13T10:00:00Z'))).toBe('nexpt-export-2026-12-13.json');
  });
});
