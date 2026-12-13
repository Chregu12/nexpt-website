import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import type { Author, Content, ContentType, Tag } from '../../core/models';
import {
  ORDERS,
  STATUS_LABEL,
  TYPE_LABEL,
  buildListFilter,
  slugify,
  targetPath,
  type TagRef,
} from './content-logic';
import { TagChips } from './tag-chips';

const PAGE = 25;
type BulkAction = '' | 'publish' | 'draft' | 'tag' | 'delete';
interface QuickEdit {
  id: string;
  title: string;
  slug: string;
  status: string;
  tags: TagRef[];
  updatedAt: string;
}
interface Counts {
  all: number;
  published: number;
  draft: number;
  scheduled: number;
}

/** Gemeinsame Liste für Beiträge und Seiten. Die Art kommt aus den Routendaten. */
@Component({
  selector: 'nx-content-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, TagChips],
  template: `
    <div class="page-head">
      <h1>{{ L().many }}</h1>
      <a class="btn primary" [routerLink]="['/', type(), 'new']">{{ L().neu }}</a>
    </div>

    <div class="toolbar">
      <ul class="subsubsub">
        @for (s of statusTabs(); track s.key) {
          <li>
            <button
              type="button"
              class="link"
              [class.on]="status() === s.key"
              [attr.aria-pressed]="status() === s.key"
              (click)="setStatus(s.key)"
            >
              {{ s.label }} ({{ s.n }})
            </button>
          </li>
        }
      </ul>
      <span class="grow"></span>
      <input
        type="search"
        [value]="query()"
        (input)="onSearch($any($event.target).value)"
        [attr.placeholder]="L().many + ' durchsuchen'"
        aria-label="Suchen"
      />
    </div>

    <div class="toolbar">
      <label class="visually-hidden" for="f-order">Sortierung</label>
      <select id="f-order" [value]="order()" (change)="setOrder($any($event.target).value)">
        @for (o of orders; track o.value) {
          <option [value]="o.value">{{ o.label }}</option>
        }
      </select>
      @if (type() === 'posts') {
        <label class="visually-hidden" for="f-tag">Thema</label>
        <select id="f-tag" [value]="fTag()" (change)="setTag($any($event.target).value)">
          <option value="">Alle Themen</option>
          @for (t of tags(); track t.id) {
            <option [value]="t.slug" [selected]="t.slug === fTag()">{{ t.name }}</option>
          }
        </select>
      }
      <label class="visually-hidden" for="f-author">Autor</label>
      <select id="f-author" [value]="fAuthor()" (change)="setAuthor($any($event.target).value)">
        <option value="">Alle Autoren</option>
        @for (a of authors(); track a.id) {
          <option [value]="a.slug" [selected]="a.slug === fAuthor()">{{ a.name }}</option>
        }
      </select>
      @if (hasFilter()) {
        <button type="button" class="btn small" (click)="clearFilters()">
          Filter zurücksetzen
        </button>
      }
      <span class="grow"></span>
      <span class="muted" aria-live="polite"
        >{{ items().length }} von {{ total() }} {{ total() === 1 ? L().one : L().many }}</span
      >
    </div>

    @if (selected().size) {
      <div class="toolbar bulk" role="region" aria-label="Sammelaktionen">
        <strong>{{ selected().size }} ausgewählt</strong>
        <label class="visually-hidden" for="b-act">Sammelaktion</label>
        <select id="b-act" [value]="bulk()" (change)="bulk.set($any($event.target).value)">
          <option value="">Sammelaktion wählen</option>
          <option value="publish">Veröffentlichen</option>
          <option value="draft">Auf Entwurf setzen</option>
          @if (type() === 'posts') {
            <option value="tag">Thema zuweisen</option>
          }
          <option value="delete">Löschen</option>
        </select>
        @if (bulk() === 'tag') {
          <label class="visually-hidden" for="b-tag">Thema</label>
          <select id="b-tag" [value]="bulkTag()" (change)="bulkTag.set($any($event.target).value)">
            <option value="">Thema wählen</option>
            @for (t of tags(); track t.id) {
              <option [value]="t.id">{{ t.name }}</option>
            }
          </select>
        }
        <button
          type="button"
          class="btn small"
          [class.danger]="bulk() === 'delete'"
          [disabled]="!bulk() || (bulk() === 'tag' && !bulkTag()) || busy()"
          (click)="runBulk()"
        >
          Übernehmen
        </button>
        <button type="button" class="btn small" (click)="selected.set(emptySet)">
          Auswahl aufheben
        </button>
      </div>
    }

    <table class="table">
      <thead>
        <tr>
          <th class="chk">
            <input
              type="checkbox"
              aria-label="Alle sichtbaren auswählen"
              [checked]="allChecked()"
              [indeterminate]="someChecked()"
              (change)="toggleAll($any($event.target).checked)"
            />
          </th>
          <th>Titel</th>
          <th>Autor</th>
          <th>{{ type() === 'posts' ? 'Themen' : 'Adresse' }}</th>
          <th>Status</th>
          <th>Datum</th>
        </tr>
      </thead>
      <tbody>
        @for (p of items(); track p.id) {
          @if (qe()?.id === p.id) {
            <tr class="qe">
              <td></td>
              <td colspan="5">
                <form class="qe-form" (submit)="$event.preventDefault(); saveQuick()">
                  <strong>Schnellbearbeitung</strong>
                  <div class="qe-grid">
                    <label class="field"
                      ><span>Titel</span
                      ><input
                        [value]="qe()!.title"
                        (input)="patchQe({ title: $any($event.target).value })"
                    /></label>
                    <label class="field"
                      ><span>Adresse (Slug)</span
                      ><input
                        [value]="qe()!.slug"
                        (input)="patchQe({ slug: $any($event.target).value })"
                    /></label>
                    <label class="field"
                      ><span>Status</span>
                      <select
                        [value]="qe()!.status"
                        (change)="patchQe({ status: $any($event.target).value })"
                      >
                        <option value="draft" [selected]="qe()!.status === 'draft'">Entwurf</option>
                        <option value="published" [selected]="qe()!.status === 'published'">
                          Veröffentlicht
                        </option>
                        @if (p.status === 'scheduled') {
                          <option value="scheduled" [selected]="qe()!.status === 'scheduled'">
                            Geplant
                          </option>
                        }
                      </select>
                    </label>
                    @if (type() === 'posts') {
                      <div class="field">
                        <span>Themen</span
                        ><nx-tag-chips
                          [value]="qe()!.tags"
                          (valueChange)="patchQe({ tags: $event })"
                          [suggestions]="tagRefs()"
                          label="Themen (Schnellbearbeitung)"
                        />
                      </div>
                    }
                  </div>
                  <div class="row">
                    <button type="submit" class="btn primary small" [disabled]="busy()">
                      Aktualisieren
                    </button>
                    <button type="button" class="btn small" (click)="qe.set(null)">
                      Abbrechen
                    </button>
                  </div>
                </form>
              </td>
            </tr>
          } @else {
            <tr [class.sel]="selected().has(p.id)">
              <td class="chk">
                <input
                  type="checkbox"
                  [attr.aria-label]="(p.title || 'Ohne Titel') + ' auswählen'"
                  [checked]="selected().has(p.id)"
                  (change)="toggle(p.id, $any($event.target).checked)"
                />
              </td>
              <td>
                <a class="strong" [routerLink]="['/', type(), 'edit', p.id]">{{
                  p.title || '(ohne Titel)'
                }}</a>
                @if (p.featured) {
                  <span class="muted" title="Hervorgehoben"> ★</span>
                }
                <div class="muted small-path">{{ path(p) }}</div>
                <div class="row-actions">
                  <a [routerLink]="['/', type(), 'edit', p.id]">Bearbeiten</a>
                  <button type="button" class="link" (click)="startQuick(p)">
                    Schnellbearbeitung
                  </button>
                  <button type="button" class="link" (click)="copy(p, type())">Duplizieren</button>
                  <button type="button" class="link" (click)="copy(p, L().otherType)">
                    Als {{ L().other }} kopieren
                  </button>
                  <a [href]="viewUrl(p)" target="_blank" rel="noopener">{{
                    p.status === 'published' ? 'Ansehen' : 'Vorschau'
                  }}</a>
                  <button type="button" class="link danger" (click)="remove(p)">Löschen</button>
                </div>
              </td>
              <td>{{ names(p.authors) }}</td>
              <td>
                @if (type() === 'posts') {
                  @for (t of p.tags ?? []; track t.id; let last = $last) {
                    <a [routerLink]="['/posts']" [queryParams]="{ tag: t.slug }">{{ t.name }}</a>
                    @if (!last) {
                      ,
                    }
                  } @empty {
                    <span class="muted">–</span>
                  }
                } @else {
                  <code>{{ path(p) }}</code>
                }
              </td>
              <td>
                <span [class]="'pill ' + p.status">{{ label(p.status) }}</span>
              </td>
              <td class="muted">
                {{
                  (p.status === 'published' || p.status === 'scheduled'
                    ? p.published_at
                    : p.updated_at
                  ) | date: 'dd.MM.yyyy HH:mm'
                }}
              </td>
            </tr>
          }
        } @empty {
          <tr>
            <td colspan="6" class="empty">
              @if (loading()) {
                Lade {{ L().many }} …
              } @else if (hasFilter()) {
                Keine Treffer.
                <button type="button" class="link" (click)="clearFilters()">
                  Filter zurücksetzen
                </button>
              } @else {
                <strong>{{
                  type() === 'posts'
                    ? 'Schreib deinen ersten Beitrag.'
                    : 'Leg deine erste Seite an.'
                }}</strong><br />
                <a class="btn primary" [routerLink]="['/', type(), 'new']">{{ L().neu }}</a>
              }
            </td>
          </tr>
        }
      </tbody>
    </table>

    @if (more()) {
      <p class="more">
        <button type="button" class="btn" [disabled]="loading()" (click)="loadMore()">
          {{ loading() ? 'Lade …' : 'Mehr laden' }}
        </button>
      </p>
    }
  `,
  styles: `
    .chk {
      width: 34px;
    }
    .bulk {
      background: #eef5e6;
      border: 1px solid #d3e5bf;
      border-radius: 8px;
      padding: 8px 12px;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .small-path {
      font-size: 0.78rem;
    }
    .empty {
      text-align: center;
      padding: 36px 14px;
      color: var(--muted);
    }
    .empty .btn {
      margin-top: 12px;
    }
    tr.sel td {
      background: #f6faf1;
    }
    tr.qe td {
      background: #fafbf9;
    }
    .qe-form {
      display: grid;
      gap: 10px;
    }
    .qe-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 0 14px;
    }
    .more {
      text-align: center;
      margin-top: 16px;
    }
    .row-actions {
      flex-wrap: wrap;
      height: auto;
      min-height: 1.2em;
    }
    .link.danger {
      color: var(--danger);
    }
    @media (hover: none) {
      .row-actions {
        opacity: 1;
      }
    }
  `,
})
export class ContentList implements OnInit {
  readonly type = input.required<ContentType>();
  /** Aus dem Query-Parameter ?tag=<slug> (Link aus der Themenliste). */
  readonly tag = input<string>();

  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly orders = ORDERS;
  protected readonly emptySet: ReadonlySet<string> = new Set();
  protected readonly L = computed(() => TYPE_LABEL[this.type()]);

