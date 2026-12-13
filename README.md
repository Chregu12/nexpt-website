# Nexpt Website

Der Webauftritt von **[nexpt.ch](https://nexpt.ch/work/)** für Nexpt Work, Nexpt HR
und Nexpt Outline. Nexpt wird als flexibles Arbeitsinstrument für Projekte,
Menschen und Wissen vorgestellt – mit eigenen Begriffen und Abläufen je Team.

Repository: [Chregu12/nexpt-website](https://github.com/Chregu12/nexpt-website)

## Öffentlicher Angular-Auftritt

Der Angular-Auftritt liegt unter [angular/](angular/README.md). Im Projektordner
`cd angular`, dann `npm ci` und `npm start` ausführen. Unter
<http://localhost:4200/work/> erscheint die Website, unter
<http://localhost:4200/work/arbeitsweise/> die gemeinsame Arbeitsweise in Projekt und Betrieb.

## Produktiver Auftritt

Die Produkt- und Informationsseiten unter `/work/` werden mit Angular vorgerendert.
Nginx liefert die HTML-Seiten, die interaktiven Diagramme und das PDF aus. Die
[Angular-Dokumentation](angular/README.md) beschreibt Build, Bereitstellung und Rückwechsel.
Ghost betreibt den Blog unter `/blog/` und das Admin-Panel unter `/ghost/`, siehe [ghost/README.md](ghost/README.md). Die gemeinsamen Medien unter `/assets/` kommen aus dem Angular-Release. Das Kontaktformular verwendet
weiterhin die bestehende API unter `/api/contact/`.

## Ghost-Theme lokal ansehen

```sh
git clone https://github.com/Chregu12/nexpt-website.git
cd nexpt-website
python3 scripts/preview-nexpt-theme.py
```

Die Vorschau läuft unter <http://127.0.0.1:8766/work/>. Sie verwendet die
Standardtexte des Themes; Ghost-Datenbank und Kontakt-API werden nicht gestartet.

Nach Änderungen an Seitentexten die SEO-Ausgaben, KI-Texte und den Suchindex aktualisieren:

```sh
python3 scripts/build-nexpt-seo.py
python3 scripts/build-nexpt-search.py
```

## Prüfen

```sh
python3 scripts/check-nexpt-theme.py
node scripts/test-nexpt-interactions.cjs
```

Die Checks prüfen Seiten, Assets, interne Links, ARIA-Verweise, Dialoge und den
Suchindex sowie SEO-Metadaten, strukturierte Daten, Navigation, Suche und Animationssteuerung. GitHub Actions prüft
zusätzlich das Headless-Frontend und die Integration mit Ghost.

## Projektstruktur

| Pfad | Aufgabe |
|---|---|
| [`UOMF/`](UOMF/) | Arbeitsordner für das Framework, Manuskripte, Praxisbericht, Grafiken und Playbook |
| [`admin-app/`](admin-app/) | Admin-Center in Angular 22 (Beiträge, Medien, SEO, Benutzer …), Deploy mit `admin-app/scripts/deploy.sh` |
| [`auth/`](auth/README.md) | Zwei-Faktor-Gate (TOTP) vor `/ghost/` und `/admin-center/` |
| [`ghost/`](ghost/README.md) | Ghost-Betrieb: Compose, Routen, Skripte. Kern, Anpassung und Inhalt sind getrennt |
| [`themes/nexpt-blog/`](themes/nexpt-blog/) | Ghost-Theme für den Blog unter `/blog/` |
| [`themes/nexpt-work/`](themes/nexpt-work/) | Altes Ghost-Theme, nicht mehr aktiv. Liefert nur noch die gemeinsamen Medien für Angular |
| [`scripts/`](scripts/) | Vorschau, Suchindex, Tests und Betriebsskripte |
| [`frontend/`](frontend/) | Separates Next.js-Frontend mit Puck-Seiteneditor |
| [`mcp/`](mcp/) | Ghost-API-Zugriff für Agenten |
| [`docker/`](docker/) | Compose-Konfiguration für das Headless-Projekt |
| [`docs/`](docs/) | Redaktion, Deployment und Updates des Headless-Projekts |

## Pflege des Ghost-Themes

Seitentexte und Layouts liegen in den `.hbs`-Vorlagen des Themes, gemeinsame
Bausteine in `partials/`, Gestaltung und Interaktionen in `assets/`. Die sechs
Ghost-Custom-Texte sind in `package.json` definiert.

Für eine Veröffentlichung das aktive Theme sichern, die Theme-Version erhöhen
und die geprüfte Version in Ghost bereitstellen. Die vorhandenen URLs und
`routes.yaml` müssen erhalten bleiben. Das Kontaktformular verwendet die bereits
betriebene API unter `/api/contact/`.

Die SEO-Beschreibungen stehen in `themes/nexpt-work/seo.json`, die Titel im
`pageTitle`-Block jeder Seite. Der Generator erzeugt die Head-Partials und
öffentlichen KI-Textdateien aus den tatsächlichen Theme-Inhalten. Die Kontakt-
Bestätigung erhält `noindex`; erfundene Preise, Bewertungen und Verfügbarkeiten
werden nicht ausgezeichnet. Für `/llms.txt` und `/llms-full.txt` bindet der Server
[`deploy/nexpt-discovery.nginx.conf`](deploy/nexpt-discovery.nginx.conf) innerhalb
des bestehenden HTTPS-Blocks ein. Ghost verwaltet weiterhin Sitemap und robots.txt.
Der Include leitet ausserdem die unveränderten Ghost-Beispielseiten `/about/` und
`/coming-soon/` auf die passenden Nexpt-Seiten weiter, ohne Inhalte zu löschen.
Das separate Headless-Frontend verwendet seine eigenen Metadaten und KI-Routen.

Details: **[Theme-Dokumentation](themes/nexpt-work/README.md)**.
Zugangsdaten, Datenbanken, Serverkonfiguration und Backups gehören nicht ins Git.

## Headless-Frontend und Seiteneditor

Das bestehende Next.js-/Puck-Projekt bleibt als separater Renderer erhalten.
Änderungen im Seiteneditor wirken derzeit auf dieses Frontend; die öffentlichen Produktseiten werden im Angular-Projekt gepflegt.

- [Headless-Deployment](docs/DEPLOYMENT.md)
- [Redaktion und Inhaltsmodell](docs/REDAKTION.md)
- [Updates und Integrationsprüfung](docs/UPGRADE.md)
- [MCP-Server](mcp/README.md)
- [Ursprüngliche Headless-Anforderungen](ANFORDERUNGEN.md)
