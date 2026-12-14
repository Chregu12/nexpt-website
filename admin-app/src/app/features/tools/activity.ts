import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Toasts } from '../../core/toast.service';
import { ActionRow, parseActions } from './tools.logic';

@Component({
  selector: 'nx-tools-activity',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <h1>Aktivität</h1>
      <button type="button" class="btn" (click)="load()" [disabled]="loading()">
        Aktualisieren
      </button>
    </div>
    <section class="box">
      @if (loading()) {
        <p class="muted">Lade Aktivitätsprotokoll …</p>
      } @else if (unavailable()) {
        <p>
          Das Aktivitätsprotokoll ist in dieser Ghost-Version oder mit deinen Rechten nicht
          verfügbar ({{ unavailable() }}). Ältere Änderungen findest du im Ghost-Admin unter
          «Verlauf».
        </p>
      } @else if (!rows().length) {
        <p>
          Noch keine Aktivität aufgezeichnet. Sobald jemand einen Beitrag ändert, erscheint er hier.
        </p>
      } @else {
        <p class="muted">Die letzten {{ rows().length }} Einträge.</p>
        <table class="table">
          <thead>
            <tr>
              <th scope="col">Zeitpunkt</th>
              <th scope="col">Wer</th>
              <th scope="col">Aktion</th>
              <th scope="col">Inhalt</th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows(); track r.id) {
              <tr>
                <td>{{ r.at | date: 'dd.MM.yyyy HH:mm' }}</td>
                <td>{{ r.actor || '–' }}</td>
                <td>{{ r.type }} {{ r.event }}</td>
                <td>{{ r.name || '–' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </section>
  `,
})
export class Activity {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  protected readonly rows = signal<ActionRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly unavailable = signal('');

  constructor() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.unavailable.set('');
    try {
      this.rows.set(parseActions(await this.api.get('/actions/?limit=50&include=actor')));
    } catch (e) {
      this.unavailable.set(e instanceof Error ? e.message : 'Fehler');
      this.toasts.error(e);
    }
    this.loading.set(false);
  }
}
