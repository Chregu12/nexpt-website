import { Component, DOCUMENT, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { Title, Meta, MetaDefinition } from '@angular/platform-browser';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Header } from './shared/header';
import { Search } from './shared/search';
import { Footer } from './shared/footer';
import { SeoOverrides } from './shared/seo-overrides';

interface PageSeo {
  title: string;
  meta: MetaDefinition[];
  canonical: string;
  schema: object | null;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Search, Footer],
  templateUrl: './app.html',
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly overrides = inject(SeoOverrides);
  protected readonly menuOpen = signal(false);
  protected readonly contact = signal(false);

  constructor() {
    const router = inject(Router);
    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const route = router.routerState.snapshot.root.firstChild;
        this.contact.set(route?.routeConfig?.path === 'work/kontakt');
        this.updateHead(route?.data['seo']);
        void this.overrides.apply(router.url);
      });
  }

  private updateHead(page?: PageSeo) {
    const head = this.document.head;
    head.querySelectorAll('[data-nexpt-seo]').forEach((node) => head.removeChild(node));
    this.title.setTitle(page?.title ?? 'Seite nicht gefunden | Nexpt');
    for (const tag of page?.meta ?? [{ name: 'robots', content: 'noindex' }]) {
      this.meta.addTag({ ...tag, 'data-nexpt-seo': '' }, true);
    }
    if (!page) return;
    const canonical = this.document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = page.canonical;
    canonical.setAttribute('data-nexpt-seo', '');
    head.appendChild(canonical);
    if (page.schema) {
      const schema = this.document.createElement('script');
      schema.type = 'application/ld+json';
      schema.textContent = JSON.stringify(page.schema);
      schema.setAttribute('data-nexpt-seo', '');
      head.appendChild(schema);
    }
  }
}
