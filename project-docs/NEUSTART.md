# Mein Befinden – Bauplan (Stand 01.12.2026)

> **Zuerst lesen.** Dieser Bauplan legt die ganze App fest: Reiter, jede Seite von oben nach unten,
> jeder Knopf und wohin er führt, Daten, Reihenfolge, Abnahme. Er gilt vor allen älteren Plänen
> (`UEBERSICHT.md`, `ROADMAP.md`). Wer baut, setzt ihn Schritt für Schritt um und weicht nur nach
> Rückfrage beim Eigentümer ab.

---

## 0. Wofür die App da ist (der Maßstab für jede Entscheidung)

1. **Beschwerden schnell festhalten** – in unter 30 Sekunden, auch an schlechten Tagen.
2. **Sehen, wie es mir geht** – Schlaf, Energie, Beschwerden, über Tage und Monate.
3. **Meinen Körper als Akte haben** – was jetzt weh tut und was früher war (z. B. Schlüsselbeinbruch 2018 mit Befunden, MRT, Arztbriefen).
4. **Beim Arzt mit Daten kommen** – eine Seite, oder gezielt freigeben.

Alles, was keinem dieser vier Ziele dient, kommt unter „Mehr“ oder fällt weg.

**Regeln, die immer gelten (Rückmeldungen des Eigentümers):**
- Jede Information **genau einmal** pro Bildschirm (kein doppeltes Datum, keine doppelten Werte).
- **Ein Ort** zum Eintragen pro Sache; **eine** Skala (einfache Gesichter fürs Befinden, Punkte für Beschwerden).
- Ein Tag mit Einträgen, aber ohne eine Beschwerde, zählt als **0**.
- **Keine halben Sachen**: ein Schritt ist erst fertig, wenn er live ist und der Eigentümer „passt“ sagt.
- Echte Gesundheitsdaten **nie** ins Repository; nur synthetische Testdaten (D-013).
- Keine Diagnosen, keine Ursachen-Behauptungen (D-009).

---

## 1. Grundgerüst

### 1.1 Fünf Reiter (unten, gleich breit, immer sichtbar außer beim Tippen)

| # | Reiter | Symbol | Frage, die er beantwortet |
|---|---|---|---|
| 1 | **Heute** | Sonne | Wie geht es mir heute – und eintragen |
| 2 | **Verlauf** | Kurve | Wie ging es mir in den letzten Wochen |
| 3 | **Körper** | Figur | Wo tut es weh – jetzt und früher |
| 4 | **Arzt** | Stethoskop | Was nehme ich zum Termin mit |
| 5 | **Mehr** | drei Punkte | Befunde, Armband, Wirkungen, Einstellungen |

### 1.2 Seiten-Landkarte (alle Wege)

```
Heute ─┬─ Kachel Schlaf ──────────► Fenster „Schlaf“
       ├─ Kachel Energie ─────────► Fenster „Energie“
       ├─ Kachel Beschwerden ─────► Eintragen › Beschwerde
       ├─ Eintragen (Morgen · Mittag · Abend · Zwischendurch)
       ├─ Beschwerde in der Liste ► Körper › Jetzt (Stelle gewählt)
       └─ Eintrag in „Mein Tag“ ──► Eintrag bearbeiten
Verlauf ┬─ Tag antippen ──────────► Heute an diesem Tag
        └─ „Was auffällt“ ────────► Mehr › Wirkungen
Körper ─┬─ Jetzt ─ Stelle ────────► Stellen-Fenster ─► Beschwerde hier eintragen
        └─ Vorgeschichte ─ Stelle ► Ereignis ─► Dokumente
Arzt ───┬─ Fragen · Termin · Bericht (Drucken/PDF)
        └─ Freigeben ────────────► Freigabe-Link (S8)
Mehr ───┬─ Befunde ───────────────► Vergleich · Wert-Verlauf
        ├─ Armband & Schlaf ──────► Zepp/Amazfit-Import · Apple Health
        ├─ Wirkungen · Ausprobieren
        └─ Einstellungen: Felder · Erinnerungen · Daten & Sicherung · Abmelden
```

### 1.3 Seitenaufbau (für jede Seite gleich)

- **Kopf:** Titel links (28 px, fett). Höchstens **ein** Knopf rechts. Kein farbiges Band, keine zweite Zeile außer wo unten genannt.
- **Inhalt:** Karten untereinander, Abstand 12 px, Seitenrand 16 px.
- **Unten:** Tab-Leiste. Fenster („Sheets“) kommen von unten, mit Griff, Titel, ✕, großem „Fertig“.
- **Leer-Zustand:** jede Karte sagt in einem Satz, was hier erscheint, und bietet den einen passenden Knopf.

