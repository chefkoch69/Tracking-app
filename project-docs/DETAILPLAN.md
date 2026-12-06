# Detailplan – Soll je Funktion, Lücken, Umsetzungspakete

Stand: 06.12.2026, geprüft gegen den Code auf `12b48df` (live) und im Browser (390 px, feste Uhrzeiten, nur synthetische Daten). Entscheidung: **D-040**.

## 1. Zweck und Benutzung

Dieses Dokument legt für **jede Funktion** der App fest, wie sie sich verhalten soll. Es gilt das Soll, nicht der heutige Stand. Wer eine Funktion baut oder ändert, prüft sie gegen ihren Eintrag hier und gegen die Querschnitts-Regeln (Abschnitt 2). Jede **neue Funktion** bekommt vor dem Merge einen Eintrag in Abschnitt 3 (Soll und Status). Wer eine Regel ändern will, braucht dafür eine Entscheidung in [DECISIONS.md](DECISIONS.md). Lücken (Abschnitt 4) werden nur über die Umsetzungspakete (Abschnitt 5) geschlossen, und zwar in deren Reihenfolge. Ist eine Lücke geschlossen, wird ihr Status in Abschnitt 3 auf „ok“ gesetzt und in der [Roadmap](ROADMAP.md) nachgewiesen. Bei Widerspruch gilt: ausdrückliche Anweisung des Eigentümers, dann AGENTS.md, dann dieses Dokument, dann ältere Pläne.

**Schwere:** *daten* = kann Falsches speichern oder Daten verlieren · *störend* = nervt oder blockiert den Ablauf · *klein* = Wortlaut, Aussehen, selten.
**Zentrale Dateien** (AGENTS.md): `core/model/types.ts` (types), `state/store.tsx` (store), `core/model/syncMerge.ts` (syncMerge), `scripts/worker-template.js` (worker), `features/today/DayCards.tsx` (DayCards).

## 2. Querschnitts-Regeln

Jede Regel ist prüfbar. Wo „Test“ steht, gehört der Fall in einen Unit- oder e2e-Test. Beispiele nur mit erfundenen Werten. Dass die Regeln automatisch geprüft werden und in PR-Vorlage und Wortliste stehen, fehlt noch: Lücken QS-17, QS-18, QS-20.

### 2.1 Zeitmodell

- **QR-01 Tagebuch-Tag.** Ein Tag läuft von 04:00 bis 04:00 (`diaryDay`). Was um 01:30 am Montag eingetragen wird, gehört zu Sonntag. Den Kalendertag benutzen nur Arzttermin, Blutabnahme, Dokument-Datum, Dateinamen und Wetter. Test: Eintrag Mo 01:30 → Tag So.
- **QR-02 Zeitpunkt = gewählte Uhrzeit.** Ein Eintrag trägt den Zeitpunkt, den der Mensch gewählt hat, nie die Speicherzeit. Der Tag folgt aus diesem Zeitpunkt. Test: Morgen um 14:00 nachgeholt mit „aufgestanden 07:20“ → Morgen-Beschwerden zählen zum Morgen.
- **QR-03 Grenze sichtbar.** Fällt eine Wahl („vor 2 Std“, „um …“) über 04:00 in den Vortag, steht das vor dem Speichern da: „zählt zu So 06.12.“.
- **QR-04 Tageswechsel bei offener App.** Bleibt die App über 04:00 offen, springen Heute und Verlauf beim nächsten Minuten-Takt oder beim Zurückkehren in die App auf den neuen Tag. Ein angefangener Entwurf bleibt dem alten Tag zugeordnet und sagt das.
- **QR-05 Zeitumstellung.** Dauern werden aus Zeitstempeln berechnet. Eine Uhrzeit, die es nicht gibt (Umstellung im Frühjahr), gilt eine Stunde später. Eine doppelte Uhrzeit (Herbst) gilt als die erste. Beides zeigt einen Hinweis, und zwar bei allen Uhrzeit-Eingaben, nicht nur in der Tagesansicht.
- **QR-06 Zeitzone.** Tage und Momente werden in einer festen Heimat-Zeitzone berechnet (Entscheidung ENT-02). Bis dahin gilt die Zeitzone des Geräts.
- **QR-07 Grenzen aus einer Quelle.** Tagesgrenze 04:00, Abendbeginn 18:00 und „Morgen wird bis 15:00 vorgeschlagen“ stehen als Konstanten in `core/diary/moments.ts`. Jede Stelle liest sie dort. Test: grep-Test findet keine zweite Zahl 17/18 für den Abend.

### 2.2 „jetzt“

- **QR-08 „jetzt“ überall, wo es stimmen kann.** Jede Frage nach einer Ereignis-Uhrzeit bietet „jetzt“ an, wenn der Eintrag **live** ist. Ereignis-Uhrzeiten sind: aufgewacht, aufgestanden, Handy weggelegt, Beginn und Ende einer Aktivität, „Seit wann“ (Uhrzeit), die Leiste „um …“ und das Zeitfeld eines Eintrags. Live heißt: heutiger Tagebuch-Tag, keine feste Uhrzeit aus der Tagesansicht, kein Nachtfeld der letzten Nacht, gewählter Zeitpunkt höchstens 30 Min von jetzt.
- **QR-09 Nie „jetzt“** bei geplanten Zeiten (Wecker, Arzttermin, Erinnerungszeiten, Baukasten-Zeitplan) und nie, wenn schon ein Armband-Wert da ist (dann „ersetzen?“).
- **QR-10 Einzige Tageszeit-Grenze.** Nur die Morgen-Felder (Aufwachzeit, Aufgestanden um) bieten zwischen 00:00 und 03:59 kein „jetzt“, weil der Morgen sonst zum Vortag gehören würde (ENT-01 kann 03:00–03:59 freigeben). Sonst gibt es keine Fenster wie „04–10“ oder „ab 20 Uhr“. Das ersetzt D-039 (3) im Teil Tageszeit.

  | Prüfzeit (heute) | 03:59 | 04:00 | 09:59 | 10:00 | 11:30 | 14:00 | 17:59 | 18:00 | 22:30 | 01:30 |
  |---|---|---|---|---|---|---|---|---|---|---|
  | Aufwachzeit, Aufgestanden um | – | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | – |
  | Handy weggelegt um | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt |
  | Wecker gestellt auf | – | – | – | – | – | – | – | – | – | – |
  | Aktivität, Seit wann, „um …“ | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt | jetzt |

- **QR-11 Keine Zukunft.** Eine Ereignis-Uhrzeit nach jetzt zeigt „liegt in der Zukunft“ und sperrt „Speichern“. Chips, die nach jetzt landen würden („+1 Std“, „vor …“ in die Zukunft, Datum nach heute), sind ausgegraut. Geplante Zeiten sind ausgenommen. Test je Eingabe-Ort.

### 2.3 Vorbelegungen und Startwerte

- **QR-12 Nur Gewähltes wird gespeichert** (D-039 (1)). Ein Startwert bestimmt nur, wo ein Rad oder −/+ beginnt. Ein Tipp auf ein leeres Uhrzeitfeld setzt den Startwert sichtbar, zählt in „Speichern (n)“ und lässt sich mit ✕ entfernen. Beim Laden, Wechseln oder Speichern wird nie etwas still gesetzt.
- **QR-13 Startwerte** (gerundet auf 5 Min, nie nach jetzt):

  | Feld | heute (live) | beim Nachtragen |
  |---|---|---|
  | Aufwachzeit | Wecker des Vorabends, wenn ≤ jetzt; sonst eigene letzte, wenn ≤ jetzt; sonst jetzt | Wecker → eigene letzte → 07:00 |
  | Aufgestanden um | jetzt, wenn keine Aufwachzeit oder jetzt > Aufwachzeit + 60 Min; sonst Aufwachzeit + 10 Min | Aufwachzeit + 10 → eigene letzte → 07:30 |
  | Handy weggelegt um | 18:00–03:59: jetzt; sonst eigene letzte → 23:00 | eigene letzte → 23:00 |
  | Wecker gestellt auf | immer 08:00 | immer 08:00 |
  | Aktivität Beginn | jetzt − letzte Dauer dieser Aktivität, sonst jetzt | leer (Uhrzeit wählen) |
  | Geschlafen (Std) | eigener letzter Wert → aus Handy- und Aufwachzeit → 7 Std | gleich |
  | Messwerte | eigener letzter Wert, sonst Standard (RR 120/80, Puls 70, Temp. 36,8) – unsichtbar bis zum Tipp | gleich |

- **QR-14 Startwerte hängen an der stabilen Feld-ID** der Vorlage (D-003), nicht am angezeigten Namen. Umbenennen ändert das Verhalten nicht.
- **QR-15 Keine fachliche Vorauswahl.** Auslöser, Gefühle, „Seit wann“, Stärke und Ort starten leer. Jede Wahl lässt sich mit einem zweiten Tipp zurücknehmen.
- **QR-16 „wie zuletzt“.** Wo es eine Wiederholung gibt (Beschwerden, Aktivität, Medikament), steht „zuletzt: …“ antippbar da. Ein Tipp übernimmt den Wert sichtbar, gespeichert wird erst mit „Speichern“.
- **QR-17 Plausibel.** Messwerte außerhalb fester Grenzen (z. B. Puls > 250, Blutdruck oben ≤ unten) fragen „Stimmt das?“ statt still zu speichern.

### 2.4 Nachtragen

- **QR-18 Nachtragen** heißt: früherer Tag oder Zeitpunkt mehr als 30 Min von jetzt. Das Datum steht im Kopf und auf dem Speichern-Knopf („Für Di 01.12. speichern“). Es gibt kein „jetzt“ und kein „vor …“, und die Wörter „heute“ oder „gerade“ kommen nicht vor.
- **QR-19 Keine erfundene Uhrzeit** (D-039 Teil 2). Ereignisse beim Nachtragen brauchen eine gewählte Uhrzeit. „Speichern“ bleibt gesperrt, bis sie gewählt ist. Es gibt kein stilles 12:00 und keine Uhrzeit aus der Scrollstelle. Tageswerte ohne Uhrzeit (Schlafdauer, Energie, Tagesstimmung) sind ausgenommen.
- **QR-20 Gewähltes bleibt.** Nach dem Speichern bleiben der gewählte Tag und die gewählte Uhrzeit stehen. Die Rückmeldung nennt sie: „Gespeichert · Di 01.12. 20:00“.
- **QR-21 Heutiger Bezug nur heute.** Hinweise wie „in 1–2 Std frage ich nach“, „Arzttermin in 3 Tagen“ oder „läuft seit …“ erscheinen nur am heutigen Tag.

### 2.5 Rückgängig und Löschen

- **QR-22 Eine Rückgängig-Leiste** (`components/UndoBar.tsx`, D-034) für Speichern, Ändern und Löschen. Sie steht mindestens 6 s da. „Rückgängig“ stellt genau den vorherigen Stand her, einschließlich der Tageswerte, die derselbe Tipp gesetzt hat. Ein Formular bekommt dabei seine Eingaben zurück.
- **QR-23 Löschen** eines einzelnen Eintrags, Werts oder einer Frage geschieht ohne Rückfrage, aber mit Rückgängig. Eine Rückfrage gibt es nur bei Massenänderungen. Sie nennt Namen und Anzahl.
- **QR-24 Massenänderungen** (Sicherung einlesen, Alles löschen, Tracker löschen, zusammenführen oder archivieren, Vorlagen-Abgleich, Autokorrektur) schreiben vorher einen Wiederherstellungspunkt **auf dem Gerät**. Danach steht 30 s „Rückgängig“ da, und unter Mehr › Daten & Sicherung gibt es dauerhaft „Stand vor … zurückholen“. Online sagt die Rückfrage „auf allen Geräten“.
- **QR-25 Nichts still ändern.** Hintergrund-Aufgaben (Autokorrektur, Armband, Wetter, Vorlagen-Abgleich) ändern keinen Eintrag, den der Mensch gesetzt hat. Sie machen höchstens einen Vorschlag. Selbst Eingetragenes gewinnt gegen das Armband (ENT-05).

### 2.6 Entwürfe

- **QR-26 Angefangenes übersteht alles außer Speichern und Verwerfen.** Entwürfe liegen je Gerät dauerhaft in `localStorage` unter `byot:drafts` und werden nicht abgeglichen. Der Schlüssel ist Seite + Tag + Moment bzw. Formular + Eintrags-ID. Test: Formular füllen, Seite neu laden → Eingaben stehen noch da.
- **QR-27 Verlassen mit Eingaben.** Fenster (✕, Hintergrund, Wischen, Escape, „‹ Etwas anderes“) und Seiten (Zurück, Reiter) fragen bei ungespeicherten Eingaben: **„Eingaben verwerfen?“ [Verwerfen] [Weiter bearbeiten]**. Ausnahme ist der Composer auf Heute, weil sein Entwurf ohnehin bleibt. Formulare setzen `data-dirty`. Auto-Update und Anmelde-Weiterleitung warten, solange es gesetzt ist.

### 2.7 Sync und Offline

- **QR-28 Erst lokal.** Speichern wirkt sofort auf dem Gerät. Offline steht „wird übertragen, sobald du online bist“. Es geht nichts verloren.
- **QR-29 Feiner Abgleich.** Änderungen an verschiedenen Feldern desselben Tags, Profils oder Trackers werden zusammengeführt. In die Konfliktliste kommt nur dasselbe Feld, das auf zwei Geräten verschieden geändert wurde, und dort lässt sich wählen.
- **QR-30 Was abgeglichen wird:** jede Antwort über die Gesundheit und jede Entscheidung des Eigentümers (auch „Nachfrage weggeklickt“, „Später“ der SetupCard, Status für Erinnerungen). Auf dem Gerät bleibt nur Bedien-Gedächtnis: Entwürfe, Scrollstelle, Auf- und Zugeklappt, Hinweis-Zähler, gewählter Zeitraum.
- **QR-31 Zustand sichtbar.** Kopf und Mehr-Zeile zeigen „gespeichert“, „offline – wird übertragen“, „Störung“ oder „Konflikt“. Wenn das nicht stimmt, steht dort nie „online gespeichert“.

### 2.8 Leere Zustände und Tagesstatus

- **QR-32 Leer heißt erklärt.** Eine Liste oder Karte ohne Daten sagt in einem Satz, was hier erscheinen wird, und bietet einen Knopf zum ersten Eintrag an. Ohne Wert steht kein Vergleichstext („– · kein Vergleich“ entfällt), und leere Karten fallen weg.
- **QR-33 Ein Tagesstatus.** `dayStatus(day)` in `core/diary/` liefert `leer | nurTageswerte | eingetragen | abgeschlossen` und die offenen Momente. Kalender, Alle Tage, „Mittag offen“, Erinnerungs-Karte, Push-Ruhe und die Zahl am App-Symbol benutzen nur diese Funktion.

### 2.9 Barrierefreiheit und Darstellung

- **QR-34 Tippflächen** sind mindestens 44 × 44 px, auch Chips, Stufen, Zeilen-Links und Kalenderzellen. Test: e2e misst alle Knöpfe einer Seite.
- **QR-35 Schrift.** Eingabefelder haben mindestens 16 px (sonst zoomt iOS), übrige Texte mindestens 13 px.
- **QR-36 VoiceOver.** Zeichen-Knöpfe (＋, −, ✕, ‹ ›) haben einen sprechenden Namen mit Feldnamen („Puls erhöhen“). Gewählte Chips melden ihren Zustand.
- **QR-37 Farbe und Richtung.** Gut steht links und grün, schlecht rechts und rot (D-035). Farbe trägt nie allein die Bedeutung. Es gibt nur das helle Design (D-022), also wird nur hell geprüft.
- **QR-38 Formate.** Datum „So 06.12.“, Uhrzeit „07:40“, Dauer „7 Std 15 Min“, Dezimalkomma („36,8“, „71,5“).
- **QR-39 Tipp-Budget** ab offener App auf Heute, zu jeder Tageszeit: Beschwerde „sehr leicht“ jetzt höchstens 3 Tipps · Beschwerde in Stufe s höchstens 2 + s · „wie zuletzt“ 3 · „Keine Beschwerden“ 2 · nur Schlafqualität 2 · **Aufgestanden „jetzt“ um 11:30: 2** · Favorit Essen/Medikament 2 · Abend Tagesstimmung + Tag abschließen 3 · Nachfrage „Alles gut“ 1 · Arzt-Frage 3 + Text. Jede Zeile ist ein e2e-Ablauf mit Tipp-Zähler. Ein Budget wird nur per Entscheidung höher.

