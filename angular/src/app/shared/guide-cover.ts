import { afterNextRender, Component, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import book from '../content/playbook.json';

@Component({
  selector: 'app-guide-cover',
  imports: [RouterLink],
  templateUrl: './guide-cover.html',
  styleUrl: './guide-cover.css',
})
export class GuideCover {
  readonly preview = output<MouseEvent>();
  protected readonly article = book.article;
  protected readonly titleLines = book.article.title.split(' – ');
  protected readonly displayDate = new Intl.DateTimeFormat('de-CH', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(book.article.date));
  protected readonly minutes = this.readingTime();
  protected readonly ready = signal(false);
  protected readonly copied = signal(false);
  protected readonly manualLink = signal('');

  constructor() {
    afterNextRender(() => this.ready.set(true));
  }

  private readingTime(): number {
    const { rows, ...executionText } = book.execution;
    const paragraphs = [
      book.openingTitle,
      book.intro,
      book.modelText,
      book.methodTitle,
      ...Object.values(book.workModes),
      ...Object.values(executionText),
      ...rows.flatMap((row) => Object.values(row)),
      book.worksheetIntro,
      ...book.chapters.flatMap(({ id, ...chapter }) => Object.values(chapter)),
      ...book.stages.flatMap((stage) => Object.values(stage)),
      ...book.worksheet.flatMap((field) => Object.values(field)),
      ...Object.values(book.example),
      ...Object.values(book.captions),
      ...Object.values(book.pilot),
    ];
    const words = paragraphs.join(' ').trim().split(/\s+/u).length;
    return Math.max(1, Math.ceil(words / 200));
  }

  protected async copyLink(): Promise<void> {
    const url = new URL('/work/arbeitsweise/', window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      this.manualLink.set('');
      this.copied.set(true);
    } catch {
      this.copied.set(false);
      this.manualLink.set(url.href);
    }
  }
}
