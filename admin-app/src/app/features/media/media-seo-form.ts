import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Toasts } from '../../core/toast.service';
import { MediaItem } from './media-model';
import { MediaSeoService } from './media-seo.service';
import {
  ALT_RECOMMENDED,
  ApplyResult,
  MediaMeta,
  SEO_LIMITS,
  altCounterClass,
  altSuggestion,
  changedTotal,
  isUnapplied,
  metaOf,
  needsAlt,
  sameMeta,
} from './media-seo-model';
import { MediaIndex } from './media-index.service';

type Draft = Pick<MediaMeta, 'alt' | 'title' | 'caption' | 'description'>;

/** SEO-Felder eines Bildes: Alt-Text, Titel, Bildunterschrift, Beschreibung. */
@Component({
  selector: 'nx-media-seo-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>SEO und Barrierefreiheit</h3>
    @if (seo.unavailable()) {
      <p class="box warn" role="alert">
        SEO-Dienst nicht erreichbar. Alt-Texte lassen sich gerade nicht speichern.
        <button class="btn small" type="button" (click)="seo.getAll()">Erneut versuchen</button>
      </p>
    } @else {
      <form (submit)="$event.preventDefault(); save(false)">
        <label class="field">
          <span>Alt-Text</span>
          <textarea
            rows="2"
            [value]="draft().alt"
            (input)="set('alt', $any($event.target).value)"
            [attr.aria-describedby]="'alt-hint-' + uid"
            [attr.maxlength]="limits.alt"
          ></textarea>
          <small [id]="'alt-hint-' + uid"
            >Beschreibe, was zu sehen ist. Empfohlen sind höchstens {{ recommended }} Zeichen. Bei
            reinen Dekobildern lässt du das Feld leer.</small
          >
          <small class="count" [class]="counterClass()" aria-live="polite"
            >{{ draft().alt.length }} / {{ recommended }} Zeichen</small
          >
        </label>
        @if (suggestion(); as s) {
          @if (s.text !== draft().alt) {
            <p class="sugg">
              Vorschlag aus {{ s.from === 'verwendung' ? 'einem Beitrag' : 'dem Dateinamen' }}:
              <q>{{ s.text }}</q>
              <button class="btn small" type="button" (click)="set('alt', s.text)">
                Übernehmen
              </button>
            </p>
          }
        }
        <label class="field">
          <span>Titel</span>
          <input
            type="text"
            [value]="draft().title"
            (input)="set('title', $any($event.target).value)"
            [attr.maxlength]="limits.title"
          />
        </label>
        <label class="field">
          <span>Bildunterschrift</span>
          <input
            type="text"
            [value]="draft().caption"
            (input)="set('caption', $any($event.target).value)"
            [attr.maxlength]="limits.caption"
          />
        </label>
        <label class="field">
          <span>Beschreibung</span>
          <textarea
            rows="3"
            [value]="draft().description"
            (input)="set('description', $any($event.target).value)"
            [attr.maxlength]="limits.description"
          ></textarea>
        </label>
        <p class="note" aria-live="polite">{{ state() }}</p>
        <div class="row">
          <button class="btn primary small" type="submit" [disabled]="busy() || !dirty()">
            Speichern
          </button>
          <button class="btn small" type="button" [disabled]="busy()" (click)="save(true)">
            Speichern und überall anwenden
          </button>
        </div>
      </form>
      @if (results(); as r) {
        <div class="box res" role="status">
          <b>{{ summary() }}</b>
          @for (c of r; track c.connector) {
            <ul class="plain">
              @for (t of c.targets; track t.label) {
                <li>
                  <span class="pill">{{ c.connector }}</span>
                  @if (t.url) {
                    <a [href]="t.url" target="_blank" rel="noopener">{{ t.label }}</a>
                  } @else {
                    {{ t.label }}
                  }
                  @if (t.error) {
                    <small class="err">Fehler: {{ t.error }}</small>
                  } @else {
                    <small>{{ t.changed ? t.changed + ' geändert' : 'unverändert' }}</small>
                  }
                </li>
              }
            </ul>
          } @empty {
            <p class="muted">Der Dienst hat keine Ziele gemeldet.</p>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      font-size: 0.9rem;
      margin: 6px 0;
    }
    form {
      display: grid;
      gap: 10px;
    }
    textarea,
    input {
      width: 100%;
      box-sizing: border-box;
    }
    .count.ok {
      color: var(--muted);
    }
    .count.warn {
      color: #6b4a0a;
      font-weight: 600;
    }
    .count.bad {
      color: #9b1c1c;
      font-weight: 700;
    }
    .sugg {
      margin: 0;
      font-size: 0.85rem;
    }
    .res {
      margin: 10px 0 0;
      font-size: 0.85rem;
      display: grid;
      gap: 6px;
    }
    .res li {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: baseline;
    }
    .err {
      color: #9b1c1c;
      font-weight: 600;
    }
    .warn {
      background: #fbf3e0;
      border-color: #e6cf9a;
      color: #5c4308;
      font-size: 0.88rem;
      padding: 10px 14px;
    }
  `,
})
export class MediaSeoForm {
  protected readonly seo = inject(MediaSeoService);
  private readonly index = inject(MediaIndex);
  private readonly toasts = inject(Toasts);
  readonly item = input.required<MediaItem>();

  protected readonly uid = Math.random().toString(36).slice(2, 8);
  protected readonly limits = SEO_LIMITS;
  protected readonly recommended = ALT_RECOMMENDED;
  protected readonly busy = signal(false);
  protected readonly results = signal<ApplyResult[] | null>(null);

  /** Wird beim Bildwechsel (und wenn die Daten ankommen) aus den gespeicherten Werten gefüllt. */
  protected readonly draft = linkedSignal<readonly [string, boolean], Draft>({
    source: () => [this.item().url, this.seo.loaded()] as const,
    computation: ([url]) => {
      this.results.set(null);
      const m = untracked(() => metaOf(this.seo.metas(), url));
      return { alt: m.alt, title: m.title, caption: m.caption, description: m.description };
    },
  });

  protected readonly saved = computed(() => metaOf(this.seo.metas(), this.item().url));
  protected readonly dirty = computed(
    () => !sameMeta({ ...this.saved(), ...this.draft() }, this.saved()),
  );
  protected readonly counterClass = computed(() => altCounterClass(this.draft().alt.length));
  protected readonly suggestion = computed(() =>
    needsAlt(this.item()) ? altSuggestion(this.item(), this.index.existingAlts()) : null,
  );
  protected readonly state = computed(() => {
    const m = this.saved();
    if (this.dirty()) return 'Ungespeicherte Änderungen.';
    if (!m.updatedAt) return 'Noch nichts gespeichert.';
    if (isUnapplied(m)) return 'Gespeichert, aber noch nicht überall angewendet.';
    return 'Gespeichert und angewendet.';
  });
  protected readonly summary = computed(() => {
    const { changed, errors } = changedTotal(this.results() ?? []);
    const base = changed ? `${changed} Stellen geändert` : 'Nichts musste geändert werden';
    return errors ? `${base}, ${errors} Fehler` : base;
  });

  protected set(field: keyof Draft, value: string) {
    this.draft.update((d) => ({ ...d, [field]: value }));
  }

  protected async save(applyAfter: boolean) {
    if (this.busy()) return;
    this.busy.set(true);
    this.results.set(null);
    try {
      await this.seo.save({ url: this.item().url, ...this.draft() });
      if (applyAfter) {
        this.results.set(await this.seo.apply(this.item().url));
        this.toasts.ok('Gespeichert und angewendet.');
      } else {
        this.toasts.ok('Gespeichert.');
      }
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}
