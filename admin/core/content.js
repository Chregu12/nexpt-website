// Gemeinsame Listen- und Editoransicht für Beiträge (posts) und Seiten (pages).
import { h, date, toast, confirmDialog, sanitize } from './ui.js';

const LABEL = {
  posts: { one: 'Beitrag', many: 'Beiträge', neu: 'Neuer Beitrag', empty: 'Noch keine Beiträge.', pub: (p) => `/blog/${p.slug}/` },
  pages: { one: 'Seite', many: 'Seiten', neu: 'Neue Seite', empty: 'Noch keine Seiten.', pub: (p) => `/${p.slug}/` },
};
const STATUS = { published: 'Veröffentlicht', draft: 'Entwurf', scheduled: 'Geplant', sent: 'Versendet' };

export async function renderList(ctx, type) {
  const L = LABEL[type];
  let filter = 'all', query = '';
  const body = h('tbody', {});
  const count = h('span', { class: 'muted' });
  const box = h('input', { type: 'search', placeholder: `${L.many} durchsuchen`, 'aria-label': 'Suchen', oninput: (e) => { query = e.target.value.toLowerCase(); draw(); } });
  let items = [];

  const res = await ctx.api.get(`/${type}/?limit=all&include=tags,authors&order=updated_at%20desc&filter=status:[published,draft,scheduled]`);
  items = res[type];

  const tabs = h('ul', { class: 'subsubsub' });
  function drawTabs() {
    const n = (s) => (s === 'all' ? items.length : items.filter((i) => i.status === s).length);
    tabs.replaceChildren(...[['all', 'Alle'], ['published', 'Veröffentlicht'], ['draft', 'Entwürfe'], ['scheduled', 'Geplant']]
      .filter(([k]) => k === 'all' || n(k))
      .map(([k, l]) => h('li', {}, h('button', { class: 'link' + (filter === k ? ' on' : ''), onclick: () => { filter = k; draw(); } }, `${l} (${n(k)})`))));
  }
  function draw() {
    drawTabs();
    const rows = items.filter((i) => (filter === 'all' || i.status === filter) && i.title.toLowerCase().includes(query));
    count.textContent = `${rows.length} ${rows.length === 1 ? L.one : L.many}`;
    body.replaceChildren(...(rows.length ? rows.map(row) : [h('tr', {}, h('td', { colspan: 5, class: 'muted' }, L.empty))]));
  }
  function row(p) {
    return h('tr', {},
      h('td', {}, h('a', { class: 'strong', href: `#/${type}/edit/${p.id}` }, p.title || '(ohne Titel)'),
        h('div', { class: 'row-actions' },
          h('a', { href: `#/${type}/edit/${p.id}` }, 'Bearbeiten'),
          p.status === 'published' ? h('a', { href: L.pub(p), target: '_blank', rel: 'noopener' }, 'Ansehen') : null,
          h('button', { class: 'link danger', onclick: async () => {
            if (!(await confirmDialog(`«${p.title}» wirklich löschen? Das lässt sich nicht rückgängig machen.`))) return;
            await ctx.api.del(`/${type}/${p.id}/`); items = items.filter((x) => x.id !== p.id); draw(); toast(`${L.one} gelöscht.`);
          } }, 'Löschen'))),
      h('td', {}, (p.authors || []).map((a) => a.name).join(', ')),
      h('td', {}, type === 'posts' ? (p.tags || []).map((t) => t.name).join(', ') || '–' : (p.slug ? `/${p.slug}/` : '')),
      h('td', {}, h('span', { class: `pill ${p.status}` }, STATUS[p.status] || p.status)),
      h('td', { class: 'muted' }, date(p.status === 'published' ? p.published_at : p.updated_at)));
  }
  draw();
  return [
    h('div', { class: 'page-head' }, h('h1', {}, L.many), h('a', { class: 'btn primary', href: `#/${type}/new` }, L.neu)),
    h('div', { class: 'toolbar' }, tabs, h('span', { class: 'grow' }), count, box),
    h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Titel', 'Autor', type === 'posts' ? 'Themen' : 'Adresse', 'Status', 'Datum'].map((t) => h('th', {}, t)))), body),
  ];
}

