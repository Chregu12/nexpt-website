// Gerüst des Admin-Centers: lädt die Module aus modules/manifest.json, baut das Menü und routet per Hash.
// Ein Modul ist eine Datei mit `export default { id, title, icon, order, menu, routes }`, siehe README.md.
import { api } from './api.js';
import { h, toast, icons } from './ui.js';

const root = document.getElementById('app');
const state = { user: null, modules: [], routes: [], site: null };

async function loadModules() {
  const manifest = await (await fetch('./modules/manifest.json', { cache: 'no-cache' })).json();
  const loaded = [];
  for (const entry of manifest.modules) {
    try {
      const mod = (await import(new URL('../modules/' + entry.path.replace('./', ''), import.meta.url).href)).default;
      loaded.push(mod);
    } catch (e) {
      console.error('Modul nicht ladbar:', entry.id, e);
      toast(`Modul «${entry.id}» konnte nicht geladen werden.`, 'error');
    }
  }
  state.modules = loaded.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  state.routes = state.modules.flatMap((m) =>
    Object.entries(m.routes || {}).map(([pattern, render]) => ({ pattern, render, module: m })));
}

function match(pattern, path) {
  const p = pattern.split('/'), q = path.split('/');
  if (p.length !== q.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(q[i]);
    else if (p[i] !== q[i]) return null;
  }
  return params;
}

export const navigate = (path) => { location.hash = '#/' + path; };

function renderLogin(message) {
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true, autofocus: true });
  const pw = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'error', role: 'alert' }, message || '');
  const form = h('form', { class: 'login-card', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    try { await api.login(email.value, pw.value); await start(); }
    catch (ex) { err.textContent = ex.code === 'VERIFICATION_REQUIRED' || /verif/i.test(ex.message)
      ? 'Ghost verlangt eine Bestätigung per E-Mail. Bitte einmal unter /ghost/ anmelden.' : ex.message; }
  } },
    h('a', { class: 'brand', href: '/home' }, 'nexpt', h('span', {}, '.')),
    h('h1', {}, 'Admin-Center'),
    h('label', {}, 'E-Mail', email), h('label', {}, 'Passwort', pw), err,
    h('button', { class: 'btn primary', type: 'submit' }, 'Anmelden'));
  root.className = 'login'; root.replaceChildren(form);
}

function renderShell() {
  root.className = 'shell';
  const nav = h('nav', { class: 'sidebar', 'aria-label': 'Admin-Navigation' },
    h('a', { class: 'brand', href: '#/dashboard' }, 'nexpt', h('span', {}, '.'), h('small', {}, 'Admin')));
  const list = h('ul', {});
  for (const m of state.modules) {
    if (m.hidden) continue;
    const first = (m.menu && m.menu[0]?.route) || Object.keys(m.routes || {})[0];
    const item = h('li', { 'data-module': m.id },
      h('a', { href: '#/' + first, class: 'top' }, h('i', { html: icons[m.icon] || icons.tools }), h('span', {}, m.title)));
    if (m.menu?.length > 1) {
      item.append(h('ul', { class: 'sub' }, m.menu.map((s) => h('li', {}, h('a', { href: '#/' + s.route, 'data-route': s.route }, s.label)))));
    }
    list.append(item);
  }
  nav.append(list,
    h('div', { class: 'side-foot' },
      h('a', { href: '/blog/', target: '_blank', rel: 'noopener' }, 'Blog ansehen ↗'),
      h('a', { href: '/ghost/', target: '_blank', rel: 'noopener' }, 'Ghost-Editor ↗')));
  const top = h('header', { class: 'topbar' },
    h('button', { class: 'menu-toggle', 'aria-label': 'Menü', onclick: () => root.classList.toggle('nav-open') }, '☰'),
    h('span', { class: 'site' }, state.site?.title || 'Nexpt'),
    h('span', { class: 'grow' }),
    h('span', { class: 'who' }, state.user.name),
    h('button', { class: 'btn small', onclick: async () => { await api.logout().catch(() => {}); state.user = null; renderLogin(); } }, 'Abmelden'));
  root.replaceChildren(nav, h('div', { class: 'main' }, top, h('main', { id: 'view', tabindex: '-1' })));
}

async function route() {
  const path = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const view = document.getElementById('view');
  if (!view) return;
  root.classList.remove('nav-open');
  let found = null;
  for (const r of state.routes) { const p = match(r.pattern, path); if (p) { found = { ...r, params: p }; break; } }
  document.querySelectorAll('.sidebar li').forEach((li) => li.classList.toggle('current', li.dataset.module === found?.module.id));
  document.querySelectorAll('.sidebar .sub a').forEach((a) => a.classList.toggle('on', a.dataset.route === path));
  view.replaceChildren(h('p', { class: 'muted' }, 'Lädt …'));
  if (!found) { view.replaceChildren(h('h1', {}, 'Seite nicht gefunden'), h('p', {}, h('a', { href: '#/dashboard' }, 'Zum Dashboard'))); return; }
  document.title = `${found.module.title} · Nexpt Admin-Center`;
  try {
    const content = await found.render({ api, params: found.params, navigate, toast, state, query: new URLSearchParams(location.search) });
    view.replaceChildren(...[].concat(content));
    view.focus({ preventScroll: true });
  } catch (e) {
    if (e.status === 401 || e.status === 403) { state.user = null; renderLogin('Die Sitzung ist abgelaufen.'); return; }
    view.replaceChildren(h('h1', {}, 'Das hat nicht geklappt'), h('p', { class: 'error' }, e.message));
  }
}

async function start() {
  try { state.user = await api.me(); } catch { state.user = null; }
  if (!state.user) { renderLogin(); return; }
  state.site = (await api.get('/settings/').catch(() => null))?.settings?.reduce((o, s) => (o[s.key] = s.value, o), {}) || {};
  if (!state.modules.length) await loadModules();
  renderShell();
  await route();
}

addEventListener('hashchange', () => { if (state.user) route(); });
start();
