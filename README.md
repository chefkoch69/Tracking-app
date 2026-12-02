# Mein Befinden – Körper-Tagebuch

Ein persönliches Gesundheits-Tagebuch fürs iPhone (Web-App auf dem Home-Bildschirm):
Aufstehen und Schlaf, Essen und Trinken, Beschwerden (Bauch, Kopf, Tinnitus, Erschöpfung, Kälte),
Medikamente, Abendroutine – mit Auswertung, „Ausprobieren“-Liste und Arztbericht.

## Bedienkonzept

Fünf Bereiche in der Tab-Leiste (D-018, Bauplan in `project-docs/NEUSTART.md`):

| Tab | Zweck |
| --- | --- |
| **Heute** | Hier wird eingetragen: oben Schlaf · Energie · Beschwerden als Kacheln, darunter Eintragen (Morgen · Mittag · Abend · Zwischendurch), die Beschwerden des Tages und „Mein Tag“. |
| **Verlauf** | Kurven der letzten Wochen, Tage als Zeilen, Monatskalender; Tag antippen öffnet „Heute“ an diesem Tag. |
| **Körper** | **Jetzt:** 3D-Figur, Zeitraum, Stellen-Fenster, häufigste Stellen, Beschwerde eintragen. **Vorgeschichte:** frühere Verletzungen, Operationen, Erkrankungen mit ungefährem Datum und Quelle. |
| **Arzt** | Termin, Fragen, Bericht auf einer Seite (Drucken/PDF). |
| **Mehr** | Befunde (mit Vergleich), Vorgeschichte, Armband & Schlaf, Wirkungen, Ausprobieren; Felder, Erinnerungen, Daten & Sicherung. |

Unterseiten haben oben eine Leiste mit „‹ Zurück“.

**Mittag und Beschwerde:** unter „Eintragen“ große Kacheln für Beschwerden (jeder Tipp = stärker) oder
„Keine Beschwerden“, beim Mittag dazu die Stimmung; „Ändern“ zeigt dieselben Kacheln vorausgefüllt.

**Erinnerungen:** Web Push vom Worker (Cron alle 15 Minuten, Zeiten in den Einstellungen), nur wenn seit
90 Minuten nichts eingetragen wurde; die Mitteilung kommt ohne Inhalt, den Text wählt der Service Worker.
Solange heute nichts eingetragen ist, zeigt das App-Symbol eine 1 (Badging API). Privater VAPID-Schlüssel als
Cloudflare-Secret `VAPID_PRIVATE`.

**Erzählen:** frei sprechen (Mikrofon oder Tastatur-Diktat). Der Text wird direkt in der App
ausgewertet (`core/diary/speech.ts`, ohne Server und ohne KI); die Punkte haken sich live ab.

## Projektstruktur

```
src/
  main.tsx                 Einstieg
  app/                     App-Rahmen: Seitenwahl, Tab-Leiste, Routen, Build-Ziel
  state/                   Zentraler Zustand (Store, Aktionen)
  platform/                Anbindungen: Cloud-Speicher, Server-API, Apple-Health-Eingang,
                           Erinnerungen, Diktat, Dateien
  components/              Gemeinsame UI-Bausteine: Feldeingaben, Körperkarte, Diagramme,
                           Tagesrhythmus, Bestätigungsdialog
  features/                Ein Ordner je Bereich der App
    today/                 Heute: Kacheln, Eintragen (Morgen · Mittag · Abend · Zwischendurch), Mein Tag, Einrichtung
    entry/                 Eintragen (alle Felder, Nachtragen), Eintrag bearbeiten, Erzählen
    history/               Verlauf: Tage, Monat, Kurven, Was auffällt, Wirkungen, Wochenrückblick, Tabelle
    body/                  Körper: Jetzt (3D und flache Figur, Beschwerde-Ablauf) und Vorgeschichte
    labs/                  Befunde und Befund-Vergleich
    experiments/           Ausprobieren
    settings/              „Mehr“ und Einstellungen: Daten & Sicherung, Armband, Erinnerungen, Wetter
    doctor/                Arzt: Termin, Fragen, Bericht auf einer Seite
    builder/               Tracker-Baukasten und Tracker-Ansichten
  core/                    Reine Logik ohne Oberfläche (getestet)
    model/                 Datentypen, Speicherformat, Datum, IDs, Cloud-Aufteilung, Zusammenführen (Sync)
    fields/                Feldtypen, Vorlagen („Mein Befinden“), Vorlagen-Updates, Skala-Farben
    diary/                 Momente, Fragen-Texte, Sprach-Auswertung, Health, Favoriten, Ausprobieren
    body/                  Regionen, Merkmale, Beobachtungen, Vorgeschichte, 3D-Anker
    labs/                  Befunde und Vergleich
    docs/                  Dokumente (Fotos/PDF) an der Vorgeschichte
    analysis/              Statistik, Kurven, Erkenntnisse, Wirkungen, Lebensmittelgruppen, Bericht
    __tests__/             Tests (vitest)
  styles/                  CSS in fester Reihenfolge (index.css bindet alles ein)
e2e/                       Browser-Abläufe (Playwright, 390 px, feste Uhr; Helfer in e2e/helpers.ts)
scripts/                   Cloudflare-Worker, Build, Upload der 3D-Modelle, Staging-Probe
public/                    Icons, Manifest, Service Worker
```

