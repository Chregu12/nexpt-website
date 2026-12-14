import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { breadcrumb, hostOf, truncatePx } from './seo.logic';

/** Google-Vorschau für Desktop und Mobil. */
@Component({
  selector: 'nx-seo-snippet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="serp" [class.mobile]="mobile()" aria-label="Google-Vorschau">
      <div class="url">{{ crumb() }}</div>
      <div class="ttl">{{ shownTitle() }}</div>
      <div class="dsc">{{ shownDesc() }}</div>
    </div>
  `,
  styles: `
    .serp {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px 12px;
      background: #fff;
      font-family: Arial, sans-serif;
      max-width: 600px;
    }
    .serp.mobile {
      max-width: 360px;
    }
    .url {
      color: #4d5156;
      font-size: 0.78rem;
      overflow-wrap: anywhere;
    }
    .ttl {
      color: #1a0dab;
      font-size: 1.1rem;
      line-height: 1.3;
      margin: 2px 0;
      overflow-wrap: anywhere;
    }
    .dsc {
      color: #4d5156;
      font-size: 0.85rem;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
  `,
})
export class SeoSnippet {
  readonly title = input('');
  readonly description = input('');
  readonly url = input('');
  readonly mobile = input(false);
  protected readonly crumb = computed(() => breadcrumb(this.url()));
  protected readonly shownTitle = computed(() =>
    truncatePx(this.title() || 'Titel fehlt', this.mobile() ? 560 : 600, 20),
  );
  protected readonly shownDesc = computed(() =>
    truncatePx(
      this.description() ||
        'Es gibt keine Meta-Beschreibung. Google wählt selbst einen Ausschnitt.',
      this.mobile() ? 680 : 920,
      11,
    ),
  );
}

/** Vorschau-Karte für Facebook, LinkedIn oder X. */
@Component({
  selector: 'nx-seo-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card" [class.large]="large()">
      <div class="img">
        @if (image()) {
          <img [src]="image()" alt="" loading="lazy" />
        } @else {
          <span class="muted">Kein Bild</span>
        }
      </div>
      <div class="meta">
        <small class="host">{{ host() }}</small>
        <div class="t">{{ title() || 'Titel fehlt' }}</div>
        <div class="d">{{ description() }}</div>
      </div>
    </div>
  `,
  styles: `
    .card {
      border: 1px solid var(--line);
      border-radius: 8px;
      overflow: hidden;
      background: #fff;
      max-width: 420px;
    }
    .img {
      background: #eef1ec;
      aspect-ratio: 1.91 / 1;
      display: grid;
      place-items: center;
      font-size: 0.85rem;
    }
    .img img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .meta {
      padding: 8px 10px;
    }
    .host {
      color: #606770;
      text-transform: uppercase;
      font-size: 0.7rem;
      letter-spacing: 0.03em;
    }
    .t {
      font-weight: 700;
      font-size: 0.92rem;
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .d {
      color: #4d5156;
      font-size: 0.82rem;
      max-height: 3.2em;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
  `,
})
export class SeoCard {
  readonly title = input('');
  readonly description = input('');
  readonly image = input('');
  readonly url = input('');
  readonly large = input(true);
  protected readonly host = computed(() => hostOf(this.url()));
}
