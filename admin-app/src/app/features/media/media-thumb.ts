import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MediaItem, isVideo } from './media-model';

/** Vorschau für Bild, SVG, Icon oder Video. */
@Component({
  selector: 'nx-media-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (video()) {
      @if (large()) {
        <video
          [src]="item().url"
          controls
          preload="metadata"
          [attr.aria-label]="item().name"
        ></video>
      } @else {
        <video
          [src]="item().url + '#t=0.1'"
          preload="metadata"
          muted
          playsinline
          tabindex="-1"
          aria-hidden="true"
        ></video
        ><span class="play" aria-hidden="true">▶</span>
      }
    } @else {
      <img
        [src]="item().url"
        [alt]="item().name"
        loading="lazy"
        decoding="async"
        [class.contain]="contain()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      background: repeating-conic-gradient(#f1f4ee 0% 25%, #fff 0% 50%) 0 0/16px 16px;
      overflow: hidden;
    }
    img,
    video {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    img.contain {
      object-fit: contain;
      padding: 10px;
      box-sizing: border-box;
    }
    .play {
      position: absolute;
      inset: auto auto 8px 8px;
      background: rgba(20, 26, 18, 0.7);
      color: #fff;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 0.7rem;
    }
    :host(.large) {
      max-height: 420px;
    }
    :host(.large) img,
    :host(.large) video {
      height: auto;
      max-height: 420px;
      object-fit: contain;
    }
  `,
})
export class MediaThumb {
  readonly item = input.required<MediaItem>();
  readonly large = input(false);
  protected readonly video = computed(() => isVideo(this.item()));
  protected readonly contain = computed(
    () =>
      ['svg', 'ico'].includes(this.item().ext) || this.large() || this.item().url.includes('icon'),
  );
}
