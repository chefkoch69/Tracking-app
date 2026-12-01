# Einschätzung des Entwicklungsplans (Claude) – 30.11.2026

> Schriftliche Einschätzung zum Plan „Gemeinsame Weiterentwicklung – Mein Befinden“.
> Grundlage: Quellcode auf `claude/build-own-tracker-kev5yg` (Stand `f857c94`), `PROJECT_CONTEXT.md`, `README.md`.
> Es wurde **kein Programmcode geändert** und **nichts deployt**.
> Kennzeichnung: ✅ im Code geprüft · ❓ Annahme/nicht vollständig geprüft

---

## 1. Kurzfazit

- **Vision und Prioritäten:** Ich stimme beidem im Kern zu, mit zwei Änderungen an der Reihenfolge.
  1. **Sync-Datenintegrität ist dringender als alles andere.** Ich habe einen realen Datenverlust-Pfad gefunden (Abschnitt 4.1).
  2. **„Tageskarten fertigstellen“ sollte erst nach einer kleinen Modellentscheidung passieren** (Abschnitt 3). Sonst verfestigen wir eine Doppel-Erfassung.
- **Architekturprinzip „Baukasten als Grundlage“:** Es ist teilweise schon Realität. „Mein Befinden“ *ist* ein Tracker aus dem Baukasten. Die Lücke liegt woanders: Die komfortable Oberfläche (Check-ins, Kacheln, Sprache, Körperkarte, Wirkungen) erkennt Felder über **deutsche Labels**, nicht über stabile Schlüssel. Das ist der eigentliche Hebel für „universell konfigurierbar“.

---

## 2. Was bereits vorhanden ist (✅ geprüft)

| Bereich im Plan | Stand im Code |
|---|---|
| Generischer Tracker-Baukasten | ✅ `features/builder/*`, `core/fields/fieldTypes.ts` (Typ-Registry: number, measurement, scale, select, multiselect, checkbox, text, time, timerange, bodymap …), Ansichten (history, chart, calendar, stats, daily, compare, report, table), Zeitpläne |
| Vorlagen auf dem Baukasten | ✅ `core/fields/templates.ts` (`TEMPLATES`, `trackerFromTemplate`). „Mein Befinden“ = Vorlage `now`, `quick: true` |
| Vorlagen-Upgrades ohne Datenverlust | ✅ `core/fields/trackerEdit.ts` (`templateUpgrades`) + `platform/autoUpgrade.ts` |
| Bedingte Felder | ✅ `showIf` (inkl. `equals`) |
| Check-ins | ✅ Morgen/Mittag/Abend über Ereignis-Optionen (`core/diary/moments.ts`, `CHECKINS`, `dayCheckins`) |
| Tageskarten / Dashboard | 🚧 `features/today/DayCards.tsx` (WIP-Commit, ohne CSS, ungetestet) |
| Erinnerungen | ✅ Web Push über Cron alle 15 min (Worker) + In-App-Erinnerungen (`platform/reminders.ts`, `pushReminders.ts`) |
| Automatische Daten | ✅ Apple Health über Kurzbefehl (JSON und Rohzeilen S/T/H/V, rückwirkend), Aufwachzeit, Zepp-ZIP, Wetter (Open-Meteo) |
| Diagramme | ✅ eigene SVG-Diagramme in Baukasten-Ansichten, Symptom-Trend, Tagesrhythmus. **Kein frei konfigurierbares Diagramm-Dashboard** |
| Wirkungsanalysen | ✅ `core/analysis/impacts.ts` (Liste und Raster, selber/nächster Tag), `insights.ts` (Klartext) |
| Experimente | ✅ `features/experiments` (Vorher/Nachher). **Ziele: nicht vorhanden** |
| Körperkarte, Sprache, Arztbericht, Labor | ✅ siehe `PROJECT_CONTEXT.md` |
| Mehrbenutzer | ❌ ein gemeinsames Passwort, ein Datenbestand |

---

