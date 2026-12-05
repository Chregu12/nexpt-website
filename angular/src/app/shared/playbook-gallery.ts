import { Component, ElementRef, computed, signal, viewChild } from '@angular/core';
import { DiagramStep } from './diagram-step';
import { diagrams } from './diagram-player';
import book from '../content/playbook.json';

const items = [
  {
    id: 'kreislauf',
    label: 'Kreislauf',
    alt: diagrams.kreislauf.alt,
    src: '/playbook/grafiken/kreislauf.svg',
  },
  {
    id: 'architektur',
    label: 'UOMF-Architektur',
    alt: diagrams.architektur.alt,
    src: '/playbook/grafiken/architektur.svg',
  },
  {
    id: 'titel',
    label: 'Titelbild',
    alt: 'Zwei Personen in einem Betonatrium mit grünen Geländern, eine auf der Brücke und eine im Durchgang darunter.',
    src: '/playbook/titel.webp',
  },
  {
    id: 'entscheid',
    label: 'Entscheid',
    alt: diagrams.entscheid.alt,
    src: '/playbook/grafiken/entscheid.svg',
  },
  {
    id: 'fachsprache',
    label: 'Fachsprache',
    alt: diagrams.fachsprache.alt,
    src: '/playbook/grafiken/fachsprache.svg',
  },
] as const;

@Component({
  selector: 'app-playbook-gallery',
  imports: [DiagramStep],
  templateUrl: './playbook-gallery.html',
  styleUrl: './playbook-gallery.css',
})
export class PlaybookGallery {
  protected readonly items = items;
  protected readonly captions = book.captions;
  protected readonly index = signal(0);
  protected readonly showing = signal(false);
  protected readonly zoomed = signal(false);
  protected readonly item = computed(() => items[this.index()]);
  protected readonly diagram = computed(() => {
    const id = this.item().id;
    return id === 'titel' ? undefined : diagrams[id];
  });
  protected readonly step = signal(0);
  protected readonly activeStep = computed(() => this.diagram()?.steps[this.step() - 1]);
  private readonly modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private trigger: HTMLElement | null = null;
  private swipeStart: { x: number; y: number; id: number } | null = null;
  private backdropDown = false;

  open(event: MouseEvent, id: (typeof items)[number]['id'], step = 0): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    const anchor = event.currentTarget;
    if (!(anchor instanceof HTMLAnchorElement)) return;
    event.preventDefault();
    this.trigger = anchor;
    this.select(items.findIndex((item) => item.id === id));
    this.selectStep(step);
    this.showing.set(true);
    this.modal().nativeElement.showModal();
  }

  protected select(index: number): void {
    this.index.set(index);
    this.step.set(0);
    this.zoomed.set(false);
    this.swipeStart = null;
    this.viewport()?.nativeElement.scrollTo(0, 0);
  }

  protected selectStep(step: number): void {
    this.step.set(
      Number.isInteger(step) && step >= 0 && step <= (this.diagram()?.steps.length ?? 0) ? step : 0,
    );
  }

  protected move(offset: number): void {
    this.select((this.index() + offset + items.length) % items.length);
  }

  protected toggleZoom(): void {
    this.zoomed.update((active) => !active);
    const area = this.viewport()?.nativeElement;
    area?.scrollTo(0, 0);
    if (this.zoomed()) area?.focus({ preventScroll: true });
  }

  protected keydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLSelectElement)
      return;
    const pan = this.zoomed() && event.target === this.viewport()?.nativeElement;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (pan) return;
      event.preventDefault();
      this.move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  protected startSwipe(event: PointerEvent): void {
    if (!this.zoomed() && event.pointerType === 'touch' && event.isPrimary) {
      this.swipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
    } else {
      this.swipeStart = null;
    }
  }

  protected endSwipe(event: PointerEvent): void {
    const start = this.swipeStart;
    this.swipeStart = null;
    if (!start || this.zoomed() || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 55 && Math.abs(dx) > 1.5 * Math.abs(event.clientY - start.y)) {
      this.move(dx < 0 ? 1 : -1);
    }
  }

  protected pointerDown(event: PointerEvent): void {
    this.backdropDown = event.target === this.modal().nativeElement;
  }

  protected clickBackdrop(event: MouseEvent): void {
    if (this.backdropDown && event.target === this.modal().nativeElement) this.close();
  }

  protected close(): void {
    this.modal().nativeElement.close();
  }

  protected closed(): void {
    this.showing.set(false);
    this.backdropDown = false;
    this.trigger?.focus({ preventScroll: true });
    this.trigger = null;
  }
}
