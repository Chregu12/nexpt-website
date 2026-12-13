import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { SeoApi } from '../../shared/seo/seo-api';
import { SeoDot } from '../../shared/seo/seo-checklist';
import type { Light, SeoPageItem } from '../../shared/seo/seo.types';

type Source = 'all' | 'site' | 'ghost';
interface Row {
  id: string;
  title: string;
  path: string;
  source: 'site' | 'ghost';
  status: string;
  updatedAt: string | null;
  seo: Light;
  readability: Light;
  editLink: string[];
  seoKey: string | null;
  view: string;
}

const STATUS: Record<string, string> = { published: 'Veröffentlicht', draft: 'Entwurf', scheduled: 'Geplant', live: 'Online' };

/** Alle Seiten an einem Ort: die Seiten der Website (Angular) und die Seiten im Blog (Ghost). */
@Component({
  selector: 'nx-pages-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, SeoDot],
  template: `
    <div class="page-head">
      <h1>Seiten</h1>
      <a class="btn primary" [routerLink]="['/pages', 'new']">Neue Blog-Seite</a>
    </div>

    <div class="toolbar">
      <ul class="subsubsub">
        @for (s of tabs(); track s.key) {
          <li>
            <button
              type="button"
              class="link"
              [class.on]="source() === s.key"
              [attr.aria-pressed]="source() === s.key"
              (click)="source.set(s.key)"
            >
              {{ s.label }} ({{ s.n }})
            </button>
          </li>
        }
      </ul>
      <span class="grow"></span>
      <input
        type="search"
        [value]="query()"
        (input)="query.set($any($event.target).value)"
        placeholder="Seiten durchsuchen"
        aria-label="Suchen"
      />
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
    @if (loading()) {
      <p class="muted" role="status">Lade Seiten …</p>
    }

    <table class="table">
      <thead>
        <tr>
          <th>Titel</th>
          <th>Quelle</th>
          <th>Status</th>
          <th>SEO</th>
          <th>Lesbarkeit</th>
          <th>Geändert</th>
        </tr>
      </thead>
      <tbody>
        @for (r of rows(); track r.id) {
          <tr>
            <td>
              @if (r.source === 'ghost') {
                <a class="strong" [routerLink]="r.editLink">{{ r.title || '(ohne Titel)' }}</a>
              } @else {
                <a class="strong" [routerLink]="r.editLink">{{ r.title || r.path }}</a>
              }
              <div class="muted">{{ r.path }}</div>
              <div class="row-actions">
                <a [routerLink]="r.editLink">{{ r.source === 'ghost' ? 'Bearbeiten' : 'SEO bearbeiten' }}</a>
                @if (r.seoKey && r.source === 'ghost') {
                  <a [routerLink]="['/website/seite', r.seoKey]">SEO</a>
                }
                <a [href]="r.view" target="_blank" rel="noopener">Ansehen</a>
              </div>
            </td>
            <td>{{ r.source === 'site' ? 'Website' : 'Blog (Ghost)' }}</td>
            <td>{{ label(r.status) }}</td>
            <td><nx-seo-dot [light]="r.seo" /></td>
            <td><nx-seo-dot [light]="r.readability" /></td>
            <td>
              @if (r.updatedAt) {
                {{ r.updatedAt | date: 'dd.MM.yyyy, HH:mm' }}
              } @else {
                <span class="muted">–</span>
              }
            </td>
          </tr>
        } @empty {
          @if (!loading()) {
            <tr>
              <td colspan="6" class="muted">Keine Seiten gefunden.</td>
            </tr>
          }
        }
      </tbody>
    </table>
  `,
})
export class PagesList {
  private readonly ghost = inject(GhostApi);
  private readonly seo = inject(SeoApi);

  protected readonly source = signal<Source>('all');
  protected readonly query = signal('');
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  private readonly all = signal<Row[]>([]);

  protected readonly tabs = computed(() => {
    const a = this.all();
    return [
      { key: 'all' as Source, label: 'Alle', n: a.length },
      { key: 'site' as Source, label: 'Website', n: a.filter((r) => r.source === 'site').length },
      { key: 'ghost' as Source, label: 'Blog', n: a.filter((r) => r.source === 'ghost').length },
    ];
  });

  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const s = this.source();
    return this.all().filter(
      (r) => (s === 'all' || r.source === s) && (!q || `${r.title} ${r.path}`.toLowerCase().includes(q)),
    );
  });

  constructor() {
    void this.load();
  }

  protected label(s: string) {
    return STATUS[s] ?? s;
  }

  private async load() {
    const [ghost, site] = await Promise.allSettled([
      this.ghost.get('/pages/?limit=all&include=authors&order=updated_at%20desc'),
      this.seo.getPages(),
    ]);
    const seoItems: SeoPageItem[] = site.status === 'fulfilled' ? site.value : [];
    const rows: Row[] = [];
    for (const p of seoItems.filter((i) => i.kind === 'site')) {
      rows.push({
        id: 'site:' + p.key,
        title: p.title,
        path: p.url,
        source: 'site',
        status: p.status || 'live',
        updatedAt: p.appliedAt,
        seo: p.scores.seo,
        readability: p.scores.readability,
        editLink: ['/website/seite', p.key],
        seoKey: p.key,
        view: p.url,
      });
    }
    if (ghost.status === 'fulfilled') {
      const byUrl = new Map(seoItems.filter((i) => i.kind === 'ghost-page').map((i) => [i.url, i]));
      for (const g of (ghost.value.pages ?? []) as any[]) {
        const path = '/blog/' + g.slug + '/';
        const m = byUrl.get(path) ?? seoItems.find((i) => i.kind === 'ghost-page' && i.url.endsWith('/' + g.slug + '/'));
        rows.push({
          id: 'ghost:' + g.id,
          title: g.title,
          path: new URL(g.url ?? path, location.origin).pathname,
          source: 'ghost',
          status: g.status,
          updatedAt: g.updated_at ?? null,
          seo: m?.scores.seo ?? 'none',
          readability: m?.scores.readability ?? 'none',
          editLink: ['/pages', 'edit', g.id],
          seoKey: m?.key ?? null,
          view: g.url ?? path,
        });
      }
    } else this.error.set('Die Blog-Seiten konnten nicht geladen werden.');
    if (site.status === 'rejected' && ghost.status === 'rejected') this.error.set('Die Seiten konnten nicht geladen werden.');
    this.all.set(rows);
    this.loading.set(false);
  }
}
