import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../core/auth.service';
import { AuthGateService } from '../features/security/auth-gate.service';

/** Anmeldung in zwei Schritten: erst der Code (wenn Zwei-Faktor eingerichtet ist), dann das Ghost-Passwort. */
@Component({
  selector: 'nx-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: ` <div class="login">
    @if (step() === 'code') {
      <form class="login-card" (ngSubmit)="submitCode()">
        <a class="brand" href="/home">nexpt<span>.</span></a>
        <h1>Zwei-Faktor-Code</h1>
        <label
          >Code aus der Authenticator-App
          <input
            name="code"
            inputmode="text"
            autocomplete="one-time-code"
            autocapitalize="off"
            spellcheck="false"
            maxlength="16"
            required
            autofocus
            [(ngModel)]="code"
        /></label>
        <p class="muted">Kein Zugriff auf die App? Gib einen Wiederherstellungscode ein (xxxxx-xxxxx).</p>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="btn primary" type="submit" [disabled]="busy()">Weiter</button>
      </form>
    } @else if (step() === 'password') {
      <form class="login-card" (ngSubmit)="submit()">
        <a class="brand" href="/home">nexpt<span>.</span></a>
        <h1>Admin-Center</h1>
        <label
          >E-Mail
          <input type="email" name="email" autocomplete="username" required [(ngModel)]="email"
        /></label>
        <label
          >Passwort
          <input
            type="password"
            name="password"
            autocomplete="current-password"
            required
            [(ngModel)]="password"
        /></label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="btn primary" type="submit" [disabled]="busy()">Anmelden</button>
      </form>
    } @else {
      <div class="login-card"><p class="muted" role="status">Einen Moment …</p></div>
    }
  </div>`,
})
export class Login implements OnInit {
  private readonly auth = inject(Auth);
  private readonly gate = inject(AuthGateService);
  private readonly router = inject(Router);
  protected email = '';
  protected password = '';
  protected code = '';
  protected readonly step = signal<'loading' | 'code' | 'password'>('loading');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  async ngOnInit() {
    const probe = await this.gate.probe();
    this.step.set(probe?.enrolled && !probe.authenticated ? 'code' : 'password');
  }

  protected async submitCode() {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.gate.login(this.code.trim());
      this.code = '';
      await this.auth.init(true);
      if (this.auth.user()) await this.router.navigateByUrl('/dashboard');
      else this.step.set('password');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Der Code ist nicht gültig.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async submit() {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.auth.login(this.email, this.password);
      await this.router.navigateByUrl('/dashboard');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      this.busy.set(false);
    }
  }
}
