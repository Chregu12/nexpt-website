# nexpt-seo

Microservice für SEO-Daten von nexpt.ch. Er hält Bild-Metadaten (Alt-Text und Co.) und Seiten-SEO an einem Ort, wendet sie über Connectoren auf Ghost und die Website an und bewertet Seiten wie das WordPress-Plugin Yoast SEO (Premium), auf Deutsch.

Node 22, keine Abhängigkeiten (nur Standardbibliothek), Container `nexpt-seo`, lauscht nur auf `127.0.0.1:2372`.

## Architektur

```
Admin-App ──► nginx /seo-api/ (IP-Freigabe + 2FA-Cookie) ──► nexpt-seo :2372 ──► Connector ghost   ──► Ghost Admin-API
Browser   ──► nginx /seo-public/overrides.json (öffentlich) ──►      │          └► Connector website ──► HTML-Dateien in SITE_DIR
                                                                      └► Speicher /data/seo.json, /data/public/overrides.json
```

- `server.js`: HTTP-Listener, Zugriff nur von 127.0.0.1 und ::1 (sonst 403), Body höchstens 256 KB, JSON-Pflicht, Sicherheits-Header, Log ohne Bodies und Geheimnisse (eine JSON-Zeile je Anfrage).
- `lib/app.js`: Routing, Validierung, Fehlerformat `{error:{code,message}}`.
- `lib/store.js`: Speicher. Eine JSON-Datei mit atomarem Schreiben (Temp-Datei, fsync, rename) und `.bak` des vorherigen Stands, Schema-Version 1. Warum kein SQLite: `node:sqlite` ist in Node 22 noch experimentell und gibt Warnungen aus. Die Datenmenge ist klein, also genügt eine Datei. Tabellen: `media` (media_meta), `pages` (page_seo samt Bewertungen als analysis_cache).
- `lib/overrides.js`: schreibt bei jeder Änderung `/data/public/overrides.json` (atomar). Enthält nur Website-Seiten mit gesetzten Feldern und Alt-Texte, keine Geheimnisse.
- `lib/html.js`: eigener, toleranter HTML-Parser (verträgt kaputtes HTML, Aufwand je Tag begrenzt) und Extraktion von Überschriften, Absätzen, Bildern, Links, Meta-Tags.
- `lib/analyze/`: die Analyse-Engine. Rein funktional: HTML und Meta rein, Ergebnis raus. Kein Dateizugriff, kein Netzwerk.
- `connectors/index.js`: Registry mit Fehlerisolation.
- `cli.js`: Befehle im Container.

## API (Basis `/seo-api/v1`, nginx entfernt das Präfix)

Alles JSON, UTF-8. Fehler: HTTP-Status und `{error:{code,message}}`. Der Dienst akzeptiert die Pfade mit und ohne `/seo-api` und mit oder ohne `/v1`.

| Methode und Pfad | Zweck |
|---|---|
| `GET /health` | `{ok, version, connectors:[{id,title,ready,detail}]}` |
| `GET /connectors` | `[{id,title,ready,detail,capabilities}]` |
| `GET /media` | alle gespeicherten Bild-Einträge |
| `GET /media/meta?url=` | ein Eintrag (oder leerer Eintrag mit `updatedAt:null`) |
| `PUT /media/meta` | `{url,alt,title,caption,description}` speichern (alt höchstens 300, title 120, caption 500, description 1000 Zeichen, HTML wird entfernt) |
| `POST /media/apply` | `{url}`: Connectoren schreiben alt/title/caption überall, wo das Bild vorkommt |
| `POST /media/apply-all` | dasselbe für alle gespeicherten Einträge |
| `GET /pages` | Website-Seiten (feste Liste von 12) und Ghost-Inhalte, mit `seo`, `scores`, `appliedAt` |
| `GET /pages/seo?key=` | gespeicherte SEO-Felder und `current` (ausgelieferter Stand) |
| `PUT /pages/seo` | `{key, seo:{…}}` speichern, leere Felder bedeuten: kein Override |
| `POST /pages/apply` | `{key}`: Connector setzt es um |
| `GET /overrides.json` | öffentliche Zusammenfassung (Cache 60 s) |
| `POST /analyze` | `{key?, url?, html?, title?, metaDescription?, slug?, focusKeyphrase?, type?, locale?:'de'}` |

