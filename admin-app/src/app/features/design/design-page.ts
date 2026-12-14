import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Toasts } from '../../core/toast.service';
import {
  CustomSetting,
  NavItem,
  SOCIAL_KEYS,
  SOCIAL_LABELS,
  SocialKey,
  isHexColor,
  isHttpsUrl,
  navErrors,
  parseNav,
  serializeNav,
} from './design.logic';
import { ImageField } from './image-field';
import { NavEditor } from './nav-editor';

interface ThemeInfo {
  name: string;
  active?: boolean;
  package?: { name?: string; version?: string; description?: string };
  warnings?: { rule?: string; details?: string; message?: string }[];
  errors?: { rule?: string; details?: string; message?: string }[];
}
interface State {
  title: string;
  description: string;
  accent_color: string;
  icon: string;
  logo: string;
  cover_image: string;
  social: Record<string, string>;
  codeinjection_head: string;
  codeinjection_foot: string;
  nav: NavItem[];
  nav2: NavItem[];
  custom: Record<string, unknown>;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

@Component({
  selector: 'nx-design-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImageField, NavEditor],
  host: { '(window:beforeunload)': 'warnUnload($event)' },
  template: `
    <div class="page-head">
      <h1>Design</h1>
      <div class="row">
        @if (dirty()) {
          <span class="muted" role="status" style="align-self:center"
            >Ungespeicherte Änderungen</span
          >
        }
        <button
          class="btn primary"
          type="button"
          [disabled]="saving() || !dirty() || loading()"
          (click)="save()"
        >
          {{ saving() ? 'Speichere …' : 'Speichern' }}
        </button>
      </div>
    </div>

    @if (loading()) {
      <p class="muted" role="status">Lade Design …</p>
    } @else if (failed()) {
      <p class="error" role="alert">
        Das Design konnte nicht geladen werden.
        <button class="link" type="button" (click)="load()">Nochmals versuchen</button>
      </p>
    } @else {
      @if (errors().length) {
        <div class="box" role="alert" style="border-color:#e3b8b4">
          <strong class="error">Bitte korrigieren:</strong>
          <ul>
            @for (e of errors(); track e) {
              <li>{{ e }}</li>
            }
          </ul>
        </div>
      }

      <nx-nav-editor
        id="nav1"
        title="Hauptnavigation"
        hint="Relative Adressen beginnen mit /, zum Beispiel /blog/. Externe Adressen mit https://. Das Blog-Theme zeigt die Navigation nur, wenn es sie verwendet."
        [(items)]="nav"
      />
      <nx-nav-editor
        id="nav2"
        title="Zweite Navigation"
        hint="Meist leer. Üblich für Fusszeilen-Links wie Impressum und Datenschutz."
        [(items)]="nav2"
      />

      @if (customDefs().length) {
        <section class="box" aria-labelledby="th-h">
          <h2 id="th-h">Texte und Optionen des Themes</h2>
          @for (c of customDefs(); track c.key) {
            @switch (c.type) {
              @case ('boolean') {
                <label class="field" style="display:flex;gap:8px;align-items:center"
                  ><input
                    type="checkbox"
                    style="width:auto"
                    [checked]="!!custom()[c.key]"
                    (change)="setCustom(c.key, $any($event.target).checked)"
                  /><span>{{ c.description || c.key }}</span></label
                >
              }
              @case ('select') {
                <label class="field"
                  ><span>{{ c.description || c.key }}</span>
                  <select (change)="setCustom(c.key, $any($event.target).value)">
                    @for (o of c.options ?? []; track o) {
                      <option [value]="o" [selected]="o === custom()[c.key]">{{ o }}</option>
                    }
                  </select></label
                >
              }
              @case ('color') {
                <label class="field"
                  ><span>{{ c.description || c.key }}</span
                  ><input
                    type="color"
                    [value]="str(custom()[c.key]) || '#000000'"
                    (input)="setCustom(c.key, $any($event.target).value)"
                /></label>
              }
              @case ('image') {
                <nx-image-field
                  [label]="c.description || c.key"
                  [value]="str(custom()[c.key])"
                  (valueChange)="setCustom(c.key, $event)"
                />
              }
              @default {
                <label class="field"
                  ><span>{{ c.description || c.key }}</span
                  ><input
                    [value]="str(custom()[c.key])"
                    (input)="setCustom(c.key, $any($event.target).value)"
                /></label>
              }
            }
          }
        </section>
      }

      <section class="box" aria-labelledby="brand-h">
        <h2 id="brand-h">Marke</h2>
        <label class="field"
          ><span>Titel der Website</span
          ><input [value]="title()" (input)="title.set($any($event.target).value)"
        /></label>
        <label class="field"
          ><span>Beschreibung</span
          ><textarea
            rows="2"
            [value]="description()"
            (input)="description.set($any($event.target).value)"
          ></textarea>
        </label>
        <label class="field"
          ><span>Akzentfarbe</span>
          <span class="row" style="align-items:center"
            ><input
              type="color"
              [value]="accent() || '#507a35'"
              (input)="accent.set($any($event.target).value)"
            /><code>{{ accent() }}</code></span
          ></label
        >
        <nx-image-field
          label="Website-Icon"
          purpose="icon"
          hint="Quadratisch, mindestens 60 × 60 Pixel, PNG oder ICO."
          [(value)]="icon"
        />
        <nx-image-field
          label="Logo"
          hint="Wird im Theme angezeigt, wenn es ein Logo vorsieht."
          [(value)]="logo"
        />
        <nx-image-field
          label="Titelbild"
          hint="Grosses Bild für die Startseite, wenn das Theme es nutzt."
          [(value)]="cover"
        />
      </section>

      <section class="box" aria-labelledby="soc-h">
        <h2 id="soc-h">Social-Konten</h2>
        <p class="muted">
          Vollständige Adressen mit https://, zum Beispiel https://www.linkedin.com/company/nexpt.
          Leer lassen, was es nicht gibt.
        </p>
        <div class="cols">
          @for (k of socialKeys; track k) {
            <label class="field"
              ><span>{{ socialLabels[k] }}</span
              ><input
                type="url"
                [value]="social()[k] ?? ''"
                placeholder="https://"
                (input)="setSocial(k, $any($event.target).value)"
            /></label>
          }
        </div>
      </section>

      <section class="box" aria-labelledby="code-h">
        <h2 id="code-h">Code-Injektion</h2>
        <p class="note" role="note" style="color:var(--danger)">
          <strong>Vorsicht:</strong> Dieser Code läuft auf jeder öffentlichen Seite. Füge nur Code
          aus Quellen ein, denen du vertraust. Fehlerhafter Code kann die Website kaputt machen oder
          Besucherdaten abgreifen.
        </p>
        <label class="field"
          ><span>Code im Kopfbereich (vor &lt;/head&gt;)</span
          ><textarea
            rows="5"
            class="source"
            spellcheck="false"
            [value]="head()"
            (input)="head.set($any($event.target).value)"
          ></textarea>
        </label>
        <label class="field"
          ><span>Code im Fussbereich (vor &lt;/body&gt;)</span
          ><textarea
            rows="5"
            class="source"
            spellcheck="false"
            [value]="foot()"
            (input)="foot.set($any($event.target).value)"
          ></textarea>
        </label>
      </section>

      <section class="box" aria-labelledby="themes-h">
        <h2 id="themes-h">Themes</h2>
        <p class="note" role="note">
          Das Theme kommt aus Git (themes/nexpt-blog) und wird per Deploy eingespielt. Hier lädst du
          keins hoch und wechselst keins.
        </p>
        @if (themes().length === 0) {
          <p class="muted">Keine Theme-Angaben erhalten.</p>
        } @else {
          <ul class="plain">
            @for (t of themes(); track t.name) {
              <li>
                <span class="strong">{{ t.name }}</span>
                @if (t.package?.version) {
                  <span class="muted">Version {{ t.package?.version }}</span>
                }
                @if (t.active) {
                  <span class="pill published">Aktiv</span>
                }
                @for (w of t.warnings ?? []; track $index) {
                  <div class="note" style="color:#6b4a0a">
                    Warnung: {{ w.message || w.rule || w.details }}
                  </div>
                }
                @for (w of t.errors ?? []; track $index) {
                  <div class="note error">Fehler: {{ w.message || w.rule || w.details }}</div>
                }
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
})
export class DesignPage {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);

  protected readonly socialKeys = SOCIAL_KEYS;
  protected readonly socialLabels = SOCIAL_LABELS;
  protected readonly str = str;

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly themes = signal<ThemeInfo[]>([]);
  protected readonly customDefs = signal<CustomSetting[]>([]);
  private readonly keys = signal<Set<string>>(new Set());
  private readonly saved = signal('');

  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly accent = signal('');
  protected readonly icon = signal('');
  protected readonly logo = signal('');
  protected readonly cover = signal('');
  protected readonly social = signal<Record<string, string>>({});
  protected readonly head = signal('');
  protected readonly foot = signal('');
  protected readonly nav = signal<NavItem[]>([]);
  protected readonly nav2 = signal<NavItem[]>([]);
  protected readonly custom = signal<Record<string, unknown>>({});

  private readonly state = computed<State>(() => ({
    title: this.title(),
    description: this.description(),
    accent_color: this.accent(),
    icon: this.icon(),
    logo: this.logo(),
    cover_image: this.cover(),
    social: this.social(),
    codeinjection_head: this.head(),
    codeinjection_foot: this.foot(),
    nav: this.nav(),
    nav2: this.nav2(),
    custom: this.custom(),
  }));
  readonly dirty = computed(() => !this.loading() && JSON.stringify(this.state()) !== this.saved());

  protected readonly errors = computed(() => {
    const e: string[] = [];
    if (navErrors(this.nav()).some(Boolean)) e.push('Die Hauptnavigation hat ungültige Einträge.');
    if (navErrors(this.nav2()).some(Boolean))
      e.push('Die zweite Navigation hat ungültige Einträge.');
    if (this.accent() && !isHexColor(this.accent())) e.push('Die Akzentfarbe ist ungültig.');
    for (const [k, v] of Object.entries(this.social()))
      if (v.trim() && !isHttpsUrl(v))
        e.push(`${SOCIAL_LABELS[k as SocialKey] ?? k}: Die Adresse muss mit https:// beginnen.`);
    return e;
  });

