# Ghost für nexpt.ch: Kern, Anpassung, Inhalt

Ghost liefert nur den Blog unter `/blog/` und das Admin-Panel unter `/ghost/`. Die Produktseiten
(`/home`, `/work/…`) kommen aus dem Angular-Build und werden von Nginx direkt ausgeliefert.

Der Server ist in drei Schichten geteilt. Jede lässt sich ersetzen, ohne die anderen anzufassen.

| Schicht | Was | Wo | Herkunft | Ersetzen |
|---|---|---|---|---|
| **Kern** | Ghost selbst | Docker-Image `ghost:<GHOST_VERSION>-alpine` | Docker Hub, unverändert | Version in `.env` ändern, `scripts/update-core.sh` |
| **Anpassung** | Theme `nexpt-blog`, Routen | `/opt/ghost/custom/` (im Container schreibgeschützt) | Git: `themes/nexpt-blog/`, `ghost/routes.yaml` | `scripts/deploy-custom.sh` |
| **Inhalt** | Beiträge, Seiten, Nutzer, Einstellungen, Bilder, Medien | Datenbank (Volume `ghost_db`) und `/opt/ghost/content/` | wächst im Betrieb | Backup und Restore |

Weil `custom/` nur lesbar eingehängt ist, kann niemand im Admin-Panel ein anderes Theme hochladen
oder die Routen ändern. Änderungen laufen über Git. Das ist gewollt: So bleibt der Stand
reproduzierbar, und ein neuer Server ist mit Compose-Datei, `.env`, Datenbank-Dump und
`content/` wieder identisch.

## Dateien auf dem Server

```
/opt/ghost/
  compose.yaml          aus Git (ghost/compose.yaml)
  .env                  Geheimnisse und GHOST_VERSION, nicht in Git (Vorlage: .env.example)
  custom/               aus Git, schreibgeschützt im Container
    themes/nexpt-blog/
    routes.yaml
  content/              Inhalt: images, media, files, data
  backups/              DB-Dumps und Content-Archive
  scripts/              backup.sh, update-core.sh
```

## Alltag

**Theme oder Routen ändern.** Im Repo ändern, dann lokal ausführen:

```sh
NEXPT_HOST=ghostadmin@49.13.144.227 NEXPT_KEY=~/.ssh/<schluessel> ghost/scripts/deploy-custom.sh
```

Das Skript sichert die alte Anpassung, spielt die neue ein und startet Ghost neu.

**Ghost aktualisieren.** Auf dem Server: `sudo /opt/ghost/scripts/update-core.sh <version>`.
Es sichert zuerst Datenbank und Inhalt. Die Release-Notizen vorher lesen. Zurück geht es nur mit dem Backup,
weil Datenbank-Migrationen nicht rückwärts laufen.

**Sichern.** `sudo /opt/ghost/scripts/backup.sh` (behält die letzten 14 Stände). Ein Cron-Eintrag
ist nicht eingerichtet.

**Neuer Server.** Compose-Datei und Skripte kopieren, `.env` anlegen, Datenbank-Dump einspielen,
`content/` aus dem Archiv entpacken (Besitzer UID 1000), `custom/` per `deploy-custom.sh` einspielen.

## Zugang zum Admin-Panel

Das Admin-Center (`/admin-center/`, Angular, Quelle `admin-app/`) und `/ghost/` sind doppelt gesichert: IP-Freigabe in Nginx und Zwei-Faktor-Gate (TOTP, Dienst `auth/`, Einrichtung nur per CLI auf dem Server, siehe `auth/README.md`).

`https://nexpt.ch/ghost/` ist in Nginx auf bestimmte IP-Adressen beschränkt (siehe
`/etc/nginx/sites-enabled/nexpt-domain`). Ohne SMTP ist die Geräte-Bestätigung per E-Mail abgeschaltet
(`security__staffDeviceVerification`). Wer SMTP einrichtet (`compose.mail.yaml`), schaltet sie wieder ein.

## Verlauf

Der Umbau aus dem einzigen Volume `ghost_content` geschah mit `scripts/migrate-from-volume.sh`.
Das alte Volume liegt unverändert im Docker-Verzeichnis und kann nach einigen Wochen gelöscht werden.
Das frühere Theme `nexpt-work` ist auf dem Server nicht mehr aktiv. Im Repo liefert es weiter die
gemeinsamen Medien für den Angular-Build (`angular/theme-assets`).
