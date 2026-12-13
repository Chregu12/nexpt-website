import { h, toast } from '../core/ui.js';

const getSetting = (list, key) => list.find((s) => s.key === key)?.value;

function navEditor(title, hint, initial) {
  let rows = JSON.parse(initial || '[]');
  const body = h('div', { class: 'nav-rows' });
  function draw() {
    body.replaceChildren(...rows.map((r, i) => h('div', { class: 'nav-row' },
      h('input', { value: r.label, placeholder: 'Name', 'aria-label': 'Name', oninput: (e) => { r.label = e.target.value; } }),
      h('input', { value: r.url, placeholder: '/blog/ oder https://…', 'aria-label': 'Adresse', oninput: (e) => { r.url = e.target.value; } }),
      h('button', { class: 'btn small', disabled: i === 0, onclick: () => { [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; draw(); }, 'aria-label': 'Nach oben' }, '↑'),
      h('button', { class: 'btn small danger', onclick: () => { rows.splice(i, 1); draw(); }, 'aria-label': 'Entfernen' }, '✕'))));
  }
  draw();
  return {
    el: h('section', { class: 'box' }, h('h2', {}, title), h('p', { class: 'muted' }, hint), body,
      h('button', { class: 'btn small', onclick: () => { rows.push({ label: '', url: '' }); draw(); } }, '+ Eintrag')),
    value: () => JSON.stringify(rows.filter((r) => r.label.trim() && r.url.trim())),
  };
}

export default {
  id: 'design', title: 'Design', icon: 'design', order: 50,
  menu: [{ label: 'Navigation und Texte', route: 'design' }],
  routes: {
    design: async ({ api }) => {
      const [settings, custom] = await Promise.all([api.get('/settings/'), api.get('/custom_theme_settings/').catch(() => ({ custom_theme_settings: [] }))]);
      const S = settings.settings, C = custom.custom_theme_settings;
      const nav1 = navEditor('Hauptnavigation', 'Wird im Blog-Theme eingebunden, sobald es {{navigation}} verwendet. Das aktuelle Theme hat eine feste Navigation aus dem Hauptauftritt.', getSetting(S, 'navigation'));
      const nav2 = navEditor('Zweite Navigation', 'Meist leer.', getSetting(S, 'secondary_navigation'));
      const customInputs = C.map((c) => ({ c, el: h('input', { value: c.value ?? '', 'aria-label': c.key }) }));
      const accent = h('input', { type: 'color', value: getSetting(S, 'accent_color') || '#507a35' });
      const icon = h('input', { type: 'file', accept: 'image/png,image/x-icon,image/svg+xml' });
      let iconUrl = getSetting(S, 'icon');
      icon.onchange = async () => { try { iconUrl = (await api.upload(icon.files[0])).images[0].url; toast('Icon hochgeladen. Mit «Speichern» übernehmen.'); } catch (e) { toast(e.message, 'error'); } };
      return [
        h('div', { class: 'page-head' }, h('h1', {}, 'Design'),
          h('button', { class: 'btn primary', onclick: async () => {
            try {
              await api.put('/settings/', { settings: [
                { key: 'navigation', value: nav1.value() }, { key: 'secondary_navigation', value: nav2.value() },
                { key: 'accent_color', value: accent.value }, { key: 'icon', value: iconUrl }] });
              if (customInputs.length) await api.put('/custom_theme_settings/', { custom_theme_settings: customInputs.map(({ c, el }) => ({ key: c.key, value: el.value })) });
              toast('Design gespeichert.');
            } catch (e) { toast(e.message, 'error'); }
          } }, 'Speichern')),
        h('section', { class: 'box' }, h('h2', {}, 'Theme'),
          h('dl', { class: 'kv' }, h('dt', {}, 'Aktiv'), h('dd', {}, getSetting(S, 'active_theme')),
            h('dt', {}, 'Herkunft'), h('dd', {}, 'Git (themes/nexpt-blog). Das Theme wird nicht im Admin hochgeladen, sondern per Deploy eingespielt.'))),
        customInputs.length ? h('section', { class: 'box' }, h('h2', {}, 'Texte des Themes'),
          customInputs.map(({ c, el }) => h('label', { class: 'field' }, h('span', {}, c.description || c.key), el))) : null,
        nav1.el, nav2.el,
        h('section', { class: 'box' }, h('h2', {}, 'Akzentfarbe und Icon'),
          h('label', { class: 'field' }, h('span', {}, 'Akzentfarbe'), accent),
          h('label', { class: 'field' }, h('span', {}, 'Website-Icon (quadratisch, mind. 60 px)'), icon)),
      ];
    },
  },
};