Regeln:
- `core/` kennt keine Oberfläche – nur Funktionen und Typen, alles mit Tests.
- `features/` dürfen `components/`, `platform/`, `state/` und `core/` nutzen, aber
  untereinander nur über klar exportierte Bausteine.
- Feldbezeichnungen sind die Schlüssel der Vorlage (z. B. „Bauchschmerz“). Die Fragen, die
  beim Eintragen erscheinen, stehen zentral in `core/diary/moments.ts` (`QUESTIONS`).

## Körperkarte (ein System mit dem Tagebuch)

- **Tab „Körper“**: Figur von vorne/hinten. Stelle antippen → Merkmal (Schmerz, Kälte, Kribbeln, Verspannt, Schwellung, Jucken, Verletzung, Haut, eigene) mit Stufe, Umständen und Notiz speichern. ★ macht eine Kombination zum Favoriten; Favoriten stehen auch auf „Heute“.
- **Heatmap**: Farbe = im Zeitraum dokumentiert (Filter nach Merkmal und Zeitraum). Weiß bedeutet nur „nichts eingetragen“, nicht „beschwerdefrei“.
- **Datenmodell**: `Entry.body?: BodyObservation[]` (`region`, `feature`, `level?`, `context?`, `note?`) im selben Eintrag wie die Tagebuchfelder. Kälte (Wo kalt?), Kopfschmerz und Bauchschmerz-Lokalisation werden als *abgeleitete* Beobachtungen angezeigt (`core/body/observations.ts`), damit nichts doppelt erfasst wird.
- **Erzählen**: `parseBodySpeech` (lokal, ohne KI) erkennt Stellen, Seiten, Merkmale, Umstände und „X von zehn“. Ohne genannte Stärke wird keine erfunden; die Vorschau zeigt alles vor dem Speichern.
- Dateien: `core/body/{regions,features,observations,speech,history}.ts`, `components/Body3D.tsx`, `components/BodyFigure.tsx`, `features/body/{BodyPage,BodyFlow,HistoryTab}.tsx`.
- Offen: optionale KI-Auswertung (braucht API-Schlüssel), Gewohnheiten per Sprache, Langzeit-Diagramme je Stelle, Fotos.

## Wirkungen, Wetter, Was hilft (seit Nov. 2026)