### 2.10 Datenschutz

- **QR-40** Keine Gesundheitsdaten in Mitteilungstexten, Dateinamen, Adressen, Protokollen oder an Dritte (das Wetter bekommt nur den Ort). Neue Daten an den Server stehen auf der Seite „Über die App › Datenschutz“. Zusammenhänge werden nie als Ursache dargestellt (D-009).

### 2.11 Wortliste

| Gemeint | Wort | nicht |
|---|---|---|
| das Haupt-Tagebuch | Tagebuch | Tracker |
| andere Sammlungen | Tracker (nur unter Mehr › Felder anpassen) | – |
| ein gespeicherter Zeitpunkt | Eintrag | Datensatz, Check-in |
| Morgen · Mittag · Abend | Moment | Check-in |
| für einen früheren Tag eintragen | Nachtragen | Bearbeiten |
| einen Eintrag verändern | Ändern | Bearbeiten, Editieren |
| Tabletten, Tropfen, Spray | Medikament | Medizin, Medikation |
| Wärmflasche, Hinlegen | Was hilft | Maßnahme (nur als Feldname) |
| Kopfschmerz, Übelkeit | Beschwerde | Symptom (nur im Arztblatt) |
| Formular leeren | Leeren | Zurücksetzen |
| ohne Speichern schließen | Verwerfen (bei Eingaben), sonst ✕ | Abbrechen neben ✕ |
| zurücknehmen | Rückgängig | Undo, Widerrufen |
| Armband-Daten | vom Armband (Apple Health) | Health-Sync |
| Online-Speicher | online gespeichert | D1, Datenbank, Revision |
| Datei für später | Sicherung | Backup, Export (außer CSV) |
| Zusammenhang | hängt zusammen, tritt zusammen auf | wirkt, wegen, verursacht (D-009) |
| Aufwachzeit | aufgewacht | Aufstehzeit |

Test: `wortliste.test.ts` prüft alle Texte in `src/features`, `src/components` und `src/app` auf die Spalte „nicht“, mit einer Ausnahmeliste.

## 3. Soll je Funktion

Je Funktion: Datei, Soll (prüfbar), Status. „ok“ heißt, dass das Soll heute erfüllt ist. Sonst stehen dort die Lücken-IDs aus Abschnitt 4. Die Querschnitts-Regeln gelten immer zusätzlich.

### A Heute (`#/`, `features/today/TodayPage.tsx`)

**A01 Kopf mit Tageswechsel** – `TodayPage.tsx`, `components/useDaySwipe.ts`
- „Heute“ bzw. Wochentag + Datum, ‹ ›, › ist heute gesperrt. Wischen auf dem Kopfband wechselt den Tag, „Zurück zu heute ›“ an früheren Tagen.
- Wechselt über 04:00 selbst auf den neuen Tag (QR-04). Zwischen 00:00 und 03:59 steht „zählt noch zu So 06.12.“.
- Status: A-06, A-07 (Tagesgrenze), QS-01, QS-07, QS-08.

**A02 Onboarding** – `features/today/Onboarding.tsx`
- Die Begriffe passen zur aktuellen Navigation. Vorgewählt sind nur „alle Bereiche“ und „Mittel“, Auslöser starten leer. Ein Schrittzähler „Schritt 2 von 6“ ist für VoiceOver lesbar.
- Status: A-23.

**A03 App startklar machen (SetupCard)** – `features/today/SetupCard.tsx`
- „Später“ wirkt 7 Tage und wird abgeglichen (QR-30). Zusammenführen und Erweitern schreiben einen Wiederherstellungspunkt und zeigen Rückgängig (QR-24).
- Status: A-24.

**A04 Beispieldaten-Banner** – `TodayPage.tsx`
- Erscheint nur bei Demo-Trackern ohne eigene Einträge. „Beispiele entfernen“ fragt nach.
- Status: ok.

**A05 Erinnerungs-Karten im Vordergrund** – `TodayPage.tsx`, `platform/reminders.ts`
- Für das Tagebuch öffnet „Jetzt eintragen“ den fälligen Moment oben in „Eintragen“, keine zweite Seite. „Später“ blendet bis zum Schlummer-Ende aus. Für bereits eingetragene Momente gibt es keine Karte (QR-33).
- Status: A-25, F-06.

**A06 Kacheln Schlaf · Energie · Beschwerden** – `features/today/TodayOverview.tsx`
- Ohne Wert steht nur „–“, ohne Vergleichstext. An früheren Tagen steht „zum Vortag“. Die ganze Kachel ist antippbar. Der Schlaf-Stepper startet nach QR-13.
- Status: A-13, A-26, A-28, A-30.

**A07 Richtungs-Hinweis** – `components/DirectionHint.tsx`
- Nur heute, höchstens 3× oder bis „Verstanden“ (D-035).
- Status: ok.

**A08 Karte „Eintragen“/„Nachtragen“ (Composer)** – `TodayPage.tsx`
- Der Status zeigt je Moment Uhrzeit oder „offen“ aus `dayStatus()` (QR-33). Vorgeschlagen wird der passende offene Moment. Nach „Fertig“ klappt der erledigte Reiter zu, der nächste offene geht auf.
- Nur Stimmung getippt zählt als eingetragen. Ein Entwurf je Tag und Moment bleibt erhalten (QR-26).
- Status: A-15, A-17, A-18, QS-03.

**A09 Rückmeldung nach dem Speichern (SavedCard)** – `features/entry/EntryPage.tsx`
- „Gespeichert · Uhrzeit (bei Nachtragen mit Datum) – Zusammenfassung · Rückgängig · Ändern“.
- „Rückgängig“ nimmt Eintrag **und** Tageswerte desselben Tipps zurück und stellt die Eingaben im Formular wieder her (QR-22).
- Status: A-04, B-19.

**A10 Moment Morgen** – `features/today/MomentCard.tsx`, `core/diary/moments.ts`
- Reihenfolge: Aufwachzeit → Aufstehen → Schlafqualität → Befinden → Beschwerden → Dazu eintragen.
- Gespeichert wird mit dem Zeitpunkt „aufgestanden“, falls gewählt, sonst mit der gewählten Uhrzeit, nie mit der Speicherzeit (QR-02). Es gibt eine Antwort „liege noch“ (krank im Bett).
- Status: A-05, QS-09, QS-15.

**A11 Aufwachzeit „Wann bist du aufgewacht?“** – `EntryPage.tsx` WakeControl, `core/diary/wake.ts`
- „jetzt“ am heutigen Tagebuch-Tag zu jeder Uhrzeit von 04:00 bis 23:59 (QR-10), kein Fenster 04–10. Startwert nach QR-13. Zukunft gesperrt.
- Wird mit „Speichern“ gespeichert, als Teil des Entwurfs, und lässt sich leeren und rückgängig machen (ENT-03).
- Ein Armband-Wert ist sichtbar („vom Armband“). Eigenes ersetzt ihn auf Nachfrage und bleibt dann eigenes (C-07).
- Status: A-01, A-02, A-03, B-01, B-28, C-07.

**A12 Aufstehen** – `features/today/GetUpControl.tsx`, `core/diary/getUp.ts`
- „Bist du gleich aufgestanden?“ Ja → Aufstehzeit = Aufwachzeit. Nein → „Wann bist du aufgestanden?“ mit „jetzt“ von 04:00 bis 23:59 (QR-10) und Chips „+10 Min · +30 Min · +1 Std“, wobei Chips nach jetzt ausgegraut sind.
- Startwert nach QR-13: um 11:30 ohne Aufwachzeit steht das Rad auf 11:30, nicht auf der Zeit von gestern. Tipp-Budget 2 (QR-39).
- Status: A-01, A-02, B-01, B-27.

**A13 Moment Mittag / Beschwerde (QuickCheck)** – `features/today/QuickCheck.tsx`
- Jeder Tipp erhöht die Stufe einer Kachel (sehr leicht → stark). Eine Stufe zurück geht mit einem Tipp (lange drücken oder „−“). „Keine Beschwerden“ und „wie zuletzt“ sind antippbar (QR-16).
- Status: A-16, A-31, B-32.

**A14 Stimmung und Gefühle je Moment** – `features/today/MoodFeelings.tsx`
- 5 Gesichter, Gefühle frei wählbar, nichts vorausgewählt (D-038). „＋ Eigenes“ öffnet eine Eingabezeile, kein `window.prompt`. Eigene Gefühle der letzten 60 Tage stehen als Chips da.
- Status: A-19, QS-14.

**A15 Beschwerde suchen oder anlegen** – `features/today/SymptomSearch.tsx`
- Findet vorhandene Beschwerden auch bei Tippfehlern, legt sonst eine neue in „Weitere Beschwerden“ an, ohne Dublette.
- Status: QS-14.

**A16 „Dazu eintragen“-Blöcke** – `features/today/ExtraBlocks.tsx`
- Die Blöcke speichern mit der Uhrzeit des Moments, und der Block nennt sie („wird um 07:20 gespeichert · andere Uhrzeit ›“).
- Status: A-05.

**A17 Moment Abend** – `MomentCard.tsx`, `EntryPage.tsx` DayMoodControl/LastMealLine
- Tagesstimmung ab 18:00. „Zuletzt gegessen“ bezieht sich auf den gezeigten Tag. „Handy weggelegt um“ bietet „jetzt“ immer, wenn der Eintrag live ist. Wecker immer 08:00, ohne „jetzt“, mit Antwort „kein Wecker“ (ENT-12).
- Status: A-08, A-09, A-12, A-27.

**A18 Essen und Medikament im Composer** – `features/today/ComposerBody.tsx`, `core/diary/favorites.ts`
- Favoriten-Chips „schon öfter“ mit einem Tipp, Speichern mit Rückmeldung und Rückgängig.
- Status: ok (Rückgängig über A09).

**A19 Was hilft (HelperCard)** – `features/today/HelperCard.tsx`
- „Hat es geholfen?“ wird je Maßnahme beantwortet. Ohne Antwort fragt Heute 1–3 Std später einmal nach, die Antwort ändert den vorhandenen Eintrag.
- Status: A-14, B-30.

**A20 Toilette / Messen (FieldsCard)** – `features/today/FieldsCard.tsx`
- Toilette nur mit Bristol 1–7 (ENT-13). Messwerte mit Uhrzeit, Plausibilitätsfrage (QR-17), Dezimalkomma.
- Status: B-29, C-04, B-35.

**A21 Aktivität im Composer** – siehe C01.

**A22 Laufende Aktivität** – `features/activity/RunningActivityBar.tsx`
- Nur heute: „Skifahren läuft seit 10:00 · 2 Std · Beenden“. Läuft eine Aktivität seit dem Vortag oder länger als 16 Std, fragt die Karte „noch?“ und bietet „bis …“ an, statt still zu beenden.
- Status: C-02, C-03, D-03, D-26.

**A23 Nachfrage nach dem Essen (FollowUpCard)** – `EntryPage.tsx`
- 30 Min bis 4 Std nach einer Mahlzeit, nicht nach reinen Getränken außer bei bekannten Auslösern. „Alles gut“ speichert mit Rückmeldung und Rückgängig. ✕ wird abgeglichen (ENT-14).
- Status: A-14.

**A24 Körper-Favoriten** – `TodayPage.tsx`
- Chips „★ Knie links · Schmerz“ öffnen den Körper-Eintrag mit Stelle und Merkmal. Beim Nachtragen gibt es keine stille 12:00 (QR-19).
- Status: A-10.

**A25 Beschwerden des Tages** – `TodayOverview.tsx`, `features/today/ComplaintNoteSheet.tsx`
- Liste je Beschwerde mit Stufen, „seit …“ und Notiz. „Alle im Verlauf ansehen“ hat mindestens 44 px.
- Status: A-22.

**A26 „Mein Tag“ / „Dieser Tag“** – `TodayPage.tsx` DayStory
- Ein Eintrag antippen öffnet ihn oben in „Eintragen“ zum Ändern. Ein spät eingetragener Morgen zeigt „eingetragen 14:00 · aufgestanden 07:20“.
- Status: A-29.

**A27 Tageswerte (DayCards)** – `features/today/DayCards.tsx` (zentral)
- Karten für Stimmung, Beschwerden, Schlaf, Energie, Messwerte und Notiz. Abend-Stimmung ab 18:00 (QR-07). Schlaf-Stepper nach QR-13. Ein Messwert mit Uhrzeit wird geändert, nicht doppelt angelegt. Messwert leeren hat Rückgängig.
- Beim Nachtragen über den Körper-Eintrag gibt es keine stille 12:00 (QR-19).
- Status: A-11, A-27, A-28, B-15, C-05, C-10, C-29, C-32.

**A28 Dashboard-Karten** – `features/today/DashboardCards.tsx`
- Andere Tracker als Karte, „Wert eintragen“, Reihenfolge anpassbar.
- Status: ok.

**A29 „Bisher heute“** – `TodayPage.tsx`
- Nur ohne Schnell-Tracker, Liste mit Rhythmus.
- Status: ok.

**A30 Tag abschließen** – `TodayPage.tsx` DayClose
- Nach dem Abend-Eintrag schlägt die App „Tag abschließen“ vor. Abgeschlossen heißt (ENT-07): Nicht Eingetragenes zählt in Auswertungen als „keine“, nur lesend. Verlauf und Erinnerungen zählen den Tag als eingetragen (QR-33).
- Status: A-20, D-07.

**A31 Wochenrückblick** – `features/history/WeekReviewCard.tsx`
- Montag (und Sonntag ab 18 Uhr) zeigt die ganze letzte Woche Mo–So, Sonntag vorher „diese Woche bis gestern“. Der Tag richtet sich nach dem Tagebuch-Tag.
- Status: A-21.

**A32 Laufende Versuche** – `TodayPage.tsx`
- „Titel · Tag 5“ → Ausprobieren. Nur heute.
- Status: E-18.

**A33 Arzttermin-Hinweis** – `TodayPage.tsx`
- 0–21 Tage vor dem Termin, nach Kalendertag, nur heute.
- Status: E-16, E-18.

### B Eintragen (`#/now`, Formulare, Körper)

**B01 Seite „Eintragen“** – `features/entry/EntryPage.tsx` MomentEntry
- Dieselben Momente, Fragen und Zeitregeln wie auf Heute (MomentCard, QuickCheck, WhenSelect). Ein Moment-Wechsel speichert nichts vom vorigen Moment mit.
- Abend-Stimmung, Aufwach- und Aufstehzeit gehören zum Tagebuch-Tag des gewählten Zeitpunkts. Startwerte und „jetzt“-Chips folgen dem gewählten Zeitpunkt.
- Status: B-02, B-03, B-12, B-13, B-21, B-22, B-23, B-24, QS-11.

**B02 Formular „Alle Felder“ / Eintrag ändern** – `features/entry/EntryForm.tsx`
- `?d=` am früheren Tag: Uhrzeit leer, Speichern gesperrt, bis sie gewählt ist. Ohne Angabe wird nicht gespeichert. Nach dem Speichern bleiben Tag und Uhrzeit stehen.
- „Abbrechen“ ist sichtbar. Verlassen mit Eingaben fragt nach (QR-27). Ein gelöschter Eintrag zeigt „gibt es nicht mehr“ statt eines leeren Formulars.
- Beim Ändern werden Details geleerter Beschwerden mit Hinweis entfernt, Körper und Notiz sind änderbar.
- Status: B-08, B-09, B-10, B-11, B-17, B-18, B-20, D-05.

**B03 WhenSelect (Speichern-Leiste)** – `features/entry/WhenSelect.tsx`, `core/diary/when.ts`
- Heute: „Jetzt · vor 15 Min · vor 30 Min · vor 1 Std · vor 2 Std · um …“. Eine Wahl über 04:00 zeigt „zählt zu …“. Zukunft gesperrt. Früherer Tag: nur „um …“, Pflicht. Eine feste Uhrzeit aus der Tagesansicht wird als „um 14:15“ gezeigt.
- Status: A-07, B-07, B-34, QS-16.

**B04 Erzählen (SpeakCard)** – `features/entry/SpeakCard.tsx`, `core/diary/speech.ts`
- Gespeichert wird zum gewählten Zeitpunkt. „aufgewacht“ setzt nur die Aufwachzeit, und nur „aufgestanden“ setzt das Ereignis, und zwar nur, wenn der Morgen offen ist. Ein Armband-Wert wird nur nach „ersetzen?“ überschrieben.
- Korrekturen je erkanntem Punkt bleiben, wenn Text angehängt wird.
- Status: B-04, B-05, B-06, B-36.

