import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Platzhalter, bis ein Modul seine Ansicht bekommt. */
@Component({
  selector: 'nx-stub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="page-head">
      <h1>{{ title }}</h1>
    </div>
    <p class="muted">Dieses Modul ist noch in Arbeit.</p>`,
})
export class Stub {
  protected readonly title = inject(ActivatedRoute).snapshot.data['title'] ?? '';
}
