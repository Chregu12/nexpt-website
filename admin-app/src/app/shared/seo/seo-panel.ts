import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Toasts } from '../../core/toast.service';
import { SeoApi, SeoApiError } from './seo-api';
import { SeoChecklist, SeoDot } from './seo-checklist';
import { SeoCard, SeoSnippet } from './seo-previews';
import {
  Debouncer,
  fleschLabel,
  lengthInfo,
  lightFromGroup,
  mergeSeed,
  seoEqual,
} from './seo.logic';
import { emptySeo } from './seo.types';
import type {
  AnalysisResult,
  AnalyzeRequest,
  ApplyResult,
  SeoCurrent,
  SeoFields,
} from './seo.types';

type Tab = 'seo' | 'read' | 'social';

/**
 * Yoast-artiges SEO-Panel. Schlüssel: «site:/work/hr/» oder «ghost:post:<id>».
 * Optional live `html`, `title`, `slug`, `metaDescription` aus einem Editor: sie fliessen
 * entprellt (800 ms) in die Analyse ein. `seed` füllt leere Felder vor (Werte aus dem Editor).
 */
@Component({
  selector: 'nx-seo-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SeoChecklist, SeoDot, SeoSnippet, SeoCard],
  template: `
    <div class="panel">
      @if (error(); as err) {
        <div class="alert" role="alert">
          {{ err }}
          <button type="button" class="btn small" (click)="load()">Erneut versuchen</button>
        </div>
      }
      @if (!loaded()) {
        @if (!error()) {
          <p class="muted" role="status">Lade SEO-Daten …</p>
        }
      } @else {
        <div class="tabs" role="tablist" aria-label="SEO-Bereiche">
          <button
            type="button"
            role="tab"
            id="seo-t-seo"
            [attr.aria-selected]="tab() === 'seo'"
            [class.on]="tab() === 'seo'"
            (click)="tab.set('seo')"
          >
            SEO <nx-seo-dot [light]="seoLight()" />
          </button>
          <button
            type="button"
            role="tab"
            id="seo-t-read"
            [attr.aria-selected]="tab() === 'read'"
            [class.on]="tab() === 'read'"
            (click)="tab.set('read')"
          >
            Lesbarkeit <nx-seo-dot [light]="readLight()" />
          </button>
          <button
            type="button"
            role="tab"
            id="seo-t-social"
            [attr.aria-selected]="tab() === 'social'"
            [class.on]="tab() === 'social'"
            (click)="tab.set('social')"
          >
            Social
          </button>
        </div>

        @if (dirty()) {
          <p class="dirty" role="status">
            Ungespeichert: Es gibt Änderungen, die noch nicht gesichert sind.
          </p>
        }

        @switch (tab()) {
          @case ('seo') {
            <div role="tabpanel" aria-labelledby="seo-t-seo">
              <label class="field">
                <span>Fokus-Keyphrase</span>
                <input
                  [value]="seo().focusKeyphrase"
                  (input)="upd('focusKeyphrase', v($event))"
                  placeholder="Wonach sollen Leute suchen?"
                />
              </label>

              <div class="row between">
                <strong>Google-Vorschau</strong>
                <span class="seg" role="group" aria-label="Vorschauart">
                  <button
                    type="button"
                    [class.on]="!mobile()"
                    [attr.aria-pressed]="!mobile()"
                    (click)="mobile.set(false)"
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    [class.on]="mobile()"
                    [attr.aria-pressed]="mobile()"
                    (click)="mobile.set(true)"
                  >
                    Mobil
                  </button>
                </span>
              </div>
              <nx-seo-snippet
                [title]="shownTitle()"
                [description]="shownDesc()"
                [url]="pageUrl()"
                [mobile]="mobile()"
              />

              <label class="field">
                <span>SEO-Titel</span>
                <input
                  [value]="seo().metaTitle"
                  (input)="upd('metaTitle', v($event))"
                  [placeholder]="titlePlaceholder()"
                />
              </label>
              <div class="bar" [attr.aria-label]="'Titel: ' + tInfo().hint">
                <i [class]="tInfo().level" [style.width.%]="tInfo().pct"></i>
              </div>
              <small [class]="'lv ' + tInfo().level"
                >{{ tInfo().len }} Zeichen, etwa {{ tInfo().px }} von {{ tInfo().maxPx }} px.
                {{ tInfo().hint }}</small
              >

              <label class="field">
                <span>Meta-Beschreibung</span>
                <textarea
                  rows="3"
                  [value]="seo().metaDescription"
                  (input)="upd('metaDescription', v($event))"
                  [placeholder]="descPlaceholder()"
                ></textarea>
              </label>
              <div class="bar" [attr.aria-label]="'Beschreibung: ' + dInfo().hint">
                <i [class]="dInfo().level" [style.width.%]="dInfo().pct"></i>
              </div>
              <small [class]="'lv ' + dInfo().level"
                >{{ dInfo().len }} Zeichen, etwa {{ dInfo().px }} von {{ dInfo().maxPx }} px.
                {{ dInfo().hint }}</small
              >

              <details class="adv">
                <summary>Erweitert</summary>
                <label class="field">
                  <span>Canonical-Adresse</span>
                  <input
                    type="url"
                    [value]="seo().canonical"
                    (input)="upd('canonical', v($event))"
                    [placeholder]="current()?.canonical || 'https://'"
                  />
                </label>
                <label class="check">
                  <input
                    type="checkbox"
                    [checked]="seo().noindex"
                    (change)="upd('noindex', chk($event))"
                  />
                  Seite von Suchmaschinen ausschliessen (noindex)
                </label>
                @if (seo().noindex) {
                  <p class="note">Diese Seite erscheint nicht mehr bei Google.</p>
                }
              </details>

              <h3 class="sub">SEO-Analyse <nx-seo-dot [light]="seoLight()" /></h3>
              <nx-seo-checklist [items]="analysis()?.seo?.items ?? []" />
            </div>
          }
          @case ('read') {
            <div role="tabpanel" aria-labelledby="seo-t-read">
              <h3 class="sub">Lesbarkeit <nx-seo-dot [light]="readLight()" /></h3>
              <nx-seo-checklist [items]="analysis()?.readability?.items ?? []" />
              @if (analysis()?.stats; as st) {
                <dl class="stats">
                  <div>
                    <dt>Wörter</dt>
                    <dd>{{ st.words }}</dd>
                  </div>
                  @if (st.sentences !== undefined) {
                    <div>
                      <dt>Sätze</dt>
                      <dd>{{ st.sentences }}</dd>
                    </div>
                  }
                  @if (st.avgSentenceWords !== undefined) {
                    <div>
                      <dt>Wörter pro Satz</dt>
                      <dd>{{ st.avgSentenceWords }}</dd>
                    </div>
                  }
                  @if (st.fleschDe !== undefined) {
                    <div>
                      <dt>Flesch (de)</dt>
                      <dd>{{ st.fleschDe }} {{ flesch(st.fleschDe) }}</dd>
                    </div>
                  }
                  @if (st.keyphraseCount !== undefined) {
                    <div>
                      <dt>Keyphrase</dt>
                      <dd>{{ st.keyphraseCount }}x ({{ st.keyphraseDensity }} %)</dd>
                    </div>
                  }
                </dl>
              }
            </div>
          }
          @case ('social') {
            <div role="tabpanel" aria-labelledby="seo-t-social">
              <h3 class="sub">Facebook und LinkedIn</h3>
              <label class="field"
                ><span>Titel</span>
                <input
                  [value]="seo().ogTitle"
                  (input)="upd('ogTitle', v($event))"
                  [placeholder]="shownTitle()"
              /></label>
              <label class="field"
                ><span>Beschreibung</span>
                <textarea
                  rows="2"
                  [value]="seo().ogDescription"
                  (input)="upd('ogDescription', v($event))"
                  [placeholder]="shownDesc()"
                ></textarea>
              </label>
              <label class="field"
                ><span>Bildadresse</span>
                <input
                  type="url"
                  [value]="seo().ogImage"
                  (input)="upd('ogImage', v($event))"
                  placeholder="https://"
              /></label>
              <nx-seo-card
                [title]="seo().ogTitle || shownTitle()"
                [description]="seo().ogDescription || shownDesc()"
                [image]="seo().ogImage"
                [url]="pageUrl()"
              />

              <h3 class="sub">X (Twitter)</h3>
              <label class="field"
                ><span>Titel</span>
                <input
                  [value]="seo().twitterTitle"
                  (input)="upd('twitterTitle', v($event))"
                  [placeholder]="seo().ogTitle || shownTitle()"
              /></label>
              <label class="field"
                ><span>Beschreibung</span>
                <textarea
                  rows="2"
                  [value]="seo().twitterDescription"
                  (input)="upd('twitterDescription', v($event))"
                  [placeholder]="seo().ogDescription || shownDesc()"
                ></textarea>
              </label>
              <label class="field"
                ><span>Bildadresse</span>
                <input
                  type="url"
                  [value]="seo().twitterImage"
                  (input)="upd('twitterImage', v($event))"
                  placeholder="https://"
              /></label>
              <nx-seo-card
                [title]="seo().twitterTitle || seo().ogTitle || shownTitle()"
                [description]="seo().twitterDescription || seo().ogDescription || shownDesc()"
                [image]="seo().twitterImage || seo().ogImage"
                [url]="pageUrl()"
              />
              <p class="note">Leere Felder übernehmen den Titel und die Beschreibung der Seite.</p>
            </div>
          }
        }

        <div class="actions">
          <button type="button" class="btn" [disabled]="analyzing()" (click)="analyzeNow()">
            {{ analyzing() ? 'Analysiere …' : 'Analysieren' }}
          </button>
          <button type="button" class="btn" [disabled]="busy() || !dirty()" (click)="save()">
            {{ saving() ? 'Speichere …' : 'Speichern' }}
          </button>
          <button type="button" class="btn primary" [disabled]="busy()" (click)="saveAndApply()">
            {{ applying() ? 'Wende an …' : 'Speichern und anwenden' }}
          </button>
        </div>

        @if (results().length) {
          <section class="res" aria-live="polite">
            <h3 class="sub">Ergebnis der Anwendung</h3>
            @for (r of results(); track r.connector) {
              <p class="strong">{{ r.connector }}</p>
              <ul>
                @for (t of r.targets; track $index) {
                  <li>
                    <nx-seo-dot [light]="t.error ? 'bad' : 'good'" />
                    {{ t.label }}:
                    @if (t.error) {
                      {{ t.error }}
                    } @else {
                      {{ t.changed }} geändert
                    }
                  </li>
                }
              </ul>
            } @empty {
              <p class="muted">Keine Ziele.</p>
            }
          </section>
        }
      }
    </div>
  `,
  styles: `
    .panel {
      display: grid;
      gap: 8px;
    }
    .alert {
      background: #fdecea;
      border: 1px solid #f0b8b4;
      border-radius: 8px;
      padding: 8px 10px;
      display: flex;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      font-size: 0.9rem;
    }
    .tabs {
      display: flex;
      gap: 2px;
      border-bottom: 1px solid var(--line);
    }
    .tabs button {
      all: unset;
      cursor: pointer;
      padding: 6px 10px;
      font-weight: 600;
      font-size: 0.9rem;
      border-bottom: 2px solid transparent;
      display: inline-flex;
      gap: 6px;
      align-items: center;
    }
    .tabs button.on {
      border-bottom-color: var(--green);
      color: var(--green-d);
    }
    .tabs button:focus-visible,
    .seg button:focus-visible {
      outline: 2px solid var(--green);
      outline-offset: 1px;
    }
    .dirty {
      margin: 0;
      background: #fff8e6;
      border: 1px solid #ecd9a0;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 0.85rem;
    }
    .row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .between {
      justify-content: space-between;
    }
    .seg {
      display: inline-flex;
      border: 1px solid var(--line);
      border-radius: 6px;
      overflow: hidden;
    }
    .seg button {
      all: unset;
      cursor: pointer;
      padding: 2px 10px;
      font-size: 0.82rem;
    }
    .seg button.on {
      background: var(--green);
      color: #fff;
    }
    .bar {
      height: 6px;
      background: #e6e9e3;
      border-radius: 3px;
      overflow: hidden;
      margin-top: -6px;
    }
    .bar i {
      display: block;
      height: 100%;
    }
    .bar i.good,
    .lv.good {
      background: #3f9b3a;
    }
    .bar i.ok {
      background: #e2900f;
    }
    .bar i.bad {
      background: #c9302c;
    }
    .lv {
      background: none !important;
    }
    .lv.good {
      color: var(--green-d);
    }
    .lv.ok {
      color: #8a5a00;
    }
    .lv.bad {
      color: var(--danger);
      font-weight: 600;
    }
    .field {
      margin-bottom: 4px;
    }
    .field input,
    .field textarea {
      width: 100%;
    }
    .check {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 6px 0;
    }
    .adv summary {
      cursor: pointer;
      font-weight: 600;
      margin: 6px 0;
    }
    .sub {
      font-size: 0.95rem;
      margin: 10px 0 4px;
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 6px;
      margin: 10px 0 0;
    }
    .stats dt {
      font-size: 0.75rem;
      color: var(--muted);
    }
    .stats dd {
      margin: 0;
      font-weight: 600;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 8px;
    }
    .res ul {
      list-style: none;
      margin: 2px 0;
      padding: 0;
      font-size: 0.9rem;
    }
    .res li {
      padding: 2px 0;
    }
  `,
})
export class SeoPanel {
  readonly key = input.required<string>();
  readonly html = input<string | undefined>();
  readonly title = input<string | undefined>();
  readonly slug = input<string | undefined>();
  readonly metaDescription = input<string | undefined>();
  /** Werte, die leere Felder vorbelegen (z. B. aus dem Editor). */
  readonly seed = input<Partial<SeoFields> | null>(null);

