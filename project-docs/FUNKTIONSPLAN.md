# Funktionsplan „Mein Befinden“

Stand: 30.11. · Status: **Entwurf zur Freigabe durch den Eigentümer**

Dieser Plan ist die Grundlage für alle weiteren Arbeiten, ähnlich wie ein Funktionsplan bei einer SPS. Er legt fest:
- was die App können soll (Funktionsblöcke),
- wie die Abläufe Schritt für Schritt aussehen (Schrittketten),
- welche Daten dabei entstehen,
- in welcher Reihenfolge gebaut wird.

Jede Änderung, jeder PR und jeder Eintrag im KI-Kanal nennt die Nummer des Funktionsblocks (z. B. „FB-03“) oder der Schrittkette (z. B. „S-02“). Was hier nicht steht, wird nicht gebaut, bevor es hier eingetragen und freigegeben ist.

Das Design steht in [DESIGN.md](DESIGN.md), die Zusammenarbeit der KIs in [AGENTS.md](../AGENTS.md).

---

## 1. Zweck

Ein Tagebuch für Körper und Befinden bei chronischen oder wiederkehrenden Beschwerden.

1. **Erfassen:** Jeden Tag in unter einer Minute festhalten, wie es geht. Dazu gehören Stimmung, Beschwerden mit Körperstelle, Schlaf, Energie und Einflüsse.
2. **Verstehen:** Erkennen, was hilft und was schadet, und wie sich Beschwerden entwickeln.
3. **Mitteilen:** Dem Arzt einen klaren Bericht mitbringen.

**Leitregel:** Erfassen geht vor Auswerten. Wenn das Eintragen nervt, gibt es später nichts auszuwerten.

---

## 2. Funktionsblöcke (Übersicht)

| Nr. | Funktionsblock | Aufgabe | Ort in der App |
|---|---|---|---|
| FB-01 | Tagesübersicht | Zeigt den gewählten Tag mit allen Karten. Von hier startet jede Eingabe. | Tab **Heute** |
| FB-02 | Stimmung | Stimmung 1–10, Gefühle, Notiz | Karte → Fenster |
| FB-03 | Beschwerden | Was tut weh oder stört, wo am Körper, wie stark | Karte → Fenster → Körper |
| FB-04 | Körperkarte | Stelle am Körper wählen (3D/flach), Wärmekarte aller Beschwerden | Tab **Körper** + Teil von FB-03 |
| FB-05 | Einflüsse | Essen, Medikamente, Stress, Aktivität … mit Stärke | Karte → Fenster |
| FB-06 | Schlaf | Qualität 1–5, Stunden, Schlaf-Einflüsse | Karte → Fenster |
| FB-07 | Energie | Energie 1–5 | Karte → Fenster |
| FB-08 | Messwerte | Puls, Blutdruck, Gewicht, HRV, Temperatur … | Karte → Liste mit „+“ |
| FB-09 | Notiz & Erzählen | Freitext oder Sprache; wird in Einträge zerlegt | Karte / Mikrofon-Knopf |
| FB-10 | Tag abschließen | Markiert den Tag als vollständig | Leiste unten auf **Heute** |
| FB-11 | Verlauf | Kalender und Liste aller Einträge, Einträge bearbeiten | Tab **Verlauf** |
| FB-12 | Trends | Verlauf einzelner Werte (Stimmung, Schlaf, Beschwerden …) | Tab **Trends** |
| FB-13 | Wirkungen | Welche Einflüsse gehen mit besseren oder schlechteren Tagen einher | Tab **Trends** → Wirkungen |
| FB-14 | Ausprobieren | Eine Maßnahme gezielt testen, vorher/nachher | Tab **Trends** → Ausprobieren |
| FB-15 | Arztbericht | Zusammenfassung für den Termin, Blutwerte, Fragen | **Einstellungen** → Arzt |
| FB-16 | Einstellungen | Karten, Felder, Erinnerungen, Verbindungen | Tab **Einstellungen** |
| FB-17 | Speicher & Sync | Daten auf dem Gerät, Abgleich über Cloudflare, Login | im Hintergrund |
| FB-18 | Erinnerungen | Push-Nachricht zur gewählten Zeit | im Hintergrund |

**Navigation (5 Tabs, fest):** Heute · Verlauf · Körper · Trends · Einstellungen

---

## 2a. Aufbau der Tagebuchseite „Heute“ (Vorschlag 01.12., wartet auf Freigabe)

