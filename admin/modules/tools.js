import { h, toast } from '../core/ui.js';

const CHECKS = [
  ['/home', 'Startseite'], ['/work/hr/', 'Nexpt HR'], ['/blog/', 'Blog'], ['/blog/rss/', 'RSS-Feed'],
  ['/sitemap.xml', 'Sitemap'], ['/favicon.ico', 'Favicon'], ['/llms.txt', 'llms.txt'],
];

export default {
  id: 'tools', title: 'Werkzeuge', icon: 'tools', order: 80,
  menu: [{ label: 'Systemstatus und Export', route: 'tools' }],
  routes: {
    tools: async ({ api }) => {
      const list = h('ul', { class: 'plain checks' });
      const run = async () => {
        list.replaceChildren();
        for (const [path, label] of CHECKS) {
          const li = h('li', {}, h('span', { class: 'pill' }, '…'), ` ${label} `, h('small', { class: 'muted' }, path));
          list.append(li);
          try {
            const r = await fetch(path, { method: 'GET', cache: 'no-store', redirect: 'follow' });
            li.firstChild.textContent = String(r.status); li.firstChild.className = 'pill ' + (r.ok ? 'published' : 'draft');
          } catch { li.firstChild.textContent = 'Fehler'; li.firstChild.className = 'pill draft'; }
        }
      };
      run();
      return [
        h('div', { class: 'page-head' }, h('h1', {}, 'Werkzeuge')),
        h('section', { class: 'box' }, h('h2', {}, 'Systemstatus'), list, h('button', { class: 'btn small', onclick: run }, 'Erneut prüfen')),
        h('section', { class: 'box' }, h('h2', {}, 'Inhalt exportieren'),
          h('p', { class: 'muted' }, 'Lädt Beiträge, Seiten, Themen und Einstellungen als JSON herunter. Bilder sind nicht enthalten. Das vollständige Backup läuft auf dem Server mit /opt/ghost/scripts/backup.sh.'),
          h('button', { class: 'btn', onclick: async () => {
            try {
              const r = await fetch('/ghost/api/admin/db/', { credentials: 'same-origin', headers: { 'Accept-Version': 'v6.0' } });
              if (!r.ok) throw new Error(`Fehler ${r.status}`);
              const a = h('a', { href: URL.createObjectURL(await r.blob()), download: `nexpt-export-${new Date().toISOString().slice(0, 10)}.json` });
              document.body.append(a); a.click(); a.remove(); toast('Export gestartet.');
            } catch (e) { toast(e.message, 'error'); } } }, 'Export herunterladen')),
        h('section', { class: 'box' }, h('h2', {}, 'Weitere Bereiche'),
          h('ul', { class: 'plain' },
            h('li', {}, h('a', { href: '/ghost/#/settings/integrations', target: '_blank', rel: 'noopener' }, 'Integrationen und API-Schlüssel ↗')),
            h('li', {}, h('a', { href: '/ghost/#/settings/code-injection', target: '_blank', rel: 'noopener' }, 'Code-Injektion ↗')),
            h('li', {}, h('a', { href: '/ghost/#/settings/migration', target: '_blank', rel: 'noopener' }, 'Import und Export im Ghost-Editor ↗')))),
      ];
    },
  },
};
