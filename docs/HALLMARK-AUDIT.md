# Hallmark-Audit · Nexpt Work

5. Dezember 2026 · Hallmark 2.0.0 · Prüfprofil `modern-minimal` für die B2B-Produktseiten.

## Altseite · `:8766/work/`

Die Seite zeigt Teams, wie eigene Abläufe in einen gemeinsamen Überblick münden. „Nexpt entdecken“ führt zum Beispiel, das Gründergespräch bietet den nächsten Kontaktpunkt. Die ruhige Grünpalette, die grosse Typografie, der blaue Kreis und der Aufbau bleiben die visuelle Referenz. Bei 1280 × 800 sind Überschrift, Einleitung und beide Aktionen vollständig sichtbar. Bei 1920 × 1080 bleibt der Inhalt mittig und begrenzt.

- **Floor 40 · Kontrast.** Chrome misst bei 1280 px im Workflow-Beispiel 3,83:1 für „Verantwortlich: Produktteam“, 3,90:1 für „Illustrative Ansicht“ und 4,06:1 für „Story“. Der Hinweis zur reduzierten Bewegung liegt bei 3,85:1. Die betroffenen Textfarben punktuell auf mindestens 4,5:1 anheben. [Workflow-CSS](../themes/nexpt-work/assets/workflow-showcase.css#L10) · [Suite-CSS](../themes/nexpt-work/assets/work-stories.css#L7)
- **Mobil · abgeschnittene Suite-Vorschau.** Bei 375 px sind in der Work-Ansicht der linke Text am Boardrand („…halte abstimmen“) und Beschriftungen am rechten Rand abgeschnitten. Die mobile CSS-Regel setzt das SVG auf 155 % Breite und verschiebt es um −27,5 %. Das Kartenkarussell darunter hat eigene Pfeile. Die Vorschau mobil auf ihren lesbaren Ausschnitt zuschneiden oder responsiv neu setzen. [Vorschau-CSS](../themes/nexpt-work/assets/product-motion.css#L13)
- **Floor 54, 58, 67 · sichtbare Zusatzzeilen und Dichte.** Der Hero und das erste Beispiel beginnen mit gesperrten Versalzeilen. Sloplint zählt drei Textblöcke im Hero und 128 Wörter im 900-px-Fenster ab y=800 bei 1440 px. Die Kürzung kann sich auf die doppelte Einführung beschränken. Die Beispielkennzeichnung bleibt als relevante Information erhalten. [Hero](../themes/nexpt-work/work.hbs#L7) · [Workflow-Beispiel](../themes/nexpt-work/partials/workflow-showcase.hbs#L2)
- **Reflex 44c, 38iii · Gestaltung.** Sloplint misst das Hero-Ende bei y=586 von 900 px. Der frühe Übergang zur nächsten Sektion und die farbige, eingekreiste zweite Zeile sind im Bestand gut erkennbar. Beides als Vorgabe für die Migration übernehmen. Die Vorschauen sind als Beispiele ausgewiesen. Die Herkunft aus einer laufenden Produktinstanz wurde nicht geprüft.
- **Finish F26 · Mobilumbruch.** Bei 375 px steht „Blick.“ allein in der letzten Hero-Zeile. Den Umbruch zusammen mit dem blauen Kreis abstimmen, falls die Zeile im Zuge der Mobilkorrektur angepasst wird.

Die Meldung zu zwei Sticky-Elementen (Gate 56) zählt den seitenweit haftenden Header und den Schliessknopf in einem eigenen Dialog. Die Regel im Dialog wirkt in dessen Scrollbereich. Daraus ergibt sich kein bestätigter Überlagerungsfehler im Seitenlayout. [Dialog-Markup](../themes/nexpt-work/partials/work-stories.hbs#L57)

## Angular · `:4200`

**`/work/` · Korrekturen bestätigt**

- **Mobile Suite-Vorschau.** Bei 375 px messen Rahmen und SVG jetzt **320 × 180 px**, zuvor 320 × 0 px im ersten Angular-Stand. Im Screenshot ist das Work-Board vollständig im Rahmen sichtbar. Die 16:9-Regel gilt bis 620 px. [Angular-CSS](../angular/src/styles.css#L14)
- **Floor 40 · Kontrast.** Bei 1280 px steigt „Nächster Schritt, Verantwortung …“ von 4,41:1 auf **6,52:1**, „Im Beispiel behält das Produktteam …“ von 4,41:1 auf **5,94:1**. Hallmark meldet im erneuten URL-Render für beide Angular-Routen keinen Kontrast-Fail. [Angular-CSS](../angular/src/styles.css#L8)

**`/work/entwicklung/` · Korrekturen bestätigt**

Die Vorzeilen im Hero und beim Rundgang sind entfernt. Im gerenderten Hauptinhalt gibt es kein `.eyebrow`-Element mehr. Hallmark meldet auch den dritten Hero-Textblock auf dieser Route nicht mehr. Titel, Einleitung und beide Aktionen liegen bei 1280 × 800 im ersten Bildschirm. [Hero](../angular/src/app/pages/entwicklung.html#L1) · [Rundgang](../angular/src/app/pages/entwicklung.html#L72)

Der Rundgang zum fiktiven Ticket zeigt zuerst die Empfehlung zum Messwert. Im Chrometest bei 375 px bestätigte ich bei 450 ms die Fortsetzung. Der Wechsel auf 1100 ms setzte den Entscheid zurück und zeigte die Rollback-Empfehlung. Ich konnte «Rollout stoppen und prüfen» wählen und anschliessend den Rollback ausdrücklich bestätigen. Erst die jeweilige Schaltfläche erzeugte den angezeigten Entscheid. Der Artefaktlink setzte in der Erstprüfung Hash und Fokus auf `#entwicklung-betrieb`. Der Haupttext beider Routen war auch ohne JavaScript sichtbar. [Entscheidungsschritt](../angular/src/app/pages/entwicklung.html#L95) · [Zurücksetzen bei Messwertwechsel](../angular/src/app/pages/entwicklung.ts#L78)

**Offene Hallmark-Befunde zur Gestaltung.** Auf `/work/` bleiben die gesperrten Vorzeilen (54/67) und drei Hero-Textblöcke (58) sichtbar. Gate 58 zählt bei 1440 px bis zu 128 Wörter pro 900-px-Fenster auf `/work/` und 303 im technischen Leitfaden auf `/work/entwicklung/`. Grünpalette, Typografie, blauen Kreis und Abschnittsfolge als bestehende Designvorgabe erhalten.

## Prüfnachweise

Hallmark `sloplint.mjs --render --before --url …`, lokales Google Chrome mit reduzierter Bewegung. Pro Route erfasst, mit Sichtprüfung der relevanten Ausschnitte: 1280 × 800, 1440 × 900, 1920 × 1080 sowie Ganzseiten bei 1440 und 375 px. Die gemeinsame statische CSS-Prüfung ergibt dateiweite Rohmeldungen. Aus ihnen folgt kein routenspezifischer Freigabestatus.

- Altseite: `/private/tmp/nexpt-hallmark-evidence/alt/.hallmark/`, fünf PNGs in `before/` und ungekürzte Befunde in `before.txt`.
- Angular: `/private/tmp/nexpt-hallmark-evidence/angular/`, zehn PNGs in `.hallmark/before/`, Rohbefunde in `.hallmark/before.txt`, Messwerte in `probe.jsonl` und Interaktionen in `interactions.log`. Der Nachlauf bestätigte die mobile Suite-Lücke nach erfolgreicher Initialisierung der Tabs. Der Ausschnitt liegt unter `/private/tmp/nexpt-hallmark-evidence/confirmed/mobile-suite.png`. Zwei Nachläufe meldeten beim Neuladen des Dev-Servers einen unterbrochenen Browserkontext. Die Einzelmessungen für beide offenen Korrekturen wurden separat reproduziert.
- Angular-Nachprüfung: `/private/tmp/nexpt-hallmark-evidence/retest/`, zehn PNGs und Rohbefunde in `.hallmark/`, Messwerte in `probe.jsonl`, Interaktion in `decision.log` sowie die gesichteten Ausschnitte `mobile-suite.png` und `entscheidung-375.png`.

Die Nachprüfung liegt in der lokalen Arbeitskopie auch unter [local-reference/hallmark-angular](../local-reference/hallmark-angular/). Dort sind Bildschirmaufnahmen, Messwerte und das Hallmark-Protokoll zusammen abgelegt.
