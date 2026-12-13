import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { DISCOVERY_FILES, FAVICON_FILES, parseSitemap } from './website.logic';

interface FileState {
  path: string;
  status: number;
  ms: number;
  ok: boolean;
}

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

/** Technik: Sitemap, KI-Dateien, robots und Favicons. */
@Component({
  selector: 'nx-website-tech',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row end">
      <button type="button" class="btn" (click)="load()" [disabled]="loading()">
        {{ loading() ? 'Prüfe …' : 'Erneut prüfen' }}
      </button>
    </div>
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
})
export class WebsiteTech {
  protected readonly discovery = signal<FileState[]>([]);
  protected readonly favicons = signal<FileState[]>([]);
  protected readonly sitemap = signal<string[]>([]);
  protected readonly loading = signal(false);
  protected readonly sitemapCount = computed(() =>
    this.discovery().some((d) => d.ok && d.path.includes('sitemap')) ? this.sitemap().length : null,
  );

  constructor() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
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
    this.loading.set(false);
  }
}
