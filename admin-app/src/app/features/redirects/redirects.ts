import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GhostApi } from '../../core/api.service';
import { Confirm } from '../../core/confirm.service';
import { Toasts } from '../../core/toast.service';
import {
  NGINX_REDIRECTS,
  Redirect,
  parseRedirects,
  serializeRedirects,
  validateRedirects,
} from './redirects.logic';

@Component({
  selector: 'nx-redirects',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <h1>Weiterleitungen</h1>
      <div class="row">
        <button type="button" class="btn" (click)="add()">Hinzufügen</button>
        <button
          type="button"
          class="btn primary"
          (click)="save()"
          [disabled]="saving() || !dirty() || hasErrors()"
        >
          {{ saving() ? 'Speichere …' : 'Speichern' }}
        </button>
      </div>
    </div>
    <p class="note">
      Diese Weiterleitungen gelten für den Ghost-Blog. Die Quelle ist ein regulärer Ausdruck. Ein
      Pfad wie <code>/alt/</code> funktioniert, Sonderzeichen wie ? oder . haben dann aber eine
      eigene Bedeutung.
    </p>

    <section class="box">
      @if (loading()) {
        <p class="muted">Lade Weiterleitungen …</p>
      } @else if (!rows().length) {
        <p>Es gibt noch keine Weiterleitungen. Klicke auf «Hinzufügen», um die erste anzulegen.</p>
      } @else {
        <table class="table">
          <thead>
            <tr>
              <th scope="col">Quelle</th>
              <th scope="col">Ziel</th>
              <th scope="col">Permanent</th>
              <th scope="col">Prüfung</th>
              <th scope="col"><span class="sr">Aktionen</span></th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows(); track $index; let i = $index) {
              <tr>
                <td>
                  <input
                    [value]="r.from"
                    (input)="edit(i, 'from', $any($event.target).value)"
                    [attr.aria-label]="'Quelle ' + (i + 1)"
                    placeholder="/alte-seite/"
                    [attr.aria-invalid]="errorsFor(i).length ? true : null"
                  />
                </td>
                <td>
                  <input
                    [value]="r.to"
                    (input)="edit(i, 'to', $any($event.target).value)"
                    [attr.aria-label]="'Ziel ' + (i + 1)"
                    placeholder="/neue-seite/"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    class="chk"
                    [checked]="r.permanent"
                    (change)="edit(i, 'permanent', $any($event.target).checked)"
                    [attr.aria-label]="'Permanent (301) für Zeile ' + (i + 1)"
                  />
                </td>
                <td>
                  @for (p of problemsFor(i); track $index) {
                    <div [class]="p.level === 'error' ? 'error' : 'muted'">
                      <small>{{ p.text }}</small>
                    </div>
                  }
                  @if (!problemsFor(i).length) {
                    <small class="muted">in Ordnung</small>
                  }
                </td>
                <td>
                  <button type="button" class="btn small danger" (click)="remove(i)">
                    Löschen
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <p class="note">
          {{ rows().length }} Einträge. {{ errorCount() }} Fehler. Gespeichert wird als
          redirects.json, Ghost ersetzt damit die bisherigen Weiterleitungen.
        </p>
      }
    </section>

    <section class="box">
      <h2>Feste Weiterleitungen auf dem Server</h2>
      <p class="note">
        Nur zur Information. Sie stehen in <code>deploy/nexpt-angular.nginx.conf</code> und
        <code>deploy/nexpt-discovery.nginx.conf</code> und lassen sich hier nicht ändern.
      </p>
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Von</th>
            <th scope="col">Nach</th>
            <th scope="col">Datei</th>
          </tr>
        </thead>
        <tbody>
          @for (n of nginx; track n.from) {
            <tr>
              <td>
                <code>{{ n.from }}</code>
              </td>
              <td>
                <code>{{ n.to }}</code>
              </td>
              <td>
                <small class="muted">{{ n.source }}</small>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
  styles: `
    .chk {
      width: auto;
      min-width: 0;
    }
    .sr {
      position: absolute;
      left: -9999px;
    }
  `,
})
export class Redirects {
  private readonly api = inject(GhostApi);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  protected readonly nginx = NGINX_REDIRECTS;
  protected readonly rows = signal<Redirect[]>([]);
  private readonly saved = signal('');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly problems = computed(() => validateRedirects(this.rows()));
  protected readonly errorCount = computed(
    () => this.problems().filter((p) => p.level === 'error').length,
  );
  protected readonly hasErrors = computed(() => this.errorCount() > 0);
  protected readonly dirty = computed(() => JSON.stringify(this.rows()) !== this.saved());

  constructor() {
    void this.load();
  }

  protected problemsFor(i: number) {
    return this.problems().filter((p) => p.row === i);
  }
  protected errorsFor(i: number) {
    return this.problemsFor(i).filter((p) => p.level === 'error');
  }

  private async load() {
    try {
      const list = parseRedirects(await this.api.get('/redirects/download/'));
      this.rows.set(list);
      this.saved.set(JSON.stringify(list));
    } catch (e) {
      this.toasts.error(e);
    }
    this.loading.set(false);
  }

  protected add() {
    this.rows.update((l) => [...l, { from: '', to: '', permanent: true }]);
  }

  protected edit(i: number, key: keyof Redirect, value: string | boolean) {
    this.rows.update((l) => l.map((r, n) => (n === i ? { ...r, [key]: value } : r)));
  }

  protected async remove(i: number) {
    const r = this.rows()[i];
    if (r.from || r.to) {
      if (
        !(await this.confirm.ask(
          `Weiterleitung von «${r.from}» entfernen? Sie wird erst mit Speichern gelöscht.`,
          'Entfernen',
        ))
      )
        return;
    }
    this.rows.update((l) => l.filter((_, n) => n !== i));
  }

  protected async save() {
    if (this.hasErrors()) return;
    this.saving.set(true);
    try {
      const file = new File([serializeRedirects(this.rows())], 'redirects.json', {
        type: 'application/json',
      });
      await this.api.uploadFile('/redirects/upload/', 'redirects', file);
      const clean = this.rows().map((r) => ({ ...r, from: r.from.trim(), to: r.to.trim() }));
      this.rows.set(clean);
      this.saved.set(JSON.stringify(clean));
      this.toasts.ok('Weiterleitungen gespeichert.');
    } catch (e) {
      this.toasts.error(e);
    }
    this.saving.set(false);
  }
}
