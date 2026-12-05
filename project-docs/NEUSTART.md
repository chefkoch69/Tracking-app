# Mein Befinden – Bauplan (Stand 04.12.2026)

> **Zuerst lesen.** Die Richtung und die Etappen stehen im [MASTERPLAN](MASTERPLAN.md). Dieser Bauplan ist
> die **Detailplanung für Etappe 2 („Getting Real“)**: Reiter, jede Seite von oben nach unten, jeder Knopf
> und wohin er führt, Daten, Reihenfolge, Abnahme. Er gilt vor älteren Plänen (`UEBERSICHT.md`, `ROADMAP.md`).
> Wer baut, setzt ihn Schritt für Schritt um und weicht nur nach Rückfrage beim Eigentümer ab.
> Verantwortungsstufe: **1 – nur der Eigentümer**.

---

## 0. Wofür die App da ist (der Maßstab für jede Entscheidung)

1. **Beschwerden schnell festhalten** – in unter 30 Sekunden, auch an schlechten Tagen.
2. **Sehen, wie es mir geht** – Schlaf, Energie, Beschwerden, über Tage und Monate.
3. **Meinen Körper als Akte haben** – was jetzt weh tut und was früher war, mit den zugehörigen Befunden und Dokumenten.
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

### 1.1 Drei Reiter (unten, gleich breit, immer sichtbar außer beim Tippen) – D-028, 04.12.

| # | Reiter | Symbol | Frage, die er beantwortet |
|---|---|---|---|
| 1 | **Heute** | Sonne | Wie geht es mir heute – und eintragen |
| 2 | **Verlauf** | Kurve | Wie ging es mir in den letzten Wochen – mit „Am Körper“ und der 3D-Ansicht (`#/body`) |
| 3 | **Mehr** | drei Punkte | Arzttermin, Befunde, Wirkungen, Ausprobieren, Armband & Schlaf; Einstellungen |

Früher fünf Reiter (N1): „Körper“ ist jetzt Verlauf › Am Körper › 3D-Ansicht (Ebenen Körper/Muskeln/Knochen bleiben),
„Arzt“ ist Mehr › Arzttermin. Alte Adressen (`#/body`, `#/arzt`, `#/doctor`, `#/settings/…`, `#/data`, `#/trends`) führen weiter hin.

### 1.2 Seiten-Landkarte (alle Wege)

```
Heute ─┬─ Kachel Schlaf ──────────► Fenster „Schlaf“
       ├─ Kachel Energie ─────────► Fenster „Energie“
       ├─ Kachel Beschwerden ─────► Eintragen › Beschwerde
       ├─ Eintragen (Morgen · Mittag · Abend · Zwischendurch)
       ├─ Beschwerde in der Liste ► Körper › Jetzt (Stelle gewählt)
       └─ Eintrag in „Mein Tag“ ──► Eintrag bearbeiten
Verlauf ┬─ Kalender: Tag antippen ► Tag darunter ─► „Öffnen“ ─► Heute an diesem Tag
        ├─ Beschwerde-Streifen ───► Einzelheiten („Heute wieder“)
        ├─ Am Körper ─ Stelle ────► 3D-Ansicht (Stelle gewählt) ─► Wo · Was · Wie stark ─► ＋ Mehr Angaben
        ├─ Letzte Tage ───────────► Alle Tage
        └─ Wirkungen ─────────────► Mehr › Wirkungen
Mehr ───┬─ Arzttermin ────────────► Termin · Das sage ich · Fragen ─► Blatt für den Arzt (Drucken/PDF, Teilen)
        ├─ Befunde ───────────────► Vergleich · Wert-Verlauf
        ├─ Wirkungen · Ausprobieren
        ├─ Armband & Schlaf ──────► Zepp/Amazfit-Import · Apple Health
        └─ Einstellungen: Felder anpassen · Erinnerungen · Daten & Sicherung (mit „Alle Einträge“) · Lizenzen · Abmelden
```
(D-028: die Vorgeschichte ist ausgeblendet, ihre Daten bleiben gespeichert.)

### 1.3 Seitenaufbau (für jede Seite gleich)