Schlüssel: `site:/work/hr/` (Website), `ghost:post:<id>`, `ghost:page:<id>`. Bildadressen werden normalisiert: Host, Query, `__GHOST_URL__` und Ghost-Grössenvarianten (`/size/w600/`, `/format/webp/`) fallen weg, Schlüssel ist z. B. `/content/images/2026/10/x.png`.

`POST /analyze` nimmt in dieser Reihenfolge: `html` (live aus dem Editor), sonst die Seite vom Connector (`key`), sonst die Adresse (`url`, nur Pfade oder Adressen von nexpt.ch, geholt über `SITE_HTTP_BASE` mit Host-Header nexpt.ch). Fehlt `focusKeyphrase`, gilt die gespeicherte. Ein leerer String heisst bewusst: keine Keyphrase. Mit `key` werden die Bewertungen gespeichert und erscheinen in `GET /pages`. Zusätzlich zum Vertrag liefert `GET /pages` ein Feld `warnings`, wenn ein Connector nicht antwortet.

### Analyse

Jede Prüfung: `{id, status:'good'|'ok'|'bad', title, text}`. Der Text nennt konkrete Zahlen und Schritte.

SEO (`seo.items`): `keyphrase-set`, `keyphrase-length` (höchstens 4 Wörter), `keyphrase-intro`, `keyphrase-density` (0,5 bis 3 %), `keyphrase-title`, `keyphrase-meta`, `keyphrase-slug`, `keyphrase-h1`, `keyphrase-subheadings` (30 bis 75 % der H2/H3), `keyphrase-alt`, `keyphrase-unique` (Abgleich mit den Keyphrasen der anderen Seiten im Speicher), `text-length` (Beitrag ab 300, Seite ab 250 Wörter), `meta-description-length` (120 bis 156 Zeichen), `title-width` (Pixelschätzung, Arial 20 px, Grenze 580 px), `internal-links`, `external-links`, `images`, `image-alt`, `h1`, `canonical`, `noindex`, `og-tags`, `lang` (de-CH).

Lesbarkeit (`readability.items`): `flesch` (Amstad: 180 − ASL − 58,5·ASW; gut ab 60, ok ab 50), `sentence-length` (Anteil Sätze über 20 Wörter, höchstens 25 %), `paragraph-length` (über 150 Wörter), `subheading-distribution` (über 300 Wörter ohne Überschrift), `consecutive-sentences` (ab 3 gleiche Anfänge), `transition-words` (ab 30 %), `passive-voice` (höchstens 10 %), `long-words` (nur Hinweis, zählt nicht).

Score: `bad`, wenn eine gewichtige Prüfung `bad` ist. `ok`, wenn mehrere Prüfungen `ok` sind oder eine weniger gewichtige `bad` ist. Sonst `good`. Ohne Fokus-Keyphrase ist `seo.score` gleich `none`, die keyphrase-abhängigen Prüfungen stehen auf `bad` mit dem Hinweis «Lege eine Fokus-Keyphrase fest.», die Basisprüfungen laufen trotzdem. Unter etwa 30 Wörtern Fliesstext ist `readability.score` gleich `none`.

Keyphrase-Abgleich: Kleinschreibung, Umlaute (ä gleich a gleich ae), ß gleich ss, einfaches Stemming deutscher Endungen (Lösung, Lösungen). Bei mehreren Wörtern zählt die exakte Phrase oder, wenn alle Inhaltswörter im selben Satz stehen, ein Treffer. Füllwörter (der, die, für, …) zählen nicht als Pflichtwörter.

## Connector schreiben

Eine Datei `connectors/<id>.js`, ES-Modul, `export default`:

```js
export default {
  id: 'ghost', title: 'Ghost-Blog', capabilities: ['media', 'pages'],
  async init(ctx) {},                       // ctx = { config, log, store, fetchHtml }; werfen = nicht bereit
  async ready() { return true; },          // true | false | { ready, detail }
  async listPages() { return []; },        // [{ key, kind, url, title, status }]
  async getPage(key) {},                   // { title, status, url, html, seo }
  async applyPageSeo(key, seo) { return []; },   // targets: [{ label, url, changed, error? }]
  async findMediaUsage(url) { return []; },      // [{ label, url, ref }]
  async applyMedia(meta) { return []; },         // targets wie oben
};
```

