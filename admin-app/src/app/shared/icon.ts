import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const PATHS: Record<string, string> = {
  dashboard: 'M3 12 12 4l9 8M5 10v10h5v-6h4v6h5V10',
  posts: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
  pages: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  media:
    'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 18l5-5 4 4 3-3 4 4M8.5 9.5h.01',
  tags: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
  design:
    'M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2-.6-1.2.1-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3zM7.5 12h.01M10 8h.01M14.5 8h.01',
  users:
    'M9 5a3.2 3.2 0 1 0 .01 0M3 20v-1.5a5.5 5.5 0 0 1 11 0V20M16 5a3.2 3.2 0 0 1 0 6M18 14a5 5 0 0 1 3 4.5V20',
  tools: 'M14.5 6.5a4 4 0 0 0 4.5 5L9 21l-4-4L15 7a4 4 0 0 0-.5-.5zM5 17l2 2',
  settings:
    'M12 9a3 3 0 1 0 .01 0M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1',
  globe: 'M12 3a9 9 0 1 0 .01 0M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18',
  redirect: 'M4 7h11a4 4 0 0 1 0 8H8M8 11l-4-4 4-4M14 19l4-4',
  plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
  shield: 'M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6zM9 12l2 2 4-4',
};

@Component({
  selector: 'nx-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path [attr.d]="d()" />
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      width: 20px;
      height: 20px;
    }
    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.7;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icon {
  readonly name = input.required<string>();
  protected readonly d = computed(() => PATHS[this.name()] ?? PATHS['tools']);
}