- **Kopf:** Titel links (28 px, fett). Höchstens **ein** Knopf rechts. Kein farbiges Band, keine zweite Zeile außer wo unten genannt.
- **Inhalt:** Karten untereinander, Abstand 12 px, Seitenrand 16 px.
- **Unten:** Tab-Leiste. Fenster („Sheets“) kommen von unten, mit Griff, Titel, ✕, großem „Fertig“.
- **Leer-Zustand:** jede Karte sagt in einem Satz, was hier erscheint, und bietet den einen passenden Knopf.

### 1.4 Aussehen (Design-System, eine Datei)

- **Helles Design (D-022, ersetzt das dunkle D-016):** Fläche `#f1f2f9`, weiße Karten mit weichem Schatten,
  Kopfband Violett `#5559c6` → Blau `#6fa0de`, Schrift dunkelblau `#1f2b4d`, Überschriften in Handschrift
  (Shantell Sans), Fließtext Nunito. Werte und Dateien: [DESIGN.md](DESIGN.md).
- Bewertungen: links gut (grün), rechts schlecht (rot) (D-035 ersetzt D-021, `levelLook.ts`).
- Ausnahmen: die 3D-Bühne bleibt dunkel; Druck und Export schwarz auf weiß.
- **Eine** Stil-Datei `src/styles/app.css` mit Abschnitten (Grundlagen · Rahmen · Bausteine · Seiten) ist das
  Ziel von **S1**; das ist noch **offen** (heute gut 30 Dateien in `src/styles/`, Reihenfolge in `index.css`).
  Vorgeschlagen ist es als Paket B14 „CSS-Konsolidierung“ der Ordner-Durchsicht.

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

**Vorgeschichte** (neu, K1b/K1c)
| # | Element | Inhalt |
|---|---|---|
| 1 | **3D-Figur** | Markierungen für frühere Ereignisse (eigene Farbe, z. B. violett); 2D als Rückfall |
| 2 | **Zeitachse** | alle Ereignisse nach Jahr, auch die **ohne Körperstelle** (die erscheinen nur hier): „ca. 2018 · Schulter rechts · Verletzung · eigene Angabe, nicht bestätigt · 3 Dokumente“ (Aufbau einer Zeile, keine echten Daten) |
| 3 | **Ereignis-Fenster** | Typ (Verletzung · Operation · Erkrankung · Untersuchung · Behandlung) · Körperstelle + Seite (optional) · Beginn und Ende mit **Genauigkeit** (Tag · Monat · Jahr · „ca.“) · Status (aktiv · abgeheilt · chronisch · unbekannt) · Quelle (Patient · Arzt · Dokument) · Verifikation (ärztlich bestätigt · nicht bestätigt) · Titel · Notiz · verknüpfte Befunde und Dokumente (verknüpft, nicht kopiert) |
| 4 | **Knopf** | „＋ Ereignis hinzufügen“ → Typ → Stelle (oder „keine Stelle“) → Wann (mit Genauigkeit) → Titel → Quelle → optional Dokumente |

Patientenangabe, ärztlich bestätigter Befund und Vermutung sind **immer sichtbar getrennt** (Kennzeichen an jedem Ereignis).

### 2.4 Arzt

| # | Element | Inhalt |
|---|---|---|
| 1 | **Kopf** | „Arzt“ · darunter nächster Termin („Do., 11. Dez., Dr. …“ oder „Termin eintragen“) |
| 2 | **Meine Fragen** | Liste, hinzufügen, abhaken; landet oben im Bericht |
| 3 | **Bericht** | Vorschau „Auf einen Blick“ (fertig, C1) · Zeitraum 14/30/90 T · Drucken/PDF · Als Datei · Text kopieren · Anhang auf Wunsch |
| 4 | **Auswahl & Vorschau** (Etappe 3, Tor G3) | vor dem Export wählen: Zeitraum, Inhalt (Bericht · Befunde · Vorgeschichte), Vorschau. **Online-Freigabe an Ärzte (A1) erst nach Tor G5** (Masterplan, Etappe 3 „Nicht tun“). |

### 2.5 Mehr

