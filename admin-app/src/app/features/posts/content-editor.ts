import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink, type CanDeactivateFn } from '@angular/router';
import { ApiError, GhostApi } from '../../core/api.service';
import { Auth } from '../../core/auth.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import type { Author, Content, ContentType, Tag } from '../../core/models';
import {
  TYPE_LABEL,
  buildPayload,
  draftKey,
  emptyForm,
  formFromContent,
  hasGhostCards,
  parseDraft,
  readingMinutes,
  seoLevel,
  targetPath,
  validateForm,
  wordCount,
  type EditorForm,
  type LocalDraft,
  type TagRef,
} from './content-logic';
import { SeoPanel } from '../../shared/seo/seo-panel';
import type { SeoFields } from '../../shared/seo/seo.types';
import { ImagePicker } from './image-picker';
import { RichEditor } from './rich-editor';
import { TagChips } from './tag-chips';

/** Verhindert das Verlassen mit ungespeicherten Änderungen. */
export const canLeaveEditor: CanDeactivateFn<ContentEditor> = async (c) =>
  !c.dirty() ||
  inject(Confirm).ask('Du hast ungespeicherte Änderungen. Wirklich verlassen?', 'Verwerfen');

@Component({
  selector: 'nx-content-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, RichEditor, TagChips, SeoPanel],
  host: { '(document:keydown)': 'onKey($event)', '(window:beforeunload)': 'onUnload($event)' },
  template: `
    <div class="page-head">
      <h1>{{ isNew() ? L().neu : L().one + ' bearbeiten' }}</h1>
      <div class="row">
        @if (dirty()) {
          <span class="muted" role="status">Ungespeicherte Änderungen</span>
        }
        <a class="btn" [routerLink]="['/', type()]">← Zurück zur Liste</a>
      </div>
    </div>

    @if (!loaded()) {
      <p class="muted" role="status">{{ loadError() || 'Lade …' }}</p>
    } @else {
      @if (pendingDraft(); as d) {
        <div class="box banner" role="alert">
          <span
            >Es gibt einen lokalen Zwischenspeicher vom {{ d.at | date: 'dd.MM.yyyy HH:mm' }}, der
            nicht gespeichert wurde.</span
          >
          <span class="row"
            ><button type="button" class="btn small primary" (click)="restoreDraft()">
              Wiederherstellen</button
            ><button type="button" class="btn small" (click)="discardDraft()">
              Verwerfen
            </button></span
          >
        </div>
      }

      <div class="edit-grid">
        <div class="edit-main">
          <label class="visually-hidden" for="e-title">Titel</label>
          <input
            id="e-title"
            class="title-input"
            [value]="form().title"
            (input)="set('title', v($event))"
            [placeholder]="L().one + '-Titel'"
          />

          @if (cards()) {
            <div class="box warn" role="note">
              <strong>Dieser Inhalt enthält Ghost-Karten</strong> (zum Beispiel Galerie, Lesezeichen
              oder Schaltflächen). Der einfache Editor würde sie verändern. Darum werden nur die
              Metadaten gespeichert. Bearbeite den Text im
              <a [href]="ghostEditor()" target="_blank" rel="noopener">Ghost-Editor ↗</a>.
              <div>
                <button type="button" class="btn small" (click)="unlock()">
                  Trotzdem im einfachen Editor bearbeiten
                </button>
              </div>
            </div>
          }
          <nx-rich-editor
            [value]="form().html"
            (valueChange)="set('html', $event)"
            (edited)="htmlTouched.set(true)"
            [readonly]="cards()"
          />
          <p class="note count" aria-live="off">
            {{ words() }} {{ words() === 1 ? 'Wort' : 'Wörter' }} · Lesezeit ca.
            {{ minutes() }} Min.
            @if (!isNew() && !cards()) {
              · Reiche Inhalte mit Karten bearbeitest du im
              <a [href]="ghostEditor()" target="_blank" rel="noopener">Ghost-Editor ↗</a>
            }
          </p>
        </div>

        <aside class="edit-side">
          <section class="box">
            <h2>Veröffentlichen</h2>
            <label class="field"
              ><span>Status</span>
              <select [value]="form().status" (change)="set('status', v($event))">
                <option value="draft" [selected]="form().status === 'draft'">Entwurf</option>
                <option value="published" [selected]="form().status === 'published'">
                  Veröffentlicht
                </option>
                <option value="scheduled" [selected]="form().status === 'scheduled'">
                  Geplant
                </option>
                @if (form().status === 'sent') {
                  <option value="sent" selected>Versendet</option>
                }
              </select></label
            >
            @if (form().status !== 'draft') {
              <label class="field"
                ><span>{{
                  form().status === 'scheduled' ? 'Veröffentlichung am' : 'Veröffentlicht am'
                }}</span>
                <input
                  type="datetime-local"
                  [value]="form().publishedAt"
                  (input)="set('publishedAt', v($event))"
              /></label>
            }
            <label class="field"
              ><span>Sichtbarkeit</span>
              <select [value]="form().visibility" (change)="set('visibility', v($event))">
                <option value="public" [selected]="form().visibility === 'public'">
                  Öffentlich
                </option>
                <option value="members" [selected]="form().visibility === 'members'">
                  Nur Mitglieder
                </option>
                <option value="paid" [selected]="form().visibility === 'paid'">
                  Nur zahlende Mitglieder
                </option>
              </select></label
            >
            <label class="check"
              ><input
                type="checkbox"
                [checked]="form().featured"
                (change)="set('featured', $any($event.target).checked)"
              />
              Hervorgehoben</label
            >
            <div class="row actions">
              <button type="button" class="btn" [disabled]="saving()" (click)="save('draft')">
                Als Entwurf
              </button>
              <button
                type="button"
                class="btn primary"
                [disabled]="saving()"
                (click)="save('published')"
              >
                Veröffentlichen
              </button>
            </div>
            <button type="button" class="btn block" [disabled]="saving()" (click)="save()">
              {{ saving() ? 'Speichere …' : 'Speichern (Strg/Cmd + S)' }}
            </button>
            @if (previewHref(); as href) {
              <a class="btn block" [href]="href" target="_blank" rel="noopener">{{
                form().status === 'published' ? 'Ansehen ↗' : 'Vorschau ↗'
              }}</a>
            }
            @if (saved(); as s) {
              <p class="note">Zuletzt gespeichert um {{ s | date: 'HH:mm:ss' }}.</p>
            }
          </section>

          <section class="box">
            <h2>Autoren</h2>
            <div class="authors" role="group" aria-label="Autoren">
              @for (a of authors(); track a.id) {
                <label class="check"
                  ><input
                    type="checkbox"
                    [checked]="form().authors.includes(a.id)"
                    (change)="toggleAuthor(a.id, $any($event.target).checked)"
                  />
                  {{ a.name }}</label
                >
              } @empty {
                <span class="muted">Keine Benutzer gefunden.</span>
              }
            </div>
          </section>

          @if (type() === 'posts') {
            <section class="box">
              <h2>Themen</h2>
              <nx-tag-chips
                [value]="form().tags"
                (valueChange)="set('tags', $event)"
                [suggestions]="tagRefs()"
                label="Thema hinzufügen"
              />
              <p class="note">
                Mit Enter oder Komma bestätigen. Neue Themen werden beim Speichern angelegt.
              </p>
            </section>
          }

          <section class="box">
            <h2>Titelbild</h2>
            @if (form().featureImage) {
              <img
                class="thumb"
                [src]="form().featureImage"
                [alt]="form().featureImageAlt || 'Titelbild'"
              />
              <label class="field"
                ><span>Alt-Text</span
                ><input
                  [value]="form().featureImageAlt"
                  (input)="set('featureImageAlt', v($event))"
              /></label>
              <label class="field"
                ><span>Bildunterschrift</span
                ><input
                  [value]="form().featureImageCaption"
                  (input)="set('featureImageCaption', v($event))"
              /></label>
              <div class="row">
                <button type="button" class="btn small" (click)="pickFeature()">Ändern</button
                ><button type="button" class="btn small danger" (click)="removeFeature()">
                  Entfernen
                </button>
              </div>
            } @else {
              <button type="button" class="btn block" (click)="pickFeature()">
                Titelbild wählen
              </button>
            }
          </section>

          <section class="box">
            <h2>Kurztext</h2>
            <label class="visually-hidden" for="e-ex">Kurztext</label>
            <textarea
              id="e-ex"
              rows="3"
              maxlength="300"
              [value]="form().excerpt"
              (input)="set('excerpt', v($event))"
            ></textarea>
            <p class="note">
              {{ form().excerpt.length }} von 300 Zeichen. Erscheint in Vorschauen und
              Suchergebnissen.
            </p>
          </section>

          <section class="box">
            <h2>Adresse</h2>
            <label class="visually-hidden" for="e-slug">Adresse (Slug)</label>
            <input
              id="e-slug"
              [value]="form().slug"
              (input)="set('slug', v($event))"
              placeholder="wird aus dem Titel erzeugt"
            />
            <p class="note">
              Ziel: <code>{{ target() }}</code>
            </p>
          </section>

          @if (isNew()) {
            <p class="box note" role="note">
              Das SEO-Panel mit Analyse, Vorschau und Social-Angaben erscheint, sobald du den
              {{ L().one === 'Seite' ? 'Seitenentwurf' : 'Beitrag' }} zum ersten Mal gespeichert
              hast.
            </p>
            <details class="box">
              <summary>Suchmaschinen (SEO)</summary>
              <label class="field"
                ><span>Meta-Titel</span
                ><input
                  [value]="form().metaTitle"
                  (input)="set('metaTitle', v($event))"
                  [placeholder]="form().title"
                />
                <small [class]="'lv ' + titleLevel()"
                  >{{ form().metaTitle.length }} von 60 Zeichen</small
                ></label
              >
              <label class="field"
                ><span>Meta-Beschreibung</span
                ><textarea
                  rows="3"
                  [value]="form().metaDescription"
                  (input)="set('metaDescription', v($event))"
                ></textarea>
                <small [class]="'lv ' + descLevel()"
                  >{{ form().metaDescription.length }} von 160 Zeichen</small
                ></label
              >
              <label class="field"
                ><span>Kanonische Adresse</span
                ><input
                  type="url"
                  [value]="form().canonicalUrl"
                  (input)="set('canonicalUrl', v($event))"
                  placeholder="https://"
              /></label>
              <div class="serp" aria-label="Google-Vorschau">
                <div class="serp-url">nexpt.ch › {{ target() }}</div>
                <div class="serp-title">{{ form().metaTitle || form().title || 'Titel' }}</div>
                <div class="serp-desc">
                  {{
                    form().metaDescription ||
                      form().excerpt ||
                      'Hier erscheint die Beschreibung in den Suchergebnissen.'
                  }}
                </div>
              </div>
            </details>

            <details class="box">
              <summary>Social Media</summary>
              <label class="field"
                ><span>Open Graph: Titel</span
                ><input [value]="form().ogTitle" (input)="set('ogTitle', v($event))"
              /></label>
              <label class="field"
                ><span>Open Graph: Beschreibung</span
                ><textarea
                  rows="2"
                  [value]="form().ogDescription"
                  (input)="set('ogDescription', v($event))"
                ></textarea>
              </label>
              <div class="field">
                <span>Open Graph: Bild</span>
                <div class="row">
                  <input
                    class="grow"
                    [value]="form().ogImage"
                    (input)="set('ogImage', v($event))"
                    aria-label="Open Graph Bildadresse"
                  /><button type="button" class="btn small" (click)="pickInto('ogImage')">
                    Wählen
                  </button>
                </div>
              </div>
              <label class="field"
                ><span>Twitter: Titel</span
                ><input [value]="form().twitterTitle" (input)="set('twitterTitle', v($event))"
              /></label>
              <label class="field"
                ><span>Twitter: Beschreibung</span
                ><textarea
                  rows="2"
                  [value]="form().twitterDescription"
                  (input)="set('twitterDescription', v($event))"
                ></textarea>
              </label>
              <div class="field">
                <span>Twitter: Bild</span>
                <div class="row">
                  <input
                    class="grow"
                    [value]="form().twitterImage"
                    (input)="set('twitterImage', v($event))"
                    aria-label="Twitter Bildadresse"
                  /><button type="button" class="btn small" (click)="pickInto('twitterImage')">
                    Wählen
                  </button>
                </div>
              </div>
            </details>
          } @else {
            <section class="box" aria-label="SEO">
              <h2>SEO</h2>
              <nx-seo-panel
                [key]="seoKey()"
                [html]="form().html"
                [title]="form().title"
                [slug]="form().slug"
                [metaDescription]="form().metaDescription || form().excerpt"
                [seed]="seoSeed()"
                (applied)="onSeoApplied($event.seo)"
              />
            </section>
          }

          <details class="box">
            <summary>Code-Injection</summary>
            <label class="field"
              ><span>Im Kopfbereich (Header)</span
              ><textarea
                rows="4"
                class="mono"
                spellcheck="false"
                [value]="form().codeHead"
                (input)="set('codeHead', v($event))"
              ></textarea>
            </label>
            <label class="field"
              ><span>Am Seitenende (Footer)</span
              ><textarea
                rows="4"
                class="mono"
                spellcheck="false"
                [value]="form().codeFoot"
                (input)="set('codeFoot', v($event))"
              ></textarea>
            </label>
            <p class="note">
              Wird nur auf dieser {{ L().one === 'Seite' ? 'Seite' : 'Beitragsseite' }} eingebunden.
            </p>
          </details>

          <details class="box">
            <summary>Template</summary>
            <label class="field"
              ><span>Eigenes Template</span
              ><input
                [value]="form().template"
                (input)="set('template', v($event))"
                placeholder="z. B. custom-landing"
              />
              <small
                >Name der Theme-Datei ohne «.hbs» (Dateiname beginnt mit custom-).</small
              ></label
            >
          </details>
        </aside>
      </div>
    }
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
    .banner {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      background: #fff8e6;
      border-color: #ecd9a0;
    }
    .warn {
      background: #fff8e6;
      border-color: #ecd9a0;
      font-size: 0.92rem;
    }
    .warn .btn {
      margin-top: 8px;
    }
    .count {
      margin-top: 8px;
    }
    .check {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 6px 0;
    }
    .actions {
      margin: 12px 0 0;
    }
    .authors {
      display: grid;
      max-height: 170px;
      overflow: auto;
    }
    .thumb {
      width: 100%;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    summary {
      cursor: pointer;
      font-weight: 700;
      font-size: 0.95rem;
    }
    details.box[open] summary {
      margin-bottom: 12px;
    }
    .mono {
      font-family: ui-monospace, Menlo, monospace;
      font-size: 0.82rem;
    }
    .lv.ok {
      color: var(--green-d);
    }
    .lv.warn {
      color: #8a5a00;
    }
    .lv.bad {
      color: var(--danger);
      font-weight: 600;
    }
    .serp {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px 12px;
      background: #fff;
      font-family: Arial, sans-serif;
    }
    .serp-url {
      color: #4d5156;
      font-size: 0.78rem;
    }
    .serp-title {
      color: #1a0dab;
      font-size: 1.1rem;
      line-height: 1.3;
      margin: 2px 0;
      overflow-wrap: anywhere;
    }
    .serp-desc {
      color: #4d5156;
      font-size: 0.85rem;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
    @media (max-width: 900px) {
      .edit-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ContentEditor {
  readonly type = input.required<ContentType>();
  readonly id = input<string>();

  private readonly api = inject(GhostApi);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  private readonly picker = inject(ImagePicker);

  protected readonly L = computed(() => TYPE_LABEL[this.type()]);
  readonly form = signal<EditorForm>(emptyForm());
  private readonly baseline = signal<EditorForm>(emptyForm());
  protected readonly htmlTouched = signal(false);
  protected readonly loaded = signal(false);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly saved = signal<Date | null>(null);
  protected readonly pendingDraft = signal<LocalDraft | null>(null);
  protected readonly authors = signal<Author[]>([]);
  protected readonly tags = signal<Tag[]>([]);
  private readonly record = signal<Content | null>(null);
  private readonly serverHtml = signal('');
  private readonly unlocked = signal(false);

  protected readonly isNew = computed(() => !this.id());
  readonly dirty = computed(
    () => this.loaded() && JSON.stringify(this.form()) !== JSON.stringify(this.baseline()),
  );
  protected readonly cards = computed(
    () => !this.isNew() && hasGhostCards(this.serverHtml()) && !this.unlocked(),
  );
  protected readonly words = computed(() => wordCount(this.form().html));
  protected readonly minutes = computed(() => readingMinutes(this.words()));
  protected readonly tagRefs = computed<TagRef[]>(() =>
    this.tags().map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
  );
  protected readonly titleLevel = computed(() => seoLevel(this.form().metaTitle.length, 60));
  protected readonly descLevel = computed(() => seoLevel(this.form().metaDescription.length, 160));
  /** Schlüssel für den SEO-Dienst. Nur bei gespeichertem Inhalt. */
  protected readonly seoKey = computed(
    () => `ghost:${this.type() === 'posts' ? 'post' : 'page'}:${this.id()}`,
  );
  /** Werte aus dem Editor (Ghost-Felder) füllen leere Panel-Felder vor. */
  protected readonly seoSeed = computed<Partial<SeoFields>>(() => {
    const b = this.baseline();
    return {
      metaTitle: b.metaTitle,
      metaDescription: b.metaDescription,
      canonical: b.canonicalUrl,
      ogTitle: b.ogTitle,
      ogDescription: b.ogDescription,
      ogImage: b.ogImage,
      twitterTitle: b.twitterTitle,
      twitterDescription: b.twitterDescription,
      twitterImage: b.twitterImage,
    };
  });
  protected readonly target = computed(() =>
    targetPath(this.type(), this.form().slug || '<adresse>'),
  );
  protected readonly ghostEditor = computed(
    () => `/ghost/#/editor/${this.type() === 'posts' ? 'post' : 'page'}/${this.id()}`,
  );
  protected readonly previewHref = computed(() => {
    const r = this.record();
    if (!r) return null;
    return this.form().status === 'published' && r.status === 'published'
      ? targetPath(this.type(), r.slug)
      : `/p/${r.uuid}/`;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      this.type();
      untracked(() => void this.load(id));
    });
    // Lokaler Zwischenspeicher: verzögert schreiben, solange nichts wiederhergestellt werden muss.
    effect((onCleanup) => {
      const f = this.form();
      if (!this.dirty() || this.pendingDraft()) return;
      const t = setTimeout(() => this.writeDraft(f), 1200);
      onCleanup(() => clearTimeout(t));
    });
  }

  protected v(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected set<K extends keyof EditorForm>(k: K, value: EditorForm[K] | string) {
    this.form.update((f) => ({ ...f, [k]: value }));
  }
  protected toggleAuthor(id: string, on: boolean) {
    this.form.update((f) => ({
      ...f,
      authors: on ? [...f.authors.filter((a) => a !== id), id] : f.authors.filter((a) => a !== id),
    }));
  }

  private key() {
    return draftKey(this.type(), this.id());
  }
  private writeDraft(form: EditorForm) {
    try {
      localStorage.setItem(
        this.key(),
        JSON.stringify({
          at: Date.now(),
          base: this.record()?.updated_at ?? '',
          form,
        } satisfies LocalDraft),
      );
    } catch {
      /* Speicher voll oder gesperrt */
    }
  }
  private clearDraft() {
    try {
      localStorage.removeItem(this.key());
    } catch {
      /* egal */
    }
  }

  private async load(id: string | undefined) {
    this.loaded.set(false);
    this.loadError.set('');
    this.htmlTouched.set(false);
    this.unlocked.set(false);
    this.pendingDraft.set(null);
    try {
      const type = this.type();
      const [users, tags, item] = await Promise.all([
        this.api.get<{ users: Author[] }>('/users/?limit=all&order=name%20asc'),
        type === 'posts'
          ? this.api.get<{ tags: Tag[] }>('/tags/?limit=all&order=name%20asc')
          : Promise.resolve({ tags: [] as Tag[] }),
        id
          ? this.api.get<Record<string, Content[]>>(
              `/${type}/${id}/?formats=html&include=tags,authors`,
            )
          : Promise.resolve(null),
      ]);
      this.authors.set(users.users);
      this.tags.set(tags.tags);
      let form = emptyForm();
      if (item) {
        const c = item[type][0];
        this.record.set(c);
        this.serverHtml.set(c.html ?? '');
        form = formFromContent(c);
      } else {
        this.record.set(null);
        this.serverHtml.set('');
        const me = this.auth.user();
        if (me) form.authors = [me.id];
      }
      this.baseline.set(form);
      this.form.set(form);
      const draft = parseDraft(localStorage.getItem(this.key()));
      if (draft && JSON.stringify(draft.form) !== JSON.stringify(form))
        this.pendingDraft.set(draft);
      this.loaded.set(true);
    } catch (e) {
      this.loadError.set(e instanceof Error ? e.message : 'Konnte nicht geladen werden.');
      this.toasts.error(e);
    }
  }

  /**
   * Das Panel hat die SEO-Felder in Ghost geschrieben. Wir übernehmen sie in Formular und
   * Ausgangsstand und holen updated_at neu, damit das nächste Speichern keinen Konflikt meldet.
   */
  protected async onSeoApplied(seo: SeoFields) {
    const patch = {
      metaTitle: seo.metaTitle,
      metaDescription: seo.metaDescription,
      canonicalUrl: seo.canonical,
      ogTitle: seo.ogTitle,
      ogDescription: seo.ogDescription,
      ogImage: seo.ogImage,
      twitterTitle: seo.twitterTitle,
      twitterDescription: seo.twitterDescription,
      twitterImage: seo.twitterImage,
    };
    this.form.update((f) => ({ ...f, ...patch }));
    this.baseline.update((f) => ({ ...f, ...patch }));
    try {
      const type = this.type();
      const res = await this.api.get<Record<string, Content[]>>(
        `/${type}/${this.id()}/?include=tags,authors`,
      );
      const c = res[type][0];
      this.record.update((r) => (r ? { ...r, updated_at: c.updated_at } : c));
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected restoreDraft() {
    const d = this.pendingDraft();
    if (!d) return;
    this.form.set(d.form);
    this.htmlTouched.set(d.form.html !== this.baseline().html);
    this.pendingDraft.set(null);
  }
  protected discardDraft() {
    this.clearDraft();
    this.pendingDraft.set(null);
  }

  protected async unlock() {
    if (
      await this.confirm.ask(
        'Der einfache Editor kann Karten (Galerie, Lesezeichen, Schaltflächen) beschädigen. Willst du den Text trotzdem hier bearbeiten?',
        'Trotzdem bearbeiten',
        true,
      )
    )
      this.unlocked.set(true);
  }

  protected async pickFeature() {
    try {
      const img = await this.picker.pick();
      if (img)
        this.form.update((f) => ({
          ...f,
          featureImage: img.url,
          featureImageAlt: img.alt || f.featureImageAlt,
        }));
    } catch (e) {
      this.toasts.error(e);
    }
  }
  protected removeFeature() {
    this.form.update((f) => ({
      ...f,
      featureImage: '',
      featureImageAlt: '',
      featureImageCaption: '',
    }));
  }
  protected async pickInto(key: 'ogImage' | 'twitterImage') {
    try {
      const img = await this.picker.pick();
      if (img) this.set(key, img.url);
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected onKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void this.save();
    }
  }
  protected onUnload(e: BeforeUnloadEvent) {
    if (this.dirty()) e.preventDefault();
  }

  protected async save(forceStatus?: 'draft' | 'published') {
    if (this.saving() || !this.loaded()) return;
    if (forceStatus) this.set('status', forceStatus);
    const f = this.form();
    const err = validateForm(f, this.type());
    if (err) {
      this.toasts.error(new Error(err));
      return;
    }
    const type = this.type();
    const touched = this.htmlTouched() && !this.cards();
    const rec = buildPayload(f, {
      type,
      htmlTouched: touched,
      baseline: this.baseline(),
      updatedAt: this.record()?.updated_at,
    });
    const query = `?include=tags,authors&formats=html${touched ? '&source=html' : ''}`;
    this.saving.set(true);
    try {
      const res = this.isNew()
        ? await this.api.post<Record<string, Content[]>>(`/${type}/${query}`, { [type]: [rec] })
        : await this.api.put<Record<string, Content[]>>(`/${type}/${this.id()}/${query}`, {
            [type]: [rec],
          });
      const c = res[type][0];
      // Den lokalen Text behalten, damit der Cursor nicht springt.
      const next: EditorForm = { ...formFromContent(c), html: touched ? f.html : this.form().html };
      this.record.set(c);
      this.baseline.set(next);
      this.form.set(next);
      this.htmlTouched.set(false);
      this.clearDraft();
      this.saved.set(new Date());
      this.toasts.ok(`${this.L().one} gespeichert.`);
      if (this.isNew()) await this.router.navigate(['/', type, 'edit', c.id], { replaceUrl: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 409)
        this.toasts.error(
          new Error(
            `Jemand hat ${this.type() === 'pages' ? 'diese Seite' : 'diesen Beitrag'} inzwischen geändert. Lade die Seite neu, bevor du speicherst. Deine Eingaben bleiben lokal zwischengespeichert.`,
          ),
        );
      else this.toasts.error(e);
    } finally {
      this.saving.set(false);
    }
  }
}
