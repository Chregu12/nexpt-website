import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { Toasts } from '../../core/toast.service';
import { ImageField } from '../design/image-field';
import { TABS, Tab, changedKeys, tabProblems, visibleFields } from './settings.config';

type Values = Record<string, unknown>;

@Component({
  selector: 'nx-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, ImageField],
  host: { '(window:beforeunload)': 'warnUnload($event)' },
  template: `
    <div class="page-head"><h1>Einstellungen</h1></div>
    <nav aria-label="Bereiche der Einstellungen">
      <ul class="subsubsub" style="margin-bottom:16px;flex-wrap:wrap">
        @for (t of tabs; track t.id) {
          <li>
            <a
              class="link"
              [routerLink]="['/settings', t.id]"
              routerLinkActive="on"
              [attr.aria-current]="t.id === tab().id ? 'page' : null"
              >{{ t.label }}</a
            >
            @if (tabDirty(t)) {
              <span class="muted" title="Ungespeicherte Änderungen" aria-label="ungespeichert">
                •</span
              >
            }
          </li>
        }
      </ul>
    </nav>

    @if (loading()) {
      <p class="muted" role="status">Lade Einstellungen …</p>
    } @else if (failed()) {
      <p class="error" role="alert">
        Die Einstellungen konnten nicht geladen werden.
        <button class="link" type="button" (click)="load()">Nochmals versuchen</button>
      </p>
    } @else {
      <form
        class="box narrow"
        (submit)="$event.preventDefault(); save()"
        [attr.aria-label]="tab().label"
      >
        <h2>{{ tab().label }}</h2>
        @if (tab().intro) {
          <p class="note" role="note">{{ tab().intro }}</p>
        }
        @if (fields().length === 0) {
          <p class="muted">Die Website liefert für diesen Bereich keine Felder.</p>
        }
        @for (f of fields(); track f.key) {
          @if (!f.showIf || values()[f.showIf]) {
            @switch (f.kind) {
              @case ('bool') {
                <div class="field">
                  <label style="display:flex;gap:8px;align-items:center"
                    ><input
                      type="checkbox"
                      style="width:auto"
                      [checked]="!!values()[f.key]"
                      (change)="set(f.key, $any($event.target).checked)"
                    /><span>{{ f.label }}</span></label
                  >
                  @if (f.hint) {
                    <small>{{ f.hint }}</small>
                  }
                </div>
              }
              @case ('select') {
                <label class="field"
                  ><span>{{ f.label }}</span>
                  <select (change)="set(f.key, $any($event.target).value)">
                    @for (o of f.options ?? []; track o[0]) {
                      <option [value]="o[0]" [selected]="o[0] === values()[f.key]">
                        {{ o[1] }}
                      </option>
                    }
                  </select>
                  @if (f.hint) {
                    <small>{{ f.hint }}</small>
                  }
                </label>
              }
              @case ('textarea') {
                <label class="field"
                  ><span>{{ f.label }}</span
                  ><textarea
                    rows="3"
                    [value]="str(f.key)"
                    (input)="set(f.key, $any($event.target).value)"
                  ></textarea>
                  @if (f.hint) {
                    <small>{{ f.hint }}</small>
                  }
                </label>
              }
              @case ('image') {
                <nx-image-field
                  [label]="f.label"
                  [hint]="f.hint ?? ''"
                  [value]="str(f.key)"
                  (valueChange)="set(f.key, $event)"
                />
              }
              @case ('password') {
                <label class="field"
                  ><span>{{ f.label }}</span
                  ><input
                    type="text"
                    autocomplete="off"
                    [value]="str(f.key)"
                    (input)="set(f.key, $any($event.target).value)"
                  />
                  @if (f.hint) {
                    <small>{{ f.hint }}</small>
                  }
                </label>
              }
              @default {
                <label class="field"
                  ><span>{{ f.label }}</span
                  ><input [value]="str(f.key)" (input)="set(f.key, $any($event.target).value)" />
                  @if (f.hint) {
                    <small>{{ f.hint }}</small>
                  }
                </label>
              }
            }
          }
        }
        @if (problems().length) {
          <ul class="plain error" role="alert">
            @for (p of problems(); track p) {
              <li>{{ p }}</li>
            }
          </ul>
        }
        <div class="row">
          <button class="btn primary" type="submit" [disabled]="saving() || !tabChanged()">
            {{ saving() ? 'Speichere …' : 'Speichern' }}
          </button>
          @if (tabChanged()) {
            <span class="muted" role="status" style="align-self:center"
              >Ungespeicherte Änderungen</span
            >
          }
        </div>
      </form>
    }
  `,
})
export class SettingsPage {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });

  protected readonly tabs = TABS;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly values = signal<Values>({});
  private readonly saved = signal<Values>({});
  private readonly available = signal<ReadonlySet<string>>(new Set());

  protected readonly tab = computed<Tab>(
    () => TABS.find((t) => t.id === this.params().get('tab')) ?? TABS[0],
  );
  protected readonly fields = computed(() => visibleFields(this.tab(), this.available()));
  protected readonly tabChanged = computed(
    () => changedKeys(this.tab(), this.values(), this.saved()).length > 0,
  );
  protected readonly problems = signal<string[]>([]);
  readonly dirty = computed(() =>
    TABS.some((t) => changedKeys(t, this.values(), this.saved()).length > 0),
  );

  constructor() {
    void this.load();
    effect(() => {
      this.tab();
      untracked(() => this.problems.set([]));
    });
  }

  async load() {
    this.loading.set(true);
    this.failed.set(false);
    try {
      const res = await this.api.get('/settings/');
      const all = Object.fromEntries(
        (res.settings as { key: string; value: unknown }[]).map((s) => [s.key, s.value]),
      );
      const wanted = new Set(TABS.flatMap((t) => t.fields.map((f) => f.key)));
      const v: Values = {};
      for (const k of Object.keys(all))
        if (wanted.has(k)) v[k] = typeof all[k] === 'boolean' ? all[k] : (all[k] ?? '');
      this.available.set(new Set(Object.keys(v)));
      this.values.set(v);
      this.saved.set({ ...v });
    } catch (e) {
      this.failed.set(true);
      this.toasts.error(e);
    }
    this.loading.set(false);
  }

  protected str(k: string) {
    const v = this.values()[k];
    return typeof v === 'string' ? v : '';
  }
  protected set(k: string, v: unknown) {
    this.values.update((x) => ({ ...x, [k]: v }));
  }
  protected tabDirty(t: Tab) {
    return changedKeys(t, this.values(), this.saved()).length > 0;
  }
  protected warnUnload(ev: Event) {
    if (this.dirty()) ev.preventDefault();
  }

  async save() {
    const tab = this.tab();
    const p = tabProblems(tab, this.values());
    this.problems.set(p);
    if (p.length) return;
    const keys = changedKeys(tab, this.values(), this.saved());
    if (!keys.length) return;
    this.saving.set(true);
    try {
      const v = this.values();
      await this.api.put('/settings/', {
        settings: keys.map((key) => {
          const val = v[key];
          return {
            key,
            value:
              typeof val === 'string'
                ? val.trim() === '' &&
                  !['title', 'description', 'password', 'timezone', 'locale'].includes(key)
                  ? null
                  : val.trim()
                : val,
          };
        }),
      });
      this.saved.update((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, v[k]])) }));
      this.toasts.ok(`${tab.label}: gespeichert.`);
    } catch (e) {
      this.toasts.error(e);
    }
    this.saving.set(false);
  }
}
