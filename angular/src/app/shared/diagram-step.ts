import { Directive, ElementRef, OnChanges, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { diagrams } from './diagram-player';

@Directive({
  selector: 'object[diagramStep]',
  host: {
    '[data]': 'asset()',
    '(load)': 'markStep()',
    role: 'img',
    tabindex: '-1',
    type: 'image/svg+xml',
  },
})
export class DiagramStep implements OnChanges {
  readonly diagramStep = input.required<keyof typeof diagrams>();
  readonly step = input.required<number>();
  private readonly object = inject<ElementRef<HTMLObjectElement>>(ElementRef);
  private readonly sanitizer = inject(DomSanitizer);
  // Only the bundled diagrams named in the playbook can be selected.
  protected readonly asset = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(`/playbook/grafiken/${this.diagramStep()}.svg`),
  );

  ngOnChanges(): void {
    this.markStep();
  }

  protected markStep(): void {
    const svg = this.object.nativeElement.contentDocument;
    const selected = svg?.getElementById(`schritt-${this.step()}`);
    if (!selected || selected.classList.contains('aktiv')) return;
    svg?.querySelector('.aktiv')?.classList.remove('aktiv');
    selected.classList.add('aktiv');
  }
}
