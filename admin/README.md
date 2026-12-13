# Nexpt Admin-Center

Eine schlanke, modulare Verwaltungsoberfläche für den Blog. Sie sieht aus und gliedert sich wie das
WordPress-Dashboard (Dashboard, Beiträge, Medien, Seiten, Design, Benutzer, Werkzeuge, Einstellungen),
arbeitet aber auf Ghost. Der Ghost-Editor unter `/ghost/` bleibt für reiche Inhalte erhalten.

Es ist eine statische Anwendung ohne Build und ohne eigenes Backend. Sie spricht über dieselbe Domain
mit der Admin-API von Ghost und verwendet die Ghost-Anmeldung. Es gibt keine zusätzlichen Schlüssel.
Erreichbar unter `https://nexpt.ch/admin-center/`, mit derselben IP-Beschränkung wie `/ghost/`.

## Aufbau

```
admin/
  index.html               Einstieg
  core/app.js              Gerüst: Anmeldung, Menü, Router
  core/api.js              Admin-API von Ghost
  core/ui.js               Bausteine (DOM, Toast, Dialog, Icons)
  core/content.js          gemeinsame Liste und Editor für Beiträge und Seiten
  modules/manifest.json    welche Module geladen werden
  modules/*.js             ein Modul pro Menüpunkt
  assets/admin.css
```

## Modul hinzufügen

1. Datei `modules/<name>.js` anlegen:

   ```js
   import { h } from '../core/ui.js';
   export default {
     id: 'kontakt', title: 'Anfragen', icon: 'users', order: 70,
     menu: [{ label: 'Alle Anfragen', route: 'kontakt' }],   // Unterpunkte (optional)
     routes: { kontakt: async ({ api }) => h('h1', {}, 'Anfragen') } // gibt DOM-Knoten zurück
   };
   ```
2. In `modules/manifest.json` eintragen. Fertig.

`routes` bildet Hash-Pfade ab (`#/kontakt`, Platzhalter wie `posts/edit/:id`). Die Render-Funktion
bekommt `{ api, params, navigate, toast, state }`. Ein Modul entfernen heisst, den Eintrag im Manifest zu löschen.

## Bereitstellen

`admin/scripts/deploy.sh` kopiert den Ordner nach `/var/www/nexpt-admin/` auf dem Server.
Die Nginx-Konfiguration liegt in `deploy/nexpt-admin.nginx.conf`.

## Grenzen

- Der einfache Editor speichert HTML. Ghost-Karten (Galerie, Lesezeichen) bleiben nur erhalten, solange der
  Text nicht im einfachen Editor geändert wird. Dafür gibt es den Link in den Ghost-Editor.
- Ghost hat keine Dateiliste für die Mediathek, sie zeigt Titelbilder und frische Uploads.
- Kommentare gibt es nicht, sie sind in Ghost abgeschaltet.