**B05 Beschwerde-Stufenzeile (CompactScale)** – `EntryPage.tsx`
- Ein zweiter Tipp nimmt die Stufe zurück. „zuletzt: leicht“ ist antippbar.
- Status: B-32.

**B06 QuickField** – `EntryPage.tsx`
- Frage, Hinweis, „zuletzt …“ und Fehlertext. Text in der Wortliste.
- Status: B-25.

**B07 Notiz je Beschwerde** – `components/NoteLine.tsx`
- „＋ Notiz“ → Zeile mit „Fertig“ (D-031), ✕ „Notiz entfernen“ mit einem Tipp.
- Status: B-37.

**B08 Details und „Seit wann“** – `components/AnamnesisEditor.tsx`
- Jede Wahl ist mit einem zweiten Tipp abwählbar. Die Uhrzeit hat ✕, „jetzt“ (live) und Zukunftssperre. Es gibt keine Vorbelegung vom letzten Eintrag.
- Status: B-14, B-26.

**B09 Feldtypen** – `components/fieldInputs.tsx`
- Zahl/Messung mit −/+ ab Startwert (QR-13), Komma-Eingabe. Stufen abwählbar. Von–bis mit „jetzt“, „vor …“, „hält noch an“, nur wenn live. Uhrzeit nach QR-08 bis QR-12.
- Status: B-35, QS-12.

**B10 Körper-Eintrag in 3 Schritten (BodyFlow)** – `features/body/BodyFlow.tsx`
- Beim Nachtragen wählt der letzte Schritt die Uhrzeit (WhenSelect), ohne erfundenes 12:00. Die Beginn-Chips nennen das Datum. Die Stärke ist freiwillig und abwählbar. „Als Schub markieren“ verspricht nur, was das Arztblatt zeigt.
- Status: B-15, B-31, B-33.

**B11 Körperkarte flach / Kopf-Karte** – `components/BodyMap.tsx`, `components/HeadMap.tsx`
- Rückfall ohne WebGL mit denselben Regionen-IDs (D-003).
- Status: ok.

**B12 3D-Figur** – `components/Body3D.tsx`, `core/body/*`
- Ansichten, Ebenen Muskeln/Knochen, Stelle antippen wählt die Region, stabile IDs.
- Status: ok.

**B13 Essen und Medikament (Moment)** – `core/diary/moments.ts`
- Ereignis „gegessen/getrunken/Medikament genommen“ mit gewählter Uhrzeit. Beim Nachtragen gibt es keinen Hinweis „in 1–2 Std frage ich nach“.
- Status: B-23.

**B14 Toilette / Stuhlgang** – `core/fields/templates.ts`
- Neue Einträge nur mit Bristol 1–7. Alte Werte 0–4 bleiben lesbar in Verlauf und Export (ENT-13).
- Status: B-29.

**B15 Was hilft (Moment/Block)** – `features/today/HelperCard.tsx`
- Wie A19, auch in „Dazu eintragen“.
- Status: B-30.

**B16 Notizen** – DayCards, MoodFeelings, NoteLine, Aktivität, Versuch
- Jede Notiz ist Teil des Entwurfs (QR-26) und lässt sich mit einem Tipp leeren und mit Rückgängig zurückholen.
- Status: A-18, B-37.

**B17 Autokorrektur / Feld-Aktualisierung** – `core/diary/autocorrect.ts`, `platform/autoUpgrade.ts`, `state/store.tsx`
- Schreibweisen werden nur beim Tippen vorgeschlagen. Medikamente werden nie unscharf korrigiert. Es gibt keinen Massenlauf über alte Einträge. Der Vorlagen-Abgleich ergänzt nur Felder, schreibt einen Wiederherstellungspunkt (QR-24) und setzt `updatedAt`.
- Status: B-16.

### C Aktivität und Messwerte

**C01 Aktivität eintragen/ändern (ActivityForm)** – `features/activity/ActivityForm.tsx`, `core/diary/activities.ts`
- Was? zeigt alle Standard-Namen (Arbeit, Einkaufen, Haushalt, Autofahren, Treffen …) und eigene. Eigene können als Bewegung zählen.
- Beginn mit „jetzt · vor 15 Min · vor 30 Min · vor 1 Std“. Ende mit „bis jetzt“. Beim Nachtragen ist die Uhrzeit Pflicht, ohne 12:00.
- 04:00–04:59 „gerade zu Ende“ springt richtig zurück. „wie zuletzt“ wiederholt die gestrige Aktivität. „Wo?“ hat eine sichtbare Überschrift.
- Status: C-11, C-12, C-13, C-14, C-15, C-28, C-31.

**C02 Aktivität im Fenster (ActivitySheet)** – `features/activity/ActivitySheet.tsx`
- Ändern, Beenden, Löschen ohne Seitenwechsel. „Rückgängig“ nach dem Ändern stellt die vorige Fassung her und löscht nicht. Löschen hat Rückgängig.
- Status: C-01, C-29.

**C03 Laufende Aktivität** – siehe A22.

**C04 Schlaf** – `DayCards.tsx` SleepPanel, `core/diary/lastNight.ts`
- Stunden vom Armband oder per Stepper (Startwert QR-13). Das Schlaf-Fenster enthält Aufwach- und Aufstehzeit. „Gleich aufgestanden?“ setzt eine Aufstehzeit. Armband-Schlaf lässt sich korrigieren. Format „7 Std 15 Min“.
- Status: C-16, C-17, C-27, C-32.

**C05 Energie** – `DayCards.tsx` EnergyPanel, `EntryPage.tsx` DayEnergyControl
- 1–5 je Tag, ein Wort („Energie“), beim Nachtragen ohne „heute“. Energie je Moment erst nach Entscheidung (ENT-06).
- Status: C-21.

**C06 Messwerte** – `DayCards.tsx` MeasureRow, `FieldsCard.tsx`, `core/diary/health.ts`
- Ein Ort für Messwerte mit Uhrzeit. Ein Tipp in der Tageskarte ändert den vorhandenen Wert. Blutdruck als „120/80“. Plausibilitätsfrage (QR-17). HRV erscheint in „Letzte Tage“ und in `__health`.
- Status: C-04, C-05, C-10, C-19, C-20.

**C07 Wecker-Adresse (Aufwachzeit automatisch)** – `features/settings/HealthPanel.tsx`, Worker `/api/wake`
- Status „eingerichtet · zuletzt empfangen …“. „Neu erstellen“ warnt, dass die alte Adresse ungültig wird. Nur der erste Wecker-Stopp am Morgen setzt die Aufwachzeit, ein Mittagsschlaf-Wecker nicht. Eigenes gewinnt.
- Status: C-07, C-08, C-18, C-23.

**C08 Sync-Kurzbefehl** – `HealthPanel.tsx`, `core/diary/healthSamples.ts`, Worker `/api/health`
- Übernimmt Schlaf, Schritte, HRV und Herzfrequenz für 7 Tage, ohne selbst Eingetragenes zu überschreiben. Neue Daten werden kurz gemeldet. Der Schlüssel steht im Kopf, nicht in der Adresse (ENT-10).
- Status: C-06, C-07, C-22, QS-13.

**C09 Text von Hand einfügen / Link** – `HealthPanel.tsx`, Route `#/health`
- Vorschau, „Übernehmen“ und Rückgängig. Eigenes gewinnt.
- Status: C-07.

**C10 Zepp-Export** – `features/settings/ZeppImport.tsx`
- Vorschau vor dem Übernehmen, Rückgängig, Passwortfeld verdeckt, richtige Namen.
- Status: C-24.

**C11 Wetter** – `features/settings/WeatherCard.tsx`, `platform/weather.ts`
- Ortssuche zeigt Treffer zur Wahl. Ein Ortswechsel gilt nur ab heute, der Verlauf bleibt. Offline steht „offline“, nicht „Ort nicht gefunden“. Lädt auch beim Zurückkehren in die App. Text ohne Ursache (D-009).
- Status: C-09, C-25, C-26, C-30.

**C12 HRV / Ruhepuls / Blutdruck in Auswertungen** – `core/analysis/manualHealth.ts`
- Armband als Pseudo-Tracker `__health` mit allen Werten einschließlich HRV.
- Status: C-20.

### D Verlauf (`#/verlauf`)

**D01 Verlauf-Übersicht** – `features/history/HistoryPage.tsx`
- Umschalter „Übersicht | Tag“, Zeitraum gemerkt. Springt nach 04:00 auf den neuen Tag (QR-04). Leer heißt erklärt (QR-32).
- Status: D-21, D-22.

**D02 Kalender „Wie es mir ging“** – `HistoryPage.tsx` CalendarCard
- Farbe = Befinden. „ohne Befinden“ und „nichts eingetragen“ sehen verschieden aus. Ein abgeschlossener Tag zählt als eingetragen (QR-33). Zellen mindestens 44 px. Der gewählte Tag zeigt nur passende Knöpfe.
- Status: D-07, D-08, D-09, D-25.

**D03 Letzte Tage** – `core/diary/daySentence.ts` (D-037)
- 7 Tage mit leeren Tagen, Satz je Tag, Formate nach QR-38.
- Status: D-19.

**D04 Alle Tage** – `features/history/AllDaysPage.tsx`
- Lücken sind sichtbar, Satz je Tag, ohne Beispiel-Tracker. Ein Tipp öffnet den Tag in der Tagesansicht.
- Status: D-15, D-16.

**D05 Tagesansicht 24 Std** – `features/history/DayViewPage.tsx`
- 04:00–04:00 mit Hinweis zur Mitternacht, Datum mit Jahr bei anderem Jahr, Datumssprung möglich. „Tageswerte ändern ›“.
- Status: D-10, D-11, D-23.

**D06 Gesten in der Tagesansicht** – `useTimelineGestures.ts`
- Antippen legt einen Entwurf an (15-Min-Raster, heute nicht nach jetzt), Ziehen zeichnet von–bis (D-034).
- Status: ok.

**D07 Schnell-Eintrag (QuickAddSheet)** – `features/history/QuickAddSheet.tsx`
- „Was war um 14:15?“. An früheren Tagen ist die Uhrzeit Pflicht und kommt nie aus der Scrollstelle (ENT-08). Verlassen mit Eingaben fragt nach (QR-27). „Heute wieder“ zeigt die Stufe und lässt sie anpassen.
- Status: D-01, D-02, D-04.

**D08 Eintrag im Fenster (TimelineItemSheet)** – `TimelineItemSheet.tsx`
- Lesen, Notiz, Zeit ändern ±15 Min, Löschen mit Rückgängig.
- Status: D-12.

**D09 Beschwerden als Streifen + Einzelheiten** – `HistoryPage.tsx` StripsCard, `ComplaintSheet.tsx`
- Häufigste zuerst, Kurzliste mit Uhrzeit, kein Streifen ohne Daten. Erkenntnisse und Beschwerde-Linie erscheinen im Fenster (ENT-15).
- Status: D-14, D-18.

**D10 „Am Körper“ im Verlauf (BodyCard)** – `features/history/BodyCard.tsx`
- Vorschau lädt erst nahe am Bildschirm, Arten filterbar.
- Status: ok.

**D11 3D-Ansicht „Am Körper“** – `features/body/BodyPage.tsx`
- Fenster je Stelle, Löschen mit Rückgängig und Namen. „＋ Neu eintragen“ mit Zeitwahl.
- Status: D-12, D-13.

**D12 Wirkungen** – `features/history/ImpactsPage.tsx`
- Keine feste Vorgabe „Bauch“, die Auswahl wird gemerkt. Leeres Ergebnis wird erklärt. Zeilen sind antippbar. Eigene Aktivitäten erscheinen als Gruppe „Aktivität“ (ENT-16). Wortlaut nach D-009.
- Status: D-06, D-17, D-20.

**D13 Erkenntnisse in Sätzen** – `features/history/Insights.tsx`
- Im Verlauf erreichbar (Beschwerde-Fenster), Hinweis „kein Beweis“.
- Status: D-18.

**D14 Beschwerden im Verlauf (SymptomTrendCard)** – `SymptomTrendCard.tsx`
- Im Verlauf erreichbar, nicht nur in der Tracker-Statistik.
- Status: D-18.

**D15 Wochenrückblick** – siehe A31.

**D16 Datentabelle** – `features/history/DataTable.tsx`
- Filter, Suche und Zeitraum. Ein Tipp auf eine Zeile öffnet den Tag. Löschen mit Rückgängig.
- Status: D-12, D-16.

**D17 Ändern / Löschen / Rückgängig überall** – `components/EntryRow.tsx`, `components/UndoBar.tsx`
- Überall nach QR-22 und QR-23.
- Status: B-19, D-12.

### E Ausprobieren, Befunde, Arzt

**E01 Ausprobieren** – `features/experiments/ExperimentsPage.tsx`
- Ideen-Chips und Liste. Ein Tipp auf eine Idee zeigt „Gespeichert · Rückgängig“. Laufen zwei Versuche gleichzeitig, steht ein Hinweis da.
- Status: E-10, E-19, E-21, E-22.

**E02 Versuch starten** – `StartPick`
- Start heute, gestern oder an einem Datum. Ein geplanter Start bleibt auf der Liste.
- Status: ok.

**E03 Versuchs-Karte** – `ExperimentsPage.tsx`
- „Doch nicht gestartet“, Startdatum änderbar, löschbar. Beim Beenden ist das Ende wählbar (nicht immer heute), mit Rückgängig. Das Urteil bleibt änderbar. An Tag 1 kommt ein Hinweis.
- Status: E-04, E-08, E-09.

**E04 Arzttermin-Seite** – `features/doctor/DoctorReport.tsx`
- Der Termin richtet sich nach dem Kalendertag. „Termin war ✓“ merkt den letzten Termin, der auch nachträglich eintragbar ist. „Absagen“ behält abgehakte Fragen.
- Fragen: ✕ mit Rückgängig. Diktieren ergibt eine Frage je Diktat, und der Entwurf bleibt.
- Status: E-01, E-06, E-12, E-15, E-16, E-22.

**E05 Blatt für den Arzt** – `features/doctor/OnePageSummary.tsx`, `core/analysis/onePage.ts`
- Zeitraum „seit dem letzten Termin“ (sonst 30 Tage), mit Schüben und „Ausprobiert“.
- Status: E-12, E-13, E-25.

**E06 Drucken / Teilen / Kopieren** – `features/doctor/ReportActions.tsx`
- PDF, Datei und Text. Dateiname ohne Gesundheitsdaten (QR-40).
- Status: F-14.

**E07 Befunde** – `features/labs/LabsPage.tsx`
- Ein gespeicherter Wert oder Befund ist änderbar (Wert, Datum, Labor), ein Befund als Ganzes löschbar, beides mit Rückgängig.
- Status: E-07, E-19.

**E08 Befund eintragen (ReportSheet)** – `LabsPage.tsx`
- Entwurf bleibt, Verlassen fragt nach (QR-27). „< 0,5“ und „> 90“ behalten ihr Zeichen. Normbereich nur aus demselben Labor. Zahlentastatur, Eingabefelder mindestens 16 px.
- Status: E-02, E-03, E-05, E-20, QS-04.

**E09 Wert-Zeile (SeriesRow)** – `LabsPage.tsx`
- Ampel zum Laborbereich, Verlauf, Kommentar je Wert eingebbar.
- Status: E-17.

**E10 Befunde vergleichen** – `features/labs/LabsCompare.tsx`
- Gleichwertige Einheiten (µg/l = ng/ml) sind vergleichbar.
- Status: E-11.

**E11 Fragen für den Termin** – siehe E04. Die Fragen werden je Frage abgeglichen, nicht als ganzes Profil.
- Status: E-24.

**E12 Dokumente** – `features/settings/DocumentsCard.tsx`
- Hochladen, Ansehen und Löschen (Papierkorb mit Rückgängig) in der Oberfläche.
- Status: E-14.

**E13 Tracker-Bericht** – `features/builder/views/ReportView.tsx`
- Ohne alten App-Namen und ohne Name/Geburtsdatum (D-028). Der gewählte Zeitraum ist markiert.
- Status: E-23.

### F Mehr und System