**Problem heute:** Auf „Heute“ gibt es zwei Eingabewege nebeneinander. Oben stehen Morgen, Mittag und Abend mit Zwischendurch, unten die Tageskarten (Stimmung, Beschwerden, Schlaf …). Dieselbe Sache lässt sich an zwei Stellen eintragen. Das verstößt gegen „Ein Weg pro Aufgabe“ und wirkt unübersichtlich.

**Vorschlag: eine Seite wie ein Tagebuch, von oben nach unten**

| Teil | Inhalt | Zweck |
|---|---|---|
| 1. Kopf | Datum, Woche, ‹ › | welcher Tag |
| 2. **Eintragen** (eine Karte) | Morgen · Mittag · Abend, Zwischendurch (Beschwerde, Essen, Medizin, Was hilft, Toilette, Messen, Erzählen) | **der einzige Eingabeweg** |
| 3. **Mein Tag** (Tagebuchseite) | alles des Tages **in zeitlicher Reihenfolge**, z. B. „08:10 Aufgestanden · 6,5 h geschlafen“, „13:00 Stimmung okay · müde · Kopf 2“, „18:30 Essen: Nudeln“. Darunter die Tageswerte als kurze Zeilen: Stimmung, Schlaf, Energie, Einflüsse, Notiz | lesen, Antippen = im Fenster ändern |
| 4. Tag abschließen | Schalter, Hinweis auf Offenes | Abschluss |

- Die bisherigen Tageskarten werden zu den Zeilen in „Mein Tag“. Sie zeigen den Stand und öffnen beim Antippen dasselbe Fenster wie heute. Es gibt keine zweite Eingabe mehr.
- Am Vortag ist alles gleich, nur heißt es „Nachtragen“ (FB-01).
- „Verlauf“ zeigt dieselbe Tagebuchseite für jeden Tag.

## 2b. Befunde (Laborwerte) auswerten (Vorschlag 01.12.)

- **Ein Befund = ein Termin:** Datum, Praxis oder Labor, dazu mehrere Werte in **einer** Liste eintragen statt einzeln. Referenzbereich und Einheit werden vom Befund übernommen.
- **Ampel je Wert:** unter, im oder über dem Referenzbereich. Dazu der Abstand in Prozent.
- **Verlauf je Wert** über alle Befunde (z. B. Ferritin 2024 → 2026) als kleine Grafik.
- Auffällige Werte stehen im **Arztbericht** mit Fragen für den Termin.
- Später: Befunde neben Beschwerden zeigen, aber **nie als Ursache oder Diagnose** (D-009).
- **Datenschutz:** Befunde stehen nur in der App und in der eigenen Cloudflare-Datenbank, nie in GitHub, in Tests oder in Screenshots.

## 3. Schrittketten (Abläufe)

Schreibweise: **S** = Schritt, **→** = Übergang, *Bedingung* in Kursiv.

### S-01 Tag erfassen (Grundablauf, FB-01)

1. **S1** App öffnen → Tab **Heute** mit dem heutigen Tag. Oben stehen Datum und Wochenleiste.
2. **S2** Karte antippen → das passende Fenster öffnet sich von unten (S-02 bis S-07).
3. **S3** „Fertig“ → Fenster schließt sich. Die Karte zeigt jetzt den Wert und ist farbig.
4. **S4** *Alle gewünschten Karten erledigt* → „Tag abschließen“ (S-08).

**Regel:** Jede Karte lässt sich in höchstens 3 Tipps ausfüllen.

### S-02 Stimmung (FB-02)

1. **S1** Fenster „Stimmung“: Tasten 1–10 in zwei Reihen, mit Gesicht darüber.
   - Jede Taste hat **immer** ihre eigene Farbe, auch bevor man wählt: 1–2 rot, 3–4 orange, 5–6 gelb, 7–8 grün, 9–10 türkis.
2. **S2** Zahl antippen → die Taste ist gefüllt, die Zahl wird gespeichert.
3. **S3** Gefühle sind optional, Mehrfachauswahl, zum Beispiel: glücklich, dankbar, ruhig, müde, gestresst, ängstlich, gereizt, traurig, überfordert, „+“ für eigene.
4. **S4** Notiz ist optional.
5. **S5** „Fertig“.

Die Karte zeigt danach: „6 · verwirrt, müde“.

### S-03 Beschwerde eintragen (FB-03 + FB-04) – Kernablauf

1. **S1** Karte „Beschwerden“ antippen → Fenster mit:
   - der Liste der heute schon eingetragenen Beschwerden,
   - dem Knopf **„＋ Beschwerde“**,
   - dem Knopf „Heute keine Beschwerden“.