export async function renderEdit(ctx, type) {
  const L = LABEL[type];
  const id = ctx.params.id;
  const isNew = !id;
  let post = { title: '', slug: '', status: 'draft', custom_excerpt: '', feature_image: '', tags: [], html: '' };
  if (!isNew) post = (await ctx.api.get(`/${type}/${id}/?formats=html&include=tags`))[type][0];
  const allTags = type === 'posts' ? (await ctx.api.get('/tags/?limit=all')).tags : [];

  const f = {
    title: h('input', { class: 'title-input', value: post.title, placeholder: `${L.one}-Titel`, 'aria-label': 'Titel' }),
    slug: h('input', { value: post.slug, placeholder: 'wird aus dem Titel erzeugt' }),
    status: h('select', {}, [['draft', 'Entwurf'], ['published', 'Veröffentlicht'], ['scheduled', 'Geplant']].map(([v, l]) => h('option', { value: v, selected: post.status === v }, l))),
    when: h('input', { type: 'datetime-local', value: post.published_at ? new Date(post.published_at).toISOString().slice(0, 16) : '' }),
    excerpt: h('textarea', { rows: 3, maxlength: 300 }, post.custom_excerpt || ''),
    image: h('input', { type: 'url', value: post.feature_image || '', placeholder: 'https://nexpt.ch/content/images/…' }),
    tags: h('input', { value: (post.tags || []).map((t) => t.name).join(', '), list: 'tag-list', placeholder: 'Thema 1, Thema 2' }),
  };
  const editor = h('div', { class: 'editor', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Inhalt' });
  editor.innerHTML = sanitize(post.html);
  const source = h('textarea', { class: 'source', hidden: true, rows: 18, spellcheck: 'false' });
  let bodyDirty = isNew, viaSource = false;
  editor.addEventListener('input', () => { bodyDirty = true; });
  source.addEventListener('input', () => { bodyDirty = true; });

  const cmd = (c, v) => { editor.focus(); document.execCommand(c, false, v); bodyDirty = true; };
  const tool = (label, fn, title) => h('button', { type: 'button', class: 'tool', title: title || label, 'aria-label': title || label, onclick: fn }, label);
  const toolbar = h('div', { class: 'toolbar-edit', role: 'toolbar', 'aria-label': 'Formatierung' },
    tool('F', () => cmd('bold'), 'Fett'), tool('K', () => cmd('italic'), 'Kursiv'),
    tool('H2', () => cmd('formatBlock', 'h2'), 'Überschrift 2'), tool('H3', () => cmd('formatBlock', 'h3'), 'Überschrift 3'), tool('¶', () => cmd('formatBlock', 'p'), 'Absatz'),
    tool('• Liste', () => cmd('insertUnorderedList')), tool('1. Liste', () => cmd('insertOrderedList')), tool('❝', () => cmd('formatBlock', 'blockquote'), 'Zitat'),
    tool('Link', () => { const u = prompt('Adresse (https://…)'); if (u && /^(https?:|\/|mailto:)/.test(u)) cmd('createLink', u); }),
    tool('Bild', async () => {
      const inp = h('input', { type: 'file', accept: 'image/*' });
      inp.onchange = async () => { try { const r = await ctx.api.upload(inp.files[0]); cmd('insertImage', r.images[0].url); } catch (e) { toast(e.message, 'error'); } };
      inp.click();
    }),
    h('span', { class: 'grow' }),
    tool('HTML', () => {
      viaSource = !viaSource;
      if (viaSource) { source.value = editor.innerHTML; } else { editor.innerHTML = sanitize(source.value); }
      source.hidden = !viaSource; editor.hidden = viaSource;
    }, 'HTML ein/aus'));

  const lock = !isNew && post.html && /<!--kg-card|class="kg-/.test(post.html);
  const note = !isNew ? h('p', { class: 'note' },
    lock ? 'Dieser Inhalt enthält Ghost-Karten (Galerie, Lesezeichen, Schaltflächen). Der einfache Editor kann sie verändern. Für solche Inhalte besser ' : 'Reicher Inhalt mit Karten lässt sich im ',
    h('a', { href: `/ghost/#/editor/${type === 'posts' ? 'post' : 'page'}/${id}`, target: '_blank', rel: 'noopener' }, 'Ghost-Editor ↗'), lock ? ' bearbeiten.' : ' bearbeiten.') : null;

  async function save(forceStatus) {
    const title = f.title.value.trim();
    if (!title) { toast('Bitte einen Titel eingeben.', 'error'); f.title.focus(); return; }
    const status = forceStatus || f.status.value;
    const rec = { title, status, custom_excerpt: f.excerpt.value.trim() || null, feature_image: f.image.value.trim() || null };
    if (f.slug.value.trim()) rec.slug = f.slug.value.trim();
    if (status === 'scheduled') {
      if (!f.when.value) { toast('Für «Geplant» ein Datum wählen.', 'error'); return; }
      rec.published_at = new Date(f.when.value).toISOString();
    }
    if (type === 'posts') rec.tags = f.tags.value.split(',').map((s) => s.trim()).filter(Boolean).map((name) => ({ name }));
    if (bodyDirty) rec.html = viaSource ? source.value : editor.innerHTML;
    const q = bodyDirty ? '?source=html' : '';
    try {
      let res;
      if (isNew) res = await ctx.api.post(`/${type}/${q}`, { [type]: [rec] });
      else { rec.updated_at = post.updated_at; res = await ctx.api.put(`/${type}/${id}/${q}`, { [type]: [rec] }); }
      toast(`${L.one} gespeichert.`);
      if (isNew) ctx.navigate(`${type}/edit/${res[type][0].id}`); else { post = res[type][0]; f.status.value = post.status; }
    } catch (e) { toast(e.message, 'error'); }
  }

  const field = (label, el, hint) => h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
  return [
    h('div', { class: 'page-head' }, h('h1', {}, isNew ? L.neu : `${L.one} bearbeiten`), h('a', { href: `#/${type}`, class: 'btn' }, '← Zurück')),
    h('div', { class: 'edit-grid' },
      h('div', { class: 'edit-main' }, f.title, toolbar, editor, source, note),
      h('aside', { class: 'edit-side' },
        h('section', { class: 'box' }, h('h2', {}, 'Veröffentlichen'), field('Status', f.status), field('Datum (nur bei «Geplant»)', f.when),
          h('div', { class: 'row' },
            h('button', { class: 'btn', onclick: () => save('draft') }, 'Als Entwurf'),
            h('button', { class: 'btn primary', onclick: () => save('published') }, 'Veröffentlichen')),
          h('button', { class: 'btn block', onclick: () => save() }, 'Speichern')),
        h('section', { class: 'box' }, h('h2', {}, 'Details'), field('Adresse (Slug)', f.slug), field('Kurztext', f.excerpt, 'Erscheint in Vorschau und Suchergebnissen.'), field('Titelbild', f.image),
          type === 'posts' ? [field('Themen', f.tags, 'Mit Komma trennen.'), h('datalist', { id: 'tag-list' }, allTags.map((t) => h('option', { value: t.name })))] : null))),
  ];
}
