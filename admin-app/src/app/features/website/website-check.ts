import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoDot } from '../../shared/seo/seo-checklist';
import { WebsiteTech } from './website-tech';
import { SeoNotice } from './website-notice';
import { ProblemGroup, groupHeadline, groupProblems } from './pages.logic';
import { WebsiteStore } from './website.store';

/** Sammelansicht: Probleme aller Seiten nach Prüfung gruppiert, dazu der Reiter «Technik». */
@Component({
  selector: 'nx-website-check',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SeoDot, SeoNotice, WebsiteTech],
  template: `
    <div class="page-head">
      <h1>SEO-Check</h1>
      @if (tab() === 'problems') {
        <div class="row">
          @if (store.progress(); as p) {
            <span role="status" class="muted">Analysiere {{ p.done }} von {{ p.total }} …</span>
            <button type="button" class="btn" (click)="store.stop()">Abbrechen</button>
          } @else {
            <button
              type="button"
              class="btn primary"
              [disabled]="!store.pages().length"
              (click)="store.analyzeAll()"
            >
              Alle analysieren
            </button>
          }
        </div>
      }
    </div>
    <nx-seo-notice />

    <div class="tabs" role="tablist" aria-label="Bereiche">
      <button
        type="button"
        role="tab"
        id="chk-t-p"
        [attr.aria-selected]="tab() === 'problems'"
        [class.on]="tab() === 'problems'"
        (click)="tab.set('problems')"
      >
        Probleme nach Prüfung
      </button>
      <button
        type="button"
        role="tab"
        id="chk-t-t"
        [attr.aria-selected]="tab() === 'tech'"
        [class.on]="tab() === 'tech'"
        (click)="tab.set('tech')"
      >
        Technik
      </button>
    </div>

    @if (tab() === 'problems') {
      <div role="tabpanel" aria-labelledby="chk-t-p">
        <div class="toolbar">
          <label class="chk"
            ><input type="checkbox" [checked]="onlyBad()" (change)="onlyBad.set(chk($event))" /> nur
            Probleme (ohne Verbesserungen)</label
          >
          <span class="muted grow end" role="status"
            >{{ analyzedCount() }} von {{ store.pages().length }} Seiten analysiert</span
          >
        </div>
        @if (store.loading() && !store.pages().length) {
          <p class="muted">Lade Seiten …</p>
        } @else if (!groups().length) {
          <section class="box">
            @if (analyzedCount() < store.pages().length) {
              <p>Es liegen noch nicht alle Analysen vor. Klicke auf «Alle analysieren».</p>
            } @else {
              <p>
                Keine Probleme gefunden. Alle {{ store.pages().length }} Seiten bestehen den Check.
              </p>
            }
          </section>
        }
        @for (g of groups(); track g.id) {
          <section class="box">
            <h2><nx-seo-dot [light]="g.level" /> {{ headline(g) }}</h2>
            <ul class="plain">
              @for (p of g.pages; track p.key) {
                <li>
                  <a [routerLink]="['/website', 'seite', p.key]" class="strong">{{ p.title }}</a>
                  <small class="muted"> {{ p.url }}</small>
                  @if (g.id !== 'no-keyphrase' && p.text) {
                    <br /><small>{{ p.text }}</small>
                  }
                </li>
              }
            </ul>
          </section>
        }
      </div>
    } @else {
      <div role="tabpanel" aria-labelledby="chk-t-t"><nx-website-tech /></div>
    }
  `,
  styles: `
    .tabs {
      display: flex;
      gap: 2px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 16px;
    }
    .tabs button {
      all: unset;
      cursor: pointer;
      padding: 8px 14px;
      font-weight: 600;
      border-bottom: 2px solid transparent;
    }
    .tabs button.on {
      border-bottom-color: var(--green);
      color: var(--green-d);
    }
    .tabs button:focus-visible {
      outline: 2px solid var(--green);
      outline-offset: 1px;
    }
    .chk {
      display: inline-flex;
      gap: 6px;
      align-items: center;
      font-size: 0.9rem;
    }
    h2 {
      display: flex;
      gap: 8px;
      align-items: center;
    }
  `,
})
export class WebsiteCheck {
  protected readonly store = inject(WebsiteStore);
  protected readonly tab = signal<'problems' | 'tech'>('problems');
  protected readonly onlyBad = signal(false);
  protected readonly groups = computed<ProblemGroup[]>(() =>
    groupProblems(this.store.pages(), this.store.details(), !this.onlyBad()),
  );
  protected readonly analyzedCount = computed(
    () => this.store.pages().filter((p) => this.store.details()[p.key]?.analysis).length,
  );
  protected readonly headline = groupHeadline;

  constructor() {
    void this.store.bootstrap();
  }
  protected chk(e: Event) {
    return (e.target as HTMLInputElement).checked;
  }
}