  constructor() {
    void this.load();
  }

  async load() {
    this.loading.set(true);
    this.failed.set(false);
    try {
      const [s, c, t] = await Promise.all([
        this.api.get('/settings/'),
        this.api.get('/custom_theme_settings/').catch(() => ({ custom_theme_settings: [] })),
        this.api.get('/themes/').catch(() => ({ themes: [] })),
      ]);
      const map = new Map<string, unknown>(
        (s.settings as { key: string; value: unknown }[]).map((x) => [x.key, x.value]),
      );
      this.keys.set(new Set(map.keys()));
      this.title.set(str(map.get('title')));
      this.description.set(str(map.get('description')));
      this.accent.set(str(map.get('accent_color')));
      this.icon.set(str(map.get('icon')));
      this.logo.set(str(map.get('logo')));
      this.cover.set(str(map.get('cover_image')));
      this.social.set(
        Object.fromEntries(SOCIAL_KEYS.filter((k) => map.has(k)).map((k) => [k, str(map.get(k))])),
      );
      this.head.set(str(map.get('codeinjection_head')));
      this.foot.set(str(map.get('codeinjection_foot')));
      this.nav.set(parseNav(map.get('navigation')));
      this.nav2.set(parseNav(map.get('secondary_navigation')));
      const defs: CustomSetting[] = c.custom_theme_settings;
      this.customDefs.set(defs);
      this.custom.set(Object.fromEntries(defs.map((d) => [d.key, d.value])));
      this.themes.set(t.themes);
      this.saved.set(JSON.stringify(this.state()));
    } catch (e) {
      this.failed.set(true);
      this.toasts.error(e);
    }
    this.loading.set(false);
  }

