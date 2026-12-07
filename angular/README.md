# Nexpt mit Angular

Die lokal bearbeitbare Website enthält die Produktseiten für Work, HR und Outline, die übrigen Nexpt-Seiten und die Arbeitsweise in Projekt und Betrieb unter `/work/arbeitsweise/`. Das Softwarebeispiel zum UOMF unter `/work/entwicklung/` zeigt einen Freigabeentscheid.

## Lokal starten

Im Verzeichnis `angular/`:

```sh
npm ci
npm start
```

Die Vorschau öffnet unter <http://localhost:4200/work/>. Getestet mit Node 26 und npm 11. Die Abhängigkeiten stehen in `package-lock.json`.

## Bearbeiten

- `src/app/pages/` enthält pro Route eine Angular-Komponente und ihre HTML-Vorlage.
- `src/app/shared/` enthält Navigation, Suchdialog, Footer und Kontaktformular.
- `src/app/interactions/` bindet SVG-Animationen, Produktbeispiele und Dialoge an den Lebenszyklus der jeweiligen Seite.
- `src/app/app.routes.ts` ordnet den URLs Seiten und Metadaten zu. Bei Inhaltsänderungen die Suchtexte in `src/app/content/search-index.json` und die betroffenen Metadaten in `seo.json` mitpflegen.
- `theme-assets` verweist auf die Originaldateien unter `../themes/nexpt-work/assets/`. Die Reihenfolge der globalen Styles steht in `angular.json`. Anpassungen für Angular stehen in `src/styles.css`.

## Build und Browserprüfung

```sh
npm run build
npx playwright install chromium
npm test
```

Mit bereits installiertem Google Chrome funktioniert auch `PLAYWRIGHT_CHANNEL=chrome npm test`. Die Tests starten ihren eigenen HTTP-Server mit Python 3 und prüfen das gebaute HTML, Navigation nach der Hydrierung, mobile Bedienung und den Ausfall der Kontakt-API.

Der Build erzeugt unter `dist/nexpt-angular/browser/` statische HTML-Seiten, JavaScript und Medien. Produktiver Versand benötigt die bestehende Kontakt-API unter derselben Domain. Ohne diese API bleibt der Versand gesperrt. Die lokale Vorschau verwendet die übernommenen Theme-Texte und benötigt keine Ghost-Datenbank.

Das bebilderte Playbook unter `/work/arbeitsweise/` nutzt `src/app/content/playbook.json` als gemeinsame Textquelle für Web und PDF. Die interaktiven SVG-Diagramme und die Auftragsvorlage werden aus [UOMF](../UOMF/) eingebunden. Die Kapitelbilder und der PDF-Download liegen unter `public/playbook/`. Nach Änderungen an Texten oder Grafiken im Repository-Stamm `python3 scripts/build-uomf-playbook.py` mit den im Skript aufgeführten Python-Abhängigkeiten ausführen und anschliessend Angular bauen.


## Produktion auf nexpt.ch

Der Build im Ordner `dist/nexpt-angular/browser/` ist die auszuliefernde Version. Eine
Version liegt auf dem Webserver unter `/var/www/nexpt-angular/releases/<Version>/`. Der
symbolische Link `/var/www/nexpt-angular/current` bestimmt, welche HTML- und
Playbook-Dateien Nginx ausliefert. Die gehashten JavaScript- und CSS-Dateien jeder Version
liegen zusätzlich in `/var/www/nexpt-angular/bundles/`, damit offene Browser-Tabs ihre
Module auch nach einem Update laden können. Die gemeinsamen Medien unter `/assets/`
kommen aus dem Ghost-Theme. Änderungen an diesen Medien müssen dort ebenfalls bereitstehen.

### Deployment über GitHub Actions

[Deploy Nexpt Angular](../.github/workflows/deploy-angular.yml) baut Angular und führt die
Browsertests bei Änderungen in einem Pull Request aus. Sobald der Workflow auf `main`
liegt, lässt sich das Produktionsrelease unter **Actions → Deploy Nexpt Angular → Run workflow**
auf `main` starten.

Im GitHub-Environment `production` benötigt der Workflow folgende Angaben.

| Einstellung | Typ | Inhalt |
| --- | --- | --- |
| `NEXPT_DEPLOY_HOST` | Variable | SSH-Hostname oder IP des Webservers |
| `NEXPT_DEPLOY_USER` | Variable | SSH-Benutzer für das Angular-Deployment |
| `NEXPT_DEPLOY_PORT` | Variable | SSH-Port, falls er von 22 abweicht |
| `NEXPT_DEPLOY_SSH_KEY` | Secret | Privater SSH-Schlüssel des Deploy-Benutzers |
| `NEXPT_DEPLOY_KNOWN_HOSTS` | Secret | Auf dem Server verifizierter öffentlicher Host-Key im OpenSSH-Format |

Der öffentliche Deploy-Schlüssel muss beim SSH-Benutzer auf dem Webserver in
`~/.ssh/authorized_keys` eingetragen sein. Der Benutzer braucht Schreibzugriff auf
`/var/www/nexpt-angular`, `releases/` und `bundles/`. Der GitHub-Runner muss den SSH-Port
erreichen können. Der Webserver muss die öffentlichen HTTPS-Seiten von nexpt.ch erreichen
können, damit der Release-Check die ausgelieferte Version vergleichen kann.

Das [Release-Skript](../deploy/nexpt-angular-release.sh) prüft das übertragene Archiv,
ergänzt die Bundles und schaltet `current` atomar auf das neue Release um. Es vergleicht
die ausgelieferten Work-Seiten, das PDF sowie die Einstiegspunkte für JavaScript und CSS
mit dem Build. Schlägt diese Prüfung fehl, stellt das Skript den vorherigen Link wieder her.

Der [Nginx-Include](../deploy/nexpt-angular.nginx.conf) gehört in den bestehenden HTTPS-Server
für nexpt.ch. Bei Änderungen an der Routingliste auch die Marketing-Pfade im Include anpassen.
Nach einer Konfigurationsänderung `nginx -t` vor dem Reload ausführen.

Für einen Rückwechsel den Link wieder auf das vorige Release setzen. Für die erste
Umschaltung von Ghost enthält die gesicherte VHost-Datei die frühere Routenverteilung.
Diese wiederherstellen, die Nginx-Konfiguration prüfen und neu laden.
