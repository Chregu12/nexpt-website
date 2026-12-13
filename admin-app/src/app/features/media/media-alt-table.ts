import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Toasts } from '../../core/toast.service';
import { MediaIndex } from './media-index.service';
import { MediaThumb } from './media-thumb';
import { MediaItem, applyFilter, isPickable } from './media-model';
import { MediaSeoService } from './media-seo.service';
import {
  ApplyResult,
  SeoFilter,
  altCounterClass,
  altSuggestion,
  changedTotal,
  countNoAlt,
  filterBySeo,
  itemSeoStatus,
  metaKey,
  metaOf,
  noAltText,
} from './media-seo-model';

/** Massenbearbeitung: eine Zeile pro Bild mit Alt-Text-Eingabe. */
@Component({
  selector: 'nx-media-alt-table',
  imports: [MediaThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <h1>Alt-Texte</h1>
      <button
        class="btn primary"
        type="button"
        [disabled]="busy() || !editCount() || !!seo.unavailable()"
        (click)="saveAll()"
      >
        Alle speichern{{ editCount() ? ' (' + editCount() + ')' : '' }}
      </button>
      <button
        class="btn"
        type="button"
        [disabled]="busy() || !!seo.unavailable()"
        (click)="applyAll()"
      >
        Alle anwenden
      </button>
    </div>

    @if (seo.unavailable()) {
      <p class="box warn" role="alert">
        SEO-Dienst nicht erreichbar ({{ seo.unavailable() }}). Du siehst die Bilder, kannst aber
        nichts speichern.
        <button class="btn small" type="button" (click)="seo.getAll()">Erneut versuchen</button>
      </p>
    }

    <div class="toolbar">
      <input
        type="search"
        placeholder="Suchen nach Name"
        aria-label="Bilder suchen"
        [value]="q()"
        (input)="q.set($any($event.target).value)"
      />
      <select
        aria-label="Filter"
        [value]="filter()"
        (change)="filter.set($any($event.target).value)"
      >
        <option value="noalt">Ohne Alt-Text</option>
        <option value="all">Alle Bilder</option>
        <option value="alt">Mit Alt-Text</option>
        <option value="unapplied">Nicht angewendet</option>
      </select>
      <button class="btn small" type="button" (click)="suggestAll()" [disabled]="busy()">
        Vorschläge für leere Zeilen einsetzen
      </button>
      <span class="note" aria-live="polite">{{ counter() }} · {{ rows().length }} angezeigt</span>
    </div>

    @if (results(); as r) {
      <div class="box" role="status">
        <b>{{ summary() }}</b>
        <ul class="plain">
          @for (c of r; track c.connector) {
            @for (t of c.targets; track t.label) {
              <li>
                <span class="pill">{{ c.connector }}</span> {{ t.label }}
                @if (t.error) {
                  <small class="err">Fehler: {{ t.error }}</small>
                } @else {
                  <small>{{ t.changed ? t.changed + ' geändert' : 'unverändert' }}</small>
                }
              </li>
            }
          }
        </ul>
      </div>
    }

    @if (index.loading() && !index.items().length) {
      <p class="muted">Bilder werden geladen …</p>
    } @else if (!rows().length) {
      <div class="box empty">
        <p>
          {{
            filter() === 'noalt'
              ? 'Alle Bilder haben einen Alt-Text. Gut gemacht.'
              : 'Keine Bilder passen zu deiner Auswahl.'
          }}
        </p>
        @if (filter() !== 'all') {
          <button class="btn" type="button" (click)="filter.set('all'); q.set('')">
            Alle Bilder anzeigen
          </button>
        }
      </div>
    } @else {
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Bild</th>
            <th scope="col">Alt-Text</th>
            <th scope="col">Stand</th>
          </tr>
        </thead>
        <tbody>
          @for (i of rows(); track i.source + i.url) {
            <tr>
              <td class="img">
                <nx-media-thumb [item]="i" />
                <span class="nm">{{ i.name }}</span>
              </td>
              <td>
                <input
                  type="text"
                  [attr.aria-label]="'Alt-Text für ' + i.name"
                  [value]="valueOf(i)"
                  [attr.maxlength]="300"
                  [disabled]="!!seo.unavailable()"
                  (input)="edit(i, $any($event.target).value)"
                />
                <small [class]="cls(i)">{{ valueOf(i).length }} Zeichen</small>
                @if (sugg(i); as s) {
                  @if (s !== valueOf(i)) {
                    <button class="btn small" type="button" (click)="edit(i, s)">
                      Vorschlag: {{ s }}
                    </button>
                  }
                }
              </td>
              <td>
                <span class="pill" [class]="status(i).cls">{{ status(i).text }}</span>
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .img {
      display: flex;
      gap: 10px;
      align-items: center;
      min-width: 200px;
    }
    .img nx-media-thumb {
      width: 64px;
      height: 48px;
      flex: none;
    }
    .nm {
      font-size: 0.8rem;
      overflow-wrap: anywhere;
    }
    td input {
      width: 100%;
      box-sizing: border-box;
    }
    small.warn {
      color: #6b4a0a;
    }
    small.bad,
    .err {
      color: #9b1c1c;
      font-weight: 600;
    }
    .pill.orange {
      background: #fbf3e0;
      color: #6b4a0a;
    }
    .pill.grey {
      background: #eceef0;
      color: #4b5563;
    }
    .pill.green {
      background: #e3f1e4;
      color: #1d5a24;
    }
    .pill.red {
      background: #fbe4e4;
      color: #9b1c1c;
    }
    .box.warn {
      background: #fbf3e0;
      border-color: #e6cf9a;
      color: #5c4308;
    }
    .empty {
      text-align: center;
    }
  `,
})
export class MediaAltTable {
  protected readonly index = inject(MediaIndex);
  protected readonly seo = inject(MediaSeoService);
  private readonly toasts = inject(Toasts);

  protected readonly q = signal('');
  protected readonly filter = signal<SeoFilter>('noalt');
  protected readonly busy = signal(false);
  protected readonly results = signal<ApplyResult[] | null>(null);
  /** Noch nicht gespeicherte Eingaben: Adresse -> Alt-Text. */
  protected readonly edits = signal<ReadonlyMap<string, string>>(new Map());

  private readonly images = computed(() => this.index.items().filter(isPickable));
  protected readonly counter = computed(() =>
    noAltText(countNoAlt(this.images(), this.seo.metas())),
  );
  protected readonly editCount = computed(() => this.edits().size);
  protected readonly rows = computed(() =>
    filterBySeo(
      applyFilter(this.images(), {
        source: 'all',
        usage: 'all',
        q: this.q(),
        sort: 'name',
        desc: false,
      }),
      this.seo.metas(),
      this.filter(),
    ),
  );
  protected readonly summary = computed(() => {
    const { changed, errors } = changedTotal(this.results() ?? []);
    const base = changed ? `${changed} Stellen geändert` : 'Nichts musste geändert werden';
    return errors ? `${base}, ${errors} Fehler` : base;
  });

  constructor() {
    void this.index.load();
    if (!this.seo.loaded()) void this.seo.getAll();
  }

  protected valueOf(i: MediaItem): string {
    return this.edits().get(metaKey(i.url)) ?? metaOf(this.seo.metas(), i.url).alt;
  }
  protected sugg(i: MediaItem): string | null {
    return altSuggestion(i, this.index.existingAlts())?.text ?? null;
  }
  protected cls(i: MediaItem) {
    return altCounterClass(this.valueOf(i).length);
  }
  protected status(i: MediaItem): { text: string; cls: string } {
    const k = metaKey(i.url);
    if (this.edits().has(k)) return { text: 'Nicht gespeichert', cls: 'orange' };
    switch (itemSeoStatus(i, this.seo.metas().get(k))) {
      case 'noalt':
        return { text: 'Alt-Text fehlt', cls: 'red' };
      case 'unapplied':
        return { text: 'Nicht angewendet', cls: 'orange' };
      case 'notneeded':
        return { text: 'Alt nicht nötig', cls: 'grey' };
      case 'unused':
        return { text: 'Ungenutzt', cls: 'grey' };
      default:
        return { text: 'Angewendet', cls: 'green' };
    }
  }

  protected edit(i: MediaItem, value: string) {
    const k = metaKey(i.url);
    this.edits.update((old) => {
      const next = new Map(old);
      if (value === metaOf(this.seo.metas(), i.url).alt) next.delete(k);
      else next.set(k, value);
      return next;
    });
  }

  protected suggestAll() {
    for (const i of this.rows()) {
      const s = this.sugg(i);
      if (s && !this.valueOf(i).trim()) this.edit(i, s);
    }
  }

  protected async saveAll() {
    if (this.busy()) return;
    this.busy.set(true);
    let ok = 0;
    let firstError: unknown;
    for (const [url, alt] of [...this.edits()]) {
      const m = metaOf(this.seo.metas(), url);
      try {
        await this.seo.save({ ...m, alt });
        this.edits.update((old) => {
          const n = new Map(old);
          n.delete(url);
          return n;
        });
        ok++;
      } catch (e) {
        firstError ??= e;
      }
    }
    this.busy.set(false);
    if (ok) this.toasts.ok(ok === 1 ? '1 Alt-Text gespeichert.' : `${ok} Alt-Texte gespeichert.`);
    if (firstError) this.toasts.error(firstError);
  }

  protected async applyAll() {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      this.results.set(await this.seo.applyAll());
      this.toasts.ok('Alt-Texte angewendet.');
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}
