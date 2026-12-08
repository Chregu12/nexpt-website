import { RouterLink } from '@angular/router';
import { PlatformLocation } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

@Component({
  imports: [RouterLink],
  selector: 'nexpt-entwicklung-page',
  templateUrl: './entwicklung.html',
  styleUrl: './entwicklung.css'
})
export class EntwicklungPage {
  private readonly location = inject(PlatformLocation);

  protected fragment(id: string): string {
    return `${this.location.pathname.replace(/\/?$/, "/")}${this.location.search}#entwicklung-${id}`;
  }

  protected readonly phases = [
    {
      id: 'auftrag',
      title: 'Klären',
      method: 'Bedarf und Nutzen mit den Betroffenen klären. Ziel, Abnahmekriterien, verantwortliche Person und Abhängigkeiten im Work-Ticket festhalten.',
      decision: 'Die Produktverantwortung entscheidet über Priorität und Auftrag.',
      example: 'Der Support braucht einen schnelleren Überblick über offene Teamanfragen. Die Produktverantwortung nimmt den Statusfilter ins Backlog auf.',
      artifact: 'Work-Ticket NW-42',
      evidence: 'Abnahme: «Offen» zeigt nur offene Anfragen, «Alle» stellt die gewohnte Ansicht wieder her. Beide Ansichten halten die bestehenden Zugriffsrechte ein.'
    },
    {
      id: 'entwurf',
      title: 'Entwerfen',
      method: 'Lösungsvarianten, Auswirkungen auf Daten, Zugriffe und Betrieb sowie den Rückweg prüfen. Technische Entscheide mit der Begründung dokumentieren.',
      decision: 'Entwicklung und Betrieb einigen sich auf die Lösung und den Rückweg. Betroffene Fachrollen klären offene Risiken mit.',
      example: 'Das Team ergänzt die bestehende Liste um einen Filter und steuert die Einführung über einen Feature-Schalter. Das Datenmodell bleibt unverändert.',
      artifact: 'Outline-Entscheid NW-42',
      evidence: 'Der Filter nutzt die bestehende Abfrage mit denselben Zugriffsregeln. Der Schalter erlaubt einen Pilotbetrieb und stellt beim Abschalten sofort die gewohnte Ansicht wieder her.'
    },
    {
      id: 'umsetzung',
      title: 'Umsetzen',
      method: 'Die Änderung in kleinen Schritten umsetzen, Tests ergänzen und den Pull Request mit dem Ticket verknüpfen. CI baut und prüft die Änderung reproduzierbar.',
      decision: 'Eine zweite Person prüft Änderung und Testabdeckung vor dem Zusammenführen.',
      example: 'Die Entwicklung hinterlegt Tests für «Offen», «Alle» und das Ausblenden fremder Teamanfragen. Eine zweite Person prüft den Pull Request.',
      artifact: 'Pull Request #184 und CI-Lauf #524',
      evidence: 'PR #184 verweist auf NW-42 und den Outline-Entscheid. CI-Lauf #524 erzeugt nach dem Merge das versionierte Paket 1.8.0 für Test und Produktion.'
    },
    {
      id: 'abnahme',
      title: 'Prüfen',
      method: 'Das versionierte Paket in der Testumgebung gegen die Abnahmekriterien prüfen. Je nach Risiko auch Barrierefreiheit, Last, Migration und Rückweg testen.',
      decision: 'Der Fachbereich bestätigt die Abnahme. Offene Pflichtprüfungen oder verletzte Kriterien gehen mit Befund zurück in die Umsetzung.',
      example: 'Der Support prüft beide Filteransichten per Tastatur. Das Team bestätigt die Zugriffsgrenzen und probt das Abschalten des Filters in der Testumgebung.',
      artifact: 'Abnahmeprotokoll zu 1.8.0',
      evidence: 'Die Kriterien aus NW-42 sind erfüllt. Tastaturprüfung, Zugriffsprüfung und Abschalten sind dokumentiert. Der Support erteilt die fachliche Abnahme.'
    },
    {
      id: 'release',
      title: 'Ausliefern',
      method: 'Dasselbe geprüfte Paket ausrollen. Zeitfenster, verantwortliche Person, Messwerte und Abbruchkriterien im Release festhalten.',
      decision: 'Die Release-Verantwortung gibt die Auslieferung frei oder verschiebt sie bei offenen Auflagen.',
      example: 'Der Betrieb spielt Paket 1.8.0 ein und aktiviert den Filter für 10 % der Teams. Die Antwortzeit der Anfrageliste lag vor dem Pilot bei 400 ms (p95).',
      artifact: 'Release 1.8.0',
      evidence: 'Pilot für 10 % der Teams. Nach einem fünfminütigen Messfenster darf der Betrieb bei p95 bis 800 ms und stabiler Fehlerrate weiterrollen. Bei p95 über 800 ms wird der Filter abgeschaltet.'
    },
    {
      id: 'betrieb',
      title: 'Betreiben und ablösen',
      method: 'Betriebswerte und Rückmeldungen mit dem ursprünglichen Ziel vergleichen. Erkenntnisse ins Backlog zurückführen. Bei einer Ablösung Abhängigkeiten, Datenaufbewahrung und Abschaltung planen.',
      decision: 'Der Betrieb entscheidet anhand der vereinbarten Grenze über den nächsten Rollout-Schritt oder den Rollback. Die Produktverantwortung priorisiert die Folgearbeit.',
      example: 'Fünf Minuten sind vergangen. Die Fehlerrate ist stabil. Wählt den gemessenen p95 und prüft, welchen nächsten Schritt der Betrieb daraus ableitet.',
      artifact: 'Betriebsjournal zu 1.8.0',
      evidence: 'Der Eintrag hält Messwert, Entscheid, Zeitpunkt und verantwortliche Person fest. Beim Rollback verweist er auf den Vorfall INC-08 und zurück auf NW-42.'
    }
  ];

  protected readonly measurements = [
    { p95: 450, title: 'Rollout weiterführen', action: 'Der Betrieb gibt die nächste Gruppe frei und beobachtet sie erneut. Nach dem vollständigen Rollout prüft der Support, ob offene Anfragen schneller gefunden werden.' },
    { p95: 1100, title: 'Filter zurückrollen', action: 'Der Betrieb deaktiviert den Feature-Schalter, prüft die bisherige Ansicht und bestätigt, dass der p95 wieder in der Nähe des Ausgangswerts liegt. Er eröffnet INC-08 und gibt NW-42 zur Nacharbeit zurück.' }
  ];

  protected readonly decision = signal('');
  protected measure(p95: number) {
    this.p95.set(p95);
    this.decision.set('');
  }

  protected readonly p95 = signal<number | null>(null);
  protected readonly outcome = computed(() => this.measurements.find(({ p95 }) => p95 === this.p95()));
}
