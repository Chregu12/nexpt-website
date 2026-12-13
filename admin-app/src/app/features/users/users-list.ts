import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { Auth } from '../../core/auth.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import { Author } from '../../core/models';
import { ASSIGNABLE_ROLES, ROLE_INFO, isOwner, isValidEmail, roleOf } from './users.logic';

interface Role {
  id: string;
  name: string;
}
interface Invite {
  id: string;
  email: string;
  role_id: string;
  status?: string;
  expires?: string | number | null;
  created_at?: string;
}

@Component({
  selector: 'nx-users-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="page-head">
      <h1>Benutzer</h1>
      <a class="btn" routerLink="/users/me">Mein Profil</a>
    </div>

    @if (loading()) {
      <p class="muted" role="status">Lade Benutzer …</p>
    } @else if (failed()) {
      <p class="error" role="alert">
        Die Benutzer konnten nicht geladen werden.
        <button class="link" type="button" (click)="load()">Nochmals versuchen</button>
      </p>
    } @else {
      <table class="table">
        <caption class="muted" style="text-align:left;padding:0 0 8px">
          {{
            users().length
          }}
          Benutzer
        </caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Rolle</th>
            <th scope="col">Status</th>
            <th scope="col">Beiträge</th>
            <th scope="col">Letzte Anmeldung</th>
          </tr>
        </thead>
        <tbody>
          @for (u of users(); track u.id) {
            <tr>
              <td>
                <a class="strong" [routerLink]="['/users', u.id]">{{ u.name }}</a>
                @if (u.id === me()?.id) {
                  <small class="muted"> (du)</small>
                }
                <div class="muted">{{ u.email }}</div>
                <div class="row-actions">
                  <a [routerLink]="['/users', u.id]">Bearbeiten</a>
                  @if (canManage(u)) {
                    <button class="link" type="button" (click)="toggleSuspend(u)">
                      {{ u.status === 'inactive' ? 'Entsperren' : 'Sperren' }}
                    </button>
                    <button class="link danger" type="button" (click)="remove(u)">Löschen</button>
                  }
                </div>
              </td>
              <td>{{ role(u) }}</td>
              <td>
                <span
                  class="pill"
                  [class.published]="u.status === 'active'"
                  [class.draft]="u.status !== 'active'"
                  >{{ statusLabel(u.status) }}</span
                >
              </td>
              <td>{{ u.count?.posts ?? 0 }}</td>
              <td class="muted">
                {{ u.last_seen ? (u.last_seen | date: 'dd.MM.yyyy HH:mm') : 'noch nie' }}
              </td>
            </tr>
          }
        </tbody>
      </table>

      <section class="box" style="margin-top:18px" aria-labelledby="inv-h">
        <h2 id="inv-h">Benutzer einladen</h2>
        <p class="note" role="note">
          <strong>Wichtig:</strong> Einladungen gehen per E-Mail raus. Auf dem Server ist noch kein
          SMTP eingerichtet. Ohne SMTP schlägt das Einladen in der Regel fehl oder die Mail kommt
          nie an. Frage vorher nach dem Stand.
        </p>
        <div class="toolbar">
          <label class="field grow" style="margin:0"
            ><span>E-Mail-Adresse</span
            ><input
              type="email"
              autocomplete="off"
              [value]="inviteEmail()"
              (input)="inviteEmail.set($any($event.target).value)"
          /></label>
          <label class="field" style="margin:0"
            ><span>Rolle</span>
            <select [value]="inviteRole()" (change)="inviteRole.set($any($event.target).value)">
              @for (r of assignable(); track r.id) {
                <option [value]="r.id">{{ r.name }}</option>
              }
            </select></label
          >
          <button class="btn primary" type="button" [disabled]="inviting()" (click)="invite()">
            Einladung senden
          </button>
        </div>
        @if (inviteError()) {
          <p class="error" role="alert">{{ inviteError() }}</p>
        }

        <h2 style="margin-top:18px">Offene Einladungen</h2>
        @if (invites().length === 0) {
          <p class="muted">
            Keine offenen Einladungen. Lade oben jemanden ein, damit er hier erscheint.
          </p>
        } @else {
          <table class="table">
            <thead>
              <tr>
                <th scope="col">E-Mail</th>
                <th scope="col">Rolle</th>
                <th scope="col">Läuft ab</th>
                <th scope="col"><span class="sr-only">Aktion</span></th>
              </tr>
            </thead>
            <tbody>
              @for (i of invites(); track i.id) {
                <tr>
                  <td>{{ i.email }}</td>
                  <td>{{ roleName(i.role_id) }}</td>
                  <td class="muted">
                    {{ i.expires ? (i.expires | date: 'dd.MM.yyyy HH:mm') : '' }}
                  </td>
                  <td class="end">
                    <button class="btn small danger" type="button" (click)="revoke(i)">
                      Widerrufen
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </section>

      <section class="box" aria-labelledby="roles-h">
        <h2 id="roles-h">Was die Rollen bedeuten</h2>
        <dl class="kv">
          @for (r of roleInfo; track r.name) {
            <dt class="strong">{{ r.name }}</dt>
            <dd>{{ r.text }}</dd>
          }
        </dl>
      </section>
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
export class UsersList {
  private readonly api = inject(GhostApi);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);

  protected readonly roleInfo = ROLE_INFO;
  protected readonly me = this.auth.user;
  protected readonly users = signal<Author[]>([]);
  protected readonly roles = signal<Role[]>([]);
  protected readonly invites = signal<Invite[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly inviteEmail = signal('');
  protected readonly inviteRole = signal('');
  protected readonly inviteError = signal('');
  protected readonly inviting = signal(false);
  protected readonly assignable = computed(() =>
    this.roles().filter((r) => ASSIGNABLE_ROLES.includes(r.name)),
  );
  private readonly meIsOwnerOrAdmin = computed(() =>
    ['Owner', 'Administrator'].includes(roleOf(this.me() ?? {})),
  );

  constructor() {
    void this.load();
  }

  async load() {
    this.loading.set(true);
    this.failed.set(false);
    try {
      const [u, r] = await Promise.all([
        this.api.get('/users/?limit=all&include=roles,count.posts'),
        this.api.get('/roles/'),
      ]);
      this.users.set(u.users);
      this.roles.set(r.roles);
      const first = this.assignable().find((x) => x.name === 'Author') ?? this.assignable()[0];
      if (first && !this.inviteRole()) this.inviteRole.set(first.id);
      await this.loadInvites();
    } catch (e) {
      this.failed.set(true);
      this.toasts.error(e);
    }
    this.loading.set(false);
  }

  private async loadInvites() {
    try {
      this.invites.set((await this.api.get('/invites/?limit=all')).invites ?? []);
    } catch {
      this.invites.set([]);
    }
  }

  protected role(u: Author) {
    return roleOf(u) || 'Unbekannt';
  }
  protected roleName(id: string) {
    return this.roles().find((r) => r.id === id)?.name ?? '';
  }
  protected statusLabel(s?: string) {
    return s === 'active'
      ? 'Aktiv'
      : s === 'inactive'
        ? 'Gesperrt'
        : s?.startsWith('warn') || s === 'locked'
          ? 'Anmeldung blockiert'
          : s === 'invited'
            ? 'Eingeladen'
            : (s ?? '');
  }
  protected canManage(u: Author) {
    return this.meIsOwnerOrAdmin() && !isOwner(u) && u.id !== this.me()?.id;
  }

  async invite() {
    this.inviteError.set('');
    const email = this.inviteEmail().trim();
    if (!isValidEmail(email)) {
      this.inviteError.set('Gib eine gültige E-Mail-Adresse ein.');
      return;
    }
    if (!this.inviteRole()) {
      this.inviteError.set('Wähle eine Rolle.');
      return;
    }
    this.inviting.set(true);
    try {
      await this.api.post('/invites/', { invites: [{ email, role_id: this.inviteRole() }] });
      this.toasts.ok('Einladung erstellt. Ohne SMTP kommt keine Mail an.');
      this.inviteEmail.set('');
      await this.loadInvites();
    } catch (e) {
      this.toasts.error(e);
      await this.loadInvites();
    }
    this.inviting.set(false);
  }

  async revoke(i: Invite) {
    if (!(await this.confirm.ask(`Einladung an ${i.email} widerrufen?`, 'Widerrufen'))) return;
    try {
      await this.api.delete(`/invites/${i.id}/`);
      this.invites.update((l) => l.filter((x) => x.id !== i.id));
      this.toasts.ok('Einladung widerrufen.');
    } catch (e) {
      this.toasts.error(e);
    }
  }

  async toggleSuspend(u: Author) {
    const lock = u.status !== 'inactive';
    const text = lock
      ? `${u.name} sperren? Die Person kann sich danach nicht mehr anmelden. Ihre Beiträge bleiben bestehen.`
      : `${u.name} wieder entsperren?`;
    if (!(await this.confirm.ask(text, lock ? 'Sperren' : 'Entsperren', lock))) return;
    try {
      await this.api.put(`/users/${u.id}/`, { users: [{ status: lock ? 'inactive' : 'active' }] });
      this.users.update((l) =>
        l.map((x) => (x.id === u.id ? { ...x, status: lock ? 'inactive' : 'active' } : x)),
      );
      this.toasts.ok(lock ? 'Benutzer gesperrt.' : 'Benutzer entsperrt.');
    } catch (e) {
      this.toasts.error(e);
    }
  }

  async remove(u: Author) {
    const n = u.count?.posts ?? 0;
    const text = `${u.name} endgültig löschen? Das lässt sich nicht rückgängig machen. ${n ? `Es gibt ${n} Beiträge dieses Benutzers. Ghost ordnet sie in der Regel dem Owner zu. Prüfe sie danach.` : ''} Zum Sperren statt Löschen: Abbrechen und «Sperren» wählen.`;
    if (!(await this.confirm.ask(text, 'Endgültig löschen'))) return;
    try {
      await this.api.delete(`/users/${u.id}/`);
      this.users.update((l) => l.filter((x) => x.id !== u.id));
      this.toasts.ok('Benutzer gelöscht.');
    } catch (e) {
      this.toasts.error(e);
    }
  }
}
