import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import type { TagRef } from './content-logic';

/** Themen als Chips mit Vorschlägen. Neue Namen werden beim Speichern als neue Themen angelegt. */
@Component({
  selector: 'nx-tag-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chips" (click)="field.focus()">
      @for (t of value(); track $index) {
        <span class="chip"
          >{{ t.name
          }}<button
            type="button"
            class="x"
            [attr.aria-label]="t.name + ' entfernen'"
            (click)="remove($index); $event.stopPropagation()"
          >
            ×
          </button></span
        >
      }
      <input
        #field
        [id]="inputId()"
        [value]="text()"
        (input)="text.set(field.value)"
        (keydown)="onKey($event)"
        (blur)="commit()"
        [attr.aria-label]="label()"
        placeholder="Thema hinzufügen"
        autocomplete="off"
      />
    </div>
    @if (shown().length) {
      <div class="sugg" role="group" aria-label="Vorschläge">
        @for (s of shown(); track s.id ?? s.name) {
          <button type="button" class="btn small" (click)="add(s.name)">+ {{ s.name }}</button>
        }
      </div>
    }
  `,
  styles: `
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border: 1px solid #c9d1c6;
      border-radius: 8px;
      padding: 5px 6px;
      background: #fff;
      cursor: text;
    }
    .chips:focus-within {
      outline: 2px solid var(--green);
      outline-offset: 1px;
    }
    .chips input {
      border: 0;
      outline: 0;
      flex: 1;
      min-width: 110px;
      padding: 3px 4px;
      background: none;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #e1f3d0;
      color: var(--green-d);
      border-radius: 999px;
      padding: 2px 4px 2px 10px;
      font-size: 0.85rem;
      font-weight: 600;
    }
    .x {
      border: 0;
      background: none;
      cursor: pointer;
      font-size: 1rem;
      line-height: 1;
      color: inherit;
      padding: 0 4px;
      border-radius: 50%;
    }
    .x:hover {
      background: #c9e6ad;
    }
    .sugg {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
  `,
})
export class TagChips {
  readonly value = model<TagRef[]>([]);
  readonly suggestions = input<TagRef[]>([]);
  readonly label = input('Themen');
  readonly inputId = input('');
  protected readonly text = signal('');

  protected readonly shown = computed(() => {
    const have = new Set(this.value().map((t) => t.name.toLowerCase()));
    const q = this.text().trim().toLowerCase();
    return this.suggestions()
      .filter((s) => !have.has(s.name.toLowerCase()) && (!q || s.name.toLowerCase().includes(q)))
      .slice(0, 8);
  });

  protected onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this.commit();
    } else if (e.key === 'Backspace' && !this.text() && this.value().length)
      this.remove(this.value().length - 1);
  }
  protected commit() {
    const t = this.text().replace(/,/g, '').trim();
    if (t) this.add(t);
    this.text.set('');
  }
  protected add(name: string) {
    const known = this.suggestions().find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (this.value().some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      this.text.set('');
      return;
    }
    this.value.update((l) => [
      ...l,
      known ? { id: known.id, name: known.name, slug: known.slug } : { name },
    ]);
    this.text.set('');
  }
  protected remove(i: number) {
    this.value.update((l) => l.filter((_, k) => k !== i));
  }
}