## 3. Tageskarten und Check-ins zusammenführen – ohne Doppel-Erfassung

### 3.1 Das Problem im aktuellen WIP

`DayCards` schreibt in einen **Tageseintrag** (`Entry.daily = true`). Check-ins und Zwischendurch-Einträge schreiben **zeitgestempelte** Einträge in dieselben Felder. Für Beschwerden zeigt die Karte den Tageshöchstwert aus allen Einträgen. Ändert man ihn, landet der neue Wert zusätzlich im Tageseintrag. Folgen:

- Derselbe Wert existiert doppelt: Mittags-Check „Bauch 1“, Tageskarte „Bauch 2“.
- Die Analysen nutzen meist das Tagesmaximum, das bleibt richtig. Das **Tagesprotokoll im Arztbericht** und „Bisher heute“ zeigen aber beide Einträge.
- **Energie** (`DayNote.energy`, neu) überschneidet sich inhaltlich mit den Symptomen „Müdigkeit“ und „Erschöpfung“.

### 3.2 Vorschlag: jedes Feld bekommt einen Zeitbezug

Ein Feld bekommt in der Vorlage eine Eigenschaft `scope`:

- `day`: einmal pro Tag (Schlafqualität, Nasenpflaster, Wecker, Stimmung, Energie, Tageszusammenfassung).
- `moment`: kann mehrfach am Tag vorkommen, mit Uhrzeit (Beschwerden, Essen, Medikamente, Maßnahmen, Toilette, Messwerte).

Regeln:

1. **Ein Datenmodell, zwei Ansichten.** Check-ins und Tageskarten sind nur Ansichten/Abläufe über dieselben Felder. Es gibt keinen eigenen Speicher je Ansicht.
2. **`day`-Felder:**
   - leben im Tageseintrag (genau einer je Tag und Tracker);
   - ein Morgen-Check-in schreibt Schlafqualität **in den Tageseintrag**, nicht in einen eigenen Eintrag.
3. **`moment`-Felder:**
   - bleiben zeitgestempelt;
   - die Tageskarte **zeigt den Verlauf** (z. B. „Bauch: 08:10 leicht · 13:30 mittel“) und den Tageshöchstwert;
   - „Ändern“ in der Karte legt einen **neuen Moment „jetzt“** an oder öffnet den passenden Eintrag zum Bearbeiten;
   - ein zweiter, konkurrierender Tageswert entsteht nicht.
4. **„Keine Beschwerden“** wird als Moment mit Wert 0 gespeichert (wie heute in `QuickCheck`). „Tag abgeschlossen“ (`DayNote.closed`) unterscheidet in den Analysen zusätzlich „nicht eingetragen“ von „keine“.
5. **Energie:**
   - Variante A: aus `DayNote` streichen und auf das bestehende Feld „Erschöpfung“ abbilden;
   - Variante B: als echtes `day`-Feld in die Vorlage aufnehmen.

   Nicht beides.
6. **Migration:**
   - Bestehende Daten bleiben unverändert.
   - Alte Check-in-Einträge mit `day`-Feldern werden **gelesen** wie Tageswerte (Lese-Fallback: neuester Wert des Tages).
   - Es wird nichts umgeschrieben.

**Akzeptanzkriterien (Vorschlag):**
- Für keinen Tag erzeugt die UI zwei Speicherorte für denselben `day`-Wert.
- Ein Test belegt: Morgen-Check-in + Tageskarte für Schlafqualität ergibt genau **einen** Wert.
- Arztbericht und „Bisher heute“ zeigen keine Duplikate.
- Alle vorhandenen Einträge werden weiterhin korrekt angezeigt (Fixture aus anonymisierten Strukturdaten).

---

## 4. Sicherheit und Datenintegrität – Reihenfolge

### 4.1 Zuerst: Überschreiben bei mehreren Geräten/Tabs (✅ geprüft, hohes Risiko)

