import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { GhostApi } from '../../core/api.service';
import { Content } from '../../core/models';
import {
  MediaItem,
  MediaUsage,
  GhostDoc,
  altsFromDocs,
  extOf,
  mergeItems,
  nameOf,
  normalizeUrl,
  usagesFromDocs,
  usagesFromSettings,
} from './media-model';

interface IndexFile {
  generated?: string;
  items?: MediaItem[];
}

/** Lädt data/media-index.json (vom Server-Skript) und ergänzt Verwendungen aus Ghost live. */
@Injectable({ providedIn: 'root' })
export class MediaIndex {
  private readonly http = inject(HttpClient);
  private readonly api = inject(GhostApi);

  private readonly indexItems = signal<MediaItem[]>([]);
  private readonly ghostUses = signal<Map<string, MediaUsage[]>>(new Map());
  /** Alt-Texte, die in Beiträgen und Seiten schon gesetzt sind (Vorschlag für die Pflege). */
  readonly existingAlts = signal<Map<string, string>>(new Map());
  private readonly uploaded = signal<MediaItem[]>([]);

  readonly generated = signal<string | null>(null);
  readonly loading = signal(false);
  /** Hinweise zu Quellen, die nicht geladen werden konnten (kein Abbruch). */
  readonly warnings = signal<string[]>([]);
  private loaded = false;

  readonly items = computed(() => mergeItems(this.indexItems(), this.ghostUses(), this.uploaded()));
  readonly unusedCount = computed(() => this.items().filter((i) => !i.usedIn.length).length);

  /** Lädt einmal, `force` lädt neu. */
  async load(force = false): Promise<void> {
    if (this.loading() || (this.loaded && !force)) return;
    this.loading.set(true);
    const warn: string[] = [];
    await Promise.all([this.loadIndex(warn), this.loadGhost(warn)]);
    this.warnings.set(warn);
    this.loaded = true;
    this.loading.set(false);
  }

  /** Dateien nacheinander hochladen. Fehler einzelner Dateien werfen am Ende die erste Meldung. */
  async upload(
    files: File[],
    onProgress: (done: number, total: number, name: string) => void,
  ): Promise<MediaItem[]> {
    const added: MediaItem[] = [];
    let firstError: unknown;
    for (let i = 0; i < files.length; i++) {
      onProgress(i, files.length, files[i].name);
      try {
        const r = await this.api.upload(files[i]);
        const url = r.images?.[0]?.url;
        if (url) added.push(await this.addUploaded(url, files[i]));
      } catch (e) {
        firstError ??= e;
      }
    }
    onProgress(files.length, files.length, '');
    if (firstError && !added.length) throw firstError;
    return added;
  }

  /** Frisch hochgeladenes Bild sofort sichtbar machen. */
  async addUploaded(url: string, file: File): Promise<MediaItem> {
    const norm = normalizeUrl(url);
    const { width, height } = await this.measure(file);
    const item: MediaItem = {
      url: norm,
      source: 'ghost',
      name: nameOf(norm),
      ext: extOf(norm) || extOf(file.name),
      bytes: file.size,
      width,
      height,
      mtime: new Date().toISOString(),
      usedIn: [],
    };
    this.uploaded.update((l) => [item, ...l.filter((x) => x.url !== norm)]);
    return item;
  }

  private async loadIndex(warn: string[]) {
    try {
      const text = await firstValueFrom(
        this.http.get('./data/media-index.json', { responseType: 'text' }),
      );
      const json = JSON.parse(text) as IndexFile;
      this.indexItems.set(Array.isArray(json.items) ? json.items : []);
      this.generated.set(json.generated ?? null);
    } catch {
      warn.push(
        'Der Bildindex (data/media-index.json) ist nicht verfügbar. Website-Bilder und Dateien auf dem Server fehlen darum.',
      );
    }
  }

  private async loadGhost(warn: string[]) {
    const docs: GhostDoc[] = [];
    try {
      for (const kind of ['posts', 'pages'] as const) {
        const r = await this.api.get<Record<string, Content[]>>(
          `/${kind}/?limit=all&formats=html&fields=id,title,html,feature_image,feature_image_alt,og_image,twitter_image`,
        );
        for (const p of r[kind] ?? []) docs.push({ ...p, kind });
      }
      const uses = usagesFromDocs(docs);
      const s = await this.api.get<{ settings: { key: string; value: unknown }[] }>('/settings/');
      for (const [url, list] of usagesFromSettings(s.settings ?? []))
        uses.set(url, [...(uses.get(url) ?? []), ...list]);
      this.ghostUses.set(uses);
      this.existingAlts.set(altsFromDocs(docs));
    } catch {
      warn.push(
        'Beiträge, Seiten und Einstellungen konnten nicht gelesen werden. Die Verwendung im Blog fehlt darum.',
      );
    }
  }

  private measure(file: File): Promise<{ width: number | null; height: number | null }> {
    return new Promise((resolve) => {
      if (!file.type.startsWith('image/') || typeof Image === 'undefined')
        return resolve({ width: null, height: null });
      const obj = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth || null, height: img.naturalHeight || null });
        URL.revokeObjectURL(obj);
      };
      img.onerror = () => {
        resolve({ width: null, height: null });
        URL.revokeObjectURL(obj);
      };
      img.src = obj;
    });
  }
}