**F01 App-Rahmen und Navigation** – `src/app/App.tsx`, `Nav.tsx`, `router.ts`
- Drei Reiter, Sync-Symbol sichtbar (QR-31). Eine unbekannte Adresse zeigt „Seite nicht gefunden“ mit Weg nach Heute. Der Reiter passt zur Seite.
- Status: F-01, F-13, D-24.

**F02 Mehr-Seite** – `features/settings/SettingsPage.tsx`
- Zeigt, ob Erinnerungen an sind, und den Sync-Zustand. Tracker-Detail und „Deine Tracker“ sind direkt erreichbar.
- Status: F-01, F-08, F-10.

**F03 Armband & Schlaf** – `SettingsPage.tsx`
- Reihenfolge: Status → Armband → Zepp → Wetter, ohne doppelte Blöcke.
- Status: C-30.

**F04 Felder & Tracker (Baukasten)** – `features/builder/TrackerBuilder.tsx`
- Verlassen mit Änderungen fragt nach. Felder sind gruppiert statt 69 auf einmal. Tippflächen mindestens 44 px, keine Fachwörter. Eigene Wörter lassen sich umbenennen, ausblenden und zusammenführen. Ein leeres „alle … Minuten“ ist nicht speicherbar.
- Status: F-09, F-16, QS-14.

**F05 Tracker-Detail** – `features/builder/TrackerDetail.tsx`
- Von Mehr aus erreichbar, „‹ Übersicht“ führt zurück, die Texte sind aktuell.
- Status: F-10.

**F06 Daten & Sicherung** – `SettingsPage.tsx` (data)
- Sicherung einlesen zeigt Dateidatum und Vergleich und schreibt einen Wiederherstellungspunkt. „Alles löschen“ ebenso, mit „auf allen Geräten“. Frühere Fassungen und Wiederherstellungspunkte lassen sich in der App zurückholen. Das Tagebuch lässt sich nicht mit einem Tipp löschen oder verstecken.
- Status: F-02, F-03, F-04, F-05, F-15.

**F07 Sync mit Online-Speicher** – `platform/cloudSync.tsx`, `core/model/syncMerge.ts`
- Nach QR-28 bis QR-31.
- Status: F-01, QS-02.

**F08 Anmeldung / Sitzungen** – Worker, `features/settings/SessionsCard.tsx`
- Abmelden fragt nach. Offline gibt es keine Fehlerseite. Die Geräteliste markiert „dieses Gerät“ und erlaubt, einzelne Geräte abzumelden.
- Status: F-12.

**F09 Erinnerungen (Push) + Badge** – `features/settings/RemindersPanel.tsx`, Worker
- Der Text nennt den offenen Moment aus `dayStatus()`. Die Ruhe zählt auch Stimmung und Nachgetragenes. Es gibt Pause und einen Krank-Modus, am Wochenende eine Stunde später (ENT-11). Zeitänderungen werden mit Fehleranzeige gespeichert, „＋ weitere Zeit“ ist sinnvoll vorbelegt. Badge = 1 (ENT-17).
- Status: F-07, F-08, F-11, QS-10, QS-19.

**F10 Erinnerungen im Vordergrund** – `platform/reminders.ts`
- Kein zweiter Zeitplan neben der Push-Erinnerung für das Tagebuch.
- Status: F-06.

**F11 Tracker-Statistik** – `features/builder/views/StatsView.tsx`
- Summen, Durchschnitte, Insights.
- Status: ok.

**F12 Export / Import** – `core/model/storage.ts`, `core/analysis/dataExport.ts`
- Einheitliche Dateinamen „mein-befinden-…“ mit lokalem Datum. Dieselbe Datei lässt sich zweimal wählen.
- Status: F-14.

**F13 Lizenzen** – `SettingsPage.tsx` LicensesCard
- Alle Fremdteile mit Lizenz.
- Status: ok.

**F14 Version und Aktualisierung** – `platform/autoUpdate.ts`
- Wartet bei `data-dirty` (QR-27).
- Status: F-18.

**F15 Offline-Betrieb** – `platform/localStore.ts`
- Nach QR-28 und QR-31.
- Status: F-01.

**F16 Fehlerzustände** – `components/ErrorBoundary.tsx`
- Fehler in einer Seite lassen Kopf und Reiter stehen. Jede Fehlermeldung sagt, was zu tun ist.
- Status: F-13.

**F17 Gemeinsame Bausteine** – `components/Sheet.tsx`, `confirm.tsx`, `UndoBar.tsx`
- Ein Rückfrage-Wortlaut (QR-27), eine Rückgängig-Leiste (QR-22), Tippflächen nach QR-34.
- Status: QS-04, QS-05, QS-06.

**F18 Profil** – Name, Geburtsdatum, Termin, Fragen
- Kein Geburtsdatum in der Zukunft. Die Karte bleibt beim Leeren stehen.
- Status: F-17.

**F19 Feedback an Claude** – keine App-Funktion
- „Über die App“ sagt in einem Satz, dass Rückmeldungen über den Chat gehen (ENT-18).
- Status: F-19.

**F20 Datenschutz-Hinweise** – Onboarding, Daten & Sicherung
- Eigene Seite „Über die App › Datenschutz & Herkunft“ nach QR-40.
- Status: F-15.

**F21 Beispiel-/Demo-Daten** – siehe A03, A04.
- Status: ok.

**F22 Hintergrund-Aufgaben** – `platform/healthInbox.ts`, `useWeatherSync.ts`, `autoUpgrade.ts`
- Laufen erst nach stehender Anzeige und ändern nichts still (QR-25).
- Status: B-16, C-07, C-08, C-09.

## 4. Lückenliste

190 Lücken: **50 daten · 61 störend · 79 klein**. IDs: A–F nach Bereich, QS = Querschnitt. E-24 wird mit QS-02 gelöst. QS-11 wird in P1 gelöst, der Teil in `DayCards.tsx` in P7. Zahlen in Titeln sind erfundene Prüfwerte.