| Gruppe | Zeilen |
|---|---|
| **Gesundheitsdaten** | Befunde (Labor) · Armband & Schlaf · Wirkungen · Ausprobieren |
| **Einstellungen** | Felder anpassen · Erinnerungen · Daten & Sicherung · Abmelden |

**Befunde** (L1): oben Liste der Befunde (Datum · Labor · Zahl der Werte · „3 auffällig“). Darunter **Vergleich**:
Tabelle Wert · Mai · Nov · Pfeil (besser/schlechter/gleich) · Referenz des Labors · eigener Kommentar;
Filter „nur auffällige / nur veränderte / alle“; Gruppen (Leber, Blutfette, Eisen, Blutbild, Niere, Schilddrüse, Vitamine, Sonstige).
Wert antippen → Kurve über alle Befunde mit Referenzband. Einlesen: Befund-Datei oder Tabelle (CSV).
Nicht vergleichbare Werte (z. B. eGFR mit neuer Formel) sind gekennzeichnet.

**Armband & Schlaf:** Zepp/Amazfit-Export einlesen (gibt es schon), Apple-Health-Kurzbefehl. Prüfen (Etappe 3c): automatische Übernahme über Apple Health als Brücke (Zepp → Apple Health → Kurzbefehl), da Zepp keine offene Schnittstelle hat.

---

## 3. Daten (was neu ist)

| Neu | Form | Wo | Schritt |
|---|---|---|---|
| Vorgeschichte | `history: { id, type, regions?[], side?, start: { date, precision: 'day'\|'month'\|'year', approx? }, end?, status, source: 'patient'\|'doctor'\|'document', verified, title, note?, docIds[], labIds[] }[]` – bewusst so geschnitten, dass es später ein **HealthEvent** (Masterplan 3a) wird | wie `labs` als ID-Liste im Meta-Dokument, Sync mit Merge nach ID | K1b |
| Dokumente | Datei (Foto/PDF, ≤ 10 MB) + `docs: { id, name, type, size, date, kind }[]` | Datei privat im vorhandenen KV hinter der Anmeldung, nie im Repository; Liste im Meta-Dokument. **Vorher Erklärung an den Eigentümer** (Masterplan 0.4: was, warum, Kosten, Risiko, Alternativen) | K1c |
| Freigaben | – | **nicht in Etappe 2** (erst nach Tor G5) | – |
| Bauch-Felder | `BodyObservation.zones?` | erledigt (B1) | – |

Alles neu ist **optional**; alte Daten bleiben lesbar (Migrationstest je Schritt).

---

## 4. Code-Aufbau (wohin was kommt)

| Bereich | Datei(en) |
|---|---|
| Reiter, Wege | `src/app/Nav.tsx` (3 Reiter, D-028), `src/app/router.ts` (`/`, `/data` oder `/verlauf` = Verlauf, `/body` oder `/koerper` = 3D-Ansicht, `/mehr`, `/mehr/arzt`, Unterseiten `/mehr/<sub>` und `/befunde`; alte Wege wie `/arzt`, `/doctor`, `/settings`, `/trends` leiten weiter) |
| Heute | `features/today/TodayPage.tsx` (nur Reihenfolge), `TodayOverview.tsx` (Kacheln, Liste), `DayCards.tsx` (ohne Schlaf/Energie) |
| Verlauf | `features/history/HistoryPage.tsx` |
| Körper | `features/history/BodyCard.tsx` (Verlauf › Am Körper), `features/body/BodyPage.tsx` (3D-Ansicht), `features/body/BodyFlow.tsx` (Wo · Was · Wie stark) |
| Arzttermin | `features/doctor/DoctorReport.tsx` unter Mehr (D-028); Auswahl & Vorschau später (Etappe 3) |
| Mehr | umgesetzt in `features/settings/SettingsPage.tsx` (Seite „Mehr“ und ihre Unterseiten, kein eigener Ordner `more/`); Befunde `features/labs/LabsPage.tsx` + `LabsCompare.tsx` |
| Fachlogik | `core/labs/compare.ts` (L1), `core/body/history.ts` (K1b) – je mit Unit-Tests |
| Aussehen | heute `src/styles/*.css` in der Reihenfolge von `index.css`; Ziel `src/styles/app.css` (S1, offen, Paket B14) |

