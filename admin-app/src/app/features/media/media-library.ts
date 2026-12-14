import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Toasts } from '../../core/toast.service';
import { MediaIndex } from './media-index.service';
import { MediaThumb } from './media-thumb';
import { MediaSeoForm } from './media-seo-form';
import { MediaSeoService } from './media-seo.service';
import {
  SeoFilter,
  countNoAlt,
  filterBySeo,
  metaKey,
  needsAlt,
  noAltText,
  itemSeoStatus,
} from './media-seo-model';
import {
  KIND_LABEL,
  MediaFilter,
  MediaItem,
  MediaSource,
  MediaUsage,
  SOURCE_LABEL,
  SortKey,
  UsageFilter,
  applyFilter,
  counterText,
  formatBytes,
} from './media-model';

@Component({
  selector: 'nx-media-library',
  imports: [RouterLink, MediaThumb, MediaSeoForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './media-library.html',
  styleUrl: './media-library.css',
})
export class MediaLibrary {
  protected readonly index = inject(MediaIndex);
  protected readonly seo = inject(MediaSeoService);
  private readonly toasts = inject(Toasts);
  protected readonly unusedView = inject(ActivatedRoute).snapshot.data['unused'] === true;

  protected readonly source = signal<MediaSource | 'all'>('all');
  protected readonly usage = signal<UsageFilter>(this.unusedView ? 'unused' : 'all');
  protected readonly seoFilter = signal<SeoFilter>('all');
  protected readonly q = signal('');
  protected readonly sort = signal<SortKey>('date');
  protected readonly desc = signal(true);
  protected readonly selectedKey = signal<string | null>(null);

  protected readonly uploading = signal<{ done: number; total: number; name: string } | null>(null);
  protected readonly dragging = signal(false);

  protected readonly sources = Object.entries(SOURCE_LABEL) as [MediaSource, string][];
  protected readonly kindLabel = KIND_LABEL;
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly fmt = formatBytes;

  private readonly filter = computed<MediaFilter>(() => ({
    source: this.source(),
    usage: this.usage(),
    q: this.q(),
    sort: this.sort(),
    desc: this.desc(),
  }));
  protected readonly shown = computed(() =>
    filterBySeo(applyFilter(this.index.items(), this.filter()), this.seo.metas(), this.seoFilter()),
  );
  protected readonly noAltCount = computed(() => countNoAlt(this.index.items(), this.seo.metas()));
  protected readonly noAltLabel = computed(() => noAltText(this.noAltCount()));
  protected readonly counter = computed(() => {
    const all = this.index.items();
    return counterText(all.length, all.filter((i) => !i.usedIn.length).length);
  });
  protected readonly selected = computed<MediaItem | null>(() => {
    const k = this.selectedKey();
    return k ? (this.index.items().find((i) => i.source + '|' + i.url === k) ?? null) : null;
  });
  protected readonly selectedNoAlt = computed(() => !!this.selected()?.usedIn.some((u) => u.noAlt));
  protected readonly progress = computed(() => {
    const u = this.uploading();
    return u && u.total ? Math.round((u.done / u.total) * 100) : 0;
  });

  constructor() {
    void this.index.load();
    if (!this.seo.loaded()) void this.seo.getAll();
  }

  protected needsAltOf(i: MediaItem) {
    return needsAlt(i);
  }

  protected badge(i: MediaItem): { cls: string; text: string; title: string } | null {
    if (!needsAlt(i) || !this.seo.loaded() || this.seo.unavailable()) return null;
    switch (itemSeoStatus(i, this.seo.metas().get(metaKey(i.url)))) {
      case 'ok':
        return { cls: 'ok', text: 'Alt', title: 'Alt-Text vorhanden und angewendet' };
      case 'unapplied':
        return {
          cls: 'pending',
          text: 'Alt',
          title: 'Alt-Text gespeichert, noch nicht angewendet',
        };
      case 'noalt':
        return { cls: 'miss', text: 'Alt fehlt', title: 'Kein Alt-Text' };
      case 'notneeded':
        return {
          cls: 'none',
          text: 'Alt nicht nötig',
          title: 'Wird nur als Icon, Meta-Bild oder in CSS genutzt',
        };
      default:
        return { cls: 'none', text: 'Ungenutzt', title: 'Wird nirgends verwendet' };
    }
  }

  protected key(i: MediaItem) {
    return i.source + '|' + i.url;
  }
  protected select(i: MediaItem) {
    this.selectedKey.set(this.key(i));
  }
  protected setSort(v: string) {
    this.sort.set(v as SortKey);
    this.desc.set(v !== 'name');
  }
  protected isAdminLink(u: MediaUsage) {
    return /^\/(posts|pages|settings)(\/|$)/.test(u.url);
  }
  protected siteUrl(u: MediaUsage) {
    return location.origin + u.url;
  }
  protected fullUrl(i: MediaItem) {
    return location.origin + i.url;
  }
  protected date(i: MediaItem) {
    return i.mtime ? new Date(i.mtime).toLocaleDateString('de-CH') : 'unbekannt';
  }
  protected generatedAt() {
    const g = this.index.generated();
    return g ? new Date(g).toLocaleString('de-CH') : null;
  }

  protected async copy(i: MediaItem) {
    try {
      await navigator.clipboard.writeText(this.fullUrl(i));
      this.toasts.ok('Adresse kopiert.');
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    void this.upload(Array.from(input.files ?? []));
    input.value = '';
  }
  protected onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(false);
    void this.upload(Array.from(ev.dataTransfer?.files ?? []));
  }
  protected onDrag(ev: DragEvent, on: boolean) {
    ev.preventDefault();
    this.dragging.set(on);
  }

  private async upload(files: File[]) {
    files = files.filter((f) => f.type.startsWith('image/'));
    if (!files.length || this.uploading()) return;
    this.uploading.set({ done: 0, total: files.length, name: files[0].name });
    try {
      const added = await this.index.upload(files, (done, total, name) =>
        this.uploading.set({ done, total, name }),
      );
      if (added.length) {
        this.toasts.ok(
          added.length === 1 ? 'Bild hochgeladen.' : `${added.length} Bilder hochgeladen.`,
        );
        this.source.set('all');
        this.usage.set('all');
        this.q.set('');
        this.setSort('date');
        this.select(added[0]);
      }
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.uploading.set(null);
    }
  }
}
