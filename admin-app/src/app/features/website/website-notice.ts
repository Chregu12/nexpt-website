import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { WebsiteStore } from './website.store';

/** Hinweis, wenn der SEO-Dienst nicht antwortet. Der Rest der Seite bleibt benutzbar. */
@Component({
  selector: 'nx-seo-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.error(); as e) {
      <div class="box notice" role="alert">
        <span>{{ e }}</span>
        <button type="button" class="btn small" (click)="store.load(true)">Erneut versuchen</button>
      </div>
    }
  `,
  styles: `
    .notice {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      background: #fdecea;
      border-color: #f0b8b4;
    }
  `,
})
export class SeoNotice {
  protected readonly store = inject(WebsiteStore);
}
