import { Injectable, inject } from '@angular/core';
import { MediaPickerService } from '../media/index';

export interface PickedImage {
  url: string;
  alt: string;
}

/** Dünne Abstraktion über die Mediathek, damit Editor und Themen nur diese Klasse kennen. */
@Injectable({ providedIn: 'root' })
export class ImagePicker {
  private readonly media = inject(MediaPickerService);

  async pick(): Promise<PickedImage | null> {
    const r = await this.media.open();
    return r ? { url: r.url, alt: r.alt ?? '' } : null;
  }
}
