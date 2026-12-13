# nexpt-auth: Zwei-Faktor-Gate für /ghost/ und /admin-center/

Ghost kennt als zweiten Faktor nur E-Mail-Codes und braucht dafür SMTP. Das ist hier nicht eingerichtet. Dieses kleine Node-Programm setzt deshalb ein eigenes TOTP-Gate (Authenticator-App) vor das Admin. nginx fragt per `auth_request` bei jeder Anfrage an `/ghost/` und `/admin-center/` nach, ob ein gültiges Cookie vorliegt.

## Aufbau

- `server.js` HTTP-Dienst (`node:http`), `lib.js` Kernlogik (TOTP, Cookie, Rate-Limit, State), `cli.js` Verwaltung.
- Keine Laufzeit-Abhängigkeit ausser `qrcode-terminal@0.12.0`. Gründe: Ein eigener QR-Encoder (Reed-Solomon, Masken, Versionstabellen) ist fehleranfälliger als ein kleines, weit verbreitetes Paket ohne eigene Abhängigkeiten, und es ist per `package-lock.json` gepinnt. `init` nutzt es für den ASCII-QR, die Einrichtungsseite (`enroll-link`) nutzt nur dessen internen Encoder `qrcode-terminal/vendor/QRCode` für die Matrix und zeichnet daraus selbst ein Inline-SVG. Dafür gibt es keine zweite Abhängigkeit (das Paket `qrcode` brächte zusätzliche Unterpakete), und es geht nichts an einen externen Dienst. Fehlt das Paket, zeigt `init` weiterhin URI und Schlüssel zum Abtippen.
- Daten in `/data` (Docker-Volume): `state.json` (0600: Secret, Wiederherstellungscodes gehasht, letzter Zeitschritt, Sitzungs-Generation, Sperren), `cookie.key` (0600, HMAC-Schlüssel, beim ersten Start erzeugt).
- Läuft mit `network_mode: host` und `HOST=127.0.0.1`, also nur lokal erreichbar. nginx erscheint dadurch als 127.0.0.1, und nur dann wird `X-Real-IP` vertraut. Bei einem Bridge-Netz wäre der Peer das Docker-Gateway, und alle Anfragen würden als eine IP zählen.

Endpunkte (alle unter `/auth/`):

| Methode, Pfad | Zweck |
|---|---|
| `GET /auth/verify` | 204 bei gültigem Cookie, sonst 401. Ziel für `auth_request`. |
| `GET /auth/login?next=/ghost/…` | Anmeldeseite. `next` nur mit Präfix `/ghost/` oder `/admin-center/`, sonst `/admin-center/`. |
| `POST /auth/login` | `code` (6 Ziffern oder Wiederherstellungscode) und `next`. Erfolg: Cookie und 303. Fehler: 401. Gesperrt: 429 mit `Retry-After`. |
| `POST /auth/logout` | Cookie löschen (204). |
| `GET /auth/enroll?t=<token>` | Einrichtungsseite (QR als Inline-SVG, otpauth-Link, Base32-Schlüssel, Formular). Nur mit gültigem Token, sonst 404 ohne Hinweis. |
| `GET /auth/enroll.js` | Kopieren-Skript der Einrichtungsseite (CSP `script-src 'self'`, kein Inline-Skript). |
| `POST /auth/enroll` | `t` und `code`. Bestätigt gegen das Entwurf-Secret, aktiviert es, zeigt die Wiederherstellungscodes einmal und setzt das Cookie. |
| `GET /auth/api/status` | `{enrolled, sessionExpiresAt, recoveryCodesLeft, lastLogin}`, nur mit Cookie. |
| `POST /auth/api/recovery` | JSON `{code}` mit aktuellem TOTP-Code, nur mit Cookie. Liefert 10 neue Wiederherstellungscodes einmalig. Alte werden ungültig. |

Es gibt kein offenes Web-Enrollment. Einrichten und Zurücksetzen startet nur per Shell auf dem Server: Entweder `init` im Terminal oder `enroll-link` für einen einmaligen, kurzlebigen Link (siehe unten).

## Installation

```
cd auth
docker compose up -d --build
```

Danach in nginx das Snippet `deploy/nexpt-auth.nginx.conf` einbinden und die Zeilen `auth_request /_nexpt_verify;` und `error_page 401 = @nexpt_login;` in die Locations `/ghost/` und `/admin-center/` setzen (Beispiel im Snippet). Solange `init` nicht gelaufen ist, kommt niemand durch das Gate. Richte also zuerst die 2FA ein und schalte dann nginx um.

## Ersteinrichtung

```
docker exec -it nexpt-auth node cli.js init
```

