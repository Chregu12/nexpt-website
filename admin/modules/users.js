import { h, date } from '../core/ui.js';

export default {
  id: 'users', title: 'Benutzer', icon: 'users', order: 60,
  menu: [{ label: 'Alle Benutzer', route: 'users' }],
  routes: {
    users: async ({ api, state }) => {
      const res = await api.get('/users/?limit=all&include=roles,count.posts');
      return [
        h('div', { class: 'page-head' }, h('h1', {}, 'Benutzer'), h('a', { class: 'btn', href: '/ghost/#/settings/staff', target: '_blank', rel: 'noopener' }, 'Einladen im Ghost-Editor ↗')),
        h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Name', 'E-Mail', 'Rolle', 'Beiträge', 'Letzte Anmeldung'].map((t) => h('th', {}, t)))),
          h('tbody', {}, res.users.map((u) => h('tr', {},
            h('td', {}, h('span', { class: 'strong' }, u.name), u.id === state.user.id ? h('small', { class: 'muted' }, ' (du)') : null),
            h('td', {}, u.email), h('td', {}, (u.roles || []).map((r) => r.name).join(', ')), h('td', {}, String(u.count?.posts ?? 0)), h('td', { class: 'muted' }, date(u.last_seen)))))),
        h('p', { class: 'muted' }, 'Einladungen gehen per E-Mail raus. Solange auf dem Server kein SMTP eingerichtet ist, bleibt das beim Hinweis im Ghost-Editor.'),
      ];
    },
  },
};
