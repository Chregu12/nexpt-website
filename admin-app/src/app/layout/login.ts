import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../core/auth.service';

@Component({
  selector: 'nx-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: ` <div class="login">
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
  </div>`,
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected email = '';
  protected password = '';
  protected readonly error = signal('');
  protected readonly busy = signal(false);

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
