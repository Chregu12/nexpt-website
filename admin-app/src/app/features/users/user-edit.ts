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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { Auth } from '../../core/auth.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import { Author } from '../../core/models';
import {
  ASSIGNABLE_ROLES,
  isOwner,
  isValidEmail,
  normalizeWebsite,
  passwordProblems,
  passwordStrength,
  roleOf,
} from './users.logic';

interface Role {
  id: string;
  name: string;
}
interface Form {
  name: string;
  slug: string;
  email: string;
  bio: string;
  website: string;
  profile_image: string;
  role_id: string;
}

@Component({
  selector: 'nx-user-edit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="page-head">
      <h1>{{ isMe() ? 'Mein Profil' : 'Benutzer bearbeiten' }}</h1>
      <a class="btn" routerLink="/users">Zur Benutzerliste</a>
    </div>

    @if (loading()) {
      <p class="muted" role="status">Lade Profil …</p>
    } @else if (!user()) {
      <p class="error" role="alert">
        Der Benutzer wurde nicht gefunden. <a routerLink="/users">Zurück zur Liste</a>
      </p>
    } @else {
      <form class="box narrow" (submit)="$event.preventDefault(); save()" aria-labelledby="prof-h">
        <h2 id="prof-h">Profil</h2>
        <div class="toolbar">
          @if (form().profile_image) {
            <img
              [src]="form().profile_image"
              alt="Profilbild von {{ form().name }}"
              width="64"
              height="64"
              style="border-radius:50%;object-fit:cover"
            />
          }
          <label class="field grow" style="margin:0"
            ><span>Profilbild</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              (change)="pickImage($any($event.target).files?.[0])"
            />
            <small>Quadratisch, mindestens 110 × 110 Pixel.</small></label
          >
          @if (form().profile_image) {
            <button class="btn small" type="button" (click)="set('profile_image', '')">
              Entfernen
            </button>
          }
        </div>
        <label class="field"
          ><span>Name</span
          ><input
            [value]="form().name"
            (input)="set('name', $any($event.target).value)"
            maxlength="191"
            required
        /></label>
        <label class="field"
          ><span>Adresse im Blog (Slug)</span
          ><input
            [value]="form().slug"
            (input)="set('slug', $any($event.target).value)"
            maxlength="191"
          /><small
            >Erscheint in der Autoren-Adresse, zum Beispiel /author/{{
              form().slug || 'name'
            }}/.</small
          ></label
        >
        <label class="field"
          ><span>E-Mail-Adresse</span
          ><input
            type="email"
            [value]="form().email"
            (input)="set('email', $any($event.target).value)"
            required
        /></label>
        <label class="field"
          ><span>Kurzbeschreibung</span
          ><textarea
            rows="3"
            maxlength="200"
            [value]="form().bio"
            (input)="set('bio', $any($event.target).value)"
          ></textarea
          ><small>{{ form().bio.length }} von 200 Zeichen</small></label
        >
        <label class="field"
          ><span>Website</span
          ><input
            [value]="form().website"
            (input)="set('website', $any($event.target).value)"
            placeholder="https://"
        /></label>

        @if (canChangeRole()) {
          <label class="field"
            ><span>Rolle</span>
            <select [value]="form().role_id" (change)="set('role_id', $any($event.target).value)">
              @for (r of assignable(); track r.id) {
                <option [value]="r.id" [selected]="r.id === form().role_id">{{ r.name }}</option>
              }
            </select>
            <small
              >Erklärungen findest du auf der <a routerLink="/users">Benutzerliste</a>.</small
            ></label
          >
        } @else {
          <p class="field">
            <span>Rolle</span><span>{{ roleLabel() }}</span> <small>{{ ownerNote() }}</small>
          </p>
        }
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <div class="row">
          <button class="btn primary" type="submit" [disabled]="saving() || !dirty()">
            {{ saving() ? 'Speichere …' : 'Speichern' }}
          </button>
          @if (dirty()) {
            <span class="muted" role="status" style="align-self:center"
              >Ungespeicherte Änderungen</span
            >
          }
        </div>
      </form>

      @if (isMe()) {
        <form
          class="box narrow"
          (submit)="$event.preventDefault(); changePassword()"
          aria-labelledby="pw-h"
        >
          <h2 id="pw-h">Passwort ändern</h2>
          <label class="field"
            ><span>Aktuelles Passwort</span
            ><input
              type="password"
              autocomplete="current-password"
              [value]="oldPw()"
              (input)="oldPw.set($any($event.target).value)"
          /></label>
          <label class="field"
            ><span>Neues Passwort</span
            ><input
              type="password"
              autocomplete="new-password"
              [value]="newPw()"
              (input)="newPw.set($any($event.target).value)"
              aria-describedby="pw-hint"
            />
            <small id="pw-hint"
              >Mindestens 10 Zeichen. Besser ein langer Satz als ein kurzes Wort mit
              Sonderzeichen.</small
            ></label
          >
          @if (newPw()) {
            <div role="status" aria-live="polite">
              <div style="height:6px;border-radius:3px;background:#eceee9;overflow:hidden">
                <div
                  [style.width.%]="strength().score * 25"
                  [style.background]="strengthColor()"
                  style="height:100%"
                ></div>
              </div>
              <small class="muted">Stärke: {{ strength().label }}</small>
            </div>
          }
          <label class="field"
            ><span>Neues Passwort wiederholen</span
            ><input
              type="password"
              autocomplete="new-password"
              [value]="pw2()"
              (input)="pw2.set($any($event.target).value)"
          /></label>
          @if (pwErrors().length) {
            <ul class="plain error" role="alert">
              @for (p of pwErrors(); track p) {
                <li>{{ p }}</li>
              }
            </ul>
          }
          <button class="btn primary" type="submit" [disabled]="pwSaving()">
            {{ pwSaving() ? 'Ändere …' : 'Passwort ändern' }}
          </button>
        </form>
      }

      @if (canManageOther()) {
        <section class="box narrow" aria-labelledby="dz-h">
          <h2 id="dz-h">Konto sperren oder löschen</h2>
          <p class="muted">
            Gesperrte Benutzer können sich nicht mehr anmelden. Gelöschte Konten sind endgültig weg.
          </p>
          <div class="row">
            <button class="btn" type="button" (click)="toggleSuspend()">
              {{ user()?.status === 'inactive' ? 'Entsperren' : 'Sperren' }}
            </button>
            <button class="btn danger" type="button" (click)="remove()">Löschen</button>
          </div>
        </section>
      }
    }
  `,
})
export class UserEdit {
  private readonly api = inject(GhostApi);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });

  protected readonly isMe = signal(!!this.route.snapshot.data['me']);
  protected readonly user = signal<Author | null>(null);
  protected readonly roles = signal<Role[]>([]);
  protected readonly form = signal<Form>({
    name: '',
    slug: '',
    email: '',
    bio: '',
    website: '',
    profile_image: '',
    role_id: '',
  });
  private readonly saved = signal('');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly oldPw = signal('');
  protected readonly newPw = signal('');
  protected readonly pw2 = signal('');
  protected readonly pwErrors = signal<string[]>([]);
  protected readonly pwSaving = signal(false);

  protected readonly assignable = computed(() =>
    this.roles().filter((r) => ASSIGNABLE_ROLES.includes(r.name)),
  );
  protected readonly dirty = computed(() => JSON.stringify(this.form()) !== this.saved());
  protected readonly strength = computed(() => passwordStrength(this.newPw()));
  protected readonly strengthColor = computed(
    () => ['#b3261e', '#b3261e', '#c28a16', '#6a9a3c', '#2f4a1f'][this.strength().score],
  );
  private readonly myRole = computed(() => roleOf(this.auth.user() ?? {}));
  protected readonly canManageOther = computed(() => {
    const u = this.user();
    return (
      !!u &&
      !this.isMe() &&
      u.id !== this.auth.user()?.id &&
      ['Owner', 'Administrator'].includes(this.myRole()) &&
      !isOwner(u)
    );
  });
  protected readonly canChangeRole = computed(() => {
    const u = this.user();
    return (
      !!u && this.canManageOther() && this.assignable().some((r) => r.id === this.form().role_id)
    );
  });
  protected readonly roleLabel = computed(() => roleOf(this.user() ?? {}) || 'Unbekannt');
  protected readonly ownerNote = computed(() => {
    const u = this.user();
    if (u && isOwner(u)) return 'Die Rolle des Owners lässt sich hier nicht ändern.';
    if (this.isMe() || u?.id === this.auth.user()?.id)
      return 'Die eigene Rolle kannst du nicht ändern.';
    return 'Dafür fehlt dir die Berechtigung.';
  });

  constructor() {
    effect(() => {
      const id = this.params().get('id');
      untracked(() => void this.load(id));
    });
  }

  private async load(id: string | null) {
    this.loading.set(true);
    this.error.set('');
    try {
      const path = this.route.snapshot.data['me'] || !id ? 'me' : id;
      const [u, r] = await Promise.all([
        this.api.get(`/users/${path}/?include=roles,count.posts`),
        this.api.get('/roles/').catch(() => ({ roles: [] })),
      ]);
      const user: Author = u.users[0];
      this.user.set(user);
      this.roles.set(r.roles);
      this.isMe.set(user.id === this.auth.user()?.id);
      const f: Form = {
        name: user.name ?? '',
        slug: user.slug ?? '',
        email: user.email ?? '',
        bio: user.bio ?? '',
        website: user.website ?? '',
        profile_image: user.profile_image ?? '',
        role_id: user.roles?.[0]?.id ?? '',
      };
      this.form.set(f);
      this.saved.set(JSON.stringify(f));
    } catch (e) {
      this.user.set(null);
      this.toasts.error(e);
    }
    this.loading.set(false);
  }

  protected set<K extends keyof Form>(k: K, v: Form[K]) {
    this.form.update((f) => ({ ...f, [k]: v }));
  }

  protected async pickImage(file?: File) {
    if (!file) return;
    try {
      this.set('profile_image', (await this.api.upload(file, 'profile_image')).images[0].url);
      this.toasts.ok('Bild hochgeladen. Mit «Speichern» übernehmen.');
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected async save() {
    const f = this.form();
    const u = this.user();
    if (!u) return;
    this.error.set('');
    if (!f.name.trim()) {
      this.error.set('Der Name darf nicht leer sein.');
      return;
    }
    if (!isValidEmail(f.email)) {
      this.error.set('Gib eine gültige E-Mail-Adresse ein.');
      return;
    }
    const website = normalizeWebsite(f.website);
    this.saving.set(true);
    try {
      const payload: Record<string, unknown> = {
        name: f.name.trim(),
        slug: f.slug.trim(),
        email: f.email.trim(),
        bio: f.bio.trim() || null,
        website: website || null,
        profile_image: f.profile_image || null,
      };
      if (this.canChangeRole() && f.role_id !== u.roles?.[0]?.id) payload['roles'] = [f.role_id];
      const res = await this.api.put(`/users/${u.id}/?include=roles,count.posts`, {
        users: [payload],
      });
      const updated: Author = res.users[0];
      this.user.set(updated);
      const nf = { ...f, website };
      this.form.set(nf);
      this.saved.set(JSON.stringify(nf));
      if (u.id === this.auth.user()?.id)
        this.auth.user.update((a) =>
          a ? { ...a, name: updated.name, profile_image: updated.profile_image } : a,
        );
      this.toasts.ok('Profil gespeichert.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.saving.set(false);
  }

  protected async changePassword() {
    const u = this.user();
    if (!u) return;
    const problems = passwordProblems(this.oldPw(), this.newPw(), this.pw2());
    this.pwErrors.set(problems);
    if (problems.length) return;
    this.pwSaving.set(true);
    try {
      await this.api.put('/users/password/', {
        password: [
          {
            user_id: u.id,
            oldPassword: this.oldPw(),
            newPassword: this.newPw(),
            ne2Password: this.pw2(),
          },
        ],
      });
      this.oldPw.set('');
      this.newPw.set('');
      this.pw2.set('');
      this.toasts.ok('Passwort geändert.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.pwSaving.set(false);
  }

  protected async toggleSuspend() {
    const u = this.user();
    if (!u) return;
    const lock = u.status !== 'inactive';
    if (
      !(await this.confirm.ask(
        lock
          ? `${u.name} sperren? Die Person kann sich danach nicht mehr anmelden.`
          : `${u.name} entsperren?`,
        lock ? 'Sperren' : 'Entsperren',
        lock,
      ))
    )
      return;
    try {
      await this.api.put(`/users/${u.id}/`, { users: [{ status: lock ? 'inactive' : 'active' }] });
      this.user.set({ ...u, status: lock ? 'inactive' : 'active' });
      this.toasts.ok(lock ? 'Benutzer gesperrt.' : 'Benutzer entsperrt.');
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected async remove() {
    const u = this.user();
    if (!u) return;
    if (
      !(await this.confirm.ask(
        `${u.name} endgültig löschen? Das lässt sich nicht rückgängig machen. Beiträge dieses Benutzers ordnet Ghost in der Regel dem Owner zu.`,
        'Endgültig löschen',
      ))
    )
      return;
    try {
      await this.api.delete(`/users/${u.id}/`);
      this.toasts.ok('Benutzer gelöscht.');
      await this.router.navigate(['/users']);
    } catch (e) {
      this.toasts.error(e);
    }
  }
}