  protected setCustom(key: string, v: unknown) {
    this.custom.update((c) => ({ ...c, [key]: v }));
  }
  protected setSocial(key: string, v: string) {
    this.social.update((c) => ({ ...c, [key]: v }));
  }

  protected warnUnload(ev: Event) {
    if (this.dirty()) ev.preventDefault();
  }

  async save() {
    if (this.errors().length) {
      this.toasts.error(new Error('Bitte korrigiere zuerst die markierten Angaben.'));
      return;
    }
    this.saving.set(true);
    try {
      const k = this.keys();
      const list: { key: string; value: unknown }[] = [
        { key: 'title', value: this.title().trim() },
        { key: 'description', value: this.description().trim() },
        { key: 'accent_color', value: this.accent() },
        { key: 'icon', value: this.icon() || null },
        { key: 'logo', value: this.logo() || null },
        { key: 'cover_image', value: this.cover() || null },
        { key: 'codeinjection_head', value: this.head() },
        { key: 'codeinjection_foot', value: this.foot() },
        { key: 'navigation', value: serializeNav(this.nav()) },
        { key: 'secondary_navigation', value: serializeNav(this.nav2()) },
        ...Object.entries(this.social()).map(([key, v]) => ({ key, value: v.trim() || null })),
      ].filter((x) => k.has(x.key));
      await this.api.put('/settings/', { settings: list });
      const defs = this.customDefs();
      if (defs.length)
        await this.api.put('/custom_theme_settings/', {
          custom_theme_settings: defs.map((d) => ({ key: d.key, value: this.custom()[d.key] })),
        });
      this.nav.set(parseNav(serializeNav(this.nav())));
      this.nav2.set(parseNav(serializeNav(this.nav2())));
      this.saved.set(JSON.stringify(this.state()));
      this.toasts.ok('Design gespeichert.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.saving.set(false);
  }
}
