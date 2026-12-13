import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Toasts } from '../../core/toast.service';
import {
  DISCOVERY_FILES,
  FAVICON_FILES,
  Issue,
  Light,
  PageInfo,
  SITE_PAGES,
  analyseHtml,
  descLight,
  emptyInfo,
  findIssues,
  parseSitemap,
  repoPath,
  titleLight,
} from './website.logic';

interface FileState {
  path: string;
  status: number;
  ms: number;
  ok: boolean;
  size?: number;
}

const LIGHT_TEXT: Record<Light, string> = { ok: 'in Ordnung', warn: 'prüfen', bad: 'fehlt' };

async function timed(path: string): Promise<{ status: number; ms: number; text: string }> {
  const t = performance.now();
  try {
    const r = await fetch(path, { cache: 'no-store', redirect: 'follow' });
    const text = await r.text();
    return { status: r.status, ms: Math.round(performance.now() - t), text };
  } catch {
    return { status: 0, ms: Math.round(performance.now() - t), text: '' };
  }
}

/** Seitenübersicht und SEO-Check. Die Ansicht wählt die Route (data.view). */
@Component({
  selector: 'nx-website',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <h1>{{ view === 'seo' ? 'SEO-Check' : 'Seitenübersicht' }}</h1>
      <button type="button" class="btn" (click)="load()" [disabled]="loading()">
        {{ loading() ? 'Prüfe …' : 'Erneut prüfen' }}
      </button>
    </div>
    <p class="note">
      Die Texte der Marketingseiten werden im Git-Repo gepflegt (Pfad pro Seite:
      <code>angular/src/app/pages/&lt;seite&gt;.html</code>) und lassen sich hier nicht bearbeiten.
      Der Blog wird unter Beiträge gepflegt.
    </p>

    @if (view === 'seo') {
      <section class="box">
        <h2>Gefundene Probleme</h2>
        @if (loading() && !pages().length) {
          <p class="muted">Seiten werden geprüft …</p>
        } @else if (!issues().length) {
          <p>Keine Probleme gefunden. Alle {{ pages().length }} Seiten bestehen den Check.</p>
        } @else {
          <p class="muted">{{ issues().length }} Hinweise auf {{ affected() }} Seiten.</p>
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Seite</th>
                <th scope="col">Stufe</th>
                <th scope="col">Problem</th>
              </tr>
            </thead>
            <tbody>
              @for (i of issues(); track $index) {
                <tr>
                  <td>
                    <a [href]="i.path" target="_blank" rel="noopener">{{ i.label }}</a
                    ><br /><small class="muted">{{ i.path }}</small>
                  </td>
                  <td>
                    <span class="pill" [class.draft]="i.level === 'warn'">{{
                      i.level === 'bad' ? 'Fehler' : 'Hinweis'
                    }}</span>
                  </td>
                  <td>{{ i.text }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </section>
    } @else {
      <section class="box">
        <h2>Marketingseiten und Blog</h2>
        <table class="table">
          <thead>
            <tr>
              <th scope="col">Seite</th>
              <th scope="col">Status</th>
              <th scope="col">Titel</th>
              <th scope="col">Beschreibung</th>
              <th scope="col">H1</th>
              <th scope="col">Wörter</th>
              <th scope="col">Canonical</th>
              <th scope="col">og:image</th>
              <th scope="col">Quelle</th>
            </tr>
          </thead>
          <tbody>
            @for (p of pages(); track p.path) {
              <tr>
                <td>
                  <a [href]="p.path" target="_blank" rel="noopener" class="strong">{{ p.label }}</a
                  ><br /><small class="muted">{{ p.path }}</small>
                </td>
                <td>
                  <span class="pill" [class.published]="p.ok" [class.draft]="!p.ok">{{
                    p.status || 'Fehler'
                  }}</span
                  ><br /><small class="muted">{{ p.ms }} ms</small>
                </td>
                <td>
                  {{ p.title || '–' }}<br /><small [class]="lightClass(titleLight(p.title.length))"
                    >{{ p.title.length }} Zeichen,
                    {{ lightText(titleLight(p.title.length)) }}</small
                  >
                </td>
                <td>
                  <span class="clip">{{ p.description || '–' }}</span
                  ><br /><small [class]="lightClass(descLight(p.description.length))"
                    >{{ p.description.length }} Zeichen,
                    {{ lightText(descLight(p.description.length)) }}</small
                  >
                </td>
                <td>{{ p.h1 }}</td>
                <td>{{ p.words }}</td>
                <td>
                  <small>{{ p.canonical || '–' }}</small>
                </td>
                <td>{{ p.ogImage ? 'ja' : 'nein' }}</td>
                <td>
                  <small>{{ source(p.path) }}</small>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }

    <div class="cols">
      <section class="box">
        <h2>Suchmaschinen und KI-Dateien</h2>
        <ul class="plain">
          @for (f of discovery(); track f.path) {
            <li>
              <span class="pill" [class.published]="f.ok" [class.draft]="!f.ok">{{
                f.status || 'Fehler'
              }}</span>
              <a [href]="f.path" target="_blank" rel="noopener">{{ f.path }}</a>
              <small class="muted">{{ f.ms }} ms</small>
            </li>
          }
        </ul>
        @if (sitemapCount() !== null) {
          <p class="note">Die Sitemaps enthalten zusammen {{ sitemapCount() }} Adressen.</p>
        }
      </section>
      <section class="box">
        <h2>Favicon-Set</h2>
        <ul class="plain">
          @for (f of favicons(); track f.path) {
            <li>
              <span class="pill" [class.published]="f.ok" [class.draft]="!f.ok">{{
                f.ok ? 'vorhanden' : 'fehlt'
              }}</span>
              <a [href]="f.path" target="_blank" rel="noopener">{{ f.path }}</a>
            </li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .clip {
      display: inline-block;
      max-width: 280px;
    }
    .l-ok {
      color: #2f4a1f;
    }
    .l-warn {
      color: #8a5a00;
    }
    .l-bad {
      color: var(--danger);
    }
  `,
})
export class Website {
  private readonly toasts = inject(Toasts);
  protected readonly view = inject(ActivatedRoute).snapshot.data['view'] as 'overview' | 'seo';
  protected readonly pages = signal<PageInfo[]>([]);
  protected readonly discovery = signal<FileState[]>([]);
  protected readonly favicons = signal<FileState[]>([]);
  protected readonly sitemap = signal<string[]>([]);
  protected readonly loading = signal(false);
  protected readonly issues = computed<Issue[]>(() => findIssues(this.pages(), this.sitemap()));
  protected readonly affected = computed(() => new Set(this.issues().map((i) => i.path)).size);
  protected readonly sitemapCount = computed(() =>
    this.discovery().some((d) => d.ok && d.path.includes('sitemap')) ? this.sitemap().length : null,
  );
  protected readonly titleLight = titleLight;
  protected readonly descLight = descLight;

  constructor() {
    void this.load();
  }

  protected lightClass(l: Light) {
    return 'l-' + l;
  }
  protected lightText(l: Light) {
    return LIGHT_TEXT[l];
  }
  protected source(path: string) {
    const p = SITE_PAGES.find((x) => x.path === path);
    return p ? (repoPath(p) ?? 'Ghost (Beiträge)') : '';
  }

  protected async load() {
    this.loading.set(true);
    try {
      const pages = await Promise.all(
        SITE_PAGES.map(async (p) => {
          const r = await timed(p.path);
          if (r.status === 0) return emptyInfo(p, 0, r.ms, 'Seite nicht erreichbar.');
          return analyseHtml(p, r.text, r.status, r.ms);
        }),
      );
      this.pages.set(pages);
      const maps: string[] = [];
      const files = await Promise.all(
        [...DISCOVERY_FILES, ...FAVICON_FILES].map(async (path) => {
          const r = await timed(path);
          // Ghost liefert für fehlende Dateien oft eine HTML-Fehlerseite mit Status 404; Status zählt.
          if (r.status === 200 && (path === '/sitemap.xml' || path === '/sitemap-pages.xml'))
            maps.push(...parseSitemap(r.text));
          return {
            path,
            status: r.status,
            ms: r.ms,
            ok: r.status >= 200 && r.status < 300,
          } satisfies FileState;
        }),
      );
      this.discovery.set(files.filter((f) => DISCOVERY_FILES.includes(f.path)));
      this.favicons.set(files.filter((f) => FAVICON_FILES.includes(f.path)));
      this.sitemap.set(maps);
    } catch (e) {
      this.toasts.error(e);
    }
    this.loading.set(false);
  }
}