- **Design:** helles Design (D-022) mit Kopfband Violett → Blau, weißen Karten und Handschrift-Überschriften; Bewertungen links schlecht (rot), rechts gut (grün) (D-021). Verbindlich: [project-docs/DESIGN.md](project-docs/DESIGN.md).
- **Körper Schritt für Schritt** (`features/body/BodyFlow.tsx`): Wo → Was → Stärke 0–10 → Schmerzart → Wann/Auslöser → Begleitbeschwerden → Notiz + „Schub“. 3D-Figur (Oberfläche, Knochen, Muskeln; D-010) und flache Figur vorne und hinten nebeneinander (D-019). Zeitraffer über 12 Wochen.
- **Wirkungen** (`core/analysis/impacts.ts`, `#/wirkungen`): Tage mit vs. ohne Faktor, selber/nächster Tag, % der Skala, Anzahl Tage, „noch unsicher“ unter 5 Tagen. Liste und Raster. Faktoren: Essen (+Gruppen), Medikamente, Maßnahmen, Auswahlfelder, Schlaf/Schritte/HRV, Wetter.
- **Wetter** (`platform/weather.ts`): Open-Meteo, Ort auf 0,1° gerundet, höchstens alle 6 h; Luftdruck-Änderung zum Vortag.
- **Suchen oder anlegen** (`core/diary/library.ts`, `components/SearchOrCreate.tsx`): Beschwerden (neue Felder werden im Tagebuch angelegt) und Maßnahmen „Was hilft“ inkl. „Hat es geholfen?“.
- **Weitere Felder**: Stuhl nach Bristol + Auffälligkeiten, Messwerte (Blutdruck, Puls, Temperatur, Gewicht, Sauerstoff – auch per Sprache), HRV aus Health (`V|…`-Zeilen), „Tag abschließen“, Befunde mit Vergleich (`features/labs/`, auffällige Werte im Arztbericht), Einrichtung in sechs kurzen Schritten für neue Nutzer (Bereiche, Ausführlichkeit, Auslöser, Wetter).

## Entwickeln

Die gemeinsame [Arbeitsanleitung für Codex und Claude Code](AGENTS.md) beschreibt Branches, Reviews und Prüfungen.

```bash
npm ci               # Abhängigkeiten (Node.js 24)
npm run dev          # lokal starten
npm run typecheck    # TypeScript prüfen
npm test             # Tests der Fachlogik (Vitest)
npm run build        # Typecheck + Produktionsbuild
npm run test:e2e     # Browser-Abläufe (Playwright, mobile Ansicht 390 px)
```

## Veröffentlichen

| Ziel | Befehl | Daten |
| --- | --- | --- |
| Cloudflare Worker (Hauptversion) | `npm run deploy` | online in einer Cloudflare-D1-Datenbank (SQLite, Westeuropa), mit Passwort |

Der Worker (`scripts/worker-template.js`) liefert die App aus, schützt sie mit Passwort
(PBKDF2, Sitzungen je Gerät, Sperre nach Fehlversuchen) und bietet die Daten-API (`/api/docs`, `/api/doc`
mit Revision, `/api/doc/versions`, `/api/doc/restore`, `/api/status`), Dokumente (`/api/file`), Push-Abos
(`/api/push`) sowie den Eingang für Apple-Health-Werte (`/api/health`, `/api/wake`, mit Schlüssel).
Die Routen im Einzelnen stehen in [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md), Abschnitt 6.

Datenbank: Tabelle `docs` (Einstellungen/Tracker in `diary/meta`, Einträge je Kalenderwoche in
`entries/JJJJ-Www`, jeweils mit Revision und Löschmarke) und `doc_versions` (die letzten 30 Fassungen je
Dokument). Gleichzeitige Änderungen auf zwei Geräten werden je Eintrag zusammengeführt (siehe
[ARCHITECTURE.md](project-docs/ARCHITECTURE.md)). D1 bietet zusätzlich „Time Travel“: Wiederherstellung
der ganzen Datenbank auf jeden Zeitpunkt der letzten 30 Tage. Anmeldung, Sitzungen, Health-Eingang,
Push-Abos, Dokumente und die großen 3D-Modelle liegen im KV-Speicher.

## Bekannte Grenzen

- Eine Web-App darf Apple Health nicht direkt lesen; ein iPhone-Kurzbefehl schickt die Werte.
- Erinnerungen kommen als Web Push vom Worker; auf dem iPhone nur, wenn die App auf dem Home-Bildschirm
  liegt und Mitteilungen erlaubt sind.
- Die Sprach-Auswertung versteht einfache Sätze; ungewöhnliche Formulierungen ggf. anders sagen.
