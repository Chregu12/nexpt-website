import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EnvironmentInjector,
  Injectable,
  afterNextRender,
  computed,
  createComponent,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Toasts } from '../../core/toast.service';
import { MediaIndex } from './media-index.service';
import { MediaThumb } from './media-thumb';
import { MediaSeoService } from './media-seo.service';
import { metaOf } from './media-seo-model';
import {
  MediaItem,
  MediaSource,
  SOURCE_LABEL,
  applyFilter,
  formatBytes,
  isPickable,
} from './media-model';

export interface PickedMedia {
  url: string;
  alt: string;
}

/** Modaler Dialog zur Bildauswahl. Wird über MediaPickerService.open() geöffnet. */
@Component({
  selector: 'nx-media-picker',
  imports: [MediaThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="picker"
      aria-labelledby="picker-title"
      (cancel)="close(null)"
      (click)="onBackdrop($event)"
    >
      <div class="inner">
        <div class="head">
          <h2 id="picker-title">Bild auswählen</h2>
          <button class="btn small" type="button" (click)="close(null)">Abbrechen</button>
        </div>
        <div class="toolbar">
          <input
            type="search"
            placeholder="Bilder suchen"
            aria-label="Bilder suchen"
            [value]="q()"
            (input)="q.set($any($event.target).value)"
          />
          <select
            aria-label="Quelle"
            [value]="source()"
            (change)="source.set($any($event.target).value)"
          >
            <option value="all">Alle Quellen</option>
            @for (s of sources; track s[0]) {
              <option [value]="s[0]">{{ s[1] }}</option>
            }
          </select>
          <button class="btn small" type="button" [disabled]="!!uploading()" (click)="file.click()">
            Hochladen
          </button>
          <input #file type="file" accept="image/*" multiple hidden (change)="onPick($event)" />
        </div>
        @if (uploading(); as u) {
          <p role="status" class="note">
            Lade hoch: {{ u.name || 'fertig' }} ({{ u.done }} von {{ u.total }})
          </p>
          <progress
            max="100"
            [value]="u.total ? (u.done / u.total) * 100 : 0"
            aria-label="Fortschritt des Hochladens"
          ></progress>
        }
        <div class="list">
          @if (index.loading() && !items().length) {
            <p class="muted">Bilder werden geladen …</p>
          } @else if (!shown().length) {
            <p class="muted">Keine Bilder gefunden. Lade ein Bild hoch oder ändere die Suche.</p>
          } @else {
            <ul class="grid plain">
              @for (i of shown(); track i.source + i.url) {
                <li>
                  <button
                    type="button"
                    class="t"
                    [class.on]="chosen() === i"
                    [attr.aria-pressed]="chosen() === i"
                    [attr.aria-label]="i.name"
                    (click)="choose(i)"
                    (dblclick)="choose(i); confirm()"
                  >
                    <nx-media-thumb [item]="i" />
                    <span class="n">{{ i.name }}</span>
                  </button>
                </li>
              }
            </ul>
          }
        </div>
        <div class="foot">
          @if (chosen(); as c) {
            <label class="alt"
              ><span>Alt-Text für «{{ c.name }}» ({{ fmt(c.bytes) }})</span>
              <input
                type="text"
                [value]="alt()"
                (input)="alt.set($any($event.target).value)"
                placeholder="Kurze Beschreibung des Bildes"
              />
            </label>
          } @else {
            <span class="note">Wähle ein Bild aus.</span>
          }
          <button class="btn primary" type="button" [disabled]="!chosen()" (click)="confirm()">
            Bild einfügen
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    dialog.picker {
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 0;
      width: min(900px, 94vw);
      max-width: 94vw;
      height: min(680px, 90vh);
      overflow: hidden;
    }
    dialog::backdrop {
      background: rgba(20, 26, 18, 0.45);
    }
    .inner {
      display: grid;
      grid-template-rows: auto auto auto 1fr auto;
      height: 100%;
      padding: 18px 20px;
      gap: 10px;
      box-sizing: border-box;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .head h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .toolbar {
      margin: 0;
    }
    .list {
      overflow: auto;
      min-height: 0;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 10px;
    }
    .t {
      all: unset;
      box-sizing: border-box;
      display: block;
      width: 100%;
      cursor: pointer;
      border: 1px solid var(--line);
      border-radius: 8px;
      overflow: hidden;
      background: #fff;
    }
    .t:hover {
      border-color: var(--green);
    }
    .t:focus-visible {
      outline: 2px solid var(--green);
      outline-offset: 2px;
    }
    .t.on {
      border-color: var(--green-d);
      box-shadow: 0 0 0 2px var(--green-d);
    }
    .t nx-media-thumb {
      aspect-ratio: 1;
    }
    .n {
      display: block;
      font-size: 0.72rem;
      padding: 4px 6px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .foot {
      display: flex;
      gap: 12px;
      align-items: end;
      justify-content: space-between;
      flex-wrap: wrap;
    }
    .alt {
      display: grid;
      gap: 4px;
      flex: 1;
      min-width: 220px;
      font-size: 0.85rem;
      font-weight: 600;
    }
    progress {
      width: 100%;
    }
  `,
})
export class MediaPickerDialog {
  protected readonly index = inject(MediaIndex);
  private readonly toasts = inject(Toasts);
  private readonly seo = inject(MediaSeoService);
  readonly done = output<PickedMedia | null>();
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly q = signal('');
  protected readonly source = signal<MediaSource | 'all'>('all');
  protected readonly chosen = signal<MediaItem | null>(null);
  protected readonly alt = signal('');
  protected readonly uploading = signal<{ done: number; total: number; name: string } | null>(null);
  protected readonly sources = Object.entries(SOURCE_LABEL) as [MediaSource, string][];
  protected readonly fmt = formatBytes;
  protected readonly items = computed(() => this.index.items().filter(isPickable));
  protected readonly shown = computed(() =>
    applyFilter(this.items(), {
      source: this.source(),
      usage: 'all',
      q: this.q(),
      sort: 'date',
      desc: true,
    }),
  );
  private finished = false;

  constructor() {
    void this.index.load();
    if (!this.seo.loaded()) void this.seo.getAll();
    afterNextRender(() => this.dlg().nativeElement.showModal());
  }

  protected choose(i: MediaItem) {
    this.chosen.set(i);
    this.alt.set(metaOf(this.seo.metas(), i.url).alt);
  }
  protected confirm() {
    const c = this.chosen();
    if (c) this.close({ url: c.url, alt: this.alt().trim() });
  }
  protected onBackdrop(ev: MouseEvent) {
    if (ev.target === this.dlg().nativeElement) this.close(null);
  }
  protected close(v: PickedMedia | null) {
    if (this.finished) return;
    this.finished = true;
    this.dlg().nativeElement.close();
    this.done.emit(v);
  }

  protected onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter((f) => f.type.startsWith('image/'));
    input.value = '';
    if (files.length) void this.upload(files);
  }
  private async upload(files: File[]) {
    this.uploading.set({ done: 0, total: files.length, name: files[0].name });
    try {
      const added = await this.index.upload(files, (done, total, name) =>
        this.uploading.set({ done, total, name }),
      );
      if (added.length) {
        this.q.set('');
        this.source.set('all');
        this.chosen.set(added[0]);
        this.toasts.ok('Bild hochgeladen.');
      }
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.uploading.set(null);
    }
  }
}

/** Öffnet den Bilddialog. Ergebnis: gewähltes Bild mit Alt-Text oder null bei Abbruch. */
@Injectable({ providedIn: 'root' })
export class MediaPickerService {
  private readonly appRef = inject(ApplicationRef);
  private readonly env = inject(EnvironmentInjector);

  open(): Promise<PickedMedia | null> {
    return new Promise((resolve) => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const ref = createComponent(MediaPickerDialog, {
        environmentInjector: this.env,
        hostElement: host,
      });
      this.appRef.attachView(ref.hostView);
      ref.instance.done.subscribe((v) => {
        resolve(v);
        queueMicrotask(() => {
          this.appRef.detachView(ref.hostView);
          ref.destroy();
          host.remove();
        });
      });
    });
  }
}