### 1.4 Aussehen (Design-System, eine Datei)

- Dunkles Design (D-016): Hintergrund `#061421`, Karte `#0d2234`→`#12293d`, Linie `rgba(94,234,222,.16)`,
  Akzent Türkis `#2ee6d6`, Text `#eaf6f9`, gedämpft `#8fa9ba`. Schrift Nunito, keine Handschrift.
- Stärke-Farben (rot → grün) wie bisher (`levelLook.ts`).
- Druck und Export: schwarz auf weiß.
- **Eine** Stil-Datei `src/styles/app.css` mit Abschnitten (Grundlagen · Rahmen · Bausteine · Seiten). Die
  heutigen 18 Schichten werden darin zusammengeführt (S1).

---

## 2. Seite für Seite (von oben nach unten)

### 2.1 Heute

| # | Element | Inhalt | Antippen |
|---|---|---|---|
| 1 | **Kopf** | „Heute“ + „Di., 1. Dezember“ in einer Zeile, rechts ‹ › (› aus, wenn heute). Anderer Tag: „Montag“ + „30. November“ und Knopf „Zurück zu heute“. Wischen links/rechts wechselt den Tag. Zwischen 0 und 4 Uhr ein kleiner Satz „zählt noch zum Vortag“. | ‹ › = Tag wechseln |
| 2 | **Drei Kacheln** | Schlaf (Stunden, Pfeil zum Vortag, Quelle Armband/von Hand) · Energie (x/5) · Beschwerden (stärkste heute als Wort, Pfeil zum Vortag) | Schlaf/Energie → Fenster zum Eintragen · Beschwerden → Eintragen › Beschwerde |
| 3 | **Eintragen** | Drei große Felder Morgen · Mittag · Abend (je „offen“ oder „✓ 07:40“). Darunter „Zwischendurch“: Beschwerde · Essen · Medizin · Was hilft · Toilette · Messen · Erzählen. Offen ist automatisch der passende Zeitpunkt; ist alles erledigt, steht nur „Alles eingetragen ✓“. | öffnet den Ablauf direkt in der Karte |
| 4 | **Beschwerden heute** | Zeilen: Name · Punkte · „seit 3 Tagen“ · Körperstelle (falls bekannt). Leer: „Keine Beschwerden eingetragen“. | Zeile → Körper › Jetzt mit dieser Stelle |
| 5 | **Mein Tag** | Zeitleiste aller Einträge des Tages (Uhrzeit · kurzer Text). Darunter nur die Karten, die **nicht** oben schon stehen: Stimmung & Gefühle, Einflüsse, Messwerte, Toilette, Notiz. | Eintrag → bearbeiten |
| 6 | **Tag abschließen** | Schalter „Alles Wichtige ist eingetragen“ | an/aus |

**Fällt weg auf Heute:** Wochenstreifen, „wach seit …“, große Übersichtskarte, Schlaf- und Energie-Karte in „Mein Tag“ (stehen oben), Wochenrückblick (→ Verlauf), laufende Versuche (→ Mehr › Ausprobieren), Termin-Hinweis (→ Arzt).

### 2.2 Verlauf

| # | Element | Inhalt |
|---|---|---|
| 1 | **Kopf** | „Verlauf“ · rechts Zeitraum 7 T / **30 T** / 90 T |
| 2 | **Kurven** | Befinden · Beschwerden · Schlaf · Energie (+ Schritte, wenn Armband). Je Kurve ein Wort („meist gut“) und Ø. Lücken bleiben Lücken; eingetragener Tag ohne Beschwerde = 0. Zu wenig Daten: „Noch N Tage, dann …“ |
| 3 | **Was auffällt** | höchstens 3 Sätze aus „Wirkungen“ (z. B. „An Tagen mit < 6 h Schlaf öfter Kopfschmerz“), Knopf „Alle Wirkungen“ → Mehr › Wirkungen |
| 4 | **Wochenrückblick** | nur montags oben: diese Woche gegen letzte Woche |
| 5 | **Tage / Monat** | Umschalter. Tage: je Zeile Gesicht · Datum · Beschwerden als Punkte; antippen → Heute an diesem Tag. Monat: Kalender, Farbe = Befinden |
| 6 | **Unten** | „Alle Einträge als Tabelle & Export“ |

### 2.3 Körper

**Kopf:** „Körper“ · Umschalter **Jetzt | Vorgeschichte**.

