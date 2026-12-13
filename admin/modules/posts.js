import { renderList, renderEdit } from '../core/content.js';
export default {
  id: 'posts', title: 'Beiträge', icon: 'posts', order: 20,
  menu: [{ label: 'Alle Beiträge', route: 'posts' }, { label: 'Erstellen', route: 'posts/new' }, { label: 'Themen', route: 'tags' }],
  routes: {
    'posts': (c) => renderList(c, 'posts'),
    'posts/new': (c) => renderEdit(c, 'posts'),
    'posts/edit/:id': (c) => renderEdit(c, 'posts'),
  },
};
