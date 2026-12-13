import { Injectable, inject, signal } from '@angular/core';
import { GhostApi } from './api.service';
import { Author } from './models';
import { AuthGateService } from '../features/security/auth-gate.service';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(GhostApi);
  private readonly gate = inject(AuthGateService);
  readonly user = signal<Author | null>(null);
  readonly ready = signal(false);
  readonly site = signal<Record<string, any>>({});

  /** Prüft einmal, ob eine Ghost-Sitzung besteht. */
  async init(force = false) {
    if (this.ready() && !force) return;
    try {
      this.user.set((await this.api.get('/users/me/?include=roles')).users[0]);
      const s = await this.api.get('/settings/').catch(() => null);
      this.site.set(Object.fromEntries((s?.settings ?? []).map((x: any) => [x.key, x.value])));
    } catch {
      this.user.set(null);
    }
    this.ready.set(true);
  }

  async login(email: string, password: string) {
    await this.api.post('/session/', { username: email, password });
    await this.init(true);
  }

  async logout() {
    await this.api.delete('/session/').catch(() => undefined);
    await this.gate.logout().catch(() => undefined); // 2FA-Cookie auch löschen: beim nächsten Login wird wieder gefragt
    this.user.set(null);
  }
}
