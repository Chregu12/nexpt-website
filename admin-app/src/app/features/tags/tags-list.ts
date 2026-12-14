import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { GhostApi } from '../../core/api.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import type { Tag } from '../../core/models';
import { ImagePicker } from '../posts/image-picker';
import { emptyTagForm, tagPayload, tagToForm, validateTag, type TagForm } from './tag-logic';

@Component({
  selector: 'nx-tags-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="page-head">
      <h1>Themen</h1>
      <div class="row">
        <a class="btn" routerLink="/posts">← Beiträge</a>
        <button type="button" class="btn primary" (click)="startNew()">Neues Thema</button>
      </div>
    </div>

    @if (form(); as f) {
      <form class="box" (submit)="$event.preventDefault(); save()" aria-labelledby="tag-form-h">
        <h2 id="tag-form-h">{{ editing() ? 'Thema bearbeiten' : 'Neues Thema' }}</h2>
        <div class="grid">
          <label class="field"
            ><span>Name</span><input [value]="f.name" (input)="set('name', v($event))" required
          /></label>
          <label class="field"
            ><span>Adresse (Slug)</span
            ><input
              [value]="f.slug"
              (input)="set('slug', v($event))"
              placeholder="wird aus dem Namen erzeugt"
            /><small>Im Blog unter /blog/thema/{{ f.slug || '…' }}/</small></label
          >
          <label class="field wide"
            ><span>Beschreibung</span
            ><textarea
              rows="2"
              maxlength="500"
              [value]="f.description"
              (input)="set('description', v($event))"
            ></textarea>
          </label>
          <div class="field">
            <span>Titelbild</span>
            @if (f.featureImage) {
              <img class="thumb" [src]="f.featureImage" alt="Titelbild des Themas" />
            }
            <div class="row">
              <button type="button" class="btn small" (click)="pickImage()">
                {{ f.featureImage ? 'Ändern' : 'Bild wählen' }}
              </button>
              @if (f.featureImage) {
                <button type="button" class="btn small danger" (click)="set('featureImage', '')">
                  Entfernen
                </button>
              }
            </div>
          </div>
          <div class="field">
            <span>Akzentfarbe</span>
            <div class="row">
              <input
                type="color"
                [value]="f.accentColor || '#507a35'"
                (input)="set('accentColor', v($event))"
                aria-label="Farbe wählen"
              />
              <input
                [value]="f.accentColor"
                (input)="set('accentColor', v($event))"
                placeholder="#507a35"
                aria-label="Farbwert"
              />
              @if (f.accentColor) {
                <button type="button" class="btn small" (click)="set('accentColor', '')">
                  Leeren
                </button>
              }
            </div>
          </div>
          <label class="field"
            ><span>Meta-Titel</span
            ><input [value]="f.metaTitle" (input)="set('metaTitle', v($event))" /><small
              >{{ f.metaTitle.length }} von 60 empfohlenen Zeichen</small
            ></label
          >
          <label class="field"
            ><span>Meta-Beschreibung</span
            ><textarea
              rows="2"
              [value]="f.metaDescription"
              (input)="set('metaDescription', v($event))"
            ></textarea
            ><small>{{ f.metaDescription.length }} von 160 empfohlenen Zeichen</small></label
          >
        </div>
        <div class="row">
          <button type="submit" class="btn primary" [disabled]="busy()">
            {{ editing() ? 'Speichern' : 'Anlegen' }}
          </button>
          <button type="button" class="btn" (click)="form.set(null)">Abbrechen</button>
        </div>
      </form>
    }

    <div class="toolbar">
      <span class="muted"
        >{{ shown().length }} {{ shown().length === 1 ? 'Thema' : 'Themen' }}</span
      >
      <span class="grow"></span>
      <input
        type="search"
        [value]="query()"
        (input)="query.set(v($event))"
        placeholder="Themen durchsuchen"
        aria-label="Themen durchsuchen"
      />
    </div>

    <table class="table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Adresse</th>
          <th>Beschreibung</th>
          <th>Beiträge</th>
        </tr>
      </thead>
      <tbody>
        @for (t of shown(); track t.id) {
          <tr>
            <td>
              <button type="button" class="link strong" (click)="startEdit(t)">
                @if (t.accent_color) {
                  <span class="dot" [style.background]="t.accent_color" aria-hidden="true"></span>
                }
                {{ t.name }}
              </button>
              <div class="row-actions">
                <button type="button" class="link" (click)="startEdit(t)">Bearbeiten</button>
                <a [href]="'/blog/thema/' + t.slug + '/'" target="_blank" rel="noopener">Ansehen</a>
                <button type="button" class="link danger" (click)="remove(t)">Löschen</button>
              </div>
            </td>
            <td>
              <code>{{ t.slug }}</code>
            </td>
            <td>{{ t.description || '–' }}</td>
            <td>
              @if (t.count?.posts) {
                <a routerLink="/posts" [queryParams]="{ tag: t.slug }">{{ t.count?.posts }}</a>
              } @else {
                0
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="4" class="empty">
              @if (loading()) {
                Lade Themen …
              } @else if (query()) {
                Kein Thema gefunden.
              } @else {
                <strong>Leg dein erstes Thema an.</strong><br /><button
                  type="button"
                  class="btn primary"
                  (click)="startNew()"
                >
                  Neues Thema
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
    <p class="muted">
      Themen erscheinen im Blog unter /blog/thema/&lt;adresse&gt;/. Beim Löschen eines Themas
      bleiben die Beiträge erhalten.
    </p>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 0 18px;
      margin-bottom: 8px;
    }
    .wide {
      grid-column: 1/-1;
    }
    .thumb {
      max-width: 220px;
      border-radius: 6px;
      margin-bottom: 8px;
    }
    .dot {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      margin-right: 6px;
    }
    .empty {
      text-align: center;
      padding: 36px 14px;
      color: var(--muted);
    }
    .empty .btn {
      margin-top: 12px;
    }
    .link.danger {
      color: var(--danger);
    }
    .row-actions {
      flex-wrap: wrap;
    }
    @media (hover: none) {
      .row-actions {
        opacity: 1;
      }
    }
  `,
})
export class TagsList implements OnInit {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  private readonly picker = inject(ImagePicker);

  protected readonly tags = signal<Tag[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly query = signal('');
  protected readonly form = signal<TagForm | null>(null);
  protected readonly editing = signal<Tag | null>(null);
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q
      ? this.tags().filter((t) => t.name.toLowerCase().includes(q) || t.slug.includes(q))
      : this.tags();
  });

  ngOnInit() {
    void this.load();
  }

  protected v(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected set<K extends keyof TagForm>(k: K, value: string) {
    this.form.update((f) => (f ? { ...f, [k]: value } : f));
  }

  private async load() {
    try {
      this.tags.set(
        (
          await this.api.get<{ tags: Tag[] }>(
            '/tags/?limit=all&include=count.posts&order=name%20asc',
          )
        ).tags,
      );
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  protected startNew() {
    this.editing.set(null);
    this.form.set(emptyTagForm());
  }
  protected startEdit(t: Tag) {
    this.editing.set(t);
    this.form.set(tagToForm(t));
  }

  protected async pickImage() {
    try {
      const img = await this.picker.pick();
      if (img) this.set('featureImage', img.url);
    } catch (e) {
      this.toasts.error(e);
    }
  }

  protected async save() {
    const f = this.form();
    if (!f) return;
    const err = validateTag(f);
    if (err) {
      this.toasts.error(new Error(err));
      return;
    }
    const cur = this.editing();
    this.busy.set(true);
    try {
      const rec = tagPayload(f, cur?.updated_at);
      const res = cur
        ? await this.api.put<{ tags: Tag[] }>(`/tags/${cur.id}/`, { tags: [rec] })
        : await this.api.post<{ tags: Tag[] }>('/tags/', { tags: [rec] });
      const saved: Tag = { ...res.tags[0], count: cur?.count ?? { posts: 0 } };
      this.tags.update((l) =>
        (cur ? l.map((t) => (t.id === cur.id ? saved : t)) : [...l, saved]).sort((a, b) =>
          a.name.localeCompare(b.name, 'de'),
        ),
      );
      this.form.set(null);
      this.toasts.ok(cur ? 'Thema gespeichert.' : 'Thema angelegt.');
    } catch (e) {
      this.toasts.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(t: Tag) {
    const n = t.count?.posts ?? 0;
    if (
      !(await this.confirm.ask(
        `Thema «${t.name}» löschen? ${n ? `${n} ${n === 1 ? 'Beitrag bleibt' : 'Beiträge bleiben'} erhalten, verliert aber dieses Thema.` : 'Es gibt dazu keine Beiträge.'}`,
      ))
    )
      return;
    try {
      await this.api.delete(`/tags/${t.id}/`);
      this.tags.update((l) => l.filter((x) => x.id !== t.id));
      if (this.editing()?.id === t.id) this.form.set(null);
      this.toasts.ok('Thema gelöscht.');
    } catch (e) {
      this.toasts.error(e);
    }
  }
}
