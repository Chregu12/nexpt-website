import { h, toast, confirmDialog } from '../core/ui.js';

export default {
  id: 'tags', title: 'Themen', icon: 'tags', order: 25, hidden: true,
  routes: {
    tags: async ({ api }) => {
      let tags = (await api.get('/tags/?limit=all&include=count.posts&order=name%20asc')).tags;
      const body = h('tbody', {});
      const name = h('input', { placeholder: 'Neues Thema', 'aria-label': 'Name' });
      function draw() {
        body.replaceChildren(...(tags.length ? tags.map(row) : [h('tr', {}, h('td', { colspan: 4, class: 'muted' }, 'Noch keine Themen.'))]));
      }
      function row(t) {
        const n = h('input', { value: t.name }), s = h('input', { value: t.slug }), d = h('input', { value: t.description || '', placeholder: 'Beschreibung' });
        return h('tr', {}, h('td', {}, n), h('td', {}, s), h('td', {}, d),
          h('td', { class: 'end' }, h('small', { class: 'muted' }, `${t.count?.posts ?? 0} · `),
            h('button', { class: 'btn small', onclick: async () => {
              try { const r = await api.put(`/tags/${t.id}/`, { tags: [{ name: n.value, slug: s.value, description: d.value || null, updated_at: t.updated_at }] }); Object.assign(t, r.tags[0]); toast('Gespeichert.'); }
              catch (e) { toast(e.message, 'error'); } } }, 'Speichern'),
            h('button', { class: 'btn small danger', onclick: async () => {
              if (!(await confirmDialog(`Thema «${t.name}» löschen? Die Beiträge bleiben erhalten.`))) return;
              await api.del(`/tags/${t.id}/`); tags = tags.filter((x) => x.id !== t.id); draw(); } }, 'Löschen')));
      }
      draw();
      return [
        h('div', { class: 'page-head' }, h('h1', {}, 'Themen'), h('a', { class: 'btn', href: '#/posts' }, '← Beiträge')),
        h('form', { class: 'toolbar', onsubmit: async (e) => {
          e.preventDefault(); if (!name.value.trim()) return;
          try { const r = await api.post('/tags/', { tags: [{ name: name.value.trim() }] }); tags.push({ ...r.tags[0], count: { posts: 0 } }); name.value = ''; draw(); toast('Thema angelegt.'); }
          catch (ex) { toast(ex.message, 'error'); } } }, name, h('button', { class: 'btn primary', type: 'submit' }, 'Anlegen')),
        h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Name', 'Adresse', 'Beschreibung', 'Beiträge'].map((t) => h('th', {}, t)))), body),
        h('p', { class: 'muted' }, 'Themen erscheinen im Blog unter /blog/thema/<adresse>/.'),
      ];
    },
  },
};
