# AI UOM Framework – Projekt und Betrieb

Das Unified Operating Model Framework (UOMF) verbindet die Arbeit am Ablauf im Projekt mit seiner Anwendung und Weiterentwicklung im Betrieb. Das Playbook führt in sechs Phasen vom Auftrag zur Nachprüfung. Das Aufgabenwerkzeug liefert Zuständigkeit, Frist und Status, die Dokumentenablage die gültige Anleitung, das Fachsystem oder Prüfprotokoll den Nachweis. Die KI erstellt Vorschläge aus freigegebenen Quellen. Die zuständige Person überwacht den Einsatz, prüft die Nachweise und hält ihren Entscheid fest.

## Quellen und bearbeitbare Dateien

Die Quellennotizen, Originaldokumente und das HTML-Mockup sind im lokalen Arbeitsarchiv
unter `UOMF/` verfügbar. Für den Build genügen die versionierten Playbook-Inhalte,
Grafiken und Vorlagen.

| Datei | Verwendung |
| --- | --- |
| [Quellennotizen](Paper-Notizen.md) | Fundstellen, Fassungen und Prüfsummen der beiden UOMF-Manuskripte und des FHNW-Implementierungsberichts |
| [FHNW-Implementierungsbericht](quellen/FHNW%20School%20of%20Business.html) | Abschnitt 2.4 zur Fachsprache und zum Arbeitsmodus sowie Abschnitte 6.4–6.5 zu Pilotbeobachtung und Architekturentscheid |
| [Langfassung des Modells](quellen/uomf_rewritten_platform_oriented_paper.md) und [plattformorientierte Kurzfassung](quellen/UOMF_final.md) | Vier Dimensionen, Arbeitsprofile, Execution Patterns und ausführbare Regeln |
| [Projektanweisungen](quellen/Projekt-Anweisungen_Nexpt.md) | Fachbegriffe für Struktur, Steuerung und Ausführung |
| [Designbriefing](quellen/ClaudeDesign_Prompt_Nexpt.md) und [klickbarer HTML-Prototyp](quellen/nexpt_mockup.html) | Entwurf für rollenbezogene Ansichten in SAFe und Treuhand. Der Profilvergleich im Playbook greift zwei Arbeitskarten aus dem Prototyp auf. |
| [Playbook-Inhalt](../angular/src/app/content/playbook.json) | Gemeinsame Textquelle für Artikelmetadaten, sechs Phasen, Beispiel und Arbeitsblatt für Website und PDF |
| [Auftragsvorlage](vorlagen/auftrag.md) | Markdown-Vorlage für die Auftragsklärung |
| [Angular-Seite](../angular/src/app/pages/arbeitsweise.html) | Webdarstellung des Playbooks |
| [PDF-Generator](../scripts/build-uomf-playbook.py) | Erzeugt die [Druckausgabe](../angular/public/playbook/uomf-playbook.pdf) |

Die Manuskripte beschreiben Arbeitsobjekte, Rollen, Prozesse und operative Steuerung. Der FHNW-Bericht dokumentiert Beobachtungen aus einem sechswöchigen Pilot bei einem Schweizer KMU. Sie motivierten die Unterscheidung zwischen Arbeitsmodus und Fachsprache. «Task», «Auftrag» und «Ticket» können denselben Aufgabentyp bezeichnen. Die sechs Phasen und KI-Aufträge sind eine redaktionelle Anwendung. Der Pilot untersuchte die Wirkung dieser KI-Arbeitsweise nicht. Als redaktionelle Anregung dienten die Leitfäden von [Anthropic](https://claude.com/de/resources/articles/the-ai-native-sdlc-playbook) und [IBM](https://www.ibm.com/de-de/think/topics/sdlc).

## Vier Diagramme

| Diagramm | Inhalt | Direktlinks |
| --- | --- | --- |
| [Architektur](grafiken/architektur.svg) | Fachsprache, Domänenvorlagen, Kerndimensionen und gemeinsames Datenmodell | `#schritt-1` bis `#schritt-5` |
| [Kreislauf](grafiken/kreislauf.svg) | Übergabe an den Betrieb und Rückführung dokumentierter Abweichungen ins Projekt | `#schritt-1` bis `#schritt-5` |
| [Entscheidungsweg](grafiken/entscheid.svg) | Quellen, Vorschlag der KI, Prüfung durch die zuständige Person und dokumentierter Entscheid | `#schritt-1` bis `#schritt-4` |
| [Fachsprache](grafiken/fachsprache.svg) | Gemeinsamer Aufgabentyp mit den Fachbegriffen «Task», «Auftrag» und «Ticket» | `#schritt-1` bis `#schritt-4` |

Der [Angular-Rundgang](../angular/src/app/shared/diagram-player.ts) markiert die gewählte Verbindung und zeichnet sie einmal nach. Bei reduzierter Bewegung erscheint direkt die Markierung. «Vergrössern» öffnet den Schritt in der [Bildgalerie](../angular/src/app/shared/playbook-gallery.ts). Ohne JavaScript führt der Link zur Einzelgrafik. Die Druckausgabe verwendet die vollständige Übersicht.

## Lokal weiterentwickeln

1. Texte in [playbook.json](../angular/src/app/content/playbook.json) und SVG-Dateien im [Grafikordner](grafiken/) bearbeiten.
2. Die im [PDF-Build-Skript](../scripts/build-uomf-playbook.py) genannten Python-Pakete installieren und vom Repository-Stamm aus `python3 scripts/build-uomf-playbook.py` ausführen.
3. Für die Webvorschau im Ordner [angular](../angular/) `npm ci` und `npm start` ausführen. Die [lokale Artikelseite](http://127.0.0.1:4200/work/arbeitsweise/) öffnen. Für die statische Ausgabe `npm run build` ausführen.
