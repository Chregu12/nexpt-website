import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Toasts } from '../../core/toast.service';
import { exportFileName } from './tools.logic';

@Component({
  selector: 'nx-tools-export',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head"><h1>Export</h1></div>
    <section class="box narrow">
      <h2>Inhalt exportieren</h2>
      <p>Lädt Beiträge, Seiten, Themen und Einstellungen als JSON-Datei herunter.</p>
      <p class="note">
        Bilder sind nicht enthalten. Das vollständige Backup mit Datenbank und Bildern läuft auf dem
        Server mit <code>/opt/ghost/scripts/backup.sh</code>.
      </p>
      <button type="button" class="btn primary" (click)="download()" [disabled]="busy()">
        {{ busy() ? 'Exportiere …' : 'Export herunterladen' }}
      </button>
    </section>
  `,
})
export class Export {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  protected readonly busy = signal(false);

  protected async download() {
    this.busy.set(true);
    try {
      const url = URL.createObjectURL(await this.api.blob('/db/'));
      const a = document.createElement('a');
      a.href = url;
      a.download = exportFileName();
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      this.toasts.ok('Export gestartet.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.busy.set(false);
  }
}
