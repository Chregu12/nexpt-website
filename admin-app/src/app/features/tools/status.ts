import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Toasts } from '../../core/toast.service';
import { CHECKS, ThemeInfo, parseThemes } from './tools.logic';

interface Result {
  path: string;
  label: string;
  status: number | null;
  ms: number | null;
}

@Component({
  selector: 'nx-tools-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <h1>Systemstatus</h1>
      <button type="button" class="btn" (click)="run()" [disabled]="running()">
        {{ running() ? 'Prüfe …' : 'Erneut prüfen' }}
      </button>
    </div>
    <div class="cols">
      <section class="box">
        <h2>Wichtige Adressen</h2>
        <table class="table">
          <thead>
            <tr>
              <th scope="col">Adresse</th>
              <th scope="col">Status</th>
              <th scope="col">Antwortzeit</th>
            </tr>
          </thead>
          <tbody>
            @for (r of results(); track r.path) {
              <tr>
                <td>
                  {{ r.label }}<br /><a [href]="r.path" target="_blank" rel="noopener"
                    ><small>{{ r.path }}</small></a
                  >
                </td>
                <td>
                  @if (r.status === null) {
                    <span class="pill">…</span>
                  } @else {
                    <span
                      class="pill"
                      [class.published]="r.status >= 200 && r.status < 300"
                      [class.draft]="r.status < 200 || r.status >= 300"
                      >{{ r.status || 'Fehler' }}</span
                    >
                  }
                </td>
                <td>{{ r.ms === null ? '' : r.ms + ' ms' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
      <section class="box">
        <h2>Ghost und Theme</h2>
        <dl class="kv">
          <dt>Ghost-Version</dt>
          <dd>{{ version() || '–' }}</dd>
        </dl>
        @if (themeError()) {
          <p class="muted">Themes konnten nicht gelesen werden: {{ themeError() }}</p>
        }
        @for (t of themes(); track t.name) {
          <h3 class="th">
            {{ t.name }}
            @if (t.active) {
              <span class="pill published">aktiv</span>
            }
            <small class="muted">{{ t.version }}</small>
          </h3>
          @if (t.active) {
            @if (!t.messages.length) {
              <p class="note">Ghost meldet keine Warnungen oder Fehler für dieses Theme.</p>
            }
            @for (m of t.messages; track $index) {
              <p [class]="m.level === 'error' ? 'error' : ''">
                {{ m.level === 'error' ? 'Fehler' : 'Warnung' }}: {{ m.text }}
              </p>
            }
          }
        }
      </section>
    </div>
  `,
  styles: `
    .th {
      font-size: 0.95rem;
      margin: 12px 0 4px;
    }
  `,
})
export class Status {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  protected readonly results = signal<Result[]>(
    CHECKS.map((c) => ({ ...c, status: null, ms: null })),
  );
  protected readonly running = signal(false);
  protected readonly version = signal('');
  protected readonly themes = signal<ThemeInfo[]>([]);
  protected readonly themeError = signal('');

  constructor() {
    void this.run();
    void this.loadGhost();
  }

  protected async run() {
    this.running.set(true);
    this.results.set(CHECKS.map((c) => ({ ...c, status: null, ms: null })));
    await Promise.all(
      CHECKS.map(async (c, i) => {
        const t = performance.now();
        let status = 0;
        try {
          status = (await fetch(c.path, { cache: 'no-store', redirect: 'follow' })).status;
        } catch {
          /* Netzfehler */
        }
        const ms = Math.round(performance.now() - t);
        this.results.update((l) => l.map((r, n) => (n === i ? { ...r, status, ms } : r)));
      }),
    );
    this.running.set(false);
  }

  private async loadGhost() {
    try {
      this.version.set((await this.api.get('/site/'))?.site?.version ?? '');
    } catch {
      /* optional */
    }
    try {
      this.themes.set(parseThemes(await this.api.get('/themes/')));
    } catch (e) {
      this.themeError.set(e instanceof Error ? e.message : String(e));
      this.toasts.error(e);
    }
  }
}
