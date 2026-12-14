import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Toasts } from '../../core/toast.service';

/** Bildfeld mit Vorschau, Upload und Entfernen. */
@Component({
  selector: 'nx-image-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="field">
      <span>{{ label() }}</span>
      <div class="row" style="align-items:center;flex-wrap:wrap">
        @if (value()) {
          <img
            [src]="value()"
            alt="Vorschau: {{ label() }}"
            style="max-height:56px;max-width:140px;object-fit:contain;background:#eef1ec;border-radius:6px"
          />
        }
        <input
          type="file"
          [attr.aria-label]="label() + ' hochladen'"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon"
          (change)="pick($any($event.target))"
          style="flex:1;min-width:180px"
        />
        @if (value()) {
          <button class="btn small" type="button" (click)="value.set('')">Entfernen</button>
        }
      </div>
      @if (busy()) {
        <small role="status">Lade hoch …</small>
      }
      @if (hint()) {
        <small>{{ hint() }}</small>
      }
    </div>
  `,
})
export class ImageField {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly purpose = input<'image' | 'profile_image' | 'icon'>('image');
  readonly value = model<string>('');
  protected readonly busy = signal(false);

  protected async pick(el: HTMLInputElement) {
    const file = el.files?.[0];
    if (!file) return;
    this.busy.set(true);
    try {
      this.value.set((await this.api.upload(file, this.purpose())).images[0].url);
      this.toasts.ok('Bild hochgeladen. Mit «Speichern» übernehmen.');
    } catch (e) {
      this.toasts.error(e);
    }
    el.value = '';
    this.busy.set(false);
  }
}
