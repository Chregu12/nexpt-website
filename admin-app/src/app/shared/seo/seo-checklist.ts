import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { collapseKeyphrase, groupItems, LIGHT_LABEL } from './seo.logic';
import type { AnalysisItem, ItemStatus, Light } from './seo.types';

/** Ampelpunkt mit Textalternative. */
@Component({
  selector: 'nx-seo-dot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    class="dot"
    [class]="'dot ' + light()"
    role="img"
    [attr.aria-label]="label()"
  ></span>`,
  styles: `
    .dot {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      vertical-align: -1px;
      background: #c3c8c1;
    }
    .good {
      background: #3f9b3a;
    }
    .ok {
      background: #e2900f;
    }
    .bad {
      background: #c9302c;
    }
    .none {
      background: #c3c8c1;
    }
  `,
})
export class SeoDot {
  readonly light = input<Light>('none');
  protected readonly label = computed(() => LIGHT_LABEL[this.light()]);
}

interface Group {
  id: ItemStatus;
  title: string;
  items: AnalysisItem[];
}

/** Prüfliste in drei einklappbaren Gruppen. */
@Component({
  selector: 'nx-seo-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SeoDot],
  template: `
    @if (!items().length) {
      <p class="muted">Noch keine Analyse. Klicke auf «Analysieren».</p>
    }
    @for (g of groups(); track g.id) {
      @if (g.items.length) {
        <section class="grp">
          <h3>
            <button
              type="button"
              class="head"
              [attr.aria-expanded]="isOpen(g.id)"
              [attr.aria-controls]="'grp-' + g.id"
              (click)="toggle(g.id)"
            >
              <span class="chev" aria-hidden="true">{{ isOpen(g.id) ? '▾' : '▸' }}</span>
              {{ g.title }} ({{ g.items.length }})
            </button>
          </h3>
          @if (isOpen(g.id)) {
            <ul [id]="'grp-' + g.id">
              @for (i of g.items; track i.id) {
                <li>
                  <nx-seo-dot [light]="i.status" />
                  <span>
                    <strong>{{ i.title }}</strong> {{ i.text }}
                    @if (i.children?.length) {
                      <button
                        type="button"
                        class="more"
                        [attr.aria-expanded]="kidsOpen()"
                        (click)="kidsOpen.set(!kidsOpen())"
                      >
                        {{ kidsOpen() ? 'Ausblenden' : 'Anzeigen' }}
                      </button>
                      @if (kidsOpen()) {
                        <ul class="kids">
                          @for (k of i.children; track k.id) {
                            <li>{{ k.title }}</li>
                          }
                        </ul>
                      }
                    }
                  </span>
                </li>
              }
            </ul>
          }
        </section>
      }
    }
  `,
  styles: `
    .grp {
      margin-bottom: 6px;
    }
    h3 {
      margin: 0;
      font-size: 0.92rem;
    }
    .head {
      all: unset;
      cursor: pointer;
      font-weight: 700;
      padding: 4px 0;
      display: block;
      width: 100%;
    }
    .head:focus-visible {
      outline: 2px solid var(--green);
      outline-offset: 2px;
    }
    .chev {
      display: inline-block;
      width: 1em;
    }
    ul {
      list-style: none;
      margin: 4px 0 8px;
      padding: 0;
    }
    li {
      display: flex;
      gap: 8px;
      align-items: baseline;
      padding: 4px 0;
      font-size: 0.9rem;
    }
    .more {
      all: unset;
      cursor: pointer;
      color: var(--green-d);
      text-decoration: underline;
      margin-left: 6px;
    }
    .more:focus-visible {
      outline: 2px solid var(--green);
    }
    .kids {
      margin: 4px 0 0 14px;
      list-style: disc;
    }
    .kids li {
      display: list-item;
      padding: 1px 0;
    }
    li nx-seo-dot {
      flex: none;
    }
  `,
})
export class SeoChecklist {
  readonly items = input<AnalysisItem[]>([]);
  protected readonly kidsOpen = signal(false);
  private readonly openState = signal<Record<ItemStatus, boolean>>({
    bad: true,
    ok: true,
    good: false,
  });
  protected readonly groups = computed<Group[]>(() => {
    const g = groupItems(collapseKeyphrase(this.items()));
    return [
      { id: 'bad', title: 'Probleme', items: g.bad },
      { id: 'ok', title: 'Verbesserungen', items: g.ok },
      { id: 'good', title: 'Gute Ergebnisse', items: g.good },
    ];
  });
  protected isOpen(id: ItemStatus) {
    return this.openState()[id];
  }
  protected toggle(id: ItemStatus) {
    this.openState.update((s) => ({ ...s, [id]: !s[id] }));
  }
}