Das Programm erzeugt ein 160-Bit-Secret und zeigt die `otpauth://`-URI, den Schlüssel zum Abtippen und einen QR im Terminal. Scanne ihn mit der Authenticator-App, gib den aktuellen Code ein, und erst dann wird gespeichert. Danach erscheinen 10 Wiederherstellungscodes (`xxxxx-xxxxx`) genau einmal. Bewahre sie offline auf (Passwortmanager oder Ausdruck).

### Bequemer: Einrichtungslink für den Passwortmanager

```
sudo docker exec nexpt-auth node cli.js enroll-link [--ttl 600] [--force]
```

Gibt `https://nexpt.ch/auth/enroll?t=<token>` aus (Basis über `PUBLIC_URL`). Der Link gilt `--ttl` Sekunden (Standard 600, 60 bis 1800), es gibt immer nur ein aktives Token, ein neuer Aufruf ersetzt das alte. Im State liegt nur der SHA-256-Hash. Ist schon ein Secret da, braucht der Befehl `--force`. Das alte Secret und die Sitzungen bleiben dann bis zum Abschluss gültig.

Die Seite zeigt einen QR-Code, den `otpauth://`-Link und den Base32-Schlüssel jeweils zum Kopieren. Bitwarden und 1Password nehmen den Schlüssel im Feld «Authenticator-Schlüssel (TOTP)». Mit einem gültigen Code bestätigst du; erst dann wird das Secret gespeichert, das Token verbraucht und das Cookie gesetzt. Die 10 Wiederherstellungscodes erscheinen genau einmal auf der Antwortseite. Ein Neuladen der Einrichtungsseite zeigt denselben Schlüssel. Nach 5 falschen Codes ist das Token ungültig. Die Bremse (5 je IP und 15 Minuten, 20 je Stunde) zählt getrennt von der Anmeldung. Die Seite hat `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` und eine CSP ohne Inline-Skript. Teile den Link nicht, er enthält nach dem ersten Aufruf den Schlüssel.

Weitere Befehle:

- `node cli.js status` zeigt Zustand, ohne Geheimnisse.
- `node cli.js init --force` ersetzt ein bestehendes Secret. Alle Sitzungen werden ungültig.
- `node cli.js reset` löscht das Secret. Das Gate ist danach zu, bis wieder `init` läuft.
- `node cli.js revoke-sessions` macht alle ausgestellten Cookies ungültig.
- `node cli.js unlock` hebt Sperren wegen Fehlversuchen auf.

## Wiederherstellung

- Handy weg, aber Wiederherstellungscodes da: Code auf der Anmeldeseite eingeben (jeder Code gilt einmal). Danach per SSH `init --force` mit dem neuen Gerät. Oder in der Angular-Seite «Sicherheit» neue Codes erzeugen (braucht einen TOTP-Code, also erst nach neuem Gerät).
- Beides weg: SSH auf den Server, `docker exec -it nexpt-auth node cli.js init --force`.
- Dienst kaputt, Admin muss auf: die zwei Zeilen im nginx auskommentieren und `nginx -t && systemctl reload nginx`. Danach reparieren und wieder aktivieren.

## Sicherheitsmerkmale