  protected readonly items = signal<Content[]>([]);
  protected readonly total = signal(0);
  protected readonly nextPage = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly counts = signal<Counts>({ all: 0, published: 0, draft: 0, scheduled: 0 });
  protected readonly tags = signal<Tag[]>([]);
  protected readonly authors = signal<Author[]>([]);

  protected readonly status = signal('');
  protected readonly query = signal('');
  protected readonly order = signal(ORDERS[0].value);
  protected readonly fTag = signal('');
  protected readonly fAuthor = signal('');

  protected readonly selected = signal<ReadonlySet<string>>(this.emptySet);
  protected readonly bulk = signal<BulkAction>('');
  protected readonly bulkTag = signal('');
  protected readonly qe = signal<QuickEdit | null>(null);

  protected readonly more = computed(() => this.nextPage() !== null);
  protected readonly tagRefs = computed<TagRef[]>(() =>
    this.tags().map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
  );
  protected readonly hasFilter = computed(
    () => !!(this.status() || this.query() || this.fTag() || this.fAuthor()),
  );
  protected readonly allChecked = computed(
    () => this.items().length > 0 && this.items().every((i) => this.selected().has(i.id)),
  );
  protected readonly someChecked = computed(() => this.selected().size > 0 && !this.allChecked());
  protected readonly statusTabs = computed(() => {
    const c = this.counts();
    return [
      { key: '', label: 'Alle', n: c.all },
      ...(c.published ? [{ key: 'published', label: 'Veröffentlicht', n: c.published }] : []),
      ...(c.draft ? [{ key: 'draft', label: 'Entwürfe', n: c.draft }] : []),
      ...(c.scheduled ? [{ key: 'scheduled', label: 'Geplant', n: c.scheduled }] : []),
    ];
  });

