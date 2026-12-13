import { h, date } from '../core/ui.js';

const stat = (n, label, href) => h('a', { class: 'stat', href }, h('b', {}, String(n)), h('span', {}, label));

export default {
  id: 'dashboard', title: 'Dashboard', icon: 'dashboard', order: 10,
  routes: {
    dashboard: async ({ api, state }) => {
      const [posts, pages, tags, users, site] = await Promise.all([
        api.get('/posts/?limit=all&fields=id,title,status,updated_at,published_at'),
        api.get('/pages/?limit=all&fields=id,status'),
        api.get('/tags/?limit=all&fields=id'),
        api.get('/users/?limit=all&fields=id'),
        api.get('/site/').catch(() => null),
      ]);
      const p = posts.posts, count = (a, s) => a.filter((x) => x.status === s).length;
      const latest = [...p].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 6);
      return [
        h('div', { class: 'page-head' }, h('h1', {}, `Hallo ${state.user.name.split(' ')[0]}`), h('a', { class: 'btn primary', href: '#/posts/new' }, 'Neuer Beitrag')),
        h('div', { class: 'stats' },
          stat(count(p, 'published'), 'Beiträge veröffentlicht', '#/posts'),
          stat(count(p, 'draft'), 'Entwürfe', '#/posts'),
          stat(pages.pages.length, 'Seiten', '#/pages'),
          stat(tags.tags.length, 'Themen', '#/tags'),
          stat(users.users.length, 'Benutzer', '#/users')),
        h('div', { class: 'cols' },
          h('section', { class: 'box' }, h('h2', {}, 'Zuletzt bearbeitet'),
            latest.length ? h('ul', { class: 'plain' }, latest.map((x) => h('li', {}, h('a', { href: `#/posts/edit/${x.id}` }, x.title), h('small', { class: 'muted' }, ` ${date(x.updated_at)}`))))
              : h('p', { class: 'muted' }, 'Noch keine Beiträge. Fang mit dem ersten an.')),
          h('section', { class: 'box' }, h('h2', {}, 'Schnellzugriff'),
            h('ul', { class: 'plain' },
              h('li', {}, h('a', { href: '#/posts/new' }, 'Beitrag schreiben')),
              h('li', {}, h('a', { href: '#/media' }, 'Bilder hochladen')),
              h('li', {}, h('a', { href: '#/design' }, 'Navigation und Blog-Titel ändern')),
              h('li', {}, h('a', { href: '#/tools' }, 'Systemstatus und Export')))),
          h('section', { class: 'box' }, h('h2', {}, 'System'),
            h('dl', { class: 'kv' },
              h('dt', {}, 'Ghost'), h('dd', {}, site?.site?.version || '–'),
              h('dt', {}, 'Website'), h('dd', {}, h('a', { href: site?.site?.url || '/', target: '_blank', rel: 'noopener' }, site?.site?.url || '/')),
              h('dt', {}, 'Theme'), h('dd', {}, state.site?.active_theme || '–')))),
      ];
    },
  },
};