  readonly saved = output<SeoFields>();
  readonly applied = output<{ seo: SeoFields; results: ApplyResult[] }>();

  private readonly api = inject(SeoApi);
  private readonly toasts = inject(Toasts);
  private readonly debounce = new Debouncer(800);

  protected readonly tab = signal<Tab>('seo');
  protected readonly mobile = signal(false);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly seo = signal<SeoFields>(emptySeo());
  private readonly baseline = signal<SeoFields>(emptySeo());
  protected readonly current = signal<SeoCurrent | null>(null);
  protected readonly analysis = signal<AnalysisResult | null>(null);
  protected readonly analyzing = signal(false);
  protected readonly saving = signal(false);
  protected readonly applying = signal(false);
  protected readonly results = signal<ApplyResult[]>([]);

  protected readonly busy = computed(() => this.saving() || this.applying());
  readonly dirty = computed(() => !seoEqual(this.seo(), this.baseline()));
  protected readonly seoLight = computed(() => lightFromGroup(this.analysis()?.seo));
  protected readonly readLight = computed(() => lightFromGroup(this.analysis()?.readability));

  protected readonly titlePlaceholder = computed(() => this.title() || this.current()?.title || '');
  protected readonly descPlaceholder = computed(
    () => this.metaDescription() || this.current()?.metaDescription || '',
  );
  protected readonly shownTitle = computed(() => this.seo().metaTitle || this.titlePlaceholder());
  protected readonly shownDesc = computed(
    () => this.seo().metaDescription || this.descPlaceholder(),
  );
  protected readonly tInfo = computed(() => lengthInfo('title', this.shownTitle()));
  protected readonly dInfo = computed(() =>
    lengthInfo('description', this.shownDesc(), this.mobile()),
  );
  protected readonly pageUrl = computed(() => {
    const k = this.key();
    if (k.startsWith('site:')) return k.slice(5);
    return this.analysis()?.snippet?.url ?? '/';
  });