2. **S2** „＋ Beschwerde“ → **Suchen oder anlegen** (Liste mit etwa 100 Beschwerden).
3. **S3** *Beschwerde hat eine Körperstelle* (Schmerz, Krampf, Schwellung, Taubheit …) → **der Körper öffnet sich automatisch** (FB-04).
   - Stelle antippen, mehrere sind möglich.
   - Drehen mit einem Finger, Zoomen mit zwei.
   - *Hat keine Körperstelle* (Übelkeit, Müdigkeit, Angst …) → weiter mit S4.
4. **S4** **Stärke 0–10** als Tasten in Stufenfarbe (0 grün → 10 rot).
5. **S5** Optional: Art, nur bei Schmerz (stechend, ziehend, brennend, dumpf, pochend, Krampf, verspannt).
6. **S6** Optional: Auslöser oder Zusammenhang und seit wann.
7. **S7** „Fertig“ → Beschwerde erscheint in der Liste und auf der Wärmekarte im Tab **Körper**.

**Kurzweg:** Schon bekannte Beschwerden stehen oben als Tasten-Reihe (0–4). Ein Tipp genügt, ohne S2–S6.

### S-04 Einflüsse (FB-05)

1. **S1** Fenster „Einflüsse“: Gruppen zum Aufklappen (Essen, Medikamente, Aktivität, Lebensstil, Umwelt).
2. **S2** Einfluss antippen → **Stärke**: wenig / mittel / viel.
3. **S3** „＋ Hinzufügen“ → Suchen oder anlegen.

Die Karte zeigt danach: „Stress (mittel), Kaffee (viel)“.

### S-05 Schlaf (FB-06)

1. **S1** Qualität 1–5 als Tasten (1 rot → 5 türkis).
2. **S2** Stunden mit **− / ＋** in halben Stunden.
3. **S3** Optional: Schlaf-Einflüsse wie spät gegessen, Bildschirm oder Alkohol.

### S-06 Energie (FB-07)

1. **S1** Tasten 1–5 in Stufenfarbe.
2. **S2** „Fertig“.

### S-07 Messwerte (FB-08)

1. **S1** Die Karte zeigt eine Liste: Puls, Schritte, Gewicht, HRV. Neben jedem Wert steht ein „＋“.
2. **S2** „＋“ → Zahl eingeben → speichern.
3. **S3** „Andere hinzufügen“ → zum Beispiel Blutdruck oder Temperatur.

### S-08 Tag abschließen (FB-10)

1. **S1** Schalter „Tag abschließen“.
2. **S2** *Karten offen* → kurzer Hinweis, welche noch fehlen. Abschließen geht trotzdem.
3. **S3** In der Wochenleiste bekommt der Tag ein Häkchen.

### S-09 Auswerten (FB-12, FB-13)

1. **S1** Tab **Trends**: Kurven für die gewählten Werte, Zeitraum 7, 30 oder 90 Tage.
2. **S2** **Wirkungen**: „Wie wirkt [Einfluss] auf [Stimmung/Beschwerde] am [gleichen/nächsten Tag]“. Dargestellt als Balken von der Mitte aus.
3. **S3** Für eine Aussage braucht es mindestens 5 Tage mit und 5 Tage ohne den Einfluss. Bis dahin steht dort: „noch zu wenig Daten“.

### S-10 Arztbericht (FB-15)

1. **S1** Zeitraum wählen.
2. **S2** Bericht: häufigste Beschwerden mit Körperkarte, Verlauf, Wirkungen, Blutwerte und eigene Fragen.
3. **S3** Als PDF teilen oder drucken.

### S-11 Speichern & Abgleich (FB-17)

1. **S1** Jede Eingabe wird **sofort** auf dem Gerät gespeichert, auch ohne Netz.
2. **S2** *Online und angemeldet* → im Hintergrund mit Cloudflare abgleichen. Ändern zwei Geräte gleichzeitig, wird zusammengeführt, nicht überschrieben.
3. **S3** Konflikte, die sich nicht automatisch lösen lassen → Hinweis in den Einstellungen.

---

## 4. Daten (was gespeichert wird)

| Objekt | Inhalt | Gehört zu |
|---|---|---|
| Tagesnotiz | Datum, Stimmung, Gefühle, Energie, Notiz, abgeschlossen ja/nein | FB-02, FB-07, FB-10 |
| Eintrag | Zeitpunkt und Werte (Beschwerden 0–4, Einflüsse, Schlaf, Messwerte) | FB-03, FB-05, FB-06, FB-08 |
| Körperbeobachtung | Stelle, Art, Stärke 0–10, Empfindung, Auslöser, Notiz | FB-03, FB-04 |
| Ausprobieren | Maßnahme, Start, Ende, Ergebnis | FB-14 |
| Blutwerte | Datum, Wert, Einheit, Referenz | FB-15 |
| Einstellungen | Karten, Felder, Erinnerungen | FB-16 |