**Jetzt**
| # | Element | Inhalt |
|---|---|---|
| 1 | **3D-Figur** | volle Breite, ~60 % der Höhe; drehen, zoomen. Darunter klein: Ebene Oberfläche · Knochen · Muskeln. „Flach“ nur als Rückfall, wenn 3D nicht geht (mit sichtbarem Grund). |
| 2 | **Zeitraum** | Chips Heute · 7 T · **30 T** · Alles. Stellen leuchten in Stärke-Farbe. |
| 3 | **Stellen-Fenster** (nach Antippen) | Name der Stelle · letzte Einträge (Datum, Art, Stärke) · Knopf „Beschwerde hier eintragen“ |
| 4 | **Knopf unten** | „＋ Beschwerde eintragen“ → Ablauf: Wo → (Bauch: Schema 1–6) → Was → Wie stark → Wie fühlt es sich an → Wann/wodurch → Was noch → Notiz |
| 5 | **Häufigste Stellen** | Liste der 5 häufigsten Stellen im Zeitraum |

**Vorgeschichte** (neu, S6)
| # | Element | Inhalt |
|---|---|---|
| 1 | **3D-Figur** | Markierungen für frühere Ereignisse (eigene Farbe, z. B. violett) |
| 2 | **Liste** | Ereignisse nach Jahr: „2018 · Schlüsselbein rechts · Bruch · 3 Dokumente“ |
| 3 | **Ereignis-Fenster** | Art (Verletzung · Operation · Erkrankung · Untersuchung) · Datum (Jahr reicht) · Titel · Notiz · Dokumente (Foto/PDF: Befund, MRT-Bericht, Arztbrief) · verknüpfte Laborwerte |
| 4 | **Knopf** | „＋ Ereignis hinzufügen“ → Stelle → Art → Datum → Titel → Dokumente |

### 2.4 Arzt

| # | Element | Inhalt |
|---|---|---|
| 1 | **Kopf** | „Arzt“ · darunter nächster Termin („Do., 11. Dez., Dr. …“ oder „Termin eintragen“) |
| 2 | **Meine Fragen** | Liste, hinzufügen, abhaken; landet oben im Bericht |
| 3 | **Bericht** | Vorschau „Auf einen Blick“ (fertig, C1) · Zeitraum 14/30/90 T · Drucken/PDF · Als Datei · Text kopieren · Anhang auf Wunsch |
| 4 | **Freigeben** (S8) | „Für Ärztin/Arzt freigeben“ → Zeitraum, Inhalt (Bericht · Befunde · Vorgeschichte), gültig 24 h oder 7 Tage → Link + QR-Code. Liste aktiver Freigaben mit „Beenden“ und „zuletzt angesehen“. |

### 2.5 Mehr

| Gruppe | Zeilen |
|---|---|
| **Gesundheitsdaten** | Befunde (Labor) · Armband & Schlaf · Wirkungen · Ausprobieren |
| **Einstellungen** | Felder anpassen · Erinnerungen · Daten & Sicherung · Abmelden |

**Befunde** (S4): oben Liste der Befunde (Datum · Labor · Zahl der Werte · „3 auffällig“). Darunter **Vergleich**:
Tabelle Wert · Mai · Nov · Pfeil (besser/schlechter/gleich) · Referenz des Labors · eigener Kommentar;
Filter „nur auffällige / nur veränderte / alle“; Gruppen (Leber, Blutfette, Eisen, Blutbild, Niere, Schilddrüse, Vitamine, Sonstige).
Wert antippen → Kurve über alle Befunde mit Referenzband. Einlesen: Befund-Datei oder Tabelle (CSV).
Nicht vergleichbare Werte (z. B. eGFR mit neuer Formel) sind gekennzeichnet.

**Armband & Schlaf:** Zepp/Amazfit-Export einlesen (gibt es schon), Apple-Health-Kurzbefehl. Prüfen (S9): automatische Übernahme über Apple Health als Brücke (Zepp → Apple Health → Kurzbefehl), da Zepp keine offene Schnittstelle hat.

---

## 3. Daten (was neu ist)

| Neu | Form | Wo | Schritt |
|---|---|---|---|
| Vorgeschichte | `history: { id, regions[], kind, date ('2018' / '2018-05' / '2018-05-20'), title, note?, docIds[], labIds[] }[]` | wie `labs` als ID-Liste im Meta-Dokument, Sync mit Merge nach ID | S6 |
| Dokumente | Datei (Foto/PDF, ≤ 10 MB) + `docs: { id, name, type, size, date, kind }[]` | Datei privat im KV/R2 hinter der Anmeldung, nie im Repository; Liste im Meta-Dokument | S6 (Sicherheitsprüfung) |
| Freigaben | `shares: { id, tokenHash, from, to, scope[], expires, revoked?, lastSeen? }` | nur im Worker (D1), Link mit zufälligem Schlüssel (128 Bit), nur lesen, läuft ab | S8 (Sicherheitskonzept zuerst) |
| Bauch-Felder | `BodyObservation.zones?` | erledigt (B1) | – |

