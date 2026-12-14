import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { NavItem, moveItem, navErrors } from './design.logic';

@Component({
  selector: 'nx-nav-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="box" [attr.aria-labelledby]="id() + '-h'">
      <h2 [id]="id() + '-h'">{{ title() }}</h2>
      <p class="muted">{{ hint() }}</p>
      @if (items().length === 0) {
        <p class="muted">Noch keine Einträge. Füge mit «Eintrag hinzufügen» den ersten hinzu.</p>
      }
      @for (it of items(); track $index) {
        <div class="nav-row">
          <input
            [value]="it.label"
            placeholder="Name"
            [attr.aria-label]="'Name, Eintrag ' + ($index + 1)"
            (input)="edit($index, 'label', $any($event.target).value)"
          />
          <input
            [value]="it.url"
            placeholder="/blog/ oder https://…"
            [attr.aria-label]="'Adresse, Eintrag ' + ($index + 1)"
            [attr.aria-invalid]="errors()[$index] ? 'true' : null"
            (input)="edit($index, 'url', $any($event.target).value)"
          />
          <button
            class="btn small"
            type="button"
            [disabled]="$index === 0"
            (click)="move($index, -1)"
            [attr.aria-label]="'Eintrag ' + ($index + 1) + ' nach oben'"
          >
            ↑
          </button>
          <button
            class="btn small"
            type="button"
            [disabled]="$index === items().length - 1"
            (click)="move($index, 1)"
            [attr.aria-label]="'Eintrag ' + ($index + 1) + ' nach unten'"
          >
            ↓
          </button>
          <button
            class="btn small danger"
            type="button"
            (click)="remove($index)"
            [attr.aria-label]="'Eintrag ' + ($index + 1) + ' entfernen'"
          >
            ✕
          </button>
        </div>
        @if (errors()[$index]; as err) {
          <p class="error note" role="alert" style="margin:-4px 0 8px">{{ err }}</p>
        }
      }
      <button class="btn small" type="button" (click)="add()">+ Eintrag hinzufügen</button>
    </section>
  `,
  styles: `
    .nav-row {
      grid-template-columns: 1fr 1.4fr auto auto auto;
    }
  `,
})
export class NavEditor {
  readonly id = input.required<string>();
  readonly title = input.required<string>();
  readonly hint = input('');
  readonly items = model<NavItem[]>([]);
  protected readonly errors = computed(() => navErrors(this.items()));

  protected edit(i: number, k: keyof NavItem, v: string) {
    this.items.update((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  }
  protected move(i: number, d: number) {
    this.items.update((l) => moveItem(l, i, i + d));
  }
  protected remove(i: number) {
    this.items.update((l) => l.filter((_, j) => j !== i));
  }
  protected add() {
    this.items.update((l) => [...l, { label: '', url: '' }]);
  }
}
