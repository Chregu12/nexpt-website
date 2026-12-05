import { DOCUMENT, Location } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';

const products = {
  work: {
    name: 'Nexpt Work',
    title: 'Arbeit im gemeinsamen Zusammenhang',
    description:
      'Eigene Begriffe und passende Abläufe für jedes Team. Das gemeinsame Arbeitsmodell soll Ziele, Zuständigkeiten und Fortschritt verständlich verbinden.',
    url: '/work/funktionen',
  },
  hr: {
    name: 'Nexpt HR',
    title: 'Personalprozesse aus zwei Perspektiven',
    description:
      'Ein Portal für HR, ein persönlicher Bereich für Mitarbeitende. Organisation, Freigaben und Anliegen behalten ihren nachvollziehbaren Ablauf.',
    url: '/work/hr#hr-portale',
  },
  outline: {
    name: 'Nexpt Outline',
    title: 'Wissen, das mit der Arbeit verbunden bleibt',
    description:
      'Dokumente in Sammlungen ordnen, gemeinsam pflegen und mit Arbeit verknüpfen. So bleiben Entscheidungen und Anleitungen im passenden Kontext.',
    url: '/work/outline#outline-views',
  },
};

@Component({
  selector: 'nexpt-header',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './header.html',
  styles: `
    :host {
      display: contents;
    }
    .skip-link {
      z-index: 101;
    }

    @media (scripting: none) {
      .header-actions {
        display: none;
      }
    }

    @media (max-width: 900px) and (scripting: none) {
      .header-inner {
        height: auto;
        min-height: 72px;
        flex-wrap: wrap;
      }
      .site-header.nav-ready .nav {
        position: static;
        flex-basis: 100%;
        padding: 0 0 24px;
        visibility: visible;
        opacity: 1;
        pointer-events: auto;
      }
    }
  `,
  host: {
    '(click)': 'onHeaderClick($event)',
    '(focusout)': 'onFocusOut($event)',
    '(document:click)': 'onOutsideClick($event)',
    '(document:keydown)': 'onKeydown($event)',
    '(document:nexpt:searchopen)': 'closeMenus()',
  },
})
export class Header {
  private readonly document = inject(DOCUMENT);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly disclosures = viewChildren<ElementRef<HTMLDetailsElement>>('disclosure');

  readonly openSearch = output<void>();
  readonly menuOpenChange = output<boolean>();

  protected readonly mobileOpen = signal(false);
  protected readonly isMobile = signal(false);
  protected readonly exactPage: IsActiveMatchOptions = {
    paths: 'exact',
    matrixParams: 'ignored',
    queryParams: 'ignored',
    fragment: 'ignored',
  };
  protected readonly product = computed(() => {
    const url =
      this.router.lastSuccessfulNavigation()?.finalUrl ??
      this.router.parseUrl(this.location.path());
    const segments = url.root.children['primary']?.segments;
    const product = segments?.[0]?.path === 'work' ? segments[1]?.path : undefined;
    return product === 'hr' || product === 'outline' ? product : 'work';
  });
  protected readonly feature = computed(() => products[this.product()]);
  protected readonly featureLink = computed(() => this.router.parseUrl(this.feature().url));

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.closeMenus();
    });

    afterNextRender(() => {
      const media = this.document.defaultView?.matchMedia('(max-width: 900px)');
      if (!media) return;

      const update = () => {
        this.isMobile.set(media.matches);
        this.closeMenus();
      };
      this.isMobile.set(media.matches);
      media.addEventListener('change', update);
      destroyRef.onDestroy(() => {
        media.removeEventListener('change', update);
        if (this.mobileOpen()) this.document.documentElement.classList.remove('nav-open');
      });
    });
  }

  protected requestSearch(button: HTMLButtonElement): void {
    button.focus({ preventScroll: true });
    this.closeMenus();
    this.openSearch.emit();
  }

  protected toggleMobile(button: HTMLButtonElement): void {
    button.focus({ preventScroll: true });
    const open = !this.mobileOpen();
    this.setMobileOpen(open);
    for (const { nativeElement } of this.disclosures()) nativeElement.open = open;
  }

  protected onToggle(menu: HTMLDetailsElement): void {
    if (!menu.open || this.isMobile()) return;
    for (const { nativeElement } of this.disclosures()) {
      if (nativeElement !== menu) nativeElement.open = false;
    }
  }

  protected onHeaderClick(event: MouseEvent): void {
    if ((event.target as Element).closest('a[href]')) this.closeMenus();
  }

  protected onOutsideClick(event: MouseEvent): void {
    if (!this.element.contains(event.target as Node)) this.closeMenus();
  }

  protected onFocusOut(event: FocusEvent): void {
    const target = event.relatedTarget as Node | null;
    if (target && !this.element.contains(target)) this.closeMenus();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || this.document.querySelector('#site-search[open]')) return;

    if (event.key === 'Escape') {
      const button = this.mobileOpen()
        ? this.element.querySelector<HTMLButtonElement>('.mobile-nav-toggle')
        : this.disclosures()
            .find(({ nativeElement }) => nativeElement.open)
            ?.nativeElement.querySelector('summary');
      if (!button) return;

      event.preventDefault();
      this.closeMenus();
      button.focus({ preventScroll: true });
    }

    if (event.key === 'Tab' && this.mobileOpen()) {
      const items = Array.from(
        this.element.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary'),
      ).filter((item) => item.getClientRects().length > 0);
      const first = items[0];
      const last = items.at(-1);
      if (this.document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  }

  protected closeMenus(): void {
    for (const { nativeElement } of this.disclosures()) nativeElement.open = false;
    this.setMobileOpen(false);
  }

  private setMobileOpen(open: boolean): void {
    if (this.mobileOpen() === open) return;
    this.mobileOpen.set(open);
    this.document.documentElement.classList.toggle('nav-open', open);
    this.menuOpenChange.emit(open);
  }
}
