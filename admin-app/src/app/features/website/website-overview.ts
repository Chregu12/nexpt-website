import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Toasts } from '../../core/toast.service';
import { SeoDot } from '../../shared/seo/seo-checklist';
import type { Light } from '../../shared/seo/seo.types';
import { SeoNotice } from './website-notice';
import {
  EMPTY_FILTER,
  RowFilter,
  SortKey,
  filterRows,
  sortRows,
  summarize,
  toCsv,
} from './pages.logic';
import { WebsiteStore } from './website.store';

type ColKey = SortKey | 'canonical' | 'ogImage';
const COLS: { key: ColKey; label: string; sort: SortKey | null; extra?: boolean }[] = [
  { key: 'title', label: 'Seite', sort: 'title' },
  { key: 'type', label: 'Typ', sort: 'type' },
  { key: 'seo', label: 'SEO', sort: 'seo' },
  { key: 'read', label: 'Lesbarkeit', sort: 'read' },
  { key: 'keyphrase', label: 'Fokus-Keyphrase', sort: 'keyphrase' },
  { key: 'metaTitle', label: 'Titel', sort: 'metaTitle' },
  { key: 'metaDesc', label: 'Beschreibung', sort: 'metaDesc' },
  { key: 'words', label: 'Wörter', sort: 'words' },
  { key: 'h1', label: 'H1', sort: 'h1', extra: true },
  { key: 'canonical', label: 'Canonical', sort: null, extra: true },
  { key: 'ogImage', label: 'og:image', sort: null, extra: true },
  { key: 'http', label: 'Status', sort: 'http', extra: true },
  { key: 'applied', label: 'Angewendet', sort: 'applied' },
];