  private seq = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
    effect(() => {
      const t = this.tag() ?? '';
      untracked(() => {
        this.fTag.set(t);
        void this.reload();
      });
    });
  }

  ngOnInit() {
    void this.loadMeta();
  }

  protected label(s: string) {
    return STATUS_LABEL[s] ?? s;
  }
  protected names(a?: Author[]) {
    return (a ?? []).map((x) => x.name).join(', ') || '–';
  }
  protected path(p: Content) {
    return targetPath(this.type(), p.slug);
  }
  protected viewUrl(p: Content) {
    return p.status === 'published' ? this.path(p) : `/p/${p.uuid}/`;
  }

  private async loadMeta() {
    try {
      const [a, t] = await Promise.all([
        this.api.get<{ users: Author[] }>('/users/?limit=all&order=name%20asc'),
        this.type() === 'posts'
          ? this.api.get<{ tags: Tag[] }>('/tags/?limit=all&order=name%20asc')
          : Promise.resolve({ tags: [] as Tag[] }),
      ]);
      this.authors.set(a.users);
      this.tags.set(t.tags);
    } catch (e) {
      this.toasts.error(e);
    }
  }

  private async loadCounts() {
    const type = this.type();
    const one = async (f: string) =>
      (
        await this.api.get<{ meta: { pagination: { total: number } } }>(
          `/${type}/?limit=1&fields=id&filter=${encodeURIComponent(f)}`,
        )
      ).meta.pagination.total;
    try {
      const [published, draft, scheduled] = await Promise.all([
        one('status:published'),
        one('status:draft'),
        one('status:scheduled'),
      ]);
      this.counts.set({ all: published + draft + scheduled, published, draft, scheduled });
    } catch {
      /* Zähler sind nur Zusatzinfo */
    }
  }

  private url(page: number) {
    const filter = buildListFilter({
      status: this.status(),
      tag: this.fTag(),
      author: this.fAuthor(),
      q: this.query(),
    });
    return `/${this.type()}/?limit=${PAGE}&page=${page}&include=tags,authors&order=${encodeURIComponent(this.order())}&filter=${encodeURIComponent(filter)}`;
  }

  protected async reload() {
    this.selected.set(this.emptySet);
    this.qe.set(null);
    const my = ++this.seq;
    this.loading.set(true);
    try {
      const [res] = await Promise.all([this.fetchPage(1), this.loadCounts()]);
      if (my !== this.seq) return;
      this.items.set(res.items);
      this.total.set(res.total);
      this.nextPage.set(res.next);
    } catch (e) {
      if (my === this.seq) this.toasts.error(e);
    } finally {
      if (my === this.seq) this.loading.set(false);
    }
  }

  private async fetchPage(page: number) {
    const type = this.type();
    const res = await this.api.get<
      Record<string, unknown> & { meta: { pagination: { total: number; next: number | null } } }
    >(this.url(page));
    return {
      items: res[type] as Content[],
      total: res.meta.pagination.total,
      next: res.meta.pagination.next,
    };
  }

  protected async loadMore() {
    const next = this.nextPage();
    if (!next || this.loading()) return;
    const my = this.seq;
    this.loading.set(true);
    try {
      const res = await this.fetchPage(next);
      if (my !== this.seq) return;
      this.items.update((l) => [...l, ...res.items.filter((n) => !l.some((x) => x.id === n.id))]);
      this.total.set(res.total);
      this.nextPage.set(res.next);
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  protected setStatus(s: string) {
    this.status.set(s);
    void this.reload();
  }
  protected setOrder(o: string) {
    this.order.set(o);
    void this.reload();
  }
  protected setTag(t: string) {
    this.fTag.set(t);
    void this.reload();
  }
  protected setAuthor(a: string) {
    this.fAuthor.set(a);
    void this.reload();
  }
  protected onSearch(q: string) {
    this.query.set(q);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.reload(), 350);
  }
  protected clearFilters() {
    this.status.set('');
    this.query.set('');
    this.fTag.set('');
    this.fAuthor.set('');
    if (this.tag()) void this.router.navigate([], { queryParams: {} });
    else void this.reload();
  }

  // ---- Auswahl ----
  protected toggle(id: string, on: boolean) {
    this.selected.update((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  }
  protected toggleAll(on: boolean) {
    this.selected.set(on ? new Set(this.items().map((i) => i.id)) : this.emptySet);
  }

  // ---- Einzelaktionen ----
  protected async remove(p: Content) {
    if (
      !(await this.confirm.ask(
        `«${p.title || 'Ohne Titel'}» wirklich löschen? Das lässt sich nicht rückgängig machen.`,
      ))
    )
      return;
    try {
      await this.api.delete(`/${this.type()}/${p.id}/`);
      this.toasts.ok(`${this.L().one} gelöscht.`);
      await this.reload();
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected startQuick(p: Content) {
    this.qe.set({
      id: p.id,
      title: p.title,
      slug: p.slug,
      status: p.status,
      tags: (p.tags ?? []).map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
      updatedAt: p.updated_at,
    });
  }
  protected patchQe(patch: Partial<QuickEdit>) {
    this.qe.update((q) => (q ? { ...q, ...patch } : q));
  }

  protected async saveQuick() {
    const q = this.qe();
    if (!q) return;
    if (!q.title.trim()) {
      this.toasts.error(new Error('Bitte gib einen Titel ein.'));
      return;
    }
    if (q.slug && slugify(q.slug) !== q.slug) {
      this.toasts.error(
        new Error('Die Adresse darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten.'),
      );
      return;
    }
    const rec: Record<string, unknown> = {
      title: q.title.trim(),
      status: q.status,
      updated_at: q.updatedAt,
    };
    if (q.slug.trim()) rec['slug'] = q.slug.trim();
    if (this.type() === 'posts')
      rec['tags'] = q.tags.map((t) => (t.id ? { id: t.id } : { name: t.name }));
    this.busy.set(true);
    try {
      const type = this.type();
      const res = await this.api.put<Record<string, Content[]>>(
        `/${type}/${q.id}/?include=tags,authors`,
        { [type]: [rec] },
      );
      this.items.update((l) => l.map((i) => (i.id === q.id ? res[type][0] : i)));
      this.qe.set(null);
      this.toasts.ok('Gespeichert.');
      void this.loadCounts();
      if (this.type() === 'posts' && q.tags.some((t) => !t.id)) void this.loadMeta();
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  /** Duplizieren oder in den anderen Inhaltstyp kopieren. Das Original bleibt unverändert. */
  protected async copy(p: Content, target: ContentType) {
    const source = this.type();
    try {
      const full = (
        await this.api.get<Record<string, Record<string, unknown>[]>>(
          `/${source}/${p.id}/?formats=html,lexical&include=tags,authors`,
        )
      )[source][0];
      const same = target === source;
      const rec: Record<string, unknown> = {
        title: same ? `${full['title']} (Kopie)` : full['title'],
        status: 'draft',
        custom_excerpt: full['custom_excerpt'],
        feature_image: full['feature_image'],
        feature_image_alt: full['feature_image_alt'],
        feature_image_caption: full['feature_image_caption'],
        featured: full['featured'],
        visibility: full['visibility'],
        meta_title: full['meta_title'],
        meta_description: full['meta_description'],
        canonical_url: full['canonical_url'],
        og_image: full['og_image'],
        og_title: full['og_title'],
        og_description: full['og_description'],
        twitter_image: full['twitter_image'],
        twitter_title: full['twitter_title'],
        twitter_description: full['twitter_description'],
        codeinjection_head: full['codeinjection_head'],
        codeinjection_foot: full['codeinjection_foot'],
        authors: ((full['authors'] as Author[]) ?? []).map((a) => ({ id: a.id })),
      };
      if (target === 'posts')
        rec['tags'] = ((full['tags'] as Tag[]) ?? []).map((t) => ({ id: t.id }));
      // Lexical bewahrt auch Ghost-Karten; HTML nur als Ersatz.
      let query = '?include=tags,authors';
      if (full['lexical']) rec['lexical'] = full['lexical'];
      else {
        rec['html'] = full['html'] ?? '';
        query += '&source=html';
      }
      const res = await this.api.post<Record<string, Content[]>>(`/${target}/${query}`, {
        [target]: [rec],
      });
      this.toasts.ok(
        same ? 'Kopie als Entwurf angelegt.' : `Als ${TYPE_LABEL[target].one} kopiert (Entwurf).`,
      );
      if (same) await this.reload();
      else await this.router.navigate(['/', target, 'edit', res[target][0].id]);
    } catch (e) {
      this.toasts.error(e);
    }
  }

  // ---- Sammelaktionen ----
  protected async runBulk() {
    const action = this.bulk();
    const ids = [...this.selected()];
    if (!action || !ids.length) return;
    const rows = this.items().filter((i) => ids.includes(i.id));
    if (
      action === 'delete' &&
      !(await this.confirm.ask(
        `${ids.length} ${ids.length === 1 ? this.L().one : this.L().many} wirklich löschen? Das lässt sich nicht rückgängig machen.`,
      ))
    )
      return;
    const type = this.type();
    const tag = this.tags().find((t) => t.id === this.bulkTag());
    this.busy.set(true);
    let failed = 0;
    for (const p of rows) {
      try {
        if (action === 'delete') await this.api.delete(`/${type}/${p.id}/`);
        else {
          const rec: Record<string, unknown> = { updated_at: p.updated_at };
          if (action === 'publish') rec['status'] = 'published';
          if (action === 'draft') rec['status'] = 'draft';
          if (action === 'tag' && tag) {
            const have = (p.tags ?? []).map((t) => ({ id: t.id }));
            rec['tags'] = have.some((t) => t.id === tag.id) ? have : [...have, { id: tag.id }];
          }
          await this.api.put(`/${type}/${p.id}/`, { [type]: [rec] });
        }
      } catch (e) {
        failed++;
        if (failed === 1) this.toasts.error(e);
      }
    }
    this.busy.set(false);
    const ok = rows.length - failed;
    if (ok) this.toasts.ok(`${ok} von ${rows.length} erledigt.`);
    this.bulk.set('');
    await this.reload();
  }
}
