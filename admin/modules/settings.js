import { h, toast } from '../core/ui.js';

const FIELDS = [
  ['title', 'Titel der Website', 'input'],
  ['description', 'Beschreibung', 'textarea'],
  ['locale', 'Sprache', 'select', [['de-CH', 'Deutsch (Schweiz)'], ['de', 'Deutsch'], ['en', 'English']]],
  ['timezone', 'Zeitzone', 'input'],
  ['meta_title', 'Titel für Suchmaschinen (optional)', 'input'],
  ['meta_description', 'Beschreibung für Suchmaschinen (optional)', 'textarea'],
  ['codeinjection_head', 'Code im Kopfbereich (nur für Fortgeschrittene)', 'textarea'],
];

export default {
  id: 'settings', title: 'Einstellungen', icon: 'settings', order: 90,
  menu: [{ label: 'Allgemein', route: 'settings' }],
  routes: {
    settings: async ({ api }) => {
      const S = (await api.get('/settings/')).settings;
      const inputs = FIELDS.map(([key, label, kind, opts]) => {
        const v = S.find((s) => s.key === key)?.value ?? '';
        const el = kind === 'select' ? h('select', {}, opts.map(([o, l]) => h('option', { value: o, selected: o === v }, l)))
          : kind === 'textarea' ? h('textarea', { rows: 3 }, v) : h('input', { value: v });
        return { key, el, field: h('label', { class: 'field' }, h('span', {}, label), el) };
      });
      return [
        h('div', { class: 'page-head' }, h('h1', {}, 'Einstellungen'),
          h('button', { class: 'btn primary', onclick: async () => {
            try { await api.put('/settings/', { settings: inputs.map(({ key, el }) => ({ key, value: el.value.trim?.() ?? el.value })) }); toast('Einstellungen gespeichert.'); }
            catch (e) { toast(e.message, 'error'); } } }, 'Speichern')),
        h('section', { class: 'box narrow' }, inputs.map((i) => i.field)),
      ];
    },
  },
};
