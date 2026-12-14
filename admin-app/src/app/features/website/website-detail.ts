import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoPanel } from '../../shared/seo/seo-panel';
import { SeoNotice } from './website-notice';
import { parseKey } from './pages.logic';
import { SITE_PAGES, normPath, repoPath } from './website.logic';
import { WebsiteStore } from './website.store';

/** SEO einer einzelnen Seite: das gleiche Panel wie im Editor. */
@Component({
  selector: 'nx-website-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SeoPanel, SeoNotice],
  template: `
    <div class="page-head">
      <h1>SEO: {{ item()?.title || sitePage()?.label || key() }}</h1>
      <div class="row">
        @if (previewUrl(); as u) {
          <a class="btn" [href]="u" target="_blank" rel="noopener">Seite ansehen ↗</a>
        }
        <a class="btn" routerLink="/website">← Zur Übersicht</a>
      </div>
    </div>
    <nx-seo-notice />
    <div class="grid">
      <section class="box">
        <nx-seo-panel [key]="key()" (saved)="refresh()" (applied)="afterApply()" />
      </section>
      <section class="box">
        <h2>Diese Seite</h2>
        <dl class="kv">
          <dt>Schlüssel</dt>
          <dd>
            <code>{{ key() }}</code>
          </dd>
          @if (item(); as it) {
            <dt>Adresse</dt>
            <dd>{{ it.url }}</dd>
            <dt>Status</dt>
            <dd>{{ it.status || '–' }}</dd>
          }
          @if (repo(); as r) {
            <dt>Datei im Repo</dt>
            <dd>
              <code>{{ r }}</code>
            </dd>
          }
        </dl>
        @if (parsed().kind === 'site') {
          <p class="note">
            Der Text dieser Seite wird im Git-Repo gepflegt und lässt sich hier nicht bearbeiten.
            Titel, Beschreibung und Social-Angaben setzt du hier. «Speichern und anwenden» schreibt
            sie in die ausgelieferte Seite.
          </p>
        } @else if (editorLink(); as l) {
          <p class="note">
            Den Text pflegst du im <a [routerLink]="l">Editor</a>. Die SEO-Angaben bearbeitest du
            hier oder dort im Seitenmenü. Beide Stellen nutzen dieselben Daten.
          </p>
        }
      </section>
    </div>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(240px, 1fr);
      gap: 18px;
      align-items: start;
    }
    @media (max-width: 900px) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class WebsiteDetail {
  readonly key = input.required<string>();
  private readonly store = inject(WebsiteStore);
  protected readonly parsed = computed(() => parseKey(this.key()));
  protected readonly item = computed(() => this.store.pages().find((p) => p.key === this.key()));
  protected readonly sitePage = computed(() => {
    const p = this.parsed();
    return p.kind === 'site'
      ? SITE_PAGES.find((s) => normPath(s.path) === normPath(p.value))
      : undefined;
  });
  protected readonly repo = computed(() => {
    const s = this.sitePage();
    return s ? repoPath(s) : null;
  });
  protected readonly previewUrl = computed(() => {
    const p = this.parsed();
    return p.kind === 'site' ? p.value : (this.item()?.url ?? null);
  });
  protected readonly editorLink = computed(() => {
    const p = this.parsed();
    return p.kind === 'post' || p.kind === 'page'
      ? ['/', p.kind === 'post' ? 'posts' : 'pages', 'edit', p.value]
      : null;
  });

  constructor() {
    void this.store.load();
  }

  protected refresh() {
    void this.store.load(true);
  }
  protected afterApply() {
    void this.store.load(true).then(() => this.store.analyzeOne(this.key()));
  }
}