  private lastSig = '';
  private token = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.debounce.cancel());
    effect(() => {
      this.key();
      untracked(() => void this.load());
    });
    // Live-Analyse: entprellt bei jeder Änderung der Eingaben.
    effect(() => {
      if (!this.loaded()) return;
      const req = this.request();
      untracked(() => {
        const sig = JSON.stringify(req);
        if (sig === this.lastSig) return;
        this.debounce.schedule(() => void this.runAnalysis(req));
      });
    });
  }

  protected v(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected chk(e: Event) {
    return (e.target as HTMLInputElement).checked;
  }
  protected flesch = fleschLabel;
  protected upd<K extends keyof SeoFields>(k: K, value: SeoFields[K]) {
    this.seo.update((s) => ({ ...s, [k]: value }));
  }

  private request(): AnalyzeRequest {
    const s = this.seo();
    const html = this.html();
    const req: AnalyzeRequest = { key: this.key(), locale: 'de', focusKeyphrase: s.focusKeyphrase };
    if (html) req.html = html;
    const title = s.metaTitle || this.title();
    if (title) req.title = title;
    const desc = s.metaDescription || this.metaDescription();
    if (desc) req.metaDescription = desc;
    const slug = this.slug();
    if (slug) req.slug = slug;
    return req;
  }

  protected async load() {
    this.error.set('');
    this.loaded.set(false);
    this.analysis.set(null);
    this.results.set([]);
    this.debounce.cancel();
    this.lastSig = '';
    const key = this.key();
    try {
      const e = await this.api.getSeo(key);
      if (key !== this.key()) return;
      const seo = mergeSeed(e.seo, this.seed());
      this.baseline.set(seo);
      this.seo.set(seo);
      this.current.set(e.current);
      this.loaded.set(true);
      void this.runAnalysis(this.request());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    }
  }

  protected analyzeNow() {
    this.debounce.cancel();
    void this.runAnalysis(this.request(), true);
  }

  private async runAnalysis(req: AnalyzeRequest, manual = false) {
    const t = ++this.token;
    this.lastSig = JSON.stringify(req);
    this.analyzing.set(true);
    try {
      const r = await this.api.analyze(req);
      if (t === this.token) {
        this.analysis.set(r);
        this.error.set('');
      }
    } catch (e) {
      if (t === this.token) {
        if (e instanceof SeoApiError && e.unreachable) this.error.set(e.message);
        else if (manual) this.toasts.error(e);
        else this.error.set(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (t === this.token) this.analyzing.set(false);
    }
  }

  protected async save(): Promise<boolean> {
    this.saving.set(true);
    try {
      const saved = await this.api.saveSeo(this.key(), this.seo());
      this.baseline.set(saved);
      this.seo.set(saved);
      this.saved.emit(saved);
      this.toasts.ok('SEO-Angaben gespeichert.');
      return true;
    } catch (e) {
      this.toasts.error(e);
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  protected async saveAndApply() {
    if (this.dirty() && !(await this.save())) return;
    this.applying.set(true);
    try {
      const results = await this.api.apply(this.key());
      this.results.set(results);
      const failed = results.some((r) => r.targets.some((t) => t.error));
      if (failed)
        this.toasts.error(
          new Error(
            'Nicht alle Ziele konnten aktualisiert werden. Details stehen unter dem Panel.',
          ),
        );
      else this.toasts.ok('SEO-Angaben angewendet.');
      this.applied.emit({ seo: this.seo(), results });
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.applying.set(false);
    }
  }
}
