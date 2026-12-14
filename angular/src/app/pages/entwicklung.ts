import { RouterLink } from '@angular/router';
import { PlatformLocation } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

@Component({
  imports: [RouterLink],
  selector: 'nexpt-entwicklung-page',
  templateUrl: './entwicklung.html',
  styleUrl: './entwicklung.css',
})
export class EntwicklungPage {
  private readonly location = inject(PlatformLocation);

  protected fragment(id: string): string {
    return `${this.location.pathname.replace(/\/?$/, '/')}${this.location.search}#entwicklung-${id}`;
  }

  protected readonly phases = [
    {
      id: 'auftrag',
      title: 'Klären',
      method:
        'Bedarf und Nutzen mit den Betroffenen klären. Ziel, Abnahmekriterien, verantwortliche Person und Abhängigkeiten stehen im Work-Ticket.',
      decision: 'Die Produktverantwortung legt Priorität und Auftrag fest.',
      example:
        'Der Support will offene Teamanfragen schneller überblicken. Die Produktverantwortung nimmt den Statusfilter ins Backlog auf.',
      artifact: 'Work-Ticket NW-42',
      evidence:
        'Abnahme: «Offen» zeigt nur offene Anfragen, «Alle» bringt die gewohnte Ansicht zurück. Beide Ansichten beachten die bestehenden Zugriffsrechte.',
    },
    {
      id: 'entwurf',
      title: 'Entwerfen',
      method:
        'Lösungsvarianten vergleichen und prüfen, was sie für Daten, Zugriffe und Betrieb bedeuten. Auch den Rückweg klären. Technische Entscheide samt Begründung dokumentieren.',
      decision:
        'Entwicklung und Betrieb einigen sich auf Lösung und Rückweg. Betroffene Fachrollen helfen, offene Risiken zu klären.',
      example:
        'Das Team ergänzt die bestehende Liste um einen Filter und führt ihn über einen Feature-Schalter ein. Das Datenmodell bleibt, wie es ist.',
      artifact: 'Outline-Entscheid NW-42',
      evidence:
        'Der Filter nutzt die bestehende Abfrage mit denselben Zugriffsregeln. Mit dem Schalter läuft ein Pilot. Wer ihn ausschaltet, sieht sofort wieder die gewohnte Ansicht.',
    },
    {
      id: 'umsetzung',
      title: 'Umsetzen',
      method:
        'Die Änderung in kleinen Schritten umsetzen, Tests ergänzen und den Pull Request mit dem Ticket verknüpfen. CI baut und prüft die Änderung jedes Mal gleich.',
      decision: 'Vor dem Zusammenführen prüft eine zweite Person Änderung und Testabdeckung.',
      example:
        'Die Entwicklung schreibt Tests für «Offen», «Alle» und das Ausblenden fremder Teamanfragen. Eine zweite Person prüft den Pull Request.',
      artifact: 'Pull Request #184 und CI-Lauf #524',
      evidence:
        'PR #184 verweist auf NW-42 und den Outline-Entscheid. Nach dem Merge baut CI-Lauf #524 das versionierte Paket 1.8.0 für Test und Produktion.',
    },
    {
      id: 'abnahme',
      title: 'Prüfen',
      method:
        'Das versionierte Paket in der Testumgebung gegen die Abnahmekriterien prüfen. Je nach Risiko kommen Barrierefreiheit, Last, Migration und Rückweg dazu.',
      decision:
        'Der Fachbereich nimmt ab. Fehlt eine Pflichtprüfung oder ist ein Kriterium verletzt, geht die Änderung mit dem Befund zurück in die Umsetzung.',
      example:
        'Der Support testet beide Filteransichten per Tastatur. Das Team bestätigt die Zugriffsgrenzen und probt in der Testumgebung, den Filter abzuschalten.',
      artifact: 'Abnahmeprotokoll zu 1.8.0',
      evidence:
        'Die Kriterien aus NW-42 sind erfüllt. Tastatur- und Zugriffsprüfung sowie das Abschalten sind dokumentiert. Der Support gibt die fachliche Abnahme.',
    },
    {
      id: 'release',
      title: 'Ausliefern',
      method:
        'Genau das geprüfte Paket ausrollen. Zeitfenster, verantwortliche Person, Messwerte und Abbruchkriterien stehen im Release.',
      decision:
        'Die Release-Verantwortung gibt die Auslieferung frei. Bei offenen Auflagen verschiebt sie sie.',
      example:
        'Der Betrieb spielt Paket 1.8.0 ein und schaltet den Filter für 10 % der Teams frei. Vor dem Pilot lag die Antwortzeit der Anfrageliste bei 400 ms (p95).',
      artifact: 'Release 1.8.0',
      evidence:
        'Pilot für 10 % der Teams. Nach einem Messfenster von fünf Minuten rollt der Betrieb weiter, wenn p95 bei höchstens 800 ms liegt und die Fehlerrate stabil bleibt. Liegt p95 über 800 ms, schaltet er den Filter ab.',
    },
    {
      id: 'betrieb',
      title: 'Betreiben und ablösen',
      method:
        'Betriebswerte und Rückmeldungen mit dem ursprünglichen Ziel vergleichen. Erkenntnisse ins Backlog übernehmen. Soll etwas abgelöst werden, Abhängigkeiten, Datenaufbewahrung und Abschaltung planen.',
      decision:
        'Der Betrieb entscheidet anhand der vereinbarten Grenze, ob er weiterrollt oder zurückrollt. Die Produktverantwortung priorisiert die Folgearbeit.',
      example:
        'Fünf Minuten sind vergangen, die Fehlerrate ist stabil. Wählt den gemessenen p95 und seht, was der Betrieb daraus macht.',
      artifact: 'Betriebsjournal zu 1.8.0',
      evidence:
        'Der Eintrag nennt Messwert, Entscheid, Zeitpunkt und verantwortliche Person. Bei einem Rollback verweist er auf den Vorfall INC-08 und zurück auf NW-42.',
    },
  ];

  protected readonly measurements = [
    {
      p95: 450,
      title: 'Rollout weiterführen',
      action:
        'Der Betrieb gibt die nächste Gruppe frei und beobachtet sie wieder. Nach dem vollständigen Rollout prüft der Support, ob sich offene Anfragen schneller finden lassen.',
    },
    {
      p95: 1100,
      title: 'Filter zurückrollen',
      action:
        'Der Betrieb schaltet den Feature-Schalter aus, prüft die bisherige Ansicht und bestätigt, dass p95 wieder nahe am Ausgangswert liegt. Er eröffnet INC-08 und gibt NW-42 zur Nacharbeit zurück.',
    },
  ];

  protected readonly decision = signal('');
  protected measure(p95: number) {
    this.p95.set(p95);
    this.decision.set('');
  }

  protected readonly p95 = signal<number | null>(null);
  protected readonly outcome = computed(() =>
    this.measurements.find(({ p95 }) => p95 === this.p95()),
  );
}