- `PUT /api/doc` überschreibt ein Dokument **ohne Versionsprüfung**: `putDoc` macht ein `INSERT … ON CONFLICT DO UPDATE`.
- Einträge liegen gebündelt je Kalenderwoche (`entries/<KW>`).
- Der Client lädt neu bei `visibilitychange` (`platform/workerDb.ts`), schreibt aber das **ganze Wochendokument** aus seinem lokalen Stand.

Szenario mit Datenverlust: Handy und Laptop (oder zwei Tabs) sind offen. Gerät A trägt etwas ein, Gerät B hat einen älteren Stand und trägt auch etwas ein. B überschreibt A. Die alte Fassung landet zwar in `doc_versions` (30 Versionen), wird aber **nicht automatisch zusammengeführt**.

**Vorschlag:**
- Optimistische Sperre: `updated_at` bzw. Revision mitsenden; der Server antwortet bei Abweichung mit `409`.
- Der Client führt dann auf Eintragsebene zusammen. Einträge haben stabile IDs, deshalb ist eine Vereinigung nach ID mit „neuerer Zeitstempel gewinnt“ machbar.
- Löschungen werden als Grabstein (`deleted: true`) gespeichert statt als Entfernen.

### 4.2 Danach: Zugang

- ✅ **Kein Rate-Limit** beim Login im Worker gefunden. → KV-Zähler je IP mit Sperre.
- ✅ **Session-Cookie ist deterministisch** (HMAC aus dem gespeicherten Schlüssel). Abmelden entwertet gestohlene Cookies nicht. → Zufällige Session-IDs in KV mit Ablauf; „Überall abmelden“.
- ✅ **Health-Schlüssel per `?key=` erlaubt.** → Nur noch `Authorization: Bearer` für `/api/health`. Für `/api/wake` (iOS-Kurzbefehl ohne Header-Option) ist ggf. eine Übergangsfrist nötig.
- ❓ **Keine CSP**, keine Sicherheits-Header gefunden. → CSP (default-src 'self', connect-src 'self' + Open-Meteo), `X-Content-Type-Options`, `Referrer-Policy`.
- Health-Endpunkt: Größenlimit vorhanden (~2 MB). Plausibilitätsprüfung der Werte beim Import empfehlenswert.

### 4.3 Dann: Robustheit der Daten

- `localStorage` (~5 MB) wird mit Wetter, Health und Einträgen über Jahre knapp. → Später IndexedDB.
- Ein **Export/Backup-Test**, der den kompletten Export und Re-Import prüft (round-trip), fehlt.

---

## 5. Wo ich anderer Meinung bin (bzw. den Plan schärfen würde)

1. **Priorität 2 vor 3 bestätigen, aber konkret machen.** „Sicherheit und Synchronisierung“ ist sehr breit. Ich würde mit 4.1 beginnen (Datenverlust), dann 4.2. Mehrbenutzer-Konten gehören **nicht** hierher, sondern zu Priorität 8.
2. **„Universell, nahezu alles erfassen“ nicht vor der Schlüssel-Frage.** Solange Logik an Labels wie `'Was gegessen?'` hängt, bricht jede frei konfigurierte Vorlage die Komfortfunktionen. Vor Priorität 4 brauchen wir:
   - stabile **Feld-Rollen/Schlüssel**, z. B. `role: 'food' | 'medication' | 'symptom' | 'event' | 'sleepQuality' …`;
   - eine Kompatibilitätsschicht, die bestehende Felder per Label einmalig zuordnet.
3. **Bearable als Referenz mit Augenmaß.** Bearable ist eine generische Massen-App. Unsere Stärke ist „wenig Energie nötig“. Jede neue Karte macht „Heute“ voller. Für das Dashboard schlage ich vor:
   - der Nutzer wählt seine Karten (an/aus, Reihenfolge);
   - Standard sind wenige Karten.