@Component({
  selector: 'nx-website-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SeoDot, SeoNotice],
  template: `
    <div class="page-head">
      <h1>Seitenübersicht</h1>
      <div class="row">
        @if (store.auto(); as a) {
          <span role="status" class="muted">{{ a.label }}: {{ a.done }} von {{ a.total }} …</span>
        }
        <label class="chk"
          ><input type="checkbox" [checked]="more()" (change)="more.set(chk($event))" /> Weitere
          Spalten</label
        >
        @if (store.progress(); as p) {
          <span role="status" class="muted">Analysiere {{ p.done }} von {{ p.total }} …</span>
          <button type="button" class="btn" (click)="store.stop()">Abbrechen</button>
        } @else {
          <button
            type="button"
            class="btn primary"
            [disabled]="!store.pages().length"
            (click)="store.analyzeAll()"
          >
            Alle analysieren
          </button>
        }
        <button type="button" class="btn" [disabled]="!filtered().length" (click)="exportCsv()">
          CSV-Export
        </button>
      </div>
    </div>

    <nx-seo-notice />

    <div class="stats" aria-label="Zusammenfassung">
      <button type="button" class="stat" (click)="setLight('good')">
        <b>{{ sum().seo.good }}</b><span><nx-seo-dot light="good" /> SEO gut</span>
      </button>
      <button type="button" class="stat" (click)="setLight('ok')">
        <b>{{ sum().seo.ok }}</b><span><nx-seo-dot light="ok" /> SEO verbesserungswürdig</span>
      </button>
      <button type="button" class="stat" (click)="setLight('bad')">
        <b>{{ sum().seo.bad }}</b><span><nx-seo-dot light="bad" /> SEO Probleme</span>
      </button>
      <button type="button" class="stat" (click)="setLight('none')">
        <b>{{ sum().seo.none }}</b><span><nx-seo-dot light="none" /> nicht analysiert</span>
      </button>
      <button type="button" class="stat" (click)="patch({ noKeyphrase: true })">
        <b>{{ sum().noKeyphrase }}</b><span>ohne Fokus-Keyphrase</span>
      </button>
    </div>
    <p class="note">
      Lesbarkeit: {{ sum().read.good }} gut, {{ sum().read.ok }} verbesserungswürdig,
      {{ sum().read.bad }} mit Problemen.
    </p>

    <div class="toolbar">
      <label class="visually-hidden" for="w-q">Suche</label>
      <input
        id="w-q"
        type="search"
        placeholder="Seite, Adresse oder Keyphrase suchen"
        [value]="filter().search"
        (input)="patch({ search: v($event) })"
      />
      <label
        >Typ
        <select [value]="filter().type" (change)="patch({ type: sel($event) })">
          <option value="all">Alle</option>
          <option value="site">Website</option>
          <option value="ghost-post">Beitrag</option>
          <option value="ghost-page">Seite</option>
        </select>
      </label>
      <label
        >SEO-Ampel
        <select [value]="filter().light" (change)="patch({ light: sel($event) })">
          <option value="all">Alle</option>
          <option value="good">Gut</option>
          <option value="ok">Verbesserungswürdig</option>
          <option value="bad">Probleme</option>
          <option value="none">Nicht analysiert</option>
        </select>
      </label>
      <label class="chk"
        ><input
          type="checkbox"
          [checked]="filter().noKeyphrase"
          (change)="patch({ noKeyphrase: chk($event) })"
        />
        ohne Keyphrase</label
      >
      <label class="chk"
        ><input
          type="checkbox"
          [checked]="filter().problems"
          (change)="patch({ problems: chk($event) })"
        />
        nur Probleme</label
      >
      @if (filtered().length !== rows().length || filterActive()) {
        <button type="button" class="link" (click)="reset()">Filter zurücksetzen</button>
      }
      <span class="muted grow end" role="status"
        >{{ filtered().length }} von {{ rows().length }} Seiten</span
      >
    </div>

    <div class="wrap">
      <table class="table">
        <thead>
          <tr>
            @for (c of cols(); track c.key) {
              <th
                scope="col"
                [class]="'c-' + c.key"
                [attr.aria-sort]="c.sort ? ariaSort(c.sort) : null"
              >
                @if (c.sort; as sk) {
                  <button type="button" class="sort" (click)="sortBy(sk)">
                    {{ c.label }}{{ arrow(sk) }}
                  </button>
                } @else {
                  {{ c.label }}
                }
              </th>
            }
            <th scope="col" class="c-act"><span class="visually-hidden">Aktion</span></th>
          </tr>
        </thead>
        <tbody>
          @for (r of filtered(); track r.key) {
            <tr>
              @for (c of cols(); track c.key) {
                <td [class]="'c-' + c.key">
                  @switch (c.key) {
                    @case ('title') {
                      <a [routerLink]="['/website', 'seite', r.key]" class="strong">{{
                        r.title
                      }}</a><br />
                      <small class="muted">{{ r.path }}</small>
                    }
                    @case ('type') {
                      {{ r.type }}
                    }
                    @case ('seo') {
                      <nx-seo-dot [light]="r.seoLight" />
                    }
                    @case ('read') {
                      <nx-seo-dot [light]="r.readLight" />
                    }
                    @case ('keyphrase') {
                      {{ r.keyphrase || '–' }}
                    }
                    @case ('metaTitle') {
                      @if (r.metaTitle) {
                        <span class="clip2" [title]="r.metaTitle">{{ r.metaTitle }}</span>
                        <small [class]="'lv ' + r.titleLevel"
                          ><nx-seo-dot [light]="r.titleLevel" />
                          {{ r.metaTitle.length }} Zeichen</small
                        >
                      } @else if (r.loaded) {
                        <small class="lv bad"><nx-seo-dot light="bad" /> fehlt</small>
                      } @else {
                        <small class="muted">lädt …</small>
                      }
                    }
                    @case ('metaDesc') {
                      @if (r.metaDesc) {
                        <span class="clip2" [title]="r.metaDesc">{{ r.metaDesc }}</span>
                        <small [class]="'lv ' + r.descLevel"
                          ><nx-seo-dot [light]="r.descLevel" />
                          {{ r.metaDesc.length }} Zeichen</small
                        >
                      } @else if (r.loaded) {
                        <small class="lv bad"><nx-seo-dot light="bad" /> fehlt</small>
                      } @else {
                        <small class="muted">lädt …</small>
                      }
                    }
                    @case ('words') {
                      {{ r.words ?? '–' }}
                    }
                    @case ('h1') {
                      {{ r.h1 ?? '–' }}
                    }
                    @case ('canonical') {
                      <small class="clip2" [title]="r.canonical">{{ r.canonical || '–' }}</small>
                    }
                    @case ('ogImage') {
                      {{ r.analyzed ? (r.ogImage ? 'ja' : 'nein') : '–' }}
                    }
                    @case ('http') {
                      @if (r.http !== null) {
                        <span
                          class="pill"
                          [class.published]="r.http >= 200 && r.http < 300"
                          [class.draft]="r.http < 200 || r.http >= 300"
                          >{{ r.http || 'Fehler' }}</span
                        >
                      } @else {
                        <small class="muted">{{ r.status || '–' }}</small>
                      }
                    }
                    @case ('applied') {
                      <small>{{ r.appliedAt ? date(r.appliedAt) : 'noch nie' }}</small>
                    }
                  }
                </td>
              }
              <td class="c-act">
                <a class="btn small" [routerLink]="['/website', 'seite', r.key]">SEO bearbeiten</a>
              </td>
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="cols().length + 1">
                @if (store.loading()) {
                  Lade Seiten …
                } @else if (!rows().length) {
                  Keine Seiten vorhanden. Prüfe, ob der SEO-Dienst läuft.
                } @else {
                  Keine Seite passt zu den Filtern. Setze die Filter zurück.
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p class="note">
      Wörter, H1, Canonical, og:image und Status erscheinen nach «Alle analysieren» oder nach dem
      Öffnen einer Seite.
    </p>
  `,
  styles: `
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .wrap {
      overflow-x: auto;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: #fff;
    }
    .wrap .table {
      border: 0;
      border-radius: 0;
      width: max-content;
      min-width: 100%;
      table-layout: auto;
    }
    .c-title {
      min-width: 220px;
      max-width: 320px;
      position: sticky;
      left: 0;
      background: #fff;
      z-index: 1;
      box-shadow: 1px 0 0 var(--line);
    }
    th.c-title {
      background: #fafbf9;
    }
    .c-type {
      min-width: 80px;
    }
    .c-seo,
    .c-read {
      min-width: 70px;
    }
    .c-keyphrase {
      min-width: 150px;
    }
    .c-metaTitle {
      min-width: 260px;
      max-width: 340px;
    }
    .c-metaDesc {
      min-width: 300px;
      max-width: 400px;
    }
    .c-words,
    .c-h1,
    .c-http,
    .c-ogImage {
      min-width: 80px;
    }
    .c-canonical {
      min-width: 160px;
      max-width: 240px;
    }
    .c-applied {
      min-width: 120px;
    }
    .c-act {
      white-space: nowrap;
    }
    .clip2 {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    .sort {
      all: unset;
      cursor: pointer;
      font: inherit;
      text-transform: inherit;
      letter-spacing: inherit;
      white-space: nowrap;
    }
    .sort:focus-visible {
      outline: 2px solid var(--green);
      outline-offset: 2px;
    }
    .stat {
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .toolbar label,
    .page-head .chk {
      display: inline-flex;
      gap: 6px;
      align-items: center;
      font-size: 0.9rem;
    }
    .chk input {
      margin: 0;
    }
    .lv.good {
      color: var(--green-d);
    }
    .lv.ok {
      color: #8a5a00;
    }
    .lv.bad {
      color: var(--danger);
    }
  `,
})
export class WebsiteOverview {
  protected readonly store = inject(WebsiteStore);
  private readonly toasts = inject(Toasts);
  protected readonly more = signal(false);
  protected readonly cols = computed(() => COLS.filter((c) => this.more() || !c.extra));
  protected readonly filter = signal<RowFilter>({ ...EMPTY_FILTER });
  protected readonly sort = signal<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'seo',
    dir: 'asc',
  });

  protected readonly rows = this.store.rows;
  protected readonly sum = computed(() => summarize(this.rows()));
  protected readonly filtered = computed(() => {
    const s = this.sort();
    return sortRows(filterRows(this.rows(), this.filter()), s.key, s.dir);
  });
  protected readonly filterActive = computed(
    () => JSON.stringify(this.filter()) !== JSON.stringify(EMPTY_FILTER),
  );

  constructor() {
    void this.store.bootstrap();
  }

  protected v(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected chk(e: Event) {
    return (e.target as HTMLInputElement).checked;
  }
  protected sel<T extends string>(e: Event) {
    return (e.target as HTMLSelectElement).value as T;
  }
  protected patch(p: Partial<RowFilter>) {
    this.filter.update((f) => ({ ...f, ...p }));
  }
  protected setLight(l: Light) {
    this.patch({ light: this.filter().light === l ? 'all' : l });
  }
  protected reset() {
    this.filter.set({ ...EMPTY_FILTER });
  }
  protected sortBy(key: SortKey) {
    this.sort.update((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  }
  protected arrow(key: SortKey) {
    const s = this.sort();
    return s.key === key ? (s.dir === 'asc' ? ' ▲' : ' ▼') : '';
  }
  protected ariaSort(key: SortKey) {
    const s = this.sort();
    return s.key === key ? (s.dir === 'asc' ? 'ascending' : 'descending') : null;
  }
  protected date(iso: string) {
    const d = new Date(iso);
    return isNaN(+d) ? iso : d.toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' });
  }

  protected exportCsv() {
    try {
      const blob = new Blob([toCsv(this.filtered())], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `seo-seiten-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      this.toasts.error(e);
    }
  }
}
