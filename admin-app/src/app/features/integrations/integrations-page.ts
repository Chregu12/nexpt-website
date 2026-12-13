import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import {
  WEBHOOK_EVENTS,
  integrationNameProblem,
  maskKey,
  webhookUrlProblem,
} from './integrations.logic';

interface ApiKey {
  id: string;
  type: 'admin' | 'content' | string;
  secret: string;
}
interface Webhook {
  id: string;
  name?: string | null;
  event: string;
  target_url: string;
  integration_id?: string;
}
interface Integration {
  id: string;
  type: 'custom' | 'builtin' | 'internal' | 'core' | string;
  name: string;
  slug: string;
  description?: string | null;
  api_keys?: ApiKey[];
  webhooks?: Webhook[];
}
interface HookDraft {
  id: string | null;
  integration: string;
  event: string;
  url: string;
  name: string;
}

@Component({
  selector: 'nx-integrations-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head"><h1>Integrationen</h1></div>

    <section class="box" role="note">
      <h2>Sicher nutzen</h2>
      <ul>
        <li>
          Der Admin-Schlüssel erlaubt Schreibzugriff auf die ganze Website. Behandle ihn wie ein
          Passwort und gib ihn nie in Frontend-Code, Chats oder Tickets weiter.
        </li>
        <li>Der Content-Schlüssel darf nur lesen. Er darf im Browser stehen.</li>
        <li>
          Webhooks senden Daten an eine fremde Adresse. Trage nur Ziele ein, die du kontrollierst,
          und nur mit https.
        </li>
        <li>
          Ein Schlüssel, der in falsche Hände geraten ist, lässt sich nur ersetzen, indem du die
          Integration löschst und neu anlegst.
        </li>
      </ul>
    </section>

    @if (loading()) {
      <p class="muted" role="status">Lade Integrationen …</p>
    } @else if (failed()) {
      <p class="error" role="alert">
        Die Integrationen konnten nicht geladen werden.
        <button class="link" type="button" (click)="load()">Nochmals versuchen</button>
      </p>
    } @else {
      <section class="box" aria-labelledby="new-h">
        <h2 id="new-h">Neue eigene Integration</h2>
        <form class="toolbar" (submit)="$event.preventDefault(); create()">
          <label class="field grow" style="margin:0"
            ><span>Name</span
            ><input
              [value]="newName()"
              (input)="newName.set($any($event.target).value)"
              placeholder="Zum Beispiel Deploy-Skript"
          /></label>
          <button class="btn primary" type="submit" [disabled]="creating()">Anlegen</button>
        </form>
        @if (nameError()) {
          <p class="error" role="alert">{{ nameError() }}</p>
        }
      </section>

      @if (custom().length === 0) {
        <p class="muted">
          Noch keine eigenen Integrationen. Lege oben eine an, um Schlüssel und Webhooks zu
          erhalten.
        </p>
      }
      @for (it of custom(); track it.id) {
        <section class="box" [attr.aria-labelledby]="'i-' + it.id">
          <div class="page-head" style="margin-bottom:8px">
            <h2 [id]="'i-' + it.id" style="margin:0">{{ it.name }}</h2>
            <button class="btn small danger" type="button" (click)="removeIntegration(it)">
              Integration löschen
            </button>
          </div>

          <h3 style="font-size:.95rem;margin:12px 0 6px">API-Schlüssel</h3>
          <dl class="kv">
            <dt>API-Adresse</dt>
            <dd>
              <code>{{ origin }}</code>
            </dd>
            @for (k of it.api_keys ?? []; track k.id) {
              <dt>{{ k.type === 'admin' ? 'Admin-Schlüssel' : 'Content-Schlüssel' }}</dt>
              <dd>
                <code style="overflow-wrap:anywhere">{{
                  k.type === 'admin' && !shown().has(k.id) ? mask(k.secret) : k.secret
                }}</code>
                <span class="row" style="margin-top:4px">
                  @if (k.type === 'admin') {
                    <button
                      class="btn small"
                      type="button"
                      [attr.aria-pressed]="shown().has(k.id)"
                      (click)="toggleKey(k.id)"
                    >
                      {{ shown().has(k.id) ? 'Verbergen' : 'Anzeigen' }}
                    </button>
                  }
                  <button class="btn small" type="button" (click)="copy(k)">Kopieren</button>
                </span>
              </dd>
            }
          </dl>

          <h3 style="font-size:.95rem;margin:16px 0 6px">Webhooks</h3>
          @if ((it.webhooks ?? []).length === 0) {
            <p class="muted">
              Keine Webhooks. Füge einen hinzu, um bei Ereignissen eine Adresse aufzurufen.
            </p>
          } @else {
            <table class="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Ereignis</th>
                  <th scope="col">Ziel</th>
                  <th scope="col"><span class="sr-only">Aktionen</span></th>
                </tr>
              </thead>
              <tbody>
                @for (w of it.webhooks; track w.id) {
                  <tr>
                    <td>{{ w.name || '' }}</td>
                    <td>
                      <code>{{ w.event }}</code>
                    </td>
                    <td style="overflow-wrap:anywhere">{{ w.target_url }}</td>
                    <td class="end">
                      <button class="link" type="button" (click)="editHook(it, w)">Ändern</button>
                      <button class="link danger" type="button" (click)="removeHook(it, w)">
                        Löschen
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
          @if (draft(); as d) {
            @if (d.integration === it.id) {
              <form
                class="box"
                style="margin-top:12px;background:#fafbf9"
                (submit)="$event.preventDefault(); saveHook()"
                aria-label="Webhook"
              >
                <h3 style="font-size:.95rem;margin:0 0 8px">
                  {{ d.id ? 'Webhook ändern' : 'Neuer Webhook' }}
                </h3>
                <label class="field"
                  ><span>Name (optional)</span
                  ><input [value]="d.name" (input)="patch('name', $any($event.target).value)"
                /></label>
                <label class="field"
                  ><span>Ereignis</span>
                  <select (change)="patch('event', $any($event.target).value)">
                    @for (e of events; track e.value) {
                      <option [value]="e.value" [selected]="e.value === d.event">
                        {{ e.label }}
                      </option>
                    }
                  </select></label
                >
                <label class="field"
                  ><span>Ziel-URL</span
                  ><input
                    type="url"
                    [value]="d.url"
                    placeholder="https://"
                    (input)="patch('url', $any($event.target).value)"
                    [attr.aria-invalid]="hookError() ? 'true' : null"
                  /><small
                    >Nur https. Ghost schickt bei jedem Ereignis eine POST-Anfrage mit den
                    Daten.</small
                  ></label
                >
                @if (hookError()) {
                  <p class="error" role="alert">{{ hookError() }}</p>
                }
                <div class="row">
                  <button class="btn primary small" type="submit" [disabled]="hookSaving()">
                    Speichern</button
                  ><button class="btn small" type="button" (click)="draft.set(null)">
                    Abbrechen
                  </button>
                </div>
              </form>
            }
          } @else {
            <button class="btn small" type="button" style="margin-top:8px" (click)="newHook(it)">
              + Webhook hinzufügen
            </button>
          }
        </section>
      }

      @if (builtin().length) {
        <p class="note">
          Dazu gibt es {{ builtin().length }} eingebaute Integrationen von Ghost ({{
            builtinNames()
          }}). Sie lassen sich hier nicht ändern.
        </p>
      }
    }
  `,
  styles: `
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class IntegrationsPage {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);

  protected readonly origin = location.origin + '/ghost/api/admin/';
  protected readonly events = WEBHOOK_EVENTS;
  protected readonly mask = maskKey;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly list = signal<Integration[]>([]);
  protected readonly custom = computed(() => this.list().filter((i) => i.type === 'custom'));
  protected readonly builtin = computed(() => this.list().filter((i) => i.type !== 'custom'));
  protected readonly builtinNames = computed(() =>
    this.builtin()
      .map((i) => i.name)
      .join(', '),
  );
  protected readonly shown = signal<ReadonlySet<string>>(new Set());
  protected readonly newName = signal('');
  protected readonly nameError = signal('');
  protected readonly creating = signal(false);
  protected readonly draft = signal<HookDraft | null>(null);
  protected readonly hookError = signal('');
  protected readonly hookSaving = signal(false);

  constructor() {
    void this.load();
  }

  async load() {
    this.loading.set(true);
    this.failed.set(false);
    try {
      this.list.set(
        (await this.api.get('/integrations/?include=api_keys,webhooks&limit=all')).integrations,
      );
    } catch (e) {
      this.failed.set(true);
      this.toasts.error(e);
    }
    this.loading.set(false);
  }

  async create() {
    const p = integrationNameProblem(this.newName());
    this.nameError.set(p ?? '');
    if (p) return;
    this.creating.set(true);
    try {
      const res = await this.api.post('/integrations/?include=api_keys,webhooks', {
        integrations: [{ name: this.newName().trim() }],
      });
      this.list.update((l) => [...l, res.integrations[0]]);
      this.newName.set('');
      this.toasts.ok('Integration angelegt.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.creating.set(false);
  }

  async removeIntegration(it: Integration) {
    if (
      !(await this.confirm.ask(
        `Integration «${it.name}» löschen? Ihre Schlüssel und Webhooks werden ungültig. Programme, die sie nutzen, funktionieren danach nicht mehr.`,
        'Löschen',
      ))
    )
      return;
    try {
      await this.api.delete(`/integrations/${it.id}/`);
      this.list.update((l) => l.filter((x) => x.id !== it.id));
      this.toasts.ok('Integration gelöscht.');
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected toggleKey(id: string) {
    this.shown.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  }

  async copy(k: ApiKey) {
    try {
      await navigator.clipboard.writeText(k.secret);
      this.toasts.ok('Schlüssel kopiert.');
    } catch {
      this.toasts.error(
        new Error('Kopieren hat nicht geklappt. Zeige den Schlüssel an und kopiere ihn von Hand.'),
      );
    }
  }

  protected newHook(it: Integration) {
    this.hookError.set('');
    this.draft.set({ id: null, integration: it.id, event: 'post.published', url: '', name: '' });
  }
  protected editHook(it: Integration, w: Webhook) {
    this.hookError.set('');
    this.draft.set({
      id: w.id,
      integration: it.id,
      event: w.event,
      url: w.target_url,
      name: w.name ?? '',
    });
  }
  protected patch<K extends keyof HookDraft>(k: K, v: HookDraft[K]) {
    this.draft.update((d) => (d ? { ...d, [k]: v } : d));
  }

  async saveHook() {
    const d = this.draft();
    if (!d) return;
    const p = webhookUrlProblem(d.url);
    this.hookError.set(p ?? '');
    if (p) return;
    this.hookSaving.set(true);
    try {
      const body = {
        webhooks: [
          {
            event: d.event,
            target_url: d.url.trim(),
            name: d.name.trim() || null,
            integration_id: d.integration,
          },
        ],
      };
      const res = d.id
        ? await this.api.put(`/webhooks/${d.id}/`, {
            webhooks: [{ event: d.event, target_url: d.url.trim(), name: d.name.trim() || null }],
          })
        : await this.api.post('/webhooks/', body);
      const hook: Webhook = res.webhooks[0];
      this.list.update((l) =>
        l.map((i) =>
          i.id !== d.integration
            ? i
            : {
                ...i,
                webhooks: d.id
                  ? (i.webhooks ?? []).map((w) => (w.id === hook.id ? hook : w))
                  : [...(i.webhooks ?? []), hook],
              },
        ),
      );
      this.draft.set(null);
      this.toasts.ok('Webhook gespeichert.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.hookSaving.set(false);
  }

  async removeHook(it: Integration, w: Webhook) {
    if (!(await this.confirm.ask(`Webhook für «${w.event}» löschen?`, 'Löschen'))) return;
    try {
      await this.api.delete(`/webhooks/${w.id}/`);
      this.list.update((l) =>
        l.map((i) =>
          i.id === it.id ? { ...i, webhooks: (i.webhooks ?? []).filter((x) => x.id !== w.id) } : i,
        ),
      );
      this.toasts.ok('Webhook gelöscht.');
    } catch (e) {
      this.toasts.error(e);
    }
  }
}
