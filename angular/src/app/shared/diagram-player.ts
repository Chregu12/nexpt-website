import { afterNextRender, Component, computed, input, output, signal } from '@angular/core';

import { DiagramStep } from './diagram-step';

export const diagrams = {
  architektur: {
    title: 'Unified Operating Model Framework (UOMF)',
    height: 614,
    alt: 'Vier Ebenen des UOMF. Zwischen Domain Template Layer und Canonical Core liegen die drei Dimensionen Work (Was?), Organization (Wer?) und Process (Wie?).',
    steps: [
      {
        focus: '50% 0%',
        title: 'Vocabulary Layer',
        description: 'Begriffe, Sprache und Oberfläche richten sich nach der Branche.',
      },
      {
        focus: '50% 20%',
        title: 'Domain Template Layer',
        description: 'Das Branchenmodell legt Mappings, Felder und Workflows fest.',
      },
      {
        focus: '50% 50%',
        title: 'Drei Dimensionen im Kern',
        description:
          'Work beschreibt die Arbeit, Organization die Zuständigkeit und Process den Ablauf.',
      },
      {
        focus: '50% 80%',
        title: 'Canonical Core',
        description: 'Entitäten, Relationen und Typen bilden den stabilen Kern.',
      },
      {
        focus: '50% 100%',
        title: 'Data Layer',
        description: 'Die Datenbank speichert die Einträge mit flexiblen Attributen.',
      },
    ],
  },
  kreislauf: {
    title: 'Der Weg vom Projekt in den Betrieb',
    height: 330,
    alt: 'Das Projekt entwickelt eine Änderung. Der Betrieb setzt sie ein und sammelt Nachweise. Die verantwortliche Person entscheidet über eine Verbesserung oder ein neues Vorhaben.',
    steps: [
      {
        focus: '0% 50%',
        title: 'Lineare Übergabe',
        description: 'Das Projekt übergibt die Änderung an den Betrieb.',
      },
      {
        focus: '72% 0%',
        title: 'Projekt',
        description: 'Das Projekt entwickelt und erprobt die Änderung.',
      },
      {
        focus: '100% 48%',
        title: 'Betrieb',
        description: 'Der Betrieb setzt die Änderung ein und sammelt Nachweise zur Wirkung.',
      },
      {
        focus: '72% 100%',
        title: 'Entscheid der verantwortlichen Person',
        description:
          'Die verantwortliche Person entscheidet anhand der Nachweise über eine Verbesserung oder ein neues Vorhaben.',
      },
      {
        focus: '88% 46%',
        title: 'Zurück ins Projekt',
        description: 'Die Rückmeldung fliesst in die nächste Änderung ein.',
      },
    ],
  },
  entscheid: {
    title: 'Vom Nachweis zum Entscheid',
    height: 330,
    alt: 'Auftrag, Regel und Messwert liefern Nachweise. Die KI ordnet sie. Die zuständige Person prüft die Quelle und entscheidet. Der Betrieb prüft die Wirkung und gibt Rückmeldung.',
    steps: [
      {
        focus: '0% 50%',
        title: 'Verknüpfte Quellen',
        description: 'Auftrag, Regel und Messwert liefern den Kontext für die Prüfung.',
      },
      {
        focus: '35% 50%',
        title: 'KI ordnet Nachweise',
        description: 'Die KI führt die Nachweise zusammen und markiert offene Punkte.',
      },
      {
        focus: '74% 50%',
        title: 'Die zuständige Person entscheidet',
        description: 'Sie prüft die Angaben an der Quelle und hält den Entscheid fest.',
      },
      {
        focus: '100% 50%',
        title: 'Betrieb prüft die Wirkung',
        description: 'Der Betrieb prüft die Wirkung des Entscheids und gibt Rückmeldung.',
      },
    ],
  },
  fachsprache: {
    title: 'Eine Aufgabe, drei Fachsprachen',
    height: 286,
    alt: 'Der gemeinsame UOMF-Typ action heisst in der Softwareentwicklung Task, im Bau Auftrag und im IT-Betrieb Ticket.',
    steps: [
      {
        focus: '0% 50%',
        title: 'UOMF',
        description:
          'Der gemeinsame Aufgabentyp heisst «action». Projekt und Betrieb können beide mit ihm arbeiten.',
      },
      {
        focus: '100% 0%',
        title: 'Softwareentwicklung',
        description: 'Das Entwicklungsteam führt die Aufgabe als «Task».',
      },
      {
        focus: '100% 50%',
        title: 'Bau',
        description: 'Auf der Baustelle heisst dieselbe Art von Arbeit «Auftrag».',
      },
      {
        focus: '100% 100%',
        title: 'IT-Betrieb',
        description: 'Der Service Desk führt die Aufgabe als «Ticket».',
      },
    ],
  },
};

@Component({
  selector: 'app-diagram-player',
  imports: [DiagramStep],
  templateUrl: './diagram-player.html',
  styleUrl: './diagram-player.css',
})
export class DiagramPlayer {
  readonly diagram = input.required<keyof typeof diagrams>();
  readonly preview = output<{ event: MouseEvent; id: keyof typeof diagrams; step: number }>();

  protected readonly ready = signal(false);
  protected readonly index = signal(-1);
  protected readonly chart = computed(() => diagrams[this.diagram()]);
  protected readonly step = computed(() => this.chart().steps[this.index()]);
  protected readonly isLastStep = computed(() => this.index() === this.chart().steps.length - 1);
  protected readonly svgUrl = computed(() => `/playbook/grafiken/${this.diagram()}.svg`);
  protected readonly imageSrc = computed(() =>
    this.index() < 0 ? this.svgUrl() : `${this.svgUrl()}#schritt-${this.index() + 1}`,
  );

  constructor() {
    afterNextRender(() => this.ready.set(true));
  }

  protected advance(): void {
    this.index.set(this.isLastStep() ? -1 : this.index() + 1);
  }
}