Alles neu ist **optional**; alte Daten bleiben lesbar (Migrationstest je Schritt).

---

## 4. Code-Aufbau (wohin was kommt)

| Bereich | Datei(en) |
|---|---|
| Reiter, Wege | `src/app/Nav.tsx` (5 Reiter), `src/app/router.ts` (`/`, `/verlauf`, `/koerper`, `/arzt`, `/mehr`, Unterseiten `/mehr/befunde` …; alte Wege leiten weiter) |
| Heute | `features/today/TodayPage.tsx` (nur Reihenfolge), `TodayOverview.tsx` (Kacheln, Liste), `DayCards.tsx` (ohne Schlaf/Energie) |
| Verlauf | `features/history/HistoryPage.tsx` |
| Körper | `features/body/BodyPage.tsx` (Jetzt), neu `features/body/HistoryTab.tsx` (Vorgeschichte) |
| Arzt | `features/doctor/DoctorReport.tsx` → Reiter; neu `ShareCard.tsx` (S8) |
| Mehr | neu `features/more/MorePage.tsx`; Befunde `features/labs/LabsPage.tsx` + neu `LabsCompare.tsx`; Einstellungen bleiben in `features/settings/*` |
| Fachlogik | `core/labs/compare.ts` (S4), `core/body/history.ts` (S6) – je mit Unit-Tests |
| Aussehen | `src/styles/app.css` (S1) |

---

## 5. Reihenfolge (jeder Schritt: Entwurf → Freigabe → Bau → Tests → Staging → „#NN freigeben“ → live)

| Schritt | Was | Abnahme |
|---|---|---|
| **S0 Gerüst** | 5 Reiter; Arzt als eigener Reiter; neue Seite „Mehr“ (Befunde, Armband, Wirkungen, Ausprobieren, Einstellungen); alte Links leiten weiter; Tab-Leiste gleich breit | jede Seite aus der Landkarte (1.2) in ≤ 2 Tipps erreichbar; Browser-Test je Reiter |
| **S1 Aussehen** | 18 Stil-Dateien → `app.css`; Aussehen bleibt gleich | Bildvergleich aller Seiten vorher/nachher ohne sichtbaren Unterschied |
| **S2 Heute** | genau wie 2.1; Wegfallendes entfernen | Browser-Test: jedes Element in Reihenfolge, nichts doppelt |
| **S3 Körper Jetzt** | wie 2.3 Jetzt; 3D sicher sichtbar oder sichtbarer Grund | Test: Stelle antippen → Fenster → eintragen |
| **S4 Befunde** | wie 2.5 Befunde; Vergleich zweier Befunde | Mai/Nov (synthetisch nachgebaut) korrekt verglichen |
| **S5 Verlauf** | wie 2.2 | Test: Zeitraum, Kurven, Tag öffnen |
| **S6 Vorgeschichte** | Daten + Dokumente + Seite (2.3 Vorgeschichte) | Ereignis mit Dokument anlegen, auf zweitem Gerät sichtbar |
| **S7 Arzt-Seite** | wie 2.4 ohne Freigabe | Fragen, Termin, Bericht in einem Reiter |
| **S8 Freigabe** | Sicherheitskonzept → Bau | Link läuft ab, Beenden wirkt, nur lesen |
| **S9 Armband** | automatische Übernahme prüfen | Entscheidung mit Eigentümer |

---

## 6. Warum es bisher durcheinander ging – und was jetzt anders ist

| Bisher | Ab jetzt |
|---|---|
| Wünsche einzeln umgesetzt, ohne Gesamtbild | dieser Bauplan ist das Gesamtbild; jede Änderung muss hineinpassen |
| drei Designs übereinander, 18 Stil-Dateien | ein Design, eine Datei (S1) |
| Fertiges lag in PRs, für den Eigentümer nicht sichtbar | jeder Schritt endet live; der Eigentümer sieht vorher ein Bild |
| zwei KIs bauten gleichzeitig an „Heute“ | eine KI baut (Claude), Codex prüft nur |
| Fehler auf dem Handy blieben unsichtbar (3D) | Ladefehler werden angezeigt; Staging-Prüfung mit Anmeldung vor jedem Release |

## 7. Offener Stand

- **#56** (offen): Tab-Leiste gleich breit; 3D startet wieder in 3D und zeigt Ladefehler; dieser Bauplan.
- **Befunde Mai + Nov 2026**: Datei liegt beim Eigentümer (nicht im Repository). Einlesen: Einstellungen → Befunde → Datei einlesen.
- Eigentümer-Aufgaben: GitHub Pages abschalten · Cloudflare-Git-Verknüpfung „tracking-app“ trennen · alte PRs #16, #24, #45, #50 schließen.
