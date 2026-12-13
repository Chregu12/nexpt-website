import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { Toasts } from '../../core/toast.service';
import { AuthGateService, EnrollStart } from './auth-gate.service';

/** Einrichtung des zweiten Faktors in drei Schritten: Schlüssel holen, in den Passwortmanager übernehmen, mit einem Code bestätigen. */
@Component({
  selector: 'app-enroll-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .qr {
      width: 220px;
      height: 220px;
      margin: 8px 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      display: block;
    }
    .val {
      display: block;
      padding: 10px 12px;
      background: #fafbf9;
      border: 1px solid var(--line);
      border-radius: 8px;
      font:
        0.95rem/1.5 ui-monospace,
        Menlo,
        monospace;
      word-break: break-all;
      user-select: all;
    }
    .code-input {
      max-width: 200px;
      letter-spacing: 0.2em;
      text-align: center;
      font-size: 1.2rem;
    }
    .codes {
      font:
        1rem/1.9 ui-monospace,
        Menlo,
        monospace;
      columns: 2;
      margin: 12px 0;
      padding: 12px 16px;
      background: #fafbf9;
      border: 1px solid var(--line);
      border-radius: 8px;
      list-style: none;
      user-select: all;
    }
    .warn {
      padding: 10px 12px;
      border-radius: 8px;
      background: #fff7e0;
      color: #6b4e00;
      margin: 0 0 14px;
    }
    @media print {
      .no-print {
        display: none;
      }
    }
  `,
  template: `
    @if (codes(); as list) {
      <h2>Fertig, Zwei-Faktor ist aktiv</h2>
      <div class="warn">
        <strong>Die Wiederherstellungscodes erscheinen nur jetzt.</strong> Speichere sie im
        Passwortmanager. Jeder Code gilt einmal und ersetzt den Authenticator-Code, falls du das Gerät
        verlierst.
      </div>
      <ul class="codes" aria-label="Wiederherstellungscodes">
        @for (c of list; track c) {
          <li>{{ c }}</li>
        }
      </ul>
      <div class="row no-print">
        <button type="button" class="btn" (click)="copy(list.join('\\n'), 'Codes kopiert.')">Codes kopieren</button>
        <button type="button" class="btn" (click)="print()">Drucken</button>
        <button type="button" class="btn primary" (click)="finish()">Ich habe sie gesichert</button>
      </div>
    } @else if (!start()) {
      <h2>Zwei-Faktor einrichten</h2>
      <p>
        Danach fragt das Admin bei jeder Anmeldung nach einem 6-stelligen Code aus deinem
        Passwortmanager oder deiner Authenticator-App.
      </p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button type="button" class="btn primary" [disabled]="busy()" (click)="begin()">
        Einrichtung starten
      </button>
    } @else {
      @if (start(); as s) {
        <h2>Zwei-Faktor einrichten</h2>
        <div class="warn">
          Diese Seite enthält den geheimen Schlüssel. Mache keinen Screenshot und teile sie nicht.
          Die Einrichtung läuft bis {{ until() }} Uhr.
        </div>
        <h3>1. QR-Code scannen</h3>
        <img class="qr" [src]="s.qrDataUrl" alt="QR-Code für die Authenticator-App" />
        <h3>2. Oder Link oder Schlüssel kopieren</h3>
        <p class="muted">
          Bitwarden und 1Password nehmen den Link oder den Schlüssel im Feld «Authenticator-Schlüssel
          (TOTP)».
        </p>
        <label class="field"><span>Link (otpauth)</span><code class="val">{{ s.uri }}</code></label>
        <button type="button" class="btn small" (click)="copy(s.uri, 'Link kopiert.')">Link kopieren</button>
        <label class="field" style="margin-top:12px"
          ><span>Schlüssel (Base32)</span><code class="val">{{ grouped() }}</code></label
        >
        <button type="button" class="btn small" (click)="copy(s.secret, 'Schlüssel kopiert.')">
          Schlüssel kopieren
        </button>
        <h3>3. Code bestätigen</h3>
        <form (submit)="confirm($event)">
          <label class="field" for="enroll-code"
            ><span>Aktueller 6-stelliger Code</span>
            <input
              id="enroll-code"
              class="code-input"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              pattern="[0-9]{6}"
              required
              [value]="code()"
              (input)="code.set($any($event.target).value.trim())"
            />
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <div class="row">
            <button type="button" class="btn" (click)="cancel()">Abbrechen</button>
            <button type="submit" class="btn primary" [disabled]="busy() || !valid()">
              Einrichtung abschliessen
            </button>
          </div>
        </form>
      }
    }
  `,
})
export class EnrollWizard {
  private readonly gate = inject(AuthGateService);
  private readonly toasts = inject(Toasts);

  readonly done = output<void>();
  protected readonly start = signal<EnrollStart | null>(null);
  protected readonly codes = signal<string[] | null>(null);
  protected readonly code = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly valid = computed(() => /^\d{6}$/.test(this.code()));
  protected readonly grouped = computed(() => this.start()?.secret.match(/.{1,4}/g)?.join(' ') ?? '');
  protected readonly until = computed(() => {
    const e = this.start()?.expiresAt;
    return e ? new Date(e).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) : '';
  });

  protected async begin() {
    this.busy.set(true);
    this.error.set('');
    try {
      this.start.set(await this.gate.enrollStart());
    } catch (e) {
      this.error.set(message(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async confirm(ev: Event) {
    ev.preventDefault();
    const s = this.start();
    if (!s || !this.valid() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.codes.set(await this.gate.enrollConfirm(s.token, this.code()));
      this.start.set(null);
    } catch (e) {
      this.error.set(message(e));
      if ((e as { status?: number }).status === 410) this.start.set(null);
    } finally {
      this.busy.set(false);
    }
  }

  protected cancel() {
    this.start.set(null);
    this.code.set('');
    this.error.set('');
  }
  protected finish() {
    this.codes.set(null);
    this.done.emit();
  }
  protected print() {
    window.print();
  }
  protected async copy(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.toasts.ok(ok);
    } catch {
      this.toasts.error(new Error('Kopieren nicht möglich. Markiere den Text und kopiere ihn von Hand.'));
    }
  }
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