- RFC 6238 (SHA1, 6 Stellen, 30 s), Fenster ±1 Schritt, getestet gegen die RFC-Testvektoren. Vergleiche mit `timingSafeEqual`.
- Replay-Schutz: Der zuletzt akzeptierte Zeitschritt wird gespeichert, gleiche oder ältere Schritte werden abgelehnt. Ein Code gilt also höchstens einmal. Wer sich zweimal innerhalb von 30 Sekunden anmelden will, wartet auf den nächsten Code.
- Wiederherstellungscodes nur als scrypt-Hash mit Salt, nach Gebrauch gelöscht.
- Cookie `nexpt_2fa`: HttpOnly, Secure, SameSite=Strict, Pfad `/`, 12 Stunden. Inhalt `base64url({exp,sid,gen}).HMAC-SHA256`. `revoke-sessions`, `reset` und `init` erhöhen die Generation `gen` und entwerten damit alle Cookies.
- Fehlversuche: höchstens 5 je IP und 15 Minuten und 20 insgesamt je Stunde, danach 429. Die Sperren liegen im Speicher und in `state.json`, ein Neustart hebt sie nicht auf. Fehlerantworten dauern immer mindestens 400 ms und verraten nicht, ob Format oder Code falsch war.
- `X-Real-IP` wird nur akzeptiert, wenn die Verbindung von 127.0.0.1 oder ::1 kommt.
- Body höchstens 2 KB, strenge Content-Type-Prüfung, strikte CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`. Protokoll nach stdout ohne Codes.
- Container: `node:22-alpine`, Benutzer 10001, Dateisystem read-only, `cap_drop: ALL`, `no-new-privileges`.

## Bedrohungsmodell

Was das Gate schützt:

- Gestohlenes oder erratenes Ghost-Passwort allein reicht nicht mehr. Der Angreifer braucht zusätzlich die Authenticator-App (Besitz) oder einen Wiederherstellungscode. Das gilt für das Ghost-Admin und für das Angular-Admin-Center, auch gegen Passwort-Stuffing, weil Ghost gar nicht erst erreichbar ist.
- Automatisierte Angriffe auf die Ghost-Anmeldung und auf Schwachstellen im Ghost-Admin: Ohne Cookie kommt nginx nicht bis zu Ghost.

Was es nicht schützt:

- Das Ghost-Passwort bleibt der erste Faktor. Das Gate ersetzt es nicht und ändert nichts an Ghosts eigener Anmeldung.
- Cookie-Diebstahl: Wer das Cookie `nexpt_2fa` auf dem Gerät abgreift (Schadsoftware, offene Browser-Sitzung), ist bis zu 12 Stunden drin. Gegenmittel: «Abmelden von der 2FA-Sitzung» in der Sicherheitsseite oder `revoke-sessions`. HttpOnly und SameSite=Strict halten JavaScript und fremde Seiten fern, schützen aber nicht vor lokaler Malware.
- Ein Angreifer mit Server-Zugriff (SSH, Docker-Gruppe) kann `state.json` lesen und das Gate umgehen. Das Secret liegt im Klartext, weil es für TOTP nötig ist.
- Echtzeit-Phishing: Eine gefälschte Anmeldeseite kann Code und Passwort live weiterreichen. TOTP ist nicht phishing-resistent (anders als Passkeys).
- Ausfall: Wer die Sperre absichtlich auslöst (20 Fehlversuche in einer Stunde), blockiert auch den Besitzer bis zu einer Stunde. Das ist der Preis der globalen Bremse. `unlock` per SSH hilft sofort.
- Die IP-Whitelist in nginx bleibt zusätzlich bestehen (`satisfy all`). Die Pfade `/auth/` sind absichtlich nicht beschränkt, damit die Anmeldeseite von überall funktioniert. Der Dienst bremst selbst.
- API-Schlüssel (Integrationen, Webhooks), die `/ghost/api/admin/` direkt aufrufen, laufen hinter dem Gate nicht mehr durch nginx.

## Tests

```
cd auth && node --test
```

Deckt TOTP-Testvektoren, den Einrichtungslink (Token, Hash, Ablauf, Versuche, CSP, SVG, otpauth-URI, Wiederherstellungscodes), Replay, Fenster, Rate-Limit, Cookie-Manipulation, Open-Redirect-Filter, Wiederherstellungscodes, Dateirechte und die HTTP-Endpunkte ab.


## Einrichtung und Anmeldung im Admin-Center

- **Einrichten:** Admin-Center, Seite «Sicherheit», «Einrichtung starten». Die Seite zeigt QR-Code, kopierbaren otpauth-Link und Schlüssel für den Passwortmanager, danach 10 Wiederherstellungscodes. Der Dienst erlaubt das nur mit einer gültigen Ghost-Sitzung (solange nichts eingerichtet ist) oder mit der 2FA-Sitzung (beim Neu-Einrichten).
- **Anmeldung:** Das Admin-Center fragt zuerst den Code und danach das Ghost-Passwort. Das Cookie `nexpt_2fa` ist ein Sitzungs-Cookie (weg beim Schliessen des Browsers, höchstens 12 Stunden). «Abmelden» löscht es ebenfalls.
- **Gate:** `/ghost/`, `/ghost/api/` und `/seo-api/` laufen über `auth_request`. Mit `OPEN_UNTIL_ENROLLED=1` lässt der Dienst alles durch, solange nichts eingerichtet ist. Mit dem ersten Abschluss der Einrichtung ist das Gate scharf. Das Admin-Center selbst (`/admin-center/`) bleibt ohne Gate erreichbar, weil es die Code-Abfrage zeigt, aber nur von der erlaubten IP.
- **API:** `GET /auth/api/state`, `POST /auth/api/login`, `POST /auth/api/enroll/start`, `POST /auth/api/enroll/confirm` (alle nur von der erlaubten IP).
- **Notausgang:** In `sites-enabled/nexpt-domain` die Zeilen `auth_request` in `/ghost/` und `/ghost/api/` sowie in `snippets/nexpt-seo.conf` auskommentieren, `nginx -t && systemctl reload nginx`. Danach `cli.js reset` und neu einrichten. Sicherungen vor dem Einschalten: `/opt/ghost/backups/*.before-gate-20261213`.