---

## 5. Reihenfolge Etappe 2 (Masterplan-Reihenfolge; jeder Schritt: Entwurf → Freigabe → Bau → Tests → Staging → „#NN freigeben“ → live)

| Schritt | Masterplan | Was | Abnahme |
|---|---|---|---|
| ✅ H2 | 1 | Heute aufräumen (ein Datum, Kacheln oben, Eintragen darunter) | live (#53) |
| ⏳ #56 | – | Tab-Leiste gleich breit; 3D startet in 3D und zeigt Ladefehler | wartet auf Freigabe |
| ✅ **K1a** | 2 | **Körper › Jetzt** (live, #56) wie 2.3 (3D sicher sichtbar, Stellen-Fenster, Zeitraum, häufigste Stellen) und Umschalter Jetzt/Vorgeschichte | Test: Stelle → Fenster → eintragen |
| ✅ **K1b** | 2 | **Vorgeschichte** (live, #56; Dokumente folgen mit K1c): Datenmodell `history` (mit Genauigkeit, Quelle, Verifikation), Zeitachse, Markierungen am Körper, Ereignis anlegen/bearbeiten | **Tor G1**: alte Verletzung mit ungefährem Datum erscheint in Zeitachse und Körper; Ereignis ohne Stelle nur in der Zeitachse; Quelle sichtbar; Unit- und Browser-Tests; Migrationstest |
| ✅ **K1c** | 2 | **Dokumente** (live mit #64; Speicher A = vorhandener KV, Entscheidung des Eigentümers 01.12.) an Ereignissen (Foto/PDF), Befunde verknüpfen | nach Erklärung und Zustimmung; Datei nur nach Anmeldung abrufbar (Test) |
| ✅ **N1** | 3 | **5 Reiter** (live, #56) Heute · Verlauf · Körper · Arzt · Mehr; „Mehr“ mit Befunden, Armband, Wirkungen, Ausprobieren, Einstellungen; alte Links leiten weiter | jede Seite aus 1.2 in ≤ 2 Tipps; Test je Reiter |
| ✅ **L1** | (Wunsch) | **Mehr › Befunde** (live, #56): Vergleich zweier Befunde wie 2.5 | Mai/Nov (synthetisch nachgebaut) korrekt verglichen |
| **S1** (offen) | – | Aussehen: alle Stil-Dateien → `app.css`, ohne sichtbare Änderung; vorgeschlagen als Paket B14 (erst Bild-Sicherheitsnetz, dann tote Regeln, dann zusammenführen) | Bildvergleich aller Seiten vorher/nachher |
| ✅ **V2** | 3 | **Verlauf** wie 2.2 | Test: Zeitraum, Kurven, Tag öffnen |
| ⏳ **D-028** | 3 | **3 Reiter** Heute · Verlauf · Mehr (Branch `claude/drei-reiter`, Schritte 1–5): Vorgeschichte ausgeblendet, Arzttermin unter Mehr, Verlauf neu (Kalender, Streifen), Körper in den Verlauf (3D bleibt), Eintragen Wo · Was · Wie stark | Browser-Tests `e2e/drei-reiter.spec.ts` (Rundgang, alte Adressen, 3D in 3 Schritten); wartet auf Freigabe |
| **R1-08 · R2-07 · R2-05 · R2-04** | 4 | Sicherheitsnetz: CI als Merge-Bedingung, feste Feld-Schlüssel, wöchentlicher Export nach außen, Health-Eingang härten | je eigener Test; **Tor G1**: Export und Wiederherstellung mit synthetischen Daten geprüft |

Danach: **Tor G1** prüfen → Etappe 3 (HealthEvent, Arzt-Demonstrator, Native-Entscheidung) laut Masterplan.
Armband-Automatik (Zepp → Apple Health → Kurzbefehl) ist eine Infrastrukturfrage und kommt mit Etappe 3c (native App).

## 6. Warum es bisher durcheinander ging – und was jetzt anders ist

| Bisher | Ab jetzt |
|---|---|
| Wünsche einzeln umgesetzt, ohne Gesamtbild | dieser Bauplan ist das Gesamtbild; jede Änderung muss hineinpassen |
| drei Designs übereinander, viele Stil-Dateien | ein Design (D-022, [DESIGN.md](DESIGN.md)); eine Datei folgt mit S1 |
| Fertiges lag in PRs, für den Eigentümer nicht sichtbar | jeder Schritt endet live; der Eigentümer sieht vorher ein Bild |
| zwei KIs bauten gleichzeitig an „Heute“ | eine KI baut (Claude), Codex prüft nur (Masterplan W1) |
| Fehler auf dem Handy blieben unsichtbar (3D) | Ladefehler werden angezeigt; Staging-Prüfung mit Anmeldung vor jedem Release |

## 7. Offener Stand

- **#56** (live seit 01.12.): Tab-Leiste gleich breit; 3D startet wieder in 3D und zeigt Ladefehler; MASTERPLAN und dieser Bauplan;
  dazu auf Wunsch des Eigentümers („mach weiter“) **K1a** Körper › Jetzt, **K1b** Vorgeschichte, **L1** Befunde-Vergleich, **N1** fünf Reiter.
  Tor G1 (Teil Vorgeschichte): ungefähres Ereignis erscheint in Zeitachse und am Körper, Ereignis ohne Stelle nur in der Zeitachse, Quelle sichtbar – Unit-, Migrations- und Browser-Tests grün.
- **B2** (Rückmeldung 01.12. nach dem Test): Beschwerde genau beschreiben nach SOCRATES – Seit wann (Datum/Uhrzeit, „ungefähr“, „wie zuletzt“), plötzlich/allmählich, Anlass, Verlauf (dauerhaft/kommt und geht + Dauer, Tageszeit), schlimmer bei/besser durch, Ausstrahlung, Begleitbeschwerden. Neue Felder an `BodyObservation` optional.
- **Rückmeldung 01.12. (Test):** Arzt-Reiter, 3D- und 2D-Figur, Verlauf gefallen nicht. Recherche zu freien Bausteinen siehe UEBERSICHT Abschnitt 9; daraus folgen A2 (Arzt), K2 (2D-Karte), K3 (3D), V2 (Verlauf mit uPlot).
- **A2 Arzt** (Rückmeldung 01.12.: „Arzt-Reiter sehr schlecht“): Termin oben mit Countdown und „bei wem“; „Was ich sagen will“ (Beschwerden mit an wie vielen Tagen, zuerst am, Trend; Körperstellen mit seit wann und allen B2-Angaben; auffällige Befunde; Fragen als Liste zum Abhaken); Bericht 14/30/90 Tage mit Drucken/PDF, Teilen, Text; Einstellungen eingeklappt; Vorgeschichte im Bericht (abschaltbar).
- **K2 2D-Figur:** flache Karte wie ein ärztlicher Schmerzbogen – vorne und hinten nebeneinander, Formen aus „body-muscles“ (Apache-2.0), 89 Flächen auf unsere stabilen Regionen abgebildet (`core/body/muscleMap.ts`), Tipp-Punkte für kleine Stellen. Der Umschalter Vorne/Hinten/Rechts/Links gilt nur noch für 3D.
- **V2 Verlauf:** Kopf mit 7/30/90 Tagen; Kurven mit uPlot (MIT, eigener Lade-Teil) für Befinden, Beschwerden (stärkste oder einzeln), Schlaf, Energie, Schritte; Antippen zeigt den Tag in allen Kurven und „Tag öffnen“; „Was auffällt“ höchstens 3 mit Weg zu allen Wirkungen; Wochenrückblick montags oben; Tage/Monat wie bisher.
- **K3 3D, Schritt 1:** Aussehen „digitaler Zwilling“ (türkis, leuchtender Rand, Ring am Boden), Beschwerden leuchten in ihrer Stärke-Farbe (Fehler behoben: Farben kamen als `rgb(a b c)` an und waren in 3D immer weiß), weniger Knöpfe (Ebenen Körper · Muskeln · Knochen · Beides, Zoom am Bild, Hinweis blendet aus). Lizenz: Oberfläche BodyParts3D CC BY 4.0; Muskeln/Knochen Écorché CC BY-SA 4.0 (Weitergabe unter gleicher Lizenz – vor einem Verkauf klären).
- **K3 Schritt 2:** Vorne/Hinten/Rechts/Links und 3D/Flach als Knöpfe im Bild (über der Figur nur noch die Ebenen-Leiste); Namensschild an der gewählten Stelle, wandert beim Drehen mit.
- **K1c Dokumente:** Erklärung gegeben (A KV · B R2-EU · C nur Gerät), Eigentümer wählte **A**. Fotos/PDF an Ereignissen der Vorgeschichte; Worker `/api/file` (nur nach Anmeldung, nur JPEG/PNG/WebP/HEIC/PDF mit passendem Inhalt, ≤ 10 MB, `file:<id>` im KV mit Metadaten); App verkleinert Fotos auf 2000 px; Angaben `docs[]` im Meta-Dokument (Sync je ID); Abbrechen löscht frisch Hochgeladenes, Entfernen erst beim Speichern. Geprüft mit Worker-Tests, Browser-Test und lokal in workerd (wrangler dev).
- **Rückmeldung 02.12.:** morgens Kopfweh & Co. nicht mehr anwählbar → Morgen fragt „Wie fühlst du dich nach dem Aufstehen?“ (neues Feld „Befinden beim Aufstehen“, 1–5) und zeigt die Beschwerden direkt („Beschwerden nach dem Aufstehen“), mit genauen Angaben (B3).
- **Rückmeldung 02.12. (später):** eine Richtung für jede Bewertung – links schlecht (rot), rechts gut (grün), auch Beschwerden (●●●● … ○) und die Körper-Stärke 10 … 0 (D-021, Auswahl des Eigentümers); Gefühle am Morgen; schmale Speichern-Leiste ohne Abschneiden; 3D: Zeile „Leuchtet (Zeitraum): …“ und dezenter Boden-Ring.
- **Prüfung #64 (2 Runden, Workflow):** 11 + 7 bestätigte Funde behoben (u. a. Scrollsperre, verwaiste Uploads auch bei Zurück-Geste, Dateinamen mit Emoji, Tagebuch-Tag 4 Uhr inkl. Zeitumstellung, „seit“ nur bei anhaltender Beschwerde, Escape bei Bestätigungsfrage).
- **Nächste Schritte:** S1 eine Stil-Datei (Paket B14) → Sicherheitsnetz (R1-08 · R2-07 · R2-05 · R2-04) → Tor G1 prüfen (erst Erklärung an den Eigentümer, Masterplan 0.4).
- **Rückmeldung 04.12. (D-026):** Morgen mit „Gleich aufgestanden?“ direkt unter der Aufwachzeit, Aufstehzeit mit +10/+20/+30 Min/+1 Std und berechneter Liegedauer („30 Min liegen geblieben“ in „Mein Tag“, Verlauf, Wirkungen), „Was hast du als Erstes gemacht?“ mit eigener Angabe; Abend mit optionalem Block „Dein Tag“ (Art des Tages, draußen/Tageslicht, Gläser Wasser; Bewegung bleibt bei „Was ist passiert?“ und den Einflüssen).
- **02.12.:** helles Design (D-022) ersetzt das Nacht-Design; Bewertungen links schlecht, rechts gut (D-021); Stimmung Mittag/Abend getrennt und „stark“ statt „schwer“ (D-023).
- **Hinweis Regionen:** Schlüsselbein und Schulterblatt gehören zur Stelle „Schulter“ (wie bei den 3D-Knochen, `skeletonRegions.ts`). Eine eigene Region käme nur mit 2D-Form und 3D-Anker (D-017).
- **Masterplan W1–W6**: Entscheidungen des Eigentümers offen (Vorschläge im Masterplan, Abschnitt 5).
- **Befunde Mai + Nov 2026**: Datei liegt beim Eigentümer (nicht im Repository). Einlesen: Einstellungen → Befunde → Datei einlesen.
- Eigentümer-Aufgaben: GitHub Pages abschalten · Cloudflare-Git-Verknüpfung „tracking-app“ trennen · alte PRs #16, #24, #45, #50 schließen.
