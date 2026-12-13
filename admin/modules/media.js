import { h, toast } from '../core/ui.js';

export default {
  id: 'media', title: 'Medien', icon: 'media', order: 30,
  menu: [{ label: 'Mediathek', route: 'media' }],
  routes: {
    media: async ({ api }) => {
      // Ghost bietet keine Liste aller Dateien. Die Mediathek zeigt deshalb Titelbilder aus Beiträgen und Seiten
      // sowie alles, was in dieser Sitzung hochgeladen wurde.
      const [posts, pages] = await Promise.all([
        api.get('/posts/?limit=all&fields=title,feature_image'), api.get('/pages/?limit=all&fields=title,feature_image')]);
      const seen = new Map();
      for (const x of [...posts.posts, ...pages.pages]) if (x.feature_image) seen.set(x.feature_image, x.title);
      const grid = h('div', { class: 'media-grid' });
      const add = (url, label) => grid.prepend(h('figure', { class: 'tile' },
        h('img', { src: url, alt: '', loading: 'lazy' }),
        h('figcaption', {}, label || url.split('/').pop(),
          h('button', { class: 'link', onclick: async () => { await navigator.clipboard.writeText(url); toast('Adresse kopiert.'); } }, 'Adresse kopieren'))));
      [...seen].forEach(([u, t]) => add(u, t));
      const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async () => {
        for (const file of input.files) {
          try { const r = await api.upload(file); add(r.images[0].url, file.name); toast(`«${file.name}» hochgeladen.`); }
          catch (e) { toast(`${file.name}: ${e.message}`, 'error'); }
        }
        input.value = '';
      } });
      return [
        h('div', { class: 'page-head' }, h('h1', {}, 'Medien')),
        h('section', { class: 'box' }, h('h2', {}, 'Bilder hochladen'),
          h('p', { class: 'muted' }, 'JPG, PNG, WebP, GIF oder SVG. Die Adresse fügst du in Beiträge oder als Titelbild ein.'), input),
        h('h2', {}, 'In Beiträgen und Seiten verwendet'),
        seen.size ? grid : h('p', { class: 'muted' }, 'Noch keine Titelbilder.'),
      ];
    },
  },
};