4. **Kein Big-Bang-Refactoring der CSS-Schichten jetzt.** Erst die Funktionen stabilisieren, dann die Stile in Tokens + Komponenten zusammenführen.
5. **„Intelligente Auswertungen“ (Prio 7):** Bei einem Nutzer und wenigen Wochen Daten ist statistische Vorsicht wichtiger als mehr Analysen. Dazu gehören:
   - Mindest-Tageszahlen;
   - Kontrolle mehrerer Vergleiche (viele Faktoren × viele Ergebnisse → Zufallstreffer);
   - klare Sprache.

---

## 6. Weiterverwendbare Dokumentation

| Datei | Verwendung |
|---|---|
| `PROJECT_CONTEXT.md` | Zentrales Einarbeitungs-Dokument. Bei jeder größeren Änderung aktualisieren (Abschnitte „Stand“, „Bugs“, „Offen“). |
| `README.md` | Nutzer- und Entwickler-Kurzinfo, Architekturabschnitte zu Körperkarte, Wirkungen und Wetter. Bleibt bestehen; Details auf `PROJECT_CONTEXT.md` verweisen lassen. |
| Kopfkommentare in `core/**` | Gut gepflegt, fachlich die genaueste Quelle. |
| `src/core/__tests__/*` | Ausführbare Spezifikation des Verhaltens. |
| Dieses Dokument | Einmalige Einschätzung. Ergebnisse später in `PROJECT_CONTEXT.md` übernehmen. |

**Hinweis zur Ablage:** `docs/` ist **kein** Dokumentationsordner. Es ist ein älterer, eingecheckter GitHub-Pages-Build (`npm run build:pages`). Neue Dokumente gehören nicht dorthin, z. B. stattdessen nach `project-docs/` oder ins Hauptverzeichnis. Vorschlag für die Zusammenarbeit:

- `project-docs/decisions/NNN-titel.md`: kurze Entscheidungsprotokolle (ADR).
- `project-docs/tasks/`: Aufgaben mit Beschreibung und Akzeptanzkriterien. Alternativ GitHub Issues, falls ChatGPT und Claude beide darauf zugreifen.
- Ein Abschnitt „Wer arbeitet gerade woran“ in `PROJECT_CONTEXT.md`, um Dateikonflikte zu vermeiden.

**Datenschutz in öffentlicher Doku:** Das Repository ist öffentlich.
- `PROJECT_CONTEXT.md` (Abschnitt 1) beschreibt die Beschwerdebereiche des Eigentümers. Ich empfehle, das zu neutralisieren („Beispielbereiche der Vorlage“).
- Die Git-Historie behält den alten Text. Wenn das stört, hilft nur ein privates Repository.

---

## 7. Vorschlag für die nächste konkrete Aufgabe

**Aufgabe A – Sync ohne Überschreiben (Datenintegrität)**
- **Umfang:** Revision je Dokument im Worker (`409` bei veraltetem Stand), Zusammenführen auf Eintragsebene im Client, Grabsteine für gelöschte Einträge.
- **Akzeptanzkriterien:**
  1. Zwei simulierte Clients schreiben nacheinander mit veraltetem Stand in dieselbe Woche. Beide Einträge bleiben erhalten (Test).
  2. Löschen auf Gerät A wird nicht durch einen alten Stand von Gerät B wiederbelebt (Test).
  3. Bestehende Daten werden ohne Migration gelesen.
  4. Kein Deployment ohne Freigabe; vorher ein Backup-Export.
- **Betroffene Dateien:** `scripts/worker-template.js` (nur `/api/doc`), `src/platform/workerDb.ts`, `src/platform/cloudSync.tsx`, `src/core/model/cloudModel.ts`, neue Tests.

**Danach Aufgabe B – Feld-Zeitbezug (`scope`) + Tageskarten fertigstellen** (Abschnitt 3), **dann Aufgabe C – Login-Härtung** (Abschnitt 4.2).

Wer welche Aufgabe übernimmt, stimmen wir ab. Zwischen A und B gibt es keine Dateiüberschneidung (außer `types.ts`), sie wären also parallel möglich.
