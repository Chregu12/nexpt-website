import { DOCUMENT } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

interface SearchPage {
  url: string;
  title: string;
  text: string;
}

const popularPages: SearchPage[] = [
  {
    url: '/home',
    title: 'Work',
    text: 'Projekte planen, den laufenden Betrieb koordinieren und Zuständigkeiten klären.',
  },
  {
    url: '/work/hr/',
    title: 'HR',
    text: 'Personalprozesse, Abwesenheiten und Freigaben im HR-Portal und Self-Service bearbeiten.',
  },
  {
    url: '/work/outline/',
    title: 'Outline',
    text: 'Anleitungen, Entscheide und Teamwissen gemeinsam pflegen und mit Aufgaben verknüpfen.',
  },
  {
    url: '/work/integration/',
    title: 'Suite',
    text: 'Seht, wie HR, Work, Outline und OpenDirectory Personalprozesse, Aufgaben, Wissen und Zugänge verbinden.',
  },
];

function normalize(text: string): string {
  return text.toLocaleLowerCase('de').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
}

@Component({
  selector: 'nexpt-search',
  imports: [RouterLink],
  templateUrl: './search.html',
})
export class Search {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');
  private readonly resultsList = viewChild.required<ElementRef<HTMLUListElement>>('resultsList');

  private readonly pages = signal<SearchPage[] | undefined>(undefined);
  private readonly indexStatus = signal<'idle' | 'loading' | 'error'>('idle');
  private opener?: HTMLElement;
  private backdropDown = false;

  protected readonly query = signal('');
  private readonly terms = computed(() =>
    normalize(this.query()).trim().split(/\s+/).filter(Boolean),
  );
  protected readonly results = computed(() => {
    const pages = this.pages();
    if (!pages)
      return popularPages.map((page) => ({ ...page, target: this.routeTarget(page.url) }));

    const terms = this.terms();
    return pages
      .map((page) => {
        const title = normalize(page.title);
        const text = normalize(page.text);
        const score = terms.every((term) => title.includes(term) || text.includes(term))
          ? terms.reduce((total, term) => total + (title.includes(term) ? 3 : 1), 0) +
            (page.url.includes('#') ? 1 : 0)
          : -1;
        return { page, text, score };
      })
      .filter(({ score }) => score >= 0)
      .sort((a, b) => b.score - a.score)
      .map(({ page, text }) => {
        const start = terms.length ? Math.max(0, text.indexOf(terms[0]) - 45) : 0;
        const position = start ? page.text.lastIndexOf(' ', start) + 1 : 0;
        const end = position + 155;
        return {
          url: page.url,
          target: this.routeTarget(page.url),
          title: page.title,
          text:
            (position ? '… ' : '') +
            page.text.slice(position, end) +
            (end < page.text.length ? ' …' : ''),
        };
      });
  });

  protected readonly status = computed(() => {
    if (this.indexStatus() === 'loading') return 'Suche wird geladen …';
    if (this.indexStatus() === 'error')
      return 'Die Suche ist gerade nicht verfügbar. Nutze diese direkten Einstiege.';
    if (!this.pages()) return 'Beliebte Einstiege';
    if (!this.terms().length) return 'Alle Themen auf einen Blick';

    const count = this.results().length;
    if (count === 0) return 'Keine passende Seite gefunden. Versuche einen anderen Begriff.';
    return count === 1 ? '1 Seite gefunden' : `${count} Seiten gefunden`;
  });

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;

    this.document.dispatchEvent(new Event('nexpt:searchopen'));
    this.document.dispatchEvent(new Event('nexpt:modalopen'));
    this.opener = this.document.activeElement as HTMLElement | undefined;
    this.backdropDown = false;
    dialog.showModal();
    this.input().nativeElement.focus();

    if (!this.pages() && this.indexStatus() !== 'loading') void this.loadIndex();
  }

  protected onInputKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.isComposing) return;

    event.preventDefault();
    this.resultsList().nativeElement.querySelector('a')?.click();
  }

  protected trapFocus(event: KeyboardEvent, first: HTMLButtonElement): void {
    if (event.key !== 'Tab') return;

    const last =
      this.resultsList().nativeElement.querySelector<HTMLAnchorElement>('li:last-child a') ??
      this.input().nativeElement;
    if (this.document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  protected onPointerDown(event: PointerEvent): void {
    this.backdropDown = this.isBackdrop(event);
  }

  protected onDialogClick(event: MouseEvent): void {
    if (this.backdropDown && this.isBackdrop(event)) this.dialog().nativeElement.close();
    this.backdropDown = false;
  }

  protected onResultClick(event: MouseEvent): void {
    if (
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey
    ) {
      this.dialog().nativeElement.close();
    }
  }

  protected restoreFocus(): void {
    if (this.dialog().nativeElement.open) return;
    this.opener?.focus({ preventScroll: true });
    this.opener = undefined;
  }

  private isBackdrop(event: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    if (event.target !== dialog) return false;

    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
    );
  }

  private routeTarget(url: string) {
    return this.router.parseUrl(url);
  }

  private async loadIndex(): Promise<void> {
    this.indexStatus.set('loading');
    try {
      const response = await fetch('/search-index.json');
      if (!response.ok) throw new Error('Search index unavailable');
      const pages: SearchPage[] = await response.json();
      if (
        !Array.isArray(pages) ||
        pages.some(
          (page) =>
            typeof page.title !== 'string' ||
            typeof page.text !== 'string' ||
            typeof page.url !== 'string' ||
            !(page.url.startsWith('/work/') || /^\/home(?:#|$)/.test(page.url)),
        )
      ) {
        throw new Error('Invalid search index');
      }
      this.pages.set(pages);
      this.indexStatus.set('idle');
    } catch {
      this.indexStatus.set('error');
    }
  }
}
