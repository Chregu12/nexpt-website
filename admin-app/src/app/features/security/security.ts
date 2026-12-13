import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Toasts } from '../../core/toast.service';
import { Confirm } from '../../core/confirm.service';
import { AuthGateService } from './auth-gate.service';
import { EnrollWizard } from './enroll-wizard';

@Component({
  selector: 'app-security',
  imports: [DatePipe, EnrollWizard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dialog {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 22px;
      max-width: 460px;
      width: calc(100% - 32px);
    }
    dialog::backdrop {
      background: rgba(20, 26, 18, 0.45);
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
    .code-input {
      max-width: 200px;
      letter-spacing: 0.2em;
      text-align: center;
      font-size: 1.2rem;
    }
    pre {
      background: #fafbf9;
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px 14px;
      overflow: auto;
      margin: 8px 0;
    }
    @media print {
      .no-print {
        display: none;
      }
    }
  `,
  template: `
    <div class="page-head no-print"><h1>Sicherheit</h1></div>

    @switch (gate.state()) {
      @case ('loading') {
        <p class="muted" role="status">Lade Status …</p>
      }
      @case ('unavailable') {
        <div class="box narrow" role="status">
          <h2>2FA nicht aktiv</h2>
          <p>
            Der Zwei-Faktor-Dienst antwortet nicht. Das Admin ist dann nur durch das Ghost-Passwort
            und die IP-Beschränkung geschützt.
          </p>
          <p class="note">
            Prüfe auf dem Server, ob der Container <code>nexpt-auth</code> läuft und ob nginx die
            Pfade <code>/auth/</code> weiterreicht (siehe auth/README.md).
          </p>
          <button type="button" class="btn" (click)="reload()">Erneut prüfen</button>
        </div>
      }
      @case ('not-enrolled') {
        <div class="box narrow">
          <app-enroll-wizard (done)="reload()" />
        </div>
      }
      @case ('signed-out') {
        <div class="box narrow" role="status">
          <h2>Keine 2FA-Sitzung</h2>
          <p>
            Du bist nicht mit dem zweiten Faktor angemeldet. Melde dich an, um den Status zu sehen.
          </p>
          <a class="btn primary" href="/admin-center/#/login">Anmelden</a>
        </div>
      }
      @case ('ok') {
        @if (gate.status(); as s) {
          <div class="box narrow no-print">
            <h2>Status</h2>
            <dl class="kv">
              <dt>Zwei-Faktor-Anmeldung</dt>
              <dd>
                @if (s.enrolled) {
                  <span class="pill published">aktiv</span>
                } @else {
                  <span class="pill draft">inaktiv</span>
                }
              </dd>
              <dt>Sitzung läuft ab um</dt>
              <dd>
                @if (s.sessionExpiresAt) {
                  {{ s.sessionExpiresAt | date: 'dd.MM.yyyy, HH:mm' }} Uhr
                } @else {
                  unbekannt
                }
              </dd>
              <dt>Wiederherstellungscodes</dt>
              <dd>
                {{ s.recoveryCodesLeft }} übrig
                @if (s.recoveryCodesLeft <= 2) {
                  <span class="pill draft">wenige</span>
                }
              </dd>
              <dt>Letzte Anmeldung</dt>
              <dd>
                @if (s.lastLogin) {
                  {{ s.lastLogin | date: 'dd.MM.yyyy, HH:mm' }} Uhr
                } @else {
                  noch keine
                }
              </dd>
            </dl>
            <div class="row" style="margin-top:16px">
              <button type="button" class="btn" (click)="openDialog()">
                Neue Wiederherstellungscodes erzeugen
              </button>
              <button type="button" class="btn danger" [disabled]="busy()" (click)="logout()">
                Abmelden von der 2FA-Sitzung
              </button>
            </div>
          </div>
        }

        <div class="box narrow">
          @if (rotating()) {
            <app-enroll-wizard (done)="rotated()" />
          } @else {
            <h2>Neuen Zweitfaktor einrichten</h2>
            <p>
              Ersetzt den bisherigen Schlüssel, zum Beispiel bei einem neuen Telefon oder einem
              neuen Passwortmanager. Der alte Schlüssel gilt erst nach dem Abschluss nicht mehr.
            </p>
            <button type="button" class="btn" (click)="rotating.set(true)">Neu einrichten</button>
            <p class="note" style="margin-top:14px">
              Ausgesperrt? Auf dem Server hilft <code>docker exec nexpt-auth node cli.js reset</code>
              (siehe auth/README.md).
            </p>
          }
        </div>
      }
    }

    <dialog #dlg (close)="onClose()" aria-labelledby="rc-title">
      @if (codes(); as list) {
        <h2 id="rc-title">Deine neuen Wiederherstellungscodes</h2>
        <p>
          <strong>Sie werden nur jetzt angezeigt.</strong> Die bisherigen Codes sind ungültig. Jeder
          Code gilt einmal. Bewahre sie offline auf, zum Beispiel im Passwortmanager oder als
          Ausdruck.
        </p>
        <ul class="codes" aria-label="Wiederherstellungscodes">
          @for (c of list; track c) {
            <li>{{ c }}</li>
          }
        </ul>
        <div class="row end">
          <button type="button" class="btn" (click)="copy()">Kopieren</button>
          <button type="button" class="btn" (click)="print()">Drucken</button>
          <button type="button" class="btn primary" (click)="closeDialog()">
            Ich habe sie gesichert
          </button>
        </div>
      } @else {
        <h2 id="rc-title">Neue Wiederherstellungscodes</h2>
        <p>
          Gib den aktuellen 6-stelligen Code aus deiner Authenticator-App ein. Die bisherigen
          Wiederherstellungscodes werden dadurch ungültig.
        </p>
        <form (submit)="generate($event)">
          <label class="field" for="rc-code"
            ><span>Aktueller Code</span>
            <input
              id="rc-code"
              class="code-input"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              pattern="[0-9]{6}"
              required
              [value]="code()"
              (input)="onInput($event)"
            />
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <div class="row end">
            <button type="button" class="btn" (click)="closeDialog()">Abbrechen</button>
            <button type="submit" class="btn primary" [disabled]="busy() || !valid()">
              Codes erzeugen
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class SecurityPage {
  protected readonly gate = inject(AuthGateService);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);

  protected readonly busy = signal(false);
  protected readonly rotating = signal(false);
  protected readonly code = signal('');
  protected readonly error = signal('');
  protected readonly codes = signal<string[] | null>(null);
  protected readonly valid = computed(() => /^\d{6}$/.test(this.code()));
  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    void this.gate.refresh();
  }

  protected onInput(ev: Event) {
    this.code.set((ev.target as HTMLInputElement).value.trim());
  }
  protected rotated() {
    this.rotating.set(false);
    void this.gate.refresh();
  }
  protected reload() {
    void this.gate.refresh();
  }

  protected openDialog() {
    this.code.set('');
    this.error.set('');
    this.codes.set(null);
    this.dlg()?.nativeElement.showModal();
  }
  protected closeDialog() {
    this.dlg()?.nativeElement.close();
  }
  protected onClose() {
    this.codes.set(null);
    this.code.set('');
    this.error.set('');
    void this.gate.refresh();
  }

  protected async generate(ev: Event) {
    ev.preventDefault();
    if (!this.valid() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.codes.set(await this.gate.newRecoveryCodes(this.code()));
      this.toasts.ok('Neue Wiederherstellungscodes erzeugt.');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy() {
    try {
      await navigator.clipboard.writeText((this.codes() ?? []).join('\n'));
      this.toasts.ok('Codes kopiert.');
    } catch (e) {
      this.toasts.error(e);
    }
  }
  protected print() {
    window.print();
  }

  protected async logout() {
    if (
      !(await this.confirm.ask(
        'Die 2FA-Sitzung beenden? Du musst danach wieder einen Code eingeben.',
        'Abmelden',
        false,
      ))
    )
      return;
    this.busy.set(true);
    try {
      await this.gate.logout();
      location.reload();
    } catch (e) {
      this.toasts.error(e);
      this.busy.set(false);
    }
  }
}