**Regel:** Änderungen am Datenformat nur mit Umwandlung der alten Einträge. Es geht nie etwas verloren.

---

## 5. Bedienregeln (gelten überall)

1. **Ein Weg pro Aufgabe.** Dieselbe Eingabe gibt es nicht an zwei Stellen in zwei Varianten.
2. **Farbe = Stufe.** Skalen-Tasten zeigen ihre Farbe immer, nicht erst nach dem Antippen.
3. **Fenster von unten, „Fertig“ unten.** Keine Eingaben mitten in der Seite.
4. **Körperstelle automatisch.** Wer etwas mit Körperstelle einträgt, bekommt den Körper angezeigt und muss ihn nicht suchen.
5. **Nichts ohne Rückmeldung.** Nach dem Speichern zeigt die Karte sofort den Wert.
6. **Leere Zustände erklären** in einem Satz, was zu tun ist.
7. **Daten bleiben auf dem Gerät nutzbar**, auch ohne Netz und ohne Login.

---

## 6. Ist-Stand und Lücken (30.11.)

| FB | Ist | Lücke | Priorität |
|---|---|---|---|
| FB-01 | Karten, Wochenleiste und Fenster sind da | — | — |
| FB-02 | 1–10 in Stufenfarbe, Gefühle, Notiz (Stufe 1, PR „FB-02/03“) | — | erledigt |
| FB-03 | „＋ Beschwerde am Körper“ und Suche öffnen den Körper; Stärke 0–10 in Stufenfarbe; Tagesliste | Kurzweg-Tasten für bekannte Körper-Beschwerden | 2 |
| FB-04 | 3D-/Flach-Körper, mit FB-03 verbunden | Figur ist einfach | 4 (Anatomie-Modell) |
| FB-05 | „Heute war“ mit Stärke (wenig/mittel/viel), Suche mit Einfluss-Liste | Gruppen zum Aufklappen | 3 |
| FB-06 | Stunden −/＋ (halbe Stunden, fließt in Trends/Wirkungen), Qualität 1–5 zuerst | — | erledigt |
| FB-07 | Tasten 1–5 in Stufenfarbe | — | erledigt |
| FB-08 | Liste: Name + Einheit, Wert oder gestricheltes „＋“ | „Andere hinzufügen“ | 3 |
| FB-09 | Erzählen vorhanden | — | — |
| FB-10 | Leiste vorhanden | Hinweis auf offene Karten fehlt | 3 |
| FB-11 | vorhanden | ans neue Design anpassen | 3 |
| FB-12–14 | vorhanden | Mindestdaten-Hinweis prüfen | 3 |
| FB-15 | vorhanden | Körperkarte im Bericht | 3 |
| FB-17 | Sync mit Zusammenführen und Login sind live | — | — |
| FB-18 | vorhanden | — | — |

---

## 7. Ausbaustufen (Reihenfolge)

**Stufe 1 – Erfassen muss sitzen**
1. FB-02 Stimmung nach S-02, mit Farben, 1–10, Gefühlen und Notiz
2. FB-03 und FB-04 Beschwerde nach S-03, mit automatisch geöffnetem Körper

**Stufe 2 – restliche Karten**
3. FB-06 Schlaf nach S-05
4. FB-05 Einflüsse nach S-04
5. FB-08 Messwerte nach S-07
6. FB-07 Energie prüfen

**Stufe 3 – Auswerten und Feinschliff**
7. FB-10, FB-11, FB-12–15

**Stufe 4 – Anatomie**
8. Detailliertes 3D-Modell mit Muskeln (BodyParts3D) als Ausbau von FB-04

**Regeln für die Arbeit:**
- Pro PR ein Punkt aus der Liste.
- Jeder PR bekommt einen Vorschau-Link.
- Der Eigentümer prüft auf dem Handy und gibt frei; danach wird gemergt und veröffentlicht.

---

## 8. Ablauf einer Änderung

1. Wunsch → Eintrag in Abschnitt 6 oder 7 mit FB-Nummer, Freigabe durch den Eigentümer.
2. Claude baut auf eigenem Branch und testet (`npm test`, `npm run build`, Browser-Test).
3. PR mit Titel „FB-xx: …“, Vorschau-Link und Hinweis, was auf dem Handy zu sehen ist.
4. ChatGPT prüft (eine Runde bei Oberfläche).
5. Eigentümer: „passt“ → Merge und Veröffentlichung.