| ID | Titel | Schwere | Paket | zentrale Datei |
|---|---|---|---|---|
| A-01 | „jetzt“ bei Aufgestanden/Aufwachzeit nur 04–10, Startwert mittags = Zeit von gestern | störend | P1 | nein |
| A-02 | Aufwach-/Aufsteh-/Handy-Zeit in der Zukunft nicht gesperrt | daten | P1 | nein |
| A-03 | Aufwachzeit wird beim Tipp sofort gespeichert, ohne „Speichern“, nicht per Leeren/Rückgängig | daten | P5 | nein |
| A-04 | „Rückgängig“ nimmt Tageswerte nicht zurück und leert das Formular | störend | P6 | nein |
| A-05 | Spät nachgeholter Morgen bekommt Zeitstempel der Speicherzeit → Morgen-Beschwerden zählen als Nachmittag/Abend | daten | P2 | nein |
| A-06 | Morgen vor 04:00 (Frühaufsteher) landet im Vortag | daten | P4 | nein |
| A-07 | „vor 1/2 Std“ kurz nach 04:00 springt still in den Vortag | klein | P1 | nein |
| A-08 | Handy „jetzt“ erst ab 20 Uhr | störend | P1 | nein |
| A-09 | Kein „kein Wecker“ | klein | P15 | nein |
| A-10 | Fuß-Link beim Nachtragen setzt still 12:00 | daten | P2 | nein |
| A-11 | BodyFlow aus Tageswerten beim Nachtragen speichert still 12:00 | daten | P7 | ja: DayCards |
| A-12 | „Zuletzt gegessen“ falsch beim Nachtragen und nach Mitternacht | störend | P2 | nein |
| A-13 | „heute/gestern“-Wörter an früheren Tagen | klein | P4 | nein |
| A-14 | Nachfragen: „Alles gut“ ohne Rückmeldung/Rückgängig, auch nach Getränken, ✕ nur je Gerät; „Hat es geholfen?“ fragt nie nach | störend | P15 | nein |
| A-15 | Nur Stimmung getippt → Mittag bleibt „offen“ | störend | P15 | nein |
| A-16 | Kachel-Stufe nicht direkt zurücksetzbar | störend | P15 | nein |
| A-17 | Nach „Fertig“ bleibt der erledigte Reiter offen | klein | P15 | nein |
| A-18 | Entwürfe/Notiz gehen verloren, wenn iOS die App beendet | störend | P5 | nein |
| A-19 | Eigenes Gefühl über window.prompt, nicht gemerkt | störend | P15 | nein |
| A-20 | „Tag abschließen“ verspricht Wirkung, die es nicht gibt; kein Vorschlag | störend | P16 | nein |
| A-21 | Wochenrückblick montags leer, Sonntag zählt laufenden Tag | klein | P4 | nein |
| A-22 | Tippflächen < 44 px | klein | P19 | nein |
| A-23 | Onboarding: veraltete Begriffe, „Stress“ vorausgewählt | klein | P15 | nein |
| A-24 | SetupCard „Später“ nicht gemerkt, Zusammenführen ohne Rückweg | klein | P15 | nein |
| A-25 | Erinnerungs-Karte führt auf zweite Eintragen-Seite | klein | P15 | nein |
| A-26 | Leere Vergleiche, doppelter Status, „Bearbeiten“/„Ändern“ | klein | P15 | nein |
| A-27 | Abend-Stimmung in Tageswerten ab 17 statt 18 Uhr | klein | P7 | ja: DayCards |
| A-28 | Schlaf-Stepper startet bei 7 h statt eigenem Wert | klein | P7 | ja: DayCards |
| A-29 | Eintrag in „Mein Tag“ öffnet großes Formular statt Karte | klein | P15 | nein |
| A-30 | Tipp auf Aufwachzeit traf im Test die Schlaf-Kachel (Layout-Sprung) – auf iPhone prüfen | störend | P15 | nein |
| A-31 | Kein „wie zuletzt übernehmen“ für Beschwerden an Krankheitstagen | klein | P15 | nein |
| B-01 | „jetzt“ bei Aufgestanden/Aufwachzeit nur 04–10, Rad startet spät morgens bei 07:00/07:30 | daten | P1 | nein |
| B-02 | Moment-Wechsel auf `#/now` speichert Werte des vorigen Moments mit | daten | P3 | nein |
| B-03 | Abend-Stimmung, Aufwachzeit, Aufstehen auf `#/now` an Kalendertag statt Tagebuch-Tag (01:30 → falscher Tag, geprüft) | daten | P3 | nein |
| B-04 | Erzählen speichert „jetzt“ trotz gewählter anderer Zeit; Aufwachzeit an Kalendertag | daten | P3 | nein |
| B-05 | Erzählen überschreibt Armband-Aufwachzeit und lässt „aus Apple Health“ stehen | daten | P3 | nein |
| B-06 | „aufgewacht“ im Erzählen setzt Ereignis „aufgestanden“ → Morgen gilt um 21:30 als erledigt | daten | P3 | nein |
| B-07 | Zukunft speicherbar über „Andere Zeit…“ und „Wann?“ | daten | P1 | nein |
| B-08 | Formular `?d=` erfindet aktuelle Uhrzeit am früheren Tag | daten | P2 | nein |
| B-09 | `#/now?m=all&at=<Tag>` setzt still 12:00 | daten | P2 | nein |
| B-10 | Formular speichert leeren Eintrag | daten | P2 | nein |
| B-11 | Nach Speichern springt Zeitwahl auf „Jetzt“ (`#/now`) bzw. „Speichern & neu“ auf jetzt | daten | P2 | nein |
| B-12 | Drei Zeitwahlen mit drei Regelwerken | störend | P3 | nein |
| B-13 | Startwert Zeitraum/„jetzt“-Chips auf `#/now` ignorieren gewählten Zeitpunkt (12:00 statt 18:00; „jetzt“ bei „vor 2 Std“, geprüft) | daten | P1 | nein |
| B-14 | BodyFlow übernimmt „Seit wann“ still vom letzten Eintrag | daten | P2 | nein |
| B-15 | BodyFlow beim Nachtragen: erfundene 12:00, keine Zeitwahl; Beginn-Chips „heute/gestern“ | daten | P7 | ja: DayCards |
| B-16 | Autokorrektur ändert Essen/Medikamente still, auch alle alten Einträge je Start, ohne `updatedAt` | daten | P8 | ja: store |
| B-17 | Bearbeiten: Details/Notiz geleerter Beschwerden bleiben unsichtbar gespeichert; Körper-Angaben nicht änderbar | daten | P6 | nein |
| B-18 | „Abbrechen“ auf dem Handy unsichtbar, Verlassen verwirft ohne Frage | störend | P5 | nein |
| B-19 | Rückgängig/Löschen uneinheitlich (Rückfrage ohne Undo; SavedCard ohne Schutz) | störend | P6 | nein |
| B-20 | Gelöschter Eintrag öffnet leeres Formular, Speichern legt neuen an | daten | P6 | nein |
| B-21 | `#/now`-Momente weichen von „Heute“ ab (Nase zu doppelt, Mehr Angaben offen, 4178 px, keine Energie/Stimmung/„Keine Beschwerden“/„Seit wann“) | störend | P3 | nein |
| B-22 | Vorschlag „jetzt passend“ anders als auf „Heute“ | klein | P3 | nein |
| B-23 | „In 1–2 Stunden frage ich nach“ beim Nachtragen | klein | P2 | nein |
| B-24 | Tippflächen < 44 px (Zeit-Chips 36, Moment-Chips 36, Stufen 38×42, Kopf-Chips 36) | klein | P19 | nein |
| B-25 | Wortlaut/Datumsformat uneinheitlich (siehe Liste) | klein | P3 | nein |
| B-26 | „Seit wann“ nicht abwählbar; Uhrzeit ohne ✕ und ohne Zukunftssperre | störend | P1 | nein |
| B-27 | „+1 Std“ usw. beim Aufstehen kann nach jetzt liegen | störend | P1 | nein |
| B-28 | Tipp auf leere Aufwachzeit schreibt sofort, „Leeren“/Verwerfen nimmt es nicht zurück | störend | P5 | nein |
| B-29 | Stuhlgang 0–4 neben Bristol 1–7 (Entscheidung) | klein | P15 | nein |
| B-30 | „Hat es geholfen?“ eine Antwort für mehrere Maßnahmen; „geht auch später“ ohne Später | klein | P15 | nein |
| B-31 | Schub-Text verspricht Arztblatt | klein | P14 | nein |
| B-32 | „wie gestern“ fehlt; Krank-Weg über `#/now` 4 Tipps + Scrollen | störend | P3 | nein |
| B-33 | BodyFlow-Stärke nicht abwählbar, „bitte wählen“ obwohl freiwillig | klein | P15 | nein |
| B-34 | „vor 2 Std“ über 04:00 in den Vortag ohne Hinweis | klein | P1 | nein |
| B-35 | Komma-Eingabe in Zahlenfeldern auf iPhone ungeprüft | klein | P19 | nein |
| B-36 | Erzählen: Textänderung verwirft alle ✕/Korrekturen; Stopp + Speichern = 2 Tipps | klein | P3 | nein |
| B-37 | Notiz je Beschwerde nicht mit einem Tipp löschbar | klein | P6 | nein |
| C-01 | „Rückgängig“ nach „Bearbeiten → Speichern“ löscht die ganze Aktivität | daten | P6 | nein |
| C-02 | „Beenden“ einer über Nacht laufenden Aktivität speichert still 10½ Std | daten | P12 | nein |
| C-03 | Vergessene Aktivität (> 16 Std) verschwindet von „Heute“ und läuft für immer | daten | P12 | nein |
| C-04 | Messwert ohne Prüfung: Puls 300, Blutdruck oben < unten werden gespeichert | daten | P13 | nein |
| C-05 | Antippen eines Messwerts mit Uhrzeit in der Tageskarte legt einen zweiten Tageswert an | daten | P7 | ja: DayCards |
| C-06 | HRV aus dem Kurzbefehl (`V | klein | P13 | nein |
| C-07 | Health-Abgleich überschreibt selbst korrigierte Werte und macht eine eigene Aufwachzeit zu „aus Apple Health“ (nicht mehr löschbar) | daten | P9 | ja: types |
| C-08 | Jeder gestoppte Wecker überschreibt die Aufwachzeit (z. B. Mittagsschlaf-Wecker 15:00) | daten | P13 | nein |
| C-09 | Ortswechsel beim Wetter überschreibt 92 Tage Wetter-Verlauf mit dem neuen Ort | daten | P13 | nein |
| C-10 | Messwerte an zwei Orten (Tageskarte ohne Uhrzeit vs. „Messen“ mit Uhrzeit) | störend | P7 | ja: DayCards |
| C-11 | Aktivität um 04:00–04:59 „gerade zu Ende“: Beginn springt nicht zurück, Warnung „Zukunft“ | störend | P1 | nein |
| C-12 | Kein „jetzt / vor …“ beim Beginn der Aktivität; kein „bis jetzt“ | störend | P1 | nein |
| C-13 | Kein „wie zuletzt“ für Aktivitäten (gestern dasselbe wiederholen) | störend | P12 | nein |
| C-14 | Nur 8 Namen sichtbar – Arbeit, Einkaufen, Haushalt, Autofahren, Treffen fehlen beim ersten Mal | störend | P12 | nein |
| C-15 | Eigene Aktivitäten (z. B. „Langlauf“) zählen nie als Bewegung | störend | P12 | nein |
| C-16 | Schlaf-Fenster: Aufwachzeit fehlt; „Gleich aufgestanden?“ ohne Aufstehzeit | störend | P7 | ja: DayCards |
| C-17 | Schlaf vom Armband nicht korrigierbar (Armband nicht getragen) | störend | P7 | ja: DayCards |
| C-18 | Wecker-Adresse: kein Status, nach Neuladen wieder „erstellen“ (macht alte ungültig) | störend | P16 | ja: worker |
| C-19 | Blutdruck als zwei getrennte Felder statt „120/80“ | störend | P13 | nein |
| C-20 | HRV fehlt in „Letzte Tage“ und im Auswertungs-Tracker `__health` | störend | P13 | nein |
| C-21 | Energie nur einmal am Tag; Frage-Text uneinheitlich („Kraft“/„Energie“, „heute“ beim Nachtragen) | störend | P7 | ja: DayCards (types nur bei Energie je Moment) |
| C-22 | Kein Hinweis, wenn neue Armband-Daten übernommen wurden; kein „zuletzt empfangen“ | klein | P13 | nein |
| C-23 | Wortlaut „Aufstehzeit“ für die Aufwachzeit (Worker-Antwort, HealthPanel, `__health`, Typ-Kommentar) | klein | P16 | ja: worker |
| C-24 | Zepp-Import: kein Vorschau/Rückgängig, „Was auffällt“ veraltet, Passwort sichtbar, kcal falsch benannt | klein | P13 | nein |
| C-25 | Wetter: Ortssuche nimmt stumm den ersten Treffer; offline „Ort nicht gefunden“; Text nahe an Ursache | klein | P13 | nein |
| C-26 | Wetter lädt nur beim Start, nicht beim Zurückkehren in die offene App | klein | P13 | nein |
| C-27 | Uneinheitliche Schlafdauer-Formate („7,25 h“ vs. „7:40 h“) und Dezimalpunkt „71.5“ | klein | P7 | ja: DayCards |
| C-28 | Aktivitätsformular: „Wo?“ ohne sichtbare Überschrift, Stufe „anstrengend“ unter „Wie anstrengend?“ | klein | P12 | nein |
| C-29 | Löschen einer Aktivität ohne Rückgängig; Messwert leeren in der Tageskarte ohne Rückgängig | klein | P7 | ja: DayCards |
| C-30 | Seite „Armband & Schlaf“: Reihenfolge (Wetter zuerst), doppelte Einfüge-Blöcke, lange Anleitung vor dem Status | klein | P13 | nein |
| C-31 | Nachtragen: Rad „Wann ging es los?“ startet immer bei 12:00 | klein | P2 | nein |
| C-32 | Startwert „＋“ bei „Geschlafen“ immer 7 h, obwohl Handy-/Aufwachzeit bekannt | klein | P7 | ja: DayCards |
| D-01 | QuickAdd: ✕/Escape/„Etwas anderes“ verwirft Getipptes ohne Rückfrage | daten | P5 | nein |
| D-02 | ＋ an früherem Tag setzt Uhrzeit aus Scrollposition | daten | P2 | nein |
| D-03 | Vergessene laufende Aktivität: „Beenden“ speichert still bis zu 16 Std; „bis“ nicht eintragbar | daten | P12 | nein |
| D-04 | „Heute wieder“: Stufe unsichtbar und nicht anpassbar, Uhrzeit fest | störend | P17 | nein |
| D-05 | „Alle Felder“ am früheren Tag zeigt „Jetzt/vor …“ und „Erzählen“ | störend | P2 | nein |
| D-06 | Wirkungen: Vorgabe „Bauch“ fest, leeres Ergebnis, Auswahl nicht gemerkt | störend | P17 | nein |
| D-07 | „Tag abgeschlossen“ zählt im Verlauf nicht als eingetragen | störend | P16 | nein |
| D-08 | Kalender: „ohne Befinden“ und „nichts eingetragen“ sehen gleich aus | störend | P17 | nein |
| D-09 | Kalender 3 Monate: Zellen 34 px | klein | P19 | nein |
| D-10 | Ganztags-Chips nicht tippbar, kein „Schlaf eintragen“ | klein | P17 | nein |
| D-11 | Tagesansicht-Kopf: kein Mitternachts-Hinweis, kein Jahr, kein Datumssprung | klein | P17 | nein |
| D-12 | Löschen ohne Rückgängig (3D, Tabelle), Rückfrage ohne Namen | störend | P6 | nein |
| D-13 | 3D „＋ Neu eintragen“ immer „jetzt“, ohne Rückgängig | störend | P6 | nein |
| D-14 | Beschwerde-Fenster: Kurzliste ohne Uhrzeit, Streifen ohne Daten | klein | P17 | nein |
| D-15 | Alle Tage: Lücken unsichtbar, kein Tagessatz, Beispiel-Tracker | klein | P17 | nein |
| D-16 | Tag öffnen uneinheitlich (Tabelle, Wochenrückblick → Heute) | klein | P17 | nein |
| D-17 | Wirkungen: Leertext mit Medikamenten, Raster-Filter versteckt, Zeilen nicht tippbar | klein | P17 | nein |
| D-18 | Erkenntnisse und Beschwerde-Linie nicht im Verlauf erreichbar | klein | P17 | nein |
| D-19 | Wortlaut: 7½/7,5 h, „Keine Einträge.“, „gerade“ beim Nachtragen, „Stimmung am Mittag“ um 06:30, „Eintrag“ ohne Angaben | klein | P19 | nein |
| D-20 | Eigene Aktivitätsnamen sind kein Faktor in Wirkungen (offene Frage) | klein | P17 | nein |
| D-21 | Verlauf-Übersicht springt nach 04:00 nicht auf den neuen Tag | klein | P4 | nein |
| D-22 | Leer-Prüfung und Kalender zählen unterschiedlich (Beispiel-Tracker, Gefühle) | klein | P17 | nein |
| D-23 | Tagesansicht: „+N“-Fenster und Ganztags-Chip „Tageswerte“ führen zu Heute statt im Bereich zu bleiben – ok lassen, nur Wort „Tageswerte ›“ → „Tageswerte ändern ›“ | klein | P17 | nein |
| D-24 | Tab-Leiste markiert auf „Alle Felder“ (von Tagesansicht) „Heute“ | klein | P17 | nein |
| D-25 | Gewählter Kalendertag: Knöpfe für heute/leere Tage, „abgeschlossen“ fehlt | klein | P17 | nein |
| D-26 | Laufende Aktivität seit gestern: Karte ohne „noch?“-Hinweis (Anzeige-Teil von D-03) | klein | P12 | nein |
| E-01 | „Absagen“ löscht abgehakte Fragen, obwohl der Termin nicht stattfand | daten | P6 | nein |
| E-02 | Befund-Fenster: Tipp auf den Hintergrund / ✕ verwirft alle eingetippten Werte ohne Rückfrage | daten | P5 | nein |
| E-03 | „< 0,5“ / „> 90“ wird als 0,5 / 90 gespeichert – das Zeichen geht verloren | daten | P9 | ja: types |
| E-04 | „Beenden“ setzt das Ende immer auf heute – vergessenes Ende verfälscht Zeitraum und Vergleich | daten | P14 | nein |
| E-05 | Normbereich wird aus einem anderen Labor vorbelegt (unbemerkt falsche Ampel) | daten | P14 | nein |
| E-06 | Frage ✕ löscht sofort, ohne Rückfrage und ohne Rückgängig | daten | P6 | nein |
| E-07 | Gespeicherter Laborwert / Befund nicht änderbar (Tippfehler, Datum, Labor); Befund nicht als Ganzes löschbar | störend | P14 | nein |
| E-08 | Laufender Versuch: kein „Doch nicht gestartet“, kein Startdatum ändern, nicht löschbar | störend | P14 | nein |
| E-09 | Nach „Beenden“ kein Rückgängig; Urteil später nicht änderbar; Beenden an Tag 1 ohne Hinweis | störend | P6 | nein |
| E-10 | Zwei Versuche gleichzeitig ohne Hinweis – beide zeigen denselben Vergleich | störend | P14 | nein |
| E-11 | Befund-Vergleich: gleichwertige Einheiten (µg/l = ng/ml) gelten als „nicht vergleichbar“ | störend | P14 | nein |
| E-12 | „Das sage ich“ und Blatt zählen starr 30 Tage – nicht „seit dem letzten Termin“; letzter Termin wird vergessen, nachträglich nicht eintragbar | störend | P9 | ja: types |
| E-13 | Schübe fehlen im Blatt für den Arzt, obwohl „Als Schub markieren“ das verspricht | störend | P14 | nein |
| E-14 | Dokumente: kein Hochladen, kein Löschen in der Oberfläche | störend | P14 | nein |
| E-15 | Diktieren bei „Meine Fragen“ macht aus jedem Satzteil eine eigene Frage; Zwischentext und Fehler unsichtbar; Entwurf geht beim Verlassen verloren | störend | P5 | nein |
| E-16 | Termin nach dem Tagebuch-Tag statt nach dem Kalender: um 01:30 am Termintag steht „morgen“, kein „Termin war ✓“ | klein | P4 | nein |
| E-17 | Kommentar je Laborwert (im Vergleich angezeigt) kann man nicht eingeben | klein | P14 | nein |
| E-18 | Hinweise „Ausprobieren“ / „Arzttermin“ stehen auch auf einem früheren Tag mit heutigem Bezug („in 3 Tagen“) | klein | P14 | nein |
| E-19 | Kein „Gespeichert · Rückgängig“ nach Befund speichern und nach Ideen-Tipp | klein | P6 | nein |
| E-20 | Ergebnis-Feld ohne Zahlentastatur | klein | P14 | nein |
| E-21 | Tippflächen < 44 px (Kategorie-/Ideen-Chips 36, „So funktioniert’s“ 24, Fragen-Zeile 28/Checkbox 22, „＋ weiteren Bereich“ 40) | klein | P19 | nein |
| E-22 | Wortlaut: „Jetzt ausprobieren …“, „▲ schlechter“ ohne D-009-Hinweis, „2 Fragen notiert“ zählt Abgehakte mit, „bei wem“ ohne Beschriftung, Datei-Fehlermeldung bleibt stehen | klein | P14 | nein |
| E-23 | Tracker-Bericht: Fußzeile „Build Your Own Tracker“, Name/Geburtsdatum (gegen D-028), Zeitraum-Chips ohne Markierung | klein | P14 | nein |
| E-24 | Fragen auf zwei Geräten ergänzt → ganzes Profil ist eine Sync-Einheit → eine Fassung gewinnt | klein | P10 | ja: syncMerge |
| E-25 | Blatt: „Ausprobiert“ fehlt (Ärztin fragt „Was haben Sie schon versucht?“) | klein | P14 | nein |
| F-01 | Sync- und Speicherprobleme sind auf dem Handy unsichtbar (Sync-Symbol ausgeblendet, Mehr sagt „online gespeichert“ auch offline/gestört, Konflikte nur tief in Daten & Sicherung) | daten | P11 | nein |
| F-02 | Haupt-Tagebuch lässt sich mit einem Tipp verstecken, archivieren oder samt allen Einträgen löschen – ohne Sicherung, ohne Rückgängig; danach bietet „Heute“ an, es zu entfernen | daten | P11 | nein |
| F-03 | „Sicherung einlesen“ ersetzt alles ohne Dateidatum und Vergleich, online auf allen Geräten; „Stand vor dem Einlesen“ lässt sich nicht direkt zurückholen | daten | P11 | nein |
| F-04 | „Alles löschen“ verlässt sich auf einen Download, der in der Home-Bildschirm-App still scheitern kann; kein Wiederherstellungspunkt; online wird auf allen Geräten gelöscht, ohne es zu sagen | daten | P11 | nein |
| F-05 | „Frühere Fassungen: 42“ wird angezeigt, aber keine lässt sich in der App zurückholen (R2-14) | daten | P11 | nein |
| F-06 | Zwei Erinnerungssysteme: Das Haupt-Tagebuch hat einen versteckten Zeitplan 20:00 (+2 Wiederholungen) – Karte und Mitteilung zusätzlich zur Push-Erinnerung 20:30 | störend | P16 | nein |
| F-07 | Push-Erinnerung kennt den offenen Moment nicht („Wie hast du geschlafen?“ obwohl Morgen erledigt); 90-Min-Regel zählt nur Eintrags-Uhrzeiten, nicht Stimmung und nicht Nachgetragenes; Badge-Regel weicht ab | störend | P16 | ja: worker |
| F-08 | Kein „Pause“ / Krank-Modus, kein Wochenende; „Ausschalten“ ohne Rückmeldung; Mehr-Zeile zeigt nicht, ob Erinnerungen an sind | störend | P16 | ja: worker |
| F-09 | Felder anpassen: ungespeicherte Änderungen gehen beim „Zurück“ still verloren; 69 Felder auf einmal; Tippflächen 26–32 px; Fachwörter; Speichern fragt nach Mitteilungs-Erlaubnis | störend | P18 | nein |
| F-10 | Tracker-Detail (Statistik, „Was fällt auf?“, Beschwerde-Verlauf) von Mehr aus nicht erreichbar; „Deine Tracker“ nur über Umweg; „‹ Übersicht“ springt nach Heute; veralteter Text „Ich bin aufgestanden“ | störend | P18 | nein |
| F-11 | Erinnerungszeiten: jede Änderung geht sofort und ohne Fehleranzeige an den Server; leeres Zeitfeld löscht die Zeit; „＋ weitere Zeit“ immer 12:00 (doppelt = nichts passiert); offline leere Liste und falsche Meldung; Einschalten ohne Zeitlimit | störend | P16 | nein |
| F-12 | Abmelden ohne Rückfrage, offline landet man auf einer Fehlerseite; Geräteliste ohne „dieses Gerät“, nur „alle abmelden“ | klein | P11 | nein |
| F-13 | Unbekannte Unterseite zeigt „Mehr“ mit Zurück-Leiste „Mehr“; „Dieser Tracker existiert nicht (mehr)“ | klein | P18 | nein |
| F-14 | Dateinamen uneinheitlich (`tracker-sicherung-…` / `mein-befinden-…`) und mit UTC-Datum; dieselbe Datei zweimal wählen tut nichts | klein | P11 | nein |
| F-15 | Wortlaut: „Tracker“, „Gespeicherte Wochen“, „Frühere Fassungen“, „D1 · verbunden ✓“ auch bei Störung, doppelte Überschriften; keine Seite „Datenschutz & Herkunft“ | klein | P11 | nein |
| F-16 | Baukasten-Zeitplan: leeres „Alle … Minuten“ ergibt Erinnerung alle 5 Minuten; neue Uhrzeit immer 12:00 | klein | P18 | nein |
| F-17 | Name und Geburtsdatum: Karte verschwindet mitten im Leeren; Geburtsdatum in der Zukunft möglich | klein | P11 | nein |
| F-18 | Formulare ohne `data-dirty` (Baukasten u. a.) können von Auto-Update oder Anmelde-Weiterleitung verworfen werden | klein | P5 | nein |
| F-19 | Feedback an Claude: keine App-Funktion mehr – Entscheidung festhalten statt still entfallen | klein | P18 | nein |
| QS-01 | Offene App bleibt nach 04:00 auf dem alten Tag im Nachtragen-Modus; „Jetzt“ geht verloren | daten | P4 | nein |
| QS-02 | Abgleich: Tag, Health-Tag, Profil, Tracker als ganze Einheit → gleichzeitige Änderungen an verschiedenen Feldern landen still in der Konfliktliste | daten | P10 | ja: syncMerge |
| QS-03 | Entwürfe nur im Arbeitsspeicher – überall (nicht nur Heute) | daten | P5 | nein |
| QS-04 | Eingabefelder < 16 px → iOS zoomt (Befund-Fenster gemessen) | störend | P19 | nein |
| QS-05 | Schrift zu klein: Stufen-Wörter 10,9 px, Reiter-„offen“ 10,9 px, Zwischendurch-Chips 12,5 px | klein | P19 | nein |
| QS-06 | Zeichen-Knöpfe ohne sprechenden Namen („＋“ bei Fragen, „−/+“ ohne Feldnamen) | klein | P19 | nein |
| QS-07 | Reise in andere Zeitzone verschiebt alte Einträge in andere Tage und Momente | daten | P9 | ja: types |
| QS-08 | Zeitumstellung nur in der Tagesansicht geregelt | störend | P4 | nein |
| QS-09 | Morgen hat keine Antwort „liege noch“ (krank im Bett) | störend | P16 | nein |
| QS-10 | Kein „Heute bin ich krank“ mit einem Tipp | störend | P16 | nein |
| QS-11 | Moment-Grenzen an sieben Stellen verschieden | klein | P1 | nein (Rest in P7: DayCards) |
| QS-12 | Startwerte und „geplant“ hängen am Feldnamen; Umbenennen ändert das Verhalten | störend | P1 | nein |
| QS-13 | Health-Schlüssel in kopierbarer Adresse `…/api/health?key=…` | klein | P16 | ja: worker |
| QS-14 | Eigene Wörter (Gefühle, Aktivitäten, Als Erstes, Was hilft, Einflüsse, Merkmale) nicht umbenennbar, nicht ausblendbar, Dubletten möglich | störend | P18 | nein |
| QS-15 | Morgen-Beschwerden nach 11 Uhr: Überschrift „nach dem Aufstehen“ passt nicht zur gespeicherten Uhrzeit | daten | P2 | nein |
| QS-16 | „heute“-Chip bei Kalendertag-Feldern zwischen 00:00 und 03:59 mehrdeutig | klein | P1 | nein |
| QS-17 | Keine automatische Prüfung der Querschnitt-Regeln – sie gehen wieder verloren | störend | P1 | nein |
| QS-18 | Glossar nicht geprüft | klein | P19 | nein |
| QS-19 | Sonntag 09:00 weckt eine Erinnerung „Guten Morgen ☀“ – Wochenend-Verschiebung ist im Plan „Standard aus“ | störend | P16 | ja: worker |
| QS-20 | „Fertig heißt“ und PR-Vorlage nennen die Querschnitt-Regeln nicht | klein | P1 | nein |

## 5. Umsetzungspakete

Jedes Paket wird ein PR (Branch `claude/<kurz>`, Commit-Titel mit Paket-ID, z. B. „P1: …“). Die Reihenfolge folgt drei Regeln: zuerst Pakete mit *daten*-Lücken, dann das, was der Eigentümer täglich am häufigsten benutzt, dann der Rest. Jede zentrale Datei kommt in **genau einem** Paket vor. Damit kann es nie zwei offene Pakete an derselben zentralen Datei geben, und ein Paket startet erst, wenn das vorige gemergt ist (AGENTS.md).

**Für jedes Paket gilt zusätzlich:**
- „Fertig heißt“ aus AGENTS.md.
- Die betroffenen Querschnitts-Regeln haben Tests.
- Jeder e2e-Ablauf läuft in zwei Breiten, **390 px und 375 px**, mit fester Uhr und synthetischen Daten.
- Die Status-Zeilen der geschlossenen Lücken in Abschnitt 3 stehen auf „ok“.
- Die Roadmap ist nachgetragen.
- Wartet ein Paket auf eine Entscheidung (Abschnitt 6), gilt der Vorschlag, bis der Eigentümer anders entscheidet.
- Genannte Testdateien, die es noch nicht gibt, werden neu angelegt.

| Paket | Titel | Lücken | zentrale Dateien |
|---|---|---|---|
| P1 | „jetzt“, Zukunft und Startwerte | 17 | keine |
| P2 | Nachtragen ohne Erfinden | 13 | keine |
| P3 | Seite „Eintragen“ und Erzählen | 11 | keine |
| P4 | Tageswechsel und Tagesgrenze | 7 | keine |
| P5 | Entwürfe dauerhaft, Verlassen mit Rückfrage | 9 | keine |
| P6 | Rückgängig und Löschen überall | 12 | keine |
| P7 | Tageswerte (Schlaf, Energie, Messwerte) | 12 (+ Rest QS-11) | DayCards |
| P8 | Autokorrektur ohne stille Änderungen | 1 | store |
| P9 | Neue optionale Felder (Armband eigenes, Befund-Zeichen, letzter Termin, Zeitzone) | 4 | types |
| P10 | Abgleich je Feld | 2 | syncMerge |
| P11 | Daten & Sicherung, Sync sichtbar | 9 | keine |
| P12 | Aktivität | 8 | keine |
| P13 | Messwerte, Armband, Wetter | 11 | keine |
| P14 | Befunde, Ausprobieren, Arzt | 15 | keine |
| P15 | Heute: Feinschliff | 16 | keine |
| P16 | Erinnerungen, Pause, krank, Tag abschließen | 12 | worker |
| P17 | Verlauf | 15 | keine |
| P18 | Mehr, Felder, Tracker | 6 | keine |
| P19 | Tippflächen, Schrift, Wörter | 10 | keine |

### P1 „jetzt“, Zukunft und Startwerte

- **Ziel:** Jede Ereignis-Uhrzeit bietet „jetzt“, sobald es stimmen kann. Das betrifft vor allem „Wann bist du aufgestanden?“ und „Wann bist du aufgewacht?“ zu jeder Tageszeit am heutigen Tag. Die Zukunft ist überall gesperrt, die Startwerte folgen QR-13, und die Regeln werden automatisch geprüft.
- **Lücken:** A-01, B-01 (Aufgestanden und Aufwachzeit nur 04–10), A-08 (Handy erst ab 20 Uhr), A-02, B-07, B-26, B-27 (Zukunft, „+1 Std“), B-13 („jetzt“-Chips und Startwert auf `#/now` folgen dem gewählten Zeitpunkt), C-11, C-12 (Aktivität: „jetzt/vor …“, „bis jetzt“, 04:00–04:59), A-07, B-34 („vor …“ über 04:00), QS-16, QS-11 (Grenz-Konstanten; der DayCards-Teil folgt in P7), QS-12 (Startwerte an Feld-ID), QS-17, QS-20 (Regel-Prüfhelfer, PR-Vorlage).
- **Dateien:**
  - `core/fields/presets.ts`: `nowAllowed` ohne Fenster „morning/evening“, nur „Morgen-Feld 00:00–03:59 nein“; Schlüssel = Vorlagen-Feld-ID.
  - `core/diary/wake.ts` (`WAKE_PRESET`), `core/diary/getUp.ts`, `core/diary/moments.ts` (Konstanten), `core/diary/when.ts`, `core/diary/activities.ts`, `core/fields/templates.ts`.
  - `components/fieldInputs.tsx`, `components/AnamnesisEditor.tsx`, `features/today/GetUpControl.tsx`, `features/entry/EntryPage.tsx` (WakeControl, Zeit-Chips, `EntryDayProvider at`), `features/entry/WhenSelect.tsx`, `features/activity/ActivityForm.tsx`.
  - `e2e/helpers.ts` (feste Uhr, Tipp-Zähler), `.github/pull_request_template.md`, `AGENTS.md` (Zeile „Querschnitts-Regeln aus DETAILPLAN geprüft“).
  - `project-docs/DECISIONS.md` (neue Zeile ersetzt D-039 (3) im Teil Tageszeit).
- **Zentrale Dateien:** keine. Das Schlaf-Fenster in `DayCards.tsx` (Aufwachzeit dort, C-16) folgt in P7. Bis dahin gilt dort weiter „letzte Nacht = kein jetzt“.
- **Akzeptanzkriterien:**
  1. „Wann bist du aufgestanden?“ und „Wann bist du aufgewacht?“ zeigen am heutigen Tagebuch-Tag „jetzt“ zu **jeder** Uhrzeit von 04:00 bis 23:59, geprüft an allen Prüfzeiten aus QR-10. Zwischen 00:00 und 03:59 gibt es kein „jetzt“. Das Fenster 04–10 gibt es nicht mehr.
  2. Um 11:30 ohne Aufwachzeit: „Nein, später“ → „jetzt“ → gespeichert 11:30, höchstens 2 Tipps ab dem Morgen-Reiter (QR-39).
  3. „Handy weggelegt um“ bietet live zu jeder Uhrzeit „jetzt“, auch um 14:00. Der Wecker bietet nie „jetzt“ und startet bei 08:00. Arzttermin, Erinnerungszeiten und Baukasten haben kein „jetzt“.
  4. Aktivität: Beginn mit „jetzt · vor 15 Min · vor 30 Min · vor 1 Std“, Ende mit „bis jetzt“. „gerade zu Ende“ um 04:30 ergibt einen Beginn vor 04:00 ohne Zukunftswarnung.
  5. Uhrzeit nach jetzt (Aufwachzeit, Aufstehzeit, Handy, Seit wann, „Andere Zeit…“, „Wann?“) zeigt „liegt in der Zukunft“, „Speichern“ ist gesperrt. „+1 Std“ ist ausgegraut, wenn es nach jetzt läge (Aufwachzeit 10:50, jetzt 11:30).
  6. Startwerte genau nach QR-13. Tests: Aufgestanden 07:40 mit Aufwachzeit 07:00 → 07:10. Um 11:30 mit Aufwachzeit 07:00 → 11:30. Aufwachzeit 14:00 ohne Wecker und ohne letzte Zeit ≤ jetzt → 14:00.
  7. `#/now` mit „vor 2 Std“: Kein „jetzt“-Chip, der Startwert folgt dem gewählten Zeitpunkt. Eine Wahl über 04:00 zeigt „zählt zu So 06.12.“.
  8. Abendbeginn 18:00, Tagesgrenze 04:00 und Morgen-Vorschlag bis 15:00 kommen aus einer Konstanten-Stelle. Ein Test findet keine abweichende Zahl außerhalb von `DayCards.tsx`.
  9. Ein umbenanntes Vorlagen-Feld („Aufgestanden um“ → „Aufgestanden“) behält Startwert und „jetzt“-Regel.
  10. Der „heute“-Chip bei Kalendertag-Feldern zeigt zwischen 00:00 und 03:59 das Datum.
  11. Die PR-Vorlage hat die Zeile „Querschnitts-Regeln (DETAILPLAN Abschnitt 2) geprüft: …“.
- **Tests:**
  - Unit `src/core/__tests__/presets.test.ts`: Matrix Feld × Prüfzeit aus QR-10.
  - Unit `wake.test.ts`, `getUp.test.ts` (Startwerte, „+1 Std“-Sperre), `when.test.ts` (Zukunft, 04:00-Grenze), `activities.test.ts` (04:30, „bis jetzt“), `moments.test.ts` (Konstanten).
  - e2e `e2e/jetzt.spec.ts` (390 und 375 px) mit festen Uhren 01:30, 04:00, 11:30, 14:00, 22:30: „jetzt“ sichtbar bzw. nicht sichtbar, Tipp-Zähler, Zukunftssperre. `vorbelegung*.spec.ts` und `aktivitaet.spec.ts` werden angepasst.

### P2 Nachtragen ohne Erfinden

- **Ziel:** Beim Nachtragen wird keine Uhrzeit erfunden, Gewähltes bleibt stehen, und ein spät nachgeholter Morgen zählt als Morgen.
- **Lücken:** A-05, QS-15 (Morgen mit Aufstehzeit statt Speicherzeit), A-10 (Fuß-Link 12:00), A-12 („Zuletzt gegessen“ am gezeigten Tag), B-08, B-09 (`?d=`, `at=<Tag>` ohne 12:00), B-10 (leerer Eintrag), B-11 (Zeitwahl bleibt), B-14 („Seit wann“ nicht still übernommen), B-23 (Hinweis nur heute), C-31 (Aktivität beim Nachtragen ohne 12:00), D-02 (Uhrzeit nicht aus der Scrollstelle, ENT-08), D-05 („Alle Felder“ am früheren Tag ohne „jetzt“ und „Erzählen“).
- **Dateien:** `features/entry/EntryForm.tsx`, `features/entry/EntryPage.tsx`, `features/today/MomentCard.tsx`, `features/today/ExtraBlocks.tsx`, `features/today/TodayPage.tsx`, `features/history/QuickAddSheet.tsx`, `features/activity/ActivityForm.tsx`, `features/body/BodyFlow.tsx` (nur `onset`-Vorgabe), `core/diary/moments.ts`, `core/diary/when.ts`, `core/diary/activities.ts`.
- **Zentrale Dateien:** keine. Die DayCards-Seite des Körper-Eintrags (A-11, B-15) folgt in P7.
- **Akzeptanzkriterien:**
  1. `#/t/<id>/entry?d=2026-11-29` und `#/now?m=all&at=2026-11-29`: Die Uhrzeit ist leer, „Speichern“ bleibt gesperrt, bis sie gewählt ist. Es gibt kein „jetzt“ und kein „Erzählen“.
  2. Ein Formular ohne Angabe lässt sich nicht speichern.
  3. Nachtragen am 01.12. um 20:00 → „Gespeichert · Di 01.12. 20:00“. Die Zeitwahl bleibt auf 01.12. 20:00, und es kommt kein Hinweis „frage ich nach“.
  4. Morgen um 14:00 nachgeholt, aufgestanden 07:20 → Eintrag 07:20, Morgen-Beschwerden zählen zum Morgen.
  5. ＋ an einem früheren Tag in der Tagesansicht nach dem Scrollen: Die Uhrzeit ist leer und Pflicht.
  6. Neuer Körper-Eintrag ohne „Mehr Angaben“ speichert kein `onset` vom letzten Eintrag.
  7. „Zuletzt gegessen“ am 01.12. nennt die letzte Mahlzeit dieses Tages.
- **Tests:** Unit `moments.test.ts` (Zeitstempel des Morgens), `when.test.ts` (Nachtragen-Pflicht). e2e `e2e/nachtragen.spec.ts` (390 und 375 px), `nachbessern.spec.ts` anpassen.

### P3 Seite „Eintragen“ und Erzählen

- **Ziel:** `#/now` verhält sich wie Heute, und Erzählen speichert nur das, was gesagt wurde, am richtigen Tag.
- **Lücken:** B-02 (Moment-Wechsel speichert mit), B-03 (Kalendertag statt Tagebuch-Tag), B-04, B-05, B-06, B-36 (Erzählen: Zeitpunkt, Armband, „aufgewacht“, Korrekturen), B-12 (eine Zeitwahl-Regel), B-21 (gleiche Momente wie Heute), B-22 (Vorschlag „passend“), B-25 (Wortlaut), B-32 („wie zuletzt“ an der Stufenzeile).
- **Dateien:** `features/entry/EntryPage.tsx`, `features/entry/SpeakCard.tsx`, `features/entry/WhenSelect.tsx`, `features/today/MomentCard.tsx`, `features/today/QuickCheck.tsx`, `core/diary/speech.ts`, `core/diary/when.ts`, `core/diary/drafts.ts`.
- **Zentrale Dateien:** keine.
- **Akzeptanzkriterien:**
  1. Morgen auf `#/now` ausfüllen, zu Mittag wechseln, speichern → nur die Mittag-Felder werden gespeichert, und der Morgen-Chip trägt einen Punkt.
  2. Um 01:30 gespeicherte Abend-Stimmung gehört zum Vortag.
  3. Erzählen mit „vor 2 Std“ speichert zu diesem Zeitpunkt. Ein Armband-Wert 06:40 bleibt bis „ersetzen?“. Um 21:30 setzt „aufgewacht“ kein Ereignis „aufgestanden“.
  4. Zeit-Chips und Sperren sind auf Heute und `#/now` gleich, ein e2e-Test vergleicht beide.
  5. `#/now?m=morning` zeigt dieselbe Fragenliste wie Heute, „Nase zu“ nur einmal.
  6. Eine korrigierte Erzählen-Angabe bleibt, wenn ein Wort angehängt wird.
- **Tests:** Unit `speech.test.ts`, `when.test.ts`. e2e `e2e/eintragen-seite.spec.ts` (390 und 375 px).

### P4 Tageswechsel und Tagesgrenze

- **Ziel:** Über 04:00 offen gelassen, ist die App sofort auf dem neuen Tag. Tagesgrenze, Zeitumstellung und Kalendertag-Ausnahmen stimmen überall.
- **Lücken:** QS-01, D-21 (offene App bleibt auf dem alten Tag), A-06 (Frühaufsteher vor 04:00, ENT-01), QS-08 (Zeitumstellung überall), E-16 (Arzttermin nach Kalendertag), A-21 (Wochenrückblick), A-13 („heute/gestern“ an früheren Tagen).
- **Dateien:** `features/today/TodayPage.tsx`, `features/history/HistoryPage.tsx`, `features/history/WeekReviewCard.tsx`, `features/doctor/DoctorReport.tsx`, `features/today/TodayOverview.tsx`, `core/model/dates.ts`, `core/diary/getUp.ts`, `core/diary/lastNight.ts`, `core/diary/when.ts`, ein neuer Haken `useDiaryToday()` in `src/components/`.
- **Zentrale Dateien:** keine.
- **Akzeptanzkriterien:**
  1. App um 03:58 offen mit angefangenem Entwurf, Uhr auf 04:01 → Kopf „Heute“ = neuer Tag. Der Entwurf zeigt „zählt zu Sa 05.12.“.
  2. Ein Morgen-Eintrag ab 03:00 mit „aufgestanden“ gehört zum neuen Tag (Vorschlag ENT-01).
  3. Am 28.03.2027 ergibt 02:30 den Wert 03:30 mit Hinweis. Die Nacht 25.10.2026 23:00–07:00 dauert 9 Std.
  4. Um 01:30 am Termintag steht „Termin heute“, nicht „morgen“.
  5. Montag zeigt die ganze letzte Woche.
- **Tests:** Unit `dates.test.ts`, `when.test.ts`, `lastNight.test.ts` (Umstellung). e2e `e2e/tageswechsel.spec.ts` (390 und 375 px, Uhr springt über 04:00).

### P5 Entwürfe dauerhaft, Verlassen mit Rückfrage

- **Ziel:** Angefangenes geht nicht verloren, auch wenn iOS die App beendet. Wer mit Eingaben ein Fenster oder eine Seite verlässt, wird gefragt.
- **Lücken:** QS-03, A-18 (Entwürfe nur im Arbeitsspeicher), A-03, B-28 (Aufwachzeit wird Teil des Entwurfs, ENT-03), D-01 (QuickAdd), E-02 (Befund-Fenster), B-18 („Abbrechen“ sichtbar, Rückfrage), E-15 (Fragen-Diktat), F-18 (`data-dirty`).
- **Dateien:** `core/diary/drafts.ts` (Speicher `byot:drafts`, reine Logik mit Speicher-Schnittstelle), `platform/localStore.ts`, `components/Sheet.tsx`, `components/confirm.tsx`, `features/entry/EntryPage.tsx` (WakeControl), `features/entry/EntryForm.tsx`, `features/history/QuickAddSheet.tsx`, `features/labs/LabsPage.tsx`, `features/doctor/DoctorReport.tsx`, `features/builder/TrackerBuilder.tsx`, `platform/autoUpdate.ts`.
- **Zentrale Dateien:** keine.
- **Akzeptanzkriterien:**
  1. Morgen halb ausgefüllt, Seite neu laden → alle Eingaben und der gewählte Reiter sind wieder da. Nach „Speichern“ ist der Entwurf weg.
  2. Ein Tipp auf die leere Aufwachzeit schreibt nichts in den Tag. Erst „Speichern“ schreibt, „Leeren“ verwirft.
  3. QuickAdd, Befund-Fenster, Formular und Baukasten mit Eingaben: ✕, Hintergrund, Escape und Zurück fragen „Eingaben verwerfen?“.
  4. Fragen-Diktat: Der Entwurf übersteht das Verlassen der Seite.
  5. Auto-Update lädt nicht neu, solange `data-dirty` gesetzt ist.
- **Tests:** Unit `drafts.test.ts` (Schlüssel, Ablauf, Speichern löscht). e2e `e2e/entwuerfe.spec.ts` (390 und 375 px, `page.reload()`).

### P6 Rückgängig und Löschen überall

- **Ziel:** Alles, was gespeichert, geändert oder gelöscht wird, lässt sich mit derselben Leiste zurücknehmen (QR-22, QR-23).
- **Lücken:** A-04 (Rückgängig nimmt Tageswerte mit, Formular kommt zurück), B-19, B-17, B-20, B-37 (Formular, Notiz), C-01 (Rückgängig nach Ändern löscht die Aktivität), D-12, D-13 (3D, Tabelle), E-01 („Absagen“ behält abgehakte Fragen), E-06 (Frage ✕), E-09 (Versuch beenden), E-19 (Befund und Idee).
- **Dateien:** `components/UndoBar.tsx`, `components/EntryRow.tsx`, `components/NoteLine.tsx`, `features/entry/EntryPage.tsx` (SavedCard), `features/entry/EntryForm.tsx`, `features/activity/ActivitySheet.tsx`, `features/body/BodyPage.tsx`, `features/history/DataTable.tsx`, `features/doctor/DoctorReport.tsx`, `features/experiments/ExperimentsPage.tsx`, `features/labs/LabsPage.tsx`, `core/diary/undo.ts` (neu: vorherigen Stand merken).
- **Zentrale Dateien:** keine. Gespeichert wird über die vorhandenen Store-Aktionen, `store.tsx` bleibt unverändert. Wird dort eine neue Aktion nötig, kommt sie in P8.
- **Akzeptanzkriterien:**
  1. Morgen mit Energie speichern → „Rückgängig“ → Eintrag und Energie sind weg, das Formular zeigt die Eingaben wieder.
  2. Aktivität ändern → „Rückgängig“ → die vorige Fassung ist da, nicht gelöscht.
  3. Löschen in Formular, 3D, Tabelle, Notiz und Frage → „Gelöscht · Rückgängig“ für mindestens 6 s, ohne Rückfrage.
  4. `#/t/<id>/entry/gibtsnicht` zeigt „Diesen Eintrag gibt es nicht mehr“ ohne Speichern-Knopf.
  5. „Absagen“ eines Termins löscht keine abgehakten Fragen.
- **Tests:** Unit `undo.test.ts`. e2e `e2e/rueckgaengig.spec.ts` (390 und 375 px, ein Ablauf je Ort).

### P7 Tageswerte (Schlaf, Energie, Messwerte)

- **Ziel:** Die Tageskarte legt nichts doppelt an und erfindet keine Uhrzeit. Schlaf ist vollständig und korrigierbar, und „jetzt“ und die Grenzen gelten auch hier.
- **Lücken:** A-11, B-15 (Körper-Eintrag aus Tageswerten ohne 12:00), C-05, C-10 (Messwert ändern statt doppelt, ein Ort), A-27 (Abend ab 18:00), A-28, C-32 (Schlaf-Startwert), C-16 (Aufwach- und Aufstehzeit im Schlaf-Fenster, mit „jetzt“ nach QR-10), C-17 (Armband-Schlaf korrigierbar), C-21 (Energie-Wortlaut), C-27 (Formate), C-29 (Löschen mit Rückgängig), dazu der Rest von QS-11.
- **Dateien:** `features/today/DayCards.tsx`, `features/today/FieldsCard.tsx`, `core/diary/lastNight.ts`, `core/diary/health.ts`.
- **Zentrale Dateien:** **DayCards.tsx** (einziges Paket).
- **Akzeptanzkriterien:**
  1. Tipp auf einen Messwert mit Uhrzeit ändert ihn, und `entries` behält dieselbe Anzahl.
  2. Körper-Eintrag aus Tageswerten am 30.11.: Die Uhrzeit ist Pflicht.
  3. Abend-Stimmung in der Tageskarte ab 18:00, nicht 17:00.
  4. Der Schlaf-Stepper startet beim eigenen letzten Wert, sonst aus Handy- und Aufwachzeit.
  5. Im Schlaf-Fenster stehen Aufwach- und Aufstehzeit mit denselben Regeln wie P1. Ein Armband-Schlaf lässt sich überschreiben.
  6. „7 Std 15 Min“, „71,5“.
  7. Ein geleerter Messwert lässt sich zurückholen.
- **Tests:** Unit `lastNight.test.ts`, `health.test.ts`. e2e `e2e/tageswerte.spec.ts` (390 und 375 px), `anzeige-heute.spec.ts` anpassen.

### P8 Autokorrektur ohne stille Änderungen

- **Ziel:** Gespeicherte Essen- und Medikamenten-Namen ändert nur der Mensch.
- **Lücken:** B-16.
- **Dateien:** `core/diary/autocorrect.ts`, `platform/autoUpgrade.ts`, `state/store.tsx`, die Eingabe-Vorschläge in `components/SearchOrCreate.tsx`.
- **Zentrale Dateien:** **store.tsx** (einziges Paket).
- **Akzeptanzkriterien:**
  1. Ein gespeichertes „Testmittel“ bleibt nach Neustart und Vorlagen-Abgleich unverändert.
  2. Beim Tippen erscheint „meintest du …?“. Bei Medikamenten wird nie unscharf ersetzt.
  3. Der Vorlagen-Abgleich ergänzt nur Felder, schreibt vorher einen Wiederherstellungspunkt und setzt `updatedAt`.
- **Tests:** Unit `autocorrect.test.ts` (keine Änderung alter Einträge), Migrationstest. e2e `e2e/autokorrektur.spec.ts` (390 und 375 px).

### P9 Neue optionale Felder

- **Ziel:** Vier Daten-Lücken brauchen ein neues optionales Feld. Sie kommen in einem PR zusammen, damit `types.ts` nur einmal offen ist.
- **Lücken:** C-07 (Herkunft je Wert: Eigenes gewinnt gegen das Armband), E-03 (Zeichen „<“/„>“ am Laborwert), E-12 (letzter Termin), QS-07 (Heimat-Zeitzone, ENT-02).
- **Dateien:** `core/model/types.ts`, `core/model/storage.ts` (normalize), `core/diary/health.ts`, `platform/healthInbox.ts`, `core/labs/labs.ts`, `features/labs/LabsPage.tsx`, `features/doctor/DoctorReport.tsx`, `core/analysis/onePage.ts`, `core/model/dates.ts`.
- **Zentrale Dateien:** **types.ts** (einziges Paket).
- **Akzeptanzkriterien:**
  1. Alte Daten ohne die neuen Felder laden unverändert (Migrationstest).
  2. Eine eigene Aufwachzeit bleibt nach dem Health-Abgleich eigen und löschbar.
  3. „< 0,5“ wird als „< 0,5“ gespeichert und angezeigt.
  4. „Termin war ✓“ speichert den Tag. Das Blatt zählt „seit dem letzten Termin“.
  5. Mit Heimat-Zeitzone bleiben alte Einträge auf einer Reise an ihrem Tag.
- **Tests:** Unit `storage.test.ts` (Migration), `health.test.ts`, `labs.test.ts`, `onePage.test.ts`, `dates.test.ts`. e2e `e2e/befunde.spec.ts` und `e2e/arzttermin.spec.ts` erweitern (390 und 375 px).

### P10 Abgleich je Feld

- **Ziel:** Gleichzeitige Änderungen an verschiedenen Feldern landen nicht mehr still in der Konfliktliste.
- **Lücken:** QS-02, E-24.
- **Dateien:** `core/model/syncMerge.ts`, `platform/syncEngine.ts`, `features/settings/SettingsPage.tsx` (Konfliktanzeige).
- **Zentrale Dateien:** **syncMerge.ts** (einziges Paket). Datenprüfung: so viele Prüfrunden wie nötig (AGENTS.md).
- **Akzeptanzkriterien:**
  1. Gerät A ändert die Energie, Gerät B die Notiz desselben Tags → beides bleibt, ohne Konflikt.
  2. Zwei Fragen auf zwei Geräten ergänzt → beide sind da.
  3. Dasselbe Feld verschieden geändert → ein Konflikt mit Wahl.
  4. Alte Revisionen bleiben lesbar.
- **Tests:** Unit `syncMerge.test.ts` (Feld-Matrix, Profil-Fragen, alte Formate). e2e `e2e/sync-sicherung.spec.ts` erweitern (390 und 375 px). Staging-Probe nach RESTORE.md.

### P11 Daten & Sicherung, Sync sichtbar

- **Ziel:** Kein Datenverlust durch einen Tipp. Der Sync-Zustand ist auf dem Handy sichtbar.
- **Lücken:** F-01 (Sync-Zustand), F-02 (Tagebuch löschen/verstecken), F-03 (Sicherung einlesen), F-04 („Alles löschen“), F-05 (Frühere Fassungen zurückholen), F-12 (Abmelden; ohne Worker-Teil), F-14 (Dateinamen), F-15 (Wörter, Seite Datenschutz), F-17 (Profil).
- **Dateien:** `features/settings/SettingsPage.tsx`, `platform/cloudSync.tsx`, `platform/localStore.ts`, `platform/save.ts`, `platform/files.ts`, `features/settings/SessionsCard.tsx`, `src/app/App.tsx` (SyncBadge), `core/model/storage.ts`.
- **Zentrale Dateien:** keine. Ein Worker-Teil von F-12 kommt nur in P16.
- **Akzeptanzkriterien:**
  1. Offline zeigt Kopf und Mehr „offline – wird übertragen“, nie „online gespeichert“.
  2. Das Tagebuch hat kein „Löschen“ und „Verstecken“ mit einem Tipp. Archivieren schreibt einen Wiederherstellungspunkt und zeigt Rückgängig.
  3. „Sicherung einlesen“ zeigt Dateidatum und Vergleich (Einträge vorher/nachher) und „auf allen Geräten“. „Stand vor dem Einlesen zurückholen“ funktioniert.
  4. „Alles löschen“ schreibt einen Wiederherstellungspunkt auf dem Gerät, unabhängig vom Download.
  5. Eine frühere Fassung lässt sich in der App zurückholen.
  6. Dateinamen `mein-befinden-JJJJ-MM-TT…` mit lokalem Datum.
- **Tests:** Unit `storage.test.ts` (Wiederherstellungspunkt). e2e `e2e/daten-sicherung.spec.ts` erweitern (390 und 375 px).

### P12 Aktivität

- **Ziel:** Eine Aktivität ist schnell wiederholt und läuft nie still weiter oder falsch zu Ende.
- **Lücken:** C-02, C-03, D-03, D-26 (über Nacht oder vergessen: „noch?“ und „bis …“), C-13 („wie zuletzt“), C-14 (alle Namen), C-15 (eigene als Bewegung), C-28 (Formular-Wörter).
- **Dateien:** `features/activity/ActivityForm.tsx`, `features/activity/RunningActivityBar.tsx`, `features/activity/ActivitySheet.tsx`, `core/diary/activities.ts`.
- **Zentrale Dateien:** keine.
- **Akzeptanzkriterien:**
  1. Eine Aktivität seit gestern 18:00: Heute steht „läuft seit gestern 18:00 – noch?“ mit „bis …“. „Beenden“ speichert nicht still 10½ Std.
  2. Eine Aktivität älter als 16 Std bleibt sichtbar, bis sie beendet ist.
  3. „wie zuletzt“ legt die gestrige Aktivität mit Dauer vor, gespeichert wird erst mit „Speichern“.
  4. Arbeit, Einkaufen, Haushalt, Autofahren und Treffen sind beim ersten Mal da. Eine eigene Aktivität ist als Bewegung markierbar.
- **Tests:** Unit `activities.test.ts`. e2e `e2e/aktivitaet.spec.ts` erweitern (390 und 375 px).

### P13 Messwerte, Armband, Wetter

- **Ziel:** Armband- und Wetterdaten kommen vollständig an und überschreiben nichts Eigenes. Messwerte sind plausibel.
- **Lücken:** C-04 (Plausibilität), C-06 (HRV aus dem Kurzbefehl), C-08 (nur der Morgen-Wecker setzt die Aufwachzeit), C-09 (Ortswechsel überschreibt keinen Verlauf), C-19 (Blutdruck „120/80“), C-20 (HRV in Auswertungen), C-22 (Hinweis „neue Daten“), C-24 (Zepp), C-25, C-26 (Wetter), C-30 (Seitenaufbau).
- **Dateien:** `core/diary/health.ts`, `core/diary/healthSamples.ts`, `platform/healthInbox.ts`, `features/settings/HealthPanel.tsx`, `features/settings/ZeppImport.tsx`, `core/diary/zeppImport.ts`, `features/settings/WeatherCard.tsx`, `platform/weather.ts`, `platform/useWeatherSync.ts`, `features/today/FieldsCard.tsx`, `core/analysis/manualHealth.ts`, `features/settings/SettingsPage.tsx`.
- **Zentrale Dateien:** keine. Ein Worker-Teil von C-08 kommt nur in P16.
- **Akzeptanzkriterien:**
  1. Puls 300 oder Blutdruck 80/120 → „Stimmt das?“.
  2. `V|…` aus dem Kurzbefehl ergibt einen HRV-Wert.
  3. Ein Wecker-Stopp um 15:00 ändert die Aufwachzeit nicht.
  4. Ein Ortswechsel lässt 92 Tage Wetter unverändert.
  5. Die Ortssuche zeigt mehrere Treffer zur Wahl. Offline steht „offline“.
  6. HRV erscheint in „Letzte Tage“ und in `__health`.
- **Tests:** Unit `health.test.ts`, `healthSamples.test.ts`, `weather.test.ts`, `zeppImport.test.ts`. e2e `e2e/armband.spec.ts` (390 und 375 px).

### P14 Befunde, Ausprobieren, Arzt

- **Ziel:** Befunde und Versuche sind korrigierbar, und das Arztblatt hält, was die App verspricht.
- **Lücken:** E-04 (Ende wählbar), E-05 (Normbereich gleiches Labor), E-07 (Befund ändern/löschen), E-08 (Versuch ändern/löschen), E-10 (zwei Versuche), E-11 (Einheiten), E-13 (Schübe im Blatt), E-14 (Dokumente hochladen/löschen), E-17 (Kommentar je Wert), E-18 (Hinweise nur heute), E-20 (Zahlentastatur), E-22 (Wortlaut), E-23 (Tracker-Bericht), E-25 („Ausprobiert“ im Blatt), B-31 (Schub-Text).
- **Dateien:** `features/labs/LabsPage.tsx`, `features/labs/LabsCompare.tsx`, `core/labs/labs.ts`, `core/labs/compare.ts`, `features/experiments/ExperimentsPage.tsx`, `core/diary/experiments.ts`, `features/doctor/DoctorReport.tsx`, `features/doctor/OnePageSummary.tsx`, `core/analysis/onePage.ts`, `features/settings/DocumentsCard.tsx`, `platform/files.ts`, `features/builder/views/ReportView.tsx`, `features/body/BodyFlow.tsx` (nur Text), `features/today/TodayPage.tsx` (Hinweise).
- **Zentrale Dateien:** keine. Die Worker-Endpunkte `/api/file` und `/api/trash` gibt es schon.
- **Akzeptanzkriterien:**
  1. Ein Laborwert-Tippfehler lässt sich korrigieren. Ein ganzer Befund lässt sich löschen, mit Rückgängig.
  2. „Beenden“ eines Versuchs fragt nach dem Ende (Standard heute, wählbar).
  3. Der Normbereich wird nur aus demselben Labor vorgeschlagen.
  4. µg/l und ng/ml sind vergleichbar.
  5. Ein Schub erscheint im Blatt, ebenso „Ausprobiert“.
  6. Ein Dokument lässt sich hochladen und löschen (Papierkorb).
- **Tests:** Unit `labs.test.ts`, `compare.test.ts`, `experiments.test.ts`, `onePage.test.ts`. e2e `befunde.spec.ts`, `arzttermin.spec.ts` und `e2e/ausprobieren.spec.ts` (390 und 375 px).

### P15 Heute: Feinschliff

- **Ziel:** Der tägliche Weg auf Heute ist ohne Umwege und ohne falsche Wörter.
- **Lücken:** A-09 („kein Wecker“, ENT-12), A-14 (Nachfrage, ENT-14), A-15 (Stimmung zählt als eingetragen), A-16 (Stufe zurück), A-17 (Reiter klappt zu), A-19 (eigenes Gefühl), A-23 (Onboarding), A-24 (SetupCard), A-25 (Erinnerungs-Karte), A-26 (leere Vergleiche), A-29 („Mein Tag“ öffnet Karte), A-30 (Layout-Sprung Aufwachzeit), A-31 („wie zuletzt“ krank), B-29 (nur Bristol), B-30 („Hat es geholfen?“ je Maßnahme), B-33 (Körper-Stärke abwählbar).
- **Dateien:** `features/today/TodayPage.tsx`, `features/today/TodayOverview.tsx`, `features/today/MomentCard.tsx`, `features/today/QuickCheck.tsx`, `features/today/MoodFeelings.tsx`, `features/today/HelperCard.tsx`, `features/today/Onboarding.tsx`, `features/today/SetupCard.tsx`, `features/entry/EntryPage.tsx` (FollowUpCard), `features/body/BodyFlow.tsx`, `core/diary/moments.ts`, `core/diary/dayStatus.ts` (neu, QR-33), `core/fields/templates.ts`.
- **Zentrale Dateien:** keine. Das Kennzeichen „Nachfrage weggeklickt“ liegt in einem vorhandenen optionalen Feld des Tages. Falls doch ein neues Feld nötig ist, gilt das erst nach dem Merge von P9 und wird dort nachgetragen.
- **Akzeptanzkriterien:**
  1. Nur die Stimmung getippt → Mittag zeigt eine Uhrzeit, nicht „offen“.
  2. Kachel-Stufe mit einem Tipp eins zurück.
  3. Nach „Fertig“ klappt der Reiter zu, der nächste offene Moment geht auf.
  4. „＋ Eigenes“ Gefühl ohne `window.prompt`. Das eigene Gefühl steht am nächsten Tag als Chip da.
  5. „Alles gut“ zeigt Rückmeldung mit Rückgängig. ✕ gilt auf allen Geräten.
  6. Ein Tag ohne Werte zeigt keine Vergleichstexte.
  7. Das Tipp-Budget QR-39 ist für jede Zeile als e2e erfüllt.
- **Tests:** Unit `dayStatus.test.ts`, `moments.test.ts`. e2e `e2e/heute-eintragen.spec.ts` erweitern und `e2e/tipp-budget.spec.ts` (390 und 375 px).

### P16 Erinnerungen, Pause, krank, Tag abschließen

- **Ziel:** Erinnerungen fragen nach dem, was wirklich offen ist, lassen sich pausieren und ruhen an Kranktagen.
- **Lücken:** F-06 (zwei Erinnerungssysteme), F-07 (offener Moment, 90-Min-Regel), F-08 (Pause, Krank-Modus), F-11 (Erinnerungszeiten), QS-19 (Wochenende, ENT-11), QS-09 („liege noch“), QS-10 („Heute krank“ mit einem Tipp, ENT-09), A-20, D-07 (Tag abschließen mit Wirkung, ENT-07), C-18 (Wecker-Adresse Status), C-23 („Aufwachzeit“ in der Worker-Antwort), QS-13 (Health-Schlüssel aus der Adresse, zuletzt, ENT-10).
- **Dateien:** `scripts/worker-template.js`, `features/settings/RemindersPanel.tsx`, `platform/pushReminders.ts`, `platform/reminders.ts`, `core/diary/reminderTimes.ts`, `core/diary/schedule.ts`, `core/diary/dayStatus.ts`, `public/sw.js`, `features/settings/HealthPanel.tsx`, `features/today/TodayPage.tsx` (DayClose, krank), `core/analysis/*` (abgeschlossener Tag lesend).
- **Zentrale Dateien:** **worker-template.js** (einziges Paket). Erst Staging, dann Freigabe.
- **Akzeptanzkriterien:**
  1. Ist der Morgen erledigt, fragt die 20:30-Erinnerung nach dem Abend. Nachgetragene Stimmung zählt für die Ruhe.
  2. Das Tagebuch hat keinen zweiten Zeitplan 20:00.
  3. „Pause bis …“ und „Heute krank“ (ein Tipp) stoppen Erinnerungen bis zum Ende. Mehr zeigt „Erinnerungen an/aus“.
  4. Sonntag 09:00 kommt keine Erinnerung, die Standardzeit am Wochenende ist 1 Std später.
  5. Ein leeres Zeitfeld löscht keine Zeit. Fehler werden angezeigt.
  6. Ein abgeschlossener Tag zählt im Verlauf als eingetragen, fehlende Hauptbeschwerden gelten lesend als „keine“.
  7. Der Wecker-Status bleibt nach Neuladen. Die Worker-Antwort sagt „Aufwachzeit“.
- **Tests:** Unit `reminderTimes.test.ts`, `schedule.test.ts`, `dayStatus.test.ts`, Worker-Tests (falls vorhanden) bzw. Staging-Probe. e2e `e2e/erinnerungen.spec.ts` (390 und 375 px).

### P17 Verlauf

- **Ziel:** Der Verlauf zeigt ehrlich, was eingetragen ist, und jeder Tag ist mit einem Tipp erreichbar.
- **Lücken:** D-04 („Heute wieder“), D-06 (Wirkungen-Auswahl), D-08 (Kalender-Leere), D-10 (Ganztags-Chips), D-11 (Kopf der Tagesansicht), D-14, D-18 (Beschwerde-Fenster, Erkenntnisse, ENT-15), D-15, D-16 (Alle Tage, Tag öffnen), D-17, D-20 (Wirkungen, ENT-16), D-22 (eine Zählung), D-23, D-24, D-25 (Wörter, Reiter, Knöpfe).
- **Dateien:** `features/history/*` (HistoryPage, AllDaysPage, DayViewPage, QuickAddSheet, ComplaintSheet, ImpactsPage, Insights, SymptomTrendCard, DataTable), `core/analysis/verlauf.ts`, `core/analysis/impacts.ts`, `src/app/Nav.tsx`.
- **Zentrale Dateien:** keine. Braucht D-10 eine Funktion aus `DayCards.tsx`, ist P7 dann schon gemergt.
- **Akzeptanzkriterien:**
  1. Ein abgeschlossener Tag, ein Tag nur mit Tageswerten und ein leerer Tag sehen im Kalender verschieden aus, und `dayStatus()` liefert dieselbe Antwort.
  2. Wirkungen merken die Auswahl und haben keine Vorgabe „Bauch“.
  3. Erkenntnisse stehen im Beschwerde-Fenster.
  4. Ein Tipp auf eine Tabellenzeile öffnet den Tag.
- **Tests:** Unit `verlauf.test.ts`, `impacts.test.ts`. e2e `verlauf.spec.ts`, `kalender.spec.ts` und `tagesansicht.spec.ts` erweitern (390 und 375 px).

### P18 Mehr, Felder, Tracker

- **Ziel:** Felder und eigene Wörter lassen sich pflegen, ohne dass Änderungen verloren gehen.
- **Lücken:** F-09 (Felder anpassen), F-10 (Tracker-Detail erreichbar), F-13 (unbekannte Seite), F-16 (Baukasten-Zeitplan), F-19 (Satz „Über die App“, ENT-18), QS-14 (eigene Wörter umbenennen, ausblenden, zusammenführen).
- **Dateien:** `features/builder/TrackerBuilder.tsx`, `features/builder/TrackerDetail.tsx`, `features/settings/SettingsPage.tsx`, `src/app/App.tsx`, `src/app/router.ts`, `core/fields/trackerEdit.ts`, `core/diary/schedule.ts`.
- **Zentrale Dateien:** keine.
- **Akzeptanzkriterien:**
  1. Felder anpassen mit Änderung + Zurück → Rückfrage.
  2. Ein leeres „alle … Minuten“ ist nicht speicherbar.
  3. Ein eigenes Gefühl lässt sich umbenennen. Alte Einträge zeigen den neuen Namen, die ID bleibt.
  4. Tracker-Detail ist von Mehr aus erreichbar.
  5. `#/gibtsnicht` zeigt „Seite nicht gefunden“.
- **Tests:** Unit `trackerEdit.test.ts`. e2e `mehr.spec.ts` erweitern (390 und 375 px).

### P19 Tippflächen, Schrift, Wörter

- **Ziel:** Alles ist groß genug, VoiceOver kann es vorlesen, und überall stehen dieselben Wörter.
- **Lücken:** QS-04 (Eingaben ≥ 16 px), QS-05 (Schrift), QS-06 (sprechende Namen), A-22, B-24, D-09, E-21 (Tippflächen), B-35 (Komma), D-19 (Wortlaut Verlauf), QS-18 (Wortliste prüfen).
- **Dateien:** `src/styles/*`, `components/fieldInputs.tsx`, betroffene Komponenten (nur Klassen und `aria-label`), `src/core/__tests__/wortliste.test.ts`.
- **Zentrale Dateien:** keine. Texte in `DayCards.tsx` sind schon in P7 erledigt.
- **Akzeptanzkriterien:**
  1. Auf Heute, Eintragen, Verlauf, Befunde und Mehr ist jeder Knopf mindestens 44 × 44 px und jedes Eingabefeld mindestens 16 px groß, bei 390 und 375 px gemessen.
  2. Jeder Zeichen-Knopf hat einen Namen mit Feldnamen.
  3. „36,8“ wird auf dem iPhone als 36,8 gespeichert.
  4. Der Wortlisten-Test ist grün.
- **Tests:** Unit `wortliste.test.ts`. e2e `e2e/tippflaechen.spec.ts` (390 und 375 px, misst alle Knöpfe und Eingaben).

## 6. Offene Entscheidungen des Eigentümers

Bis zur Entscheidung gilt der Vorschlag. Das Paket, das davon abhängt, setzt ihn so um, dass er sich leicht ändern lässt.

| ID | Frage | Vorschlag | Paket |
|---|---|---|---|
| ENT-01 | Frühaufsteher vor 04:00: Zu welchem Tag gehört der Morgen? | Ein Morgen-Eintrag ab 03:00 mit „aufgestanden“ gehört zum neuen Tag | P4 |
| ENT-02 | Zeitzone auf Reisen | Heimat-Zeitzone als Einstellung | P9 |
| ENT-03 | Aufwachzeit sofort speichern oder mit „Speichern“? | mit „Speichern“ (Teil des Entwurfs) | P5 |
| ENT-04 | „jetzt“ an jeder Uhrzeit-Frage zu jeder Tageszeit (außer Morgen-Felder 00:00–03:59)? | Ja, ersetzt D-039 (3) im Teil Tageszeit (Wunsch des Eigentümers, Freigabe 81) | P1 |
| ENT-05 | Armband-Wert änderbar, Eigenes gewinnt? | Ja | P9 |
| ENT-06 | Energie je Moment? | Nach 4 Wochen Nutzung entscheiden, vorerst nur Wortlaut | P7 |
| ENT-07 | „Tag abschließen“: echte Wirkung oder nur Häkchen? | Echte Wirkung, nur lesend | P16 |
| ENT-08 | ＋ an früherem Tag in der Tagesansicht: Uhrzeit Pflicht? | Ja | P2 |
| ENT-09 | „Heute krank“ mit einem Tipp? | Ja | P16 |
| ENT-10 | Health-Schlüssel aus der Adresse nehmen? | Ja, nachdem der Kurzbefehl auf den Kopf umgestellt ist | P16 |
| ENT-11 | Wochenend-Erinnerung 1 Std später als Standard? | Ja | P16 |
| ENT-12 | „kein Wecker“ als Antwort? | Ja, als Ereignis „ohne Wecker“ | P15 |
| ENT-13 | Stuhlgang 0–4 und Bristol 1–7 zusammenlegen? | Nur Bristol für neue Einträge, alte bleiben lesbar | P15 |
| ENT-14 | Nachfrage „weggeklickt“ geräteübergreifend? | Ja | P15 |
| ENT-15 | Erkenntnisse und Beschwerde-Linie im Verlauf? | Ja, im Beschwerde-Fenster | P17 |
| ENT-16 | Eigene Aktivitäten als Faktor in Wirkungen? | Ja, Gruppe „Aktivität“ | P17 |
| ENT-17 | Zahl am App-Symbol: 1 oder Anzahl offener Momente? | 1 | P16 |
| ENT-18 | Feedback an Claude in der App? | Nein, nur Chat (Satz in „Über die App“) | P18 |
| ENT-19 | Mehrere Arzttermine, Uhrzeit des Termins? | später | – |
| ENT-20 | Vorgeschichte wieder zeigen? | später | – |
