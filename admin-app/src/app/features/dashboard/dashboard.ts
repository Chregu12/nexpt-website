import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { Auth } from '../../core/auth.service';
import { Content } from '../../core/models';
import { Toasts } from '../../core/toast.service';
import { DashData, Light, buildHints, lightFor } from './dashboard.logic';

interface Health {
  path: string;
  label: string;
  status: number;
  ms: number;
  light: Light;
}
type Row = Pick<Content, 'id' | 'title' | 'status' | 'updated_at'>;

const NOTE_KEY = 'nx-admin-dashboard-note';
const CHECKS = [
  ['/home', 'Startseite'],
  ['/work/hr/', 'Nexpt HR'],
  ['/blog/', 'Blog'],
  ['/blog/rss/', 'RSS-Feed'],
  ['/sitemap.xml', 'Sitemap'],
];
const LIGHT_TEXT: Record<Light, string> = { ok: 'in Ordnung', warn: 'langsam', bad: 'Fehler' };

@Component({
  selector: 'nx-dashboard',
  imports: [RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <h1>Hallo {{ firstName() }}</h1>
      <a class="btn primary" routerLink="/posts/new">Beitrag schreiben</a>
    </div>

    @if (error()) {
      <p class="error">Die Zahlen konnten nicht geladen werden: {{ error() }}</p>
    }

    <div class="stats">
      <a class="stat" routerLink="/posts"
        ><b>{{ counts().published ?? '–' }}</b
        ><span>Beiträge veröffentlicht</span></a
      >
      <a class="stat" routerLink="/posts"
        ><b>{{ counts().drafts ?? '–' }}</b
        ><span>Entwürfe</span></a
      >
      <a class="stat" routerLink="/pages"
        ><b>{{ counts().pages ?? '–' }}</b
        ><span>Seiten</span></a
      >
      <a class="stat" routerLink="/tags"
        ><b>{{ counts().tags ?? '–' }}</b
        ><span>Themen</span></a
      >
      <a class="stat" routerLink="/users"
        ><b>{{ counts().users ?? '–' }}</b
        ><span>Benutzer</span></a
      >
    </div>

    @if (hints().length) {
      <section class="box" aria-labelledby="h-hints">
        <h2 id="h-hints">Hinweise</h2>
        <ul class="plain">
          @for (h of hints(); track h.text) {
            <li>
              <span class="pill" [class.draft]="h.level === 'warn'">{{
                h.level === 'warn' ? 'Wichtig' : 'Tipp'
              }}</span>
              {{ h.text }}
              @if (h.link) {
                <a [routerLink]="h.link">{{ h.linkLabel }}</a>
              }
            </li>
          }
        </ul>
      </section>
    }

    <div class="cols">
      <section class="box" aria-labelledby="h-go">
        <h2 id="h-go">Jetzt los</h2>
        <ul class="plain">
          <li><a routerLink="/posts/new">Beitrag schreiben</a></li>
          <li><a routerLink="/media">Bilder hochladen</a></li>
          <li><a routerLink="/design">Design und Navigation ändern</a></li>
          <li><a routerLink="/website/seo">SEO der Website prüfen</a></li>
        </ul>
      </section>

      <section class="box" aria-labelledby="h-recent">
        <h2 id="h-recent">Zuletzt bearbeitet</h2>
        @if (!loaded()) {
          <p class="muted">Lade …</p>
        } @else if (!recent().length) {
          <p class="muted">
            Noch keine Beiträge. <a routerLink="/posts/new">Schreib den ersten.</a>
          </p>
        } @else {
          <ul class="plain">
            @for (p of recent(); track p.id) {
              <li>
                <a [routerLink]="['/posts/edit', p.id]">{{ p.title || '(Ohne Titel)' }}</a>
                <span
                  class="pill"
                  [class.published]="p.status === 'published'"
                  [class.draft]="p.status === 'draft'"
                  >{{
                    p.status === 'published'
                      ? 'veröffentlicht'
                      : p.status === 'draft'
                        ? 'Entwurf'
                        : p.status
                  }}</span
                >
                <small class="muted">{{ p.updated_at | date: 'dd.MM.yyyy HH:mm' }}</small>
              </li>
            }
          </ul>
        }
      </section>

      <section class="box" aria-labelledby="h-health">
        <h2 id="h-health">Systemzustand</h2>
        <ul class="plain">
          @for (c of health(); track c.path) {
            <li>
              <span
                class="pill"
                [class.published]="c.light === 'ok'"
                [class.draft]="c.light !== 'ok'"
                >{{ lightText(c.light) }}</span
              >
              {{ c.label }}
              <small class="muted">{{ c.status || 'keine Antwort' }}, {{ c.ms }} ms</small>
            </li>
          }
          @if (!health().length) {
            <li class="muted">Prüfe Hauptseiten …</li>
          }
        </ul>
        <dl class="kv">
          <dt>Ghost</dt>
          <dd>{{ version() || '–' }}</dd>
          <dt>Theme</dt>
          <dd>{{ theme() || '–' }}</dd>
        </dl>
        <a routerLink="/tools">Zum Systemstatus</a>
      </section>

      <section class="box" aria-labelledby="h-note">
        <h2 id="h-note">Notizzettel</h2>
        <label class="field"
          ><span>Nur in diesem Browser gespeichert</span>
          <textarea
            rows="6"
            [value]="note()"
            (input)="saveNote($any($event.target).value)"
            placeholder="Ideen, offene Aufgaben …"
          ></textarea>
        </label>
      </section>
    </div>
  `,
})
export class Dashboard {
  private readonly api = inject(GhostApi);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);

  protected readonly firstName = computed(() => (this.auth.user()?.name ?? '').split(' ')[0]);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly posts = signal<Row[]>([]);
  protected readonly counts = signal<{
    published?: number;
    drafts?: number;
    pages?: number;
    tags?: number;
    users?: number;
  }>({});
  protected readonly health = signal<Health[]>([]);
  protected readonly version = signal('');
  protected readonly theme = signal('');
  protected readonly themeMessages = signal(0);
  protected readonly note = signal(this.readNote());
  protected readonly recent = computed(() =>
    [...this.posts()].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 6),
  );
  protected readonly hints = computed(() => {
    const s = this.auth.site();
    const data: DashData = {
      posts: this.posts(),
      mailConfigured:
        this.loaded() && 'mailgun_domain' in s
          ? !!s['mailgun_domain'] && !!s['mailgun_api_key']
          : null,
      themeMessages: this.themeMessages(),
      failedChecks: this.health()
        .filter((c) => c.light === 'bad')
        .map((c) => c.label),
      slowChecks: this.health()
        .filter((c) => c.light === 'warn')
        .map((c) => c.label),
    };
    return this.loaded() ? buildHints(data) : [];
  });

  constructor() {
    void this.load();
    void this.check();
  }

  protected lightText(l: Light) {
    return LIGHT_TEXT[l];
  }

  protected saveNote(v: string) {
    this.note.set(v);
    try {
      localStorage.setItem(NOTE_KEY, v);
    } catch {
      /* Speicher gesperrt */
    }
  }

  private readNote() {
    try {
      return localStorage.getItem(NOTE_KEY) ?? '';
    } catch {
      return '';
    }
  }

  private async load() {
    try {
      const [posts, pages, tags, users] = await Promise.all([
        this.api.get('/posts/?limit=all&fields=id,title,status,updated_at'),
        this.api.get('/pages/?limit=all&fields=id'),
        this.api.get('/tags/?limit=all&fields=id'),
        this.api.get('/users/?limit=all&fields=id'),
      ]);
      const p: Row[] = posts.posts ?? [];
      this.posts.set(p);
      this.counts.set({
        published: p.filter((x) => x.status === 'published').length,
        drafts: p.filter((x) => x.status === 'draft').length,
        pages: pages.pages?.length,
        tags: tags.tags?.length,
        users: users.users?.length,
      });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
      this.toasts.error(e);
    }
    this.loaded.set(true);
    try {
      this.version.set((await this.api.get('/site/'))?.site?.version ?? '');
    } catch {
      /* optional */
    }
    try {
      const themes: { name: string; active?: boolean; warnings?: unknown[]; errors?: unknown[] }[] =
        (await this.api.get('/themes/'))?.themes ?? [];
      const active = themes.find((t) => t.active);
      this.theme.set(active?.name ?? '');
      this.themeMessages.set((active?.warnings?.length ?? 0) + (active?.errors?.length ?? 0));
    } catch {
      /* optional */
    }
  }

  private async check() {
    const res = await Promise.all(
      CHECKS.map(async ([path, label]) => {
        const t = performance.now();
        let status = 0;
        try {
          status = (await fetch(path, { cache: 'no-store' })).status;
        } catch {
          /* Netzfehler */
        }
        const ms = Math.round(performance.now() - t);
        return { path, label, status, ms, light: lightFor(status, ms) } satisfies Health;
      }),
    );
    this.health.set(res);
  }
}
