import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  SecurityContext,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Toasts } from '../../core/toast.service';
import { escapeHtml, isSafeUrl } from './content-logic';
import { ImagePicker } from './image-picker';

interface Tool {
  label: string;
  title: string;
  run: () => void;
}

/**
 * Einfacher Rich-Text-Editor auf contenteditable-Basis mit HTML-Ansicht.
 * Eingefügtes und geladenes HTML läuft immer durch Angulars Sanitizer.
 */
@Component({
  selector: 'nx-rich-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!readonly()) {
      <div class="toolbar-edit" role="toolbar" aria-label="Formatierung">
        @for (t of tools; track t.title) {
          <button
            type="button"
            class="tool"
            [title]="t.title"
            [attr.aria-label]="t.title"
            [disabled]="source()"
            (mousedown)="$event.preventDefault()"
            (click)="t.run()"
          >
            {{ t.label }}
          </button>
        }
        <span class="grow"></span>
        <button
          type="button"
          class="tool"
          [attr.aria-pressed]="source()"
          title="HTML-Ansicht ein oder aus"
          (click)="toggleSource()"
        >
          &lt;/&gt; HTML
        </button>
      </div>
    }
    <div
      #area
      class="editor"
      [class.ro]="readonly()"
      [hidden]="source()"
      [attr.contenteditable]="readonly() ? 'false' : 'true'"
      role="textbox"
      aria-multiline="true"
      aria-label="Inhalt"
      (input)="onInput()"
      (paste)="onPaste($event)"
    ></div>
    @if (source()) {
      <textarea
        #src
        class="source"
        rows="20"
        spellcheck="false"
        aria-label="HTML-Quelltext"
        [value]="value()"
        (input)="onSource(src.value)"
      ></textarea>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .editor.ro {
      background: #f7f8f5;
      color: #3d463f;
    }
    .editor {
      overflow-wrap: anywhere;
    }
    .editor table,
    .editor :is(th, td) {
      border: 1px solid #c9d1c6;
      border-collapse: collapse;
      padding: 6px 8px;
    }
    .editor pre {
      background: #f1f3ef;
      padding: 10px 12px;
      border-radius: 6px;
      overflow: auto;
    }
    .editor code {
      background: #f1f3ef;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 0.92em;
    }
    .source {
      width: 100%;
    }
    .tool:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .tool[aria-pressed='true'] {
      background: #e1f3d0;
    }
  `,
})
export class RichEditor {
  readonly value = model('');
  readonly readonly = input(false);
  /** Wird nur bei Änderungen durch den Nutzer ausgelöst. */
  readonly edited = output<void>();

  private readonly area = viewChild<ElementRef<HTMLElement>>('area');
  private readonly sanitizer = inject(DomSanitizer);
  private readonly picker = inject(ImagePicker);
  private readonly toasts = inject(Toasts);
  private readonly doc = inject(DOCUMENT);
  protected readonly source = signal(false);
  private last: string | null = null;
  private range: Range | null = null;

  protected readonly tools: Tool[] = [
    { label: 'F', title: 'Fett', run: () => this.cmd('bold') },
    { label: 'K', title: 'Kursiv', run: () => this.cmd('italic') },
    { label: 'H2', title: 'Überschrift 2', run: () => this.cmd('formatBlock', 'h2') },
    { label: 'H3', title: 'Überschrift 3', run: () => this.cmd('formatBlock', 'h3') },
    { label: '¶', title: 'Absatz', run: () => this.cmd('formatBlock', 'p') },
    { label: '• Liste', title: 'Aufzählung', run: () => this.cmd('insertUnorderedList') },
    { label: '1. Liste', title: 'Nummerierte Liste', run: () => this.cmd('insertOrderedList') },
    { label: '❝', title: 'Zitat', run: () => this.cmd('formatBlock', 'blockquote') },
    { label: 'Link', title: 'Link einfügen', run: () => this.link() },
    { label: '</>', title: 'Code', run: () => this.code() },
    { label: '―', title: 'Trennlinie', run: () => this.cmd('insertHorizontalRule') },
    { label: 'Tabelle', title: 'Tabelle einfügen', run: () => this.table() },
    { label: 'Bild', title: 'Bild einfügen', run: () => void this.image() },
  ];

  constructor() {
    // Schreibt Werte von aussen (Laden, Wiederherstellen) in das DOM, aber nicht die eigenen Eingaben zurück.
    effect(() => {
      const v = this.value();
      const el = this.area()?.nativeElement;
      if (!el || v === this.last) return;
      this.last = v;
      el.innerHTML = this.clean(v);
    });
  }

  private clean(html: string) {
    return this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
  }

  protected onInput() {
    const el = this.area()?.nativeElement;
    if (!el) return;
    this.last = el.innerHTML;
    this.value.set(this.last);
    this.edited.emit();
  }
  protected onSource(v: string) {
    this.last = v;
    this.value.set(v);
    this.edited.emit();
  }

  protected toggleSource() {
    const el = this.area()?.nativeElement;
    if (!el) return;
    if (!this.source()) {
      this.source.set(true);
      return;
    }
    this.source.set(false);
    // Quelltext zurück in die Ansicht, bereinigt.
    queueMicrotask(() => {
      this.last = this.value();
      el.innerHTML = this.clean(this.value());
    });
  }

  protected onPaste(e: ClipboardEvent) {
    // Nur Text einfügen, damit kein fremdes Layout in den Beitrag gelangt.
    const text = e.clipboardData?.getData('text/plain');
    if (text == null) return;
    e.preventDefault();
    this.doc.execCommand('insertText', false, text);
  }

  private focusArea() {
    this.area()?.nativeElement.focus();
  }
  private cmd(c: string, v?: string) {
    this.focusArea();
    this.doc.execCommand(c, false, v);
    this.onInput();
  }
  private insertHtml(html: string) {
    this.cmd('insertHTML', this.clean(html));
  }

  private saveRange() {
    const s = this.doc.getSelection();
    const el = this.area()?.nativeElement;
    this.range =
      s && s.rangeCount && el?.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
  }
  private restoreRange() {
    this.focusArea();
    const s = this.doc.getSelection();
    if (this.range && s) {
      s.removeAllRanges();
      s.addRange(this.range);
    }
  }

  private link() {
    this.saveRange();
    const u = window.prompt('Adresse des Links (https://…)');
    if (!u) return;
    if (!isSafeUrl(u)) {
      this.toasts.error(
        new Error('Erlaubt sind Adressen mit https://, http://, mailto: oder / am Anfang.'),
      );
      return;
    }
    this.restoreRange();
    this.cmd('createLink', u.trim());
  }

  private code() {
    const text = this.doc.getSelection()?.toString() ?? '';
    this.insertHtml(`<code>${escapeHtml(text || 'Code')}</code>`);
  }

  private table() {
    const cell = (t: string) => `<${t}>&nbsp;</${t}>`;
    const row = (t: string) => `<tr>${cell(t)}${cell(t)}${cell(t)}</tr>`;
    this.insertHtml(
      `<table><thead>${row('th')}</thead><tbody>${row('td')}${row('td')}</tbody></table><p><br></p>`,
    );
  }

  private async image() {
    this.saveRange();
    try {
      const img = await this.picker.pick();
      if (!img) return;
      if (!isSafeUrl(img.url)) throw new Error('Diese Bildadresse ist nicht erlaubt.');
      this.restoreRange();
      this.insertHtml(`<img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt)}">`);
    } catch (e) {
      this.toasts.error(e);
    }
  }
}