Eintragen in `KNOWN_CONNECTORS` in `connectors/index.js` (id, Titel, Dateiname). Die Registry importiert die Datei beim Start. Fehlt sie oder hat sie einen Ladefehler, ist der Connector «nicht bereit» (Detail in `/health`), der Dienst läuft weiter. Jeder Aufruf hat ein Zeitlimit (60 s) und wird abgefangen; Fehler erscheinen als `error` im Ziel, nie als Absturz. `ctx.store` bietet u. a. `getMedia(url)`, `listMedia()`, `getPageSeo(key)`, `listPageRecords()`. `ctx.fetchHtml(pfad)` holt HTML der eigenen Website. Ein Beispiel für Tests steht in `test/dummy-connector.js`.

## Betrieb

Start: `docker compose up -d --build` im Ordner `seo/`. Die Datei `.env` (Rechte 600) enthält `GHOST_ADMIN_KEY=<id>:<secret>` (Ghost: Einstellungen, Integrationen, eigene Integration). Das Container-Setup: nicht-root (10001), read-only Dateisystem, `/tmp` als tmpfs, `cap_drop ALL`, `no-new-privileges`, 256 MB.

Der Ordner `/var/www/nexpt-angular` wird als `/site` eingehängt (`SITE_DIR=/site/current`). Damit der Website-Connector schreiben kann, muss `current` (der Release) für UID 10001 beschreibbar sein, z. B. `chown -R 10001 <release>` im Release-Skript oder eine Gruppe mit Schreibrecht.

nginx: `deploy/nexpt-seo.nginx.conf` als Include im Server-Block. `auth_request` ist dort auskommentiert, bis die 2FA steht. Bis dahin schützt nur die IP-Freigabe.

Umgebungsvariablen: `HOST` (127.0.0.1), `PORT` (2372), `DATA_DIR` (/data), `SITE_DIR`, `SITE_HOST` (nexpt.ch), `SITE_HTTP_BASE` (http://127.0.0.1), `GHOST_URL`, `GHOST_ADMIN_KEY`.

CLI (`docker exec nexpt-seo node cli.js …`):

- `status`: Speicher, Dienst, Connectoren.
- `export [datei]`: Sicherung als JSON (ohne Datei auf stdout).
- `import <datei>`: Sicherung einspielen, danach `docker restart nexpt-seo`.
- `apply-website`: schreibt gespeicherte Overrides über den website-Connector in die Dateien des aktuellen Release (für den Release-Hook). Liest den Speicher nur, schreibt nichts darin. Rückgabe 0 bei Erfolg, 1 bei Fehlern, 2 wenn der Connector nicht bereit ist.
- `analyze <url|key> [--keyphrase "…"]`: Analyse im Terminal.

## Backup

Wichtig ist nur das Volume `seo_data` (`/data/seo.json`). Sicherung: `docker exec nexpt-seo node cli.js export > seo-backup-$(date +%F).json`. Dieselbe Datei lässt sich mit `import` zurückspielen. `overrides.json` entsteht beim Start und bei jeder Änderung neu.

## Tests

`node --test` im Ordner `seo/` (kein `npm install` nötig). Dateien `test/core.*.test.js` decken Parser, Analyse (gute und schlechte Texte, Grenzwerte, kaputtes HTML), Speicher, Registry und HTTP-API ab.

## Grenzen

- Die Analyse ist eine Heuristik, keine Kopie von Yoast. Stemming und Passiverkennung sind einfach gehalten und können sich irren (z. B. «ist gegangen» wird nicht als Passiv gezählt). Synonyme und Wortformen über Stemming hinaus gibt es nicht.
- Die Pixelbreite des Titels ist geschätzt (Arial-Zeichenbreiten).
- Sätze und Silben werden regelbasiert gezählt, die Flesch-Werte weichen leicht von anderen Werkzeugen ab.
- Analyse einer Seite per `url` braucht, dass nginx auf `SITE_HTTP_BASE` erreichbar ist (Container mit Host-Netz: `http://127.0.0.1`).
- Keine Benutzerverwaltung im Dienst. Wer ihn von 127.0.0.1 erreicht, darf alles. Schutz nur über nginx.
- Speicher ist eine einzelne Datei im Arbeitsspeicher: ein einziger Dienstprozess, keine parallelen Schreiber.
