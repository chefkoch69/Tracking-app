# Mein Befinden – Übersicht (zuerst lesen)

Stand: 02.12.2026 (Abschnitte 1, 2 und 4 gegen den Code geprüft). Diese Datei ist **der eine Ort**, an dem steht, was die App ist, was sie kann, was fehlt und was als Nächstes kommt. Sie ersetzt das frühere Funktionsinventar. Ältere Planungstexte liegen in [`archiv/`](archiv/) und gelten nicht mehr.

**Regel:** Es wird immer nur **eine** Funktion bearbeitet, bis sie fertig ist. Neue Funktionen kommen erst hinzu, wenn die Liste „Als Nächstes“ leer ist. Streichen geschieht nur mit Zustimmung des Eigentümers.

---

## 1. Was ein Gesundheits-Tagebuch wirklich braucht

Ein Tagebuch für chronische Beschwerden hat genau eine Aufgabe: **Wie ging es mir, und was ist dabei passiert?** Daraus folgen sieben Fähigkeiten, nicht mehr:

| # | Fähigkeit | Warum | In der App |
|---|---|---|---|
| 1 | **Schnell eintragen** (unter 1 Minute am Tag) | Wenn Eintragen nervt, gibt es nichts auszuwerten. | Heute → Eintragen |
| 2 | **Ein Maß fürs Befinden** – immer gleich dargestellt | Nur gleiche Skalen lassen sich vergleichen und merken. | ✅ E1 (eine Skala-Taste); Richtung links gut (grün), rechts schlecht (rot) (D-035, ersetzt D-021) |
| 3 | **Ereignisse mit Uhrzeit**: Beschwerde, Essen, Medizin, Toilette, Messwert | Zusammenhänge entstehen aus der zeitlichen Reihenfolge. | Zwischendurch ✅ |
| 4 | **Die Tagebuchseite**: alles vom Tag, in Reihenfolge | Erinnern und Korrigieren. | Heute → Mein Tag |
| 5 | **Zurückblättern**: Tage als Liste oder Kalender, auf einen Blick farbig | „Wie war die letzte Woche?“ | Verlauf (E2) |
| 6 | **Entwicklung auf einen Blick**: Befinden und jede Beschwerde | Entwicklung über Wochen sehen. | im Verlauf als Kalender und Streifen (D-028; die Kurven aus E2/V2 sind ersetzt) |
| 7 | **Für den Arzt**: kurzer Bericht, Befunde | Der Termin dauert 10 Minuten. | Mehr › Arzttermin (C1, A2, D-028); Befunde unter Mehr (L1) |

Dazu kommt das Unsichtbare: **Daten sind sicher** (Sync, Sicherung, Wiederherstellung) – das ist fertig und geprüft.

Alles andere (Experimente, eigener Tracker-Baukasten, Sprach-Erkennung, Armband-Import, Wirkungs-Statistik) ist **Zugabe**. Es bleibt, wird aber nicht ausgebaut, bis 1–7 sitzen.

---

## 2. Die App heute – Seite für Seite

Drei Reiter Heute · Verlauf · Mehr (D-028, vorher fünf nach D-018), helles Design (D-022). Bedienkonzept im Detail: [README](../README.md), Seiten im [Bauplan](NEUSTART.md) Abschnitt 2.

| Tab | Was drauf ist |
|---|---|
| **Heute** | Kopfband mit Datum und runden Pfeilen · Kacheln Schlaf · Energie · Beschwerden · „Eintragen“ (Morgen · Mittag · Abend · Zwischendurch, Nachtragen für frühere Tage) · Beschwerden des Tages · „Mein Tag“ |
| **Verlauf** (D-028) | Zeitraum 4 Wochen / 3 Monate · Kalender nach Befinden (Tag antippen → Tag darunter, „Öffnen“) · Beschwerden als Streifen mit Einzelheiten und „Heute wieder“ · „Am Körper“ (Auswahl Alle · Beschwerden · Kälte · Haut, 3D-Vorschau, je Stelle und Art eine Zeile, „3D-Ansicht öffnen“ mit der gewählten Art) · Letzte Tage · „Alle Tage“ · Link zu Wirkungen |
| **Körper · 3D** (aus Verlauf › Am Körper, kein Reiter mehr, D-028) | 3D-Figur mit Ebenen Körper/Muskeln/Knochen/Beides (oder flache Figur), Zeitraum 4 Wochen / 3 Monate, Arten-Leiste Alle · Schmerz · Kälte · … mit eigener Farbe je Art und Legende (D-029), kleines Fenster nach dem Tipp mit letzten Einträgen und „＋ Neu eintragen“; Eintragen in 3 Schritten Wo · Was · Wie stark, Rest unter „＋ Mehr Angaben“ |
| **Arzttermin** (unter Mehr, D-028) | Termin mit „bei wem“ und „Termin war ✓“, „Das sage ich“ (höchstens 4 Zeilen), Fragen zum Abhaken, Knopf „Blatt für den Arzt“ (14/30/90 Tage, Drucken/PDF, Teilen) |
| **Mehr** (D-028) | Gesundheitsdaten: Arzttermin, Befunde (mit Vergleich), Wirkungen, Ausprobieren, Armband & Schlaf · Einstellungen: Felder anpassen, Erinnerungen, Daten & Sicherung (mit „Alle Einträge“: Tabelle, Suche, CSV), Lizenzen der 3D-Modelle |

Alte Adressen der früheren Reiter (`#/body`, `#/arzt`, `#/doctor`, `#/settings/…`, `#/data`, `#/trends`) führen weiter auf dieselbe Seite und markieren den passenden Reiter (Unit-Test `router.test.ts`, Browser-Test `e2e/drei-reiter.spec.ts`).

**Zweite Eingabewege** (Stand 30.11.; die Spalte „Zukunft“ ist seit E1/E1b weitgehend umgesetzt):

| Weg | Wo | Zukunft |
|---|---|---|
| Seite „Was möchtest du eintragen?“ (`#/now`) | „Andere Uhrzeit“, Erinnerungen | bleibt nur als „Andere Uhrzeit“, gleiche Begriffe wie Heute (Morgen statt „Aufgestanden“) |
| Formular „alle Felder“ (`#/entry`) | „Andere Uhrzeit oder alle Felder“ | nur noch zum Bearbeiten eines Eintrags |
| Tageswerte-Karten | Mein Tag | nur anzeigen, „Ändern“ öffnet denselben Eintrag (E1) |
| Erzählen | Zwischendurch | bleibt (ein Weg für Leute, die lieber sprechen) |
| Körper → Beschwerde eintragen | Körper-Tab | bleibt, gleicher Ablauf wie Zwischendurch → Beschwerde |

---

## 3. Funktionsliste mit Entscheidung

**Bewertung:** ✅ fertig und geprüft · 🟡 geht, aber umständlich · ❌ geht nicht wie gewünscht · ❔ lange nicht geprüft · 🧊 eingefroren

### A. Tagebuch führen
| # | Funktion | Stand | Entscheidung |
|---|---|---|---|
| A1 | Morgen · Mittag · Abend | ✅ kurz, Rest unter „Mehr Angaben“ (#39) | fertig |
| A2 | Zwischendurch (6 Tasten) | ✅ alle geprüft (#40) | fertig |
| A3 | Mein Tag | ✅ Stimmung und Beschwerden werden dort nur angezeigt; Tippen führt zu „Eintragen“ (E1b) | fertig |
| A4 | Stimmung mit Gefühlen | ✅ überall dieselben 5 Gesichter und Wörter (E1a); ein Ort zum Eintragen (E1b) | fertig |
| A5 | Beschwerde am Körper | 🟡 | Codex #27 |
| A6 | Schlaf, Energie, Einflüsse, Messwerte | ✅ | behalten |
| A7 | Tag abschließen | 🟡 sagt nicht, was fehlt | nach E2 |
| A8 | Erzählen | ❔ | prüfen in E1 |

### B. Verstehen
| # | Funktion | Stand | Entscheidung |
|---|---|---|---|
| B1 | Verlauf | ✅ neu (E2, #48) | fertig |
| B2 | Trends | ❌ leer/aussagelos | **entfernt** (Eigentümer 01.12.: „keine halben Sachen“); Kurven kommen in E2 in den Verlauf |
| B3 | Wirkungen | 🟡 braucht viele Tage; Beschwerden zählen an eingetragenen Tagen ohne Wert jetzt als 0 | im Verlauf, nicht ausbauen |
| B4 | Ausprobieren | ❔ kaum genutzt | 🧊 |
| B5 | Körper-Wärmekarte, Zeitraffer | 🟡 | mit A5 |

### C. Arzt
| # | Funktion | Stand | Entscheidung |
|---|---|---|---|
| C1 | Arztbericht | ✅ Blatt für den Arzt auf einer Seite, ohne Anhang und ohne Name (D-028) | ✅ (C1) |
| C2 | Arztzettel mit Claude | ❌ ging nur in der claude.ai-Vorschau | ✅ **gestrichen** (Zustimmung 01.12., D-014) |
| C3 | Befunde | ✅ Seite da; Werte kommen über die Befund-Datei | Eigentümer liest die Datei einmal ein |

Foto-Erkennung von Befunden in der App ist **nicht geplant** (ein falsch gelesener Wert ist gefährlich). Claude liest Fotos im Chat ab und erstellt eine Befund-Datei; später optional „Text einfügen“ (R5-12).

### D. Daten und Verbindungen
| # | Funktion | Stand | Entscheidung |
|---|---|---|---|
| D1 | Sync, Anmeldung | ✅ Tests, Staging, Wiederherstellung | behalten |
| D2 | Sicherung als Datei | ✅ sichert vor dem Ersetzen | behalten |
| D3 | Apple Health, Zepp | ❔ | prüfen, wenn genutzt |
| D4 | Wetter | ✅ | behalten |
| D5 | Erinnerungen (Push) | ❔ | prüfen nach E2 |
| D6 | Eigene Felder und Tracker | 🟡 mächtig, kompliziert | 🧊 |

---

## 4. Als Nächstes (eine nach der anderen)

> Richtung und Etappen im [MASTERPLAN](MASTERPLAN.md), Reihenfolge und Details für Etappe 2 im [Bauplan](NEUSTART.md) (Abschnitt 5).
> Hier stehen nur die **offenen** Schritte; Erledigtes steht darunter. Ob ein Schritt fertig ist, bestätigt der Eigentümer.

| Schritt | Was | Fertig, wenn … |
|---|---|---|
| **R5-17** | **Richtung umdrehen (PR 1 des Bauplans „Reden statt Formulare“):** überall gut links (grün), schlecht rechts (rot); Hinweis zur Umstellung; Wirkungen ohne Medikamente/Maßnahmen; im Verlauf 7 letzte Tage mit je einem Satz (D-035–D-037). Branch `claude/richtung`, wird erst nach dem Kalender-PR (D-034, R5-16) geöffnet | Eigentümer sieht auf dem Handy: grün links, rot rechts; Verlauf zeigt 7 Tage mit Satz; Medikamente stehen nicht mehr als Einfluss |
| **S1** | **Eine Stil-Datei** `src/styles/app.css` statt gut 30 Schichten, ohne sichtbare Änderung (Paket B14: erst Bild-Sicherheitsnetz bei 390 px, dann tote Regeln, dann zusammenführen) | Bildvergleich aller Seiten vorher/nachher unverändert |
| **Sicherheitsnetz** | R1-08 CI als Merge-Bedingung · R2-07 feste Feld-Schlüssel · R2-05 wöchentlicher Export nach außen · R2-04 Health-Eingang härten ([Roadmap](ROADMAP.md)) | je eigener Test; Export und Wiederherstellung mit synthetischen Daten geprüft |
| **Tor G1** | Etappe 2 abnehmen (erst Erklärung an den Eigentümer, Masterplan 0.4) | Eigentümer gibt frei |
| A1 | **Arzt-Freigabe**: Daten vor dem Termin gezielt freigeben (Zeitraum, nur lesen, läuft ab) | Sicherheitskonzept zuerst (Datenschutz) |
| F1 | **Armband/Fitness** (z. B. Amazfit): Schlaf und Fitness übernehmen | kommt mit Etappe 3c (native App) |

**Seit 02.12. gilt außerdem** (Entscheidungen in [DECISIONS.md](DECISIONS.md)):
- ~~**D-021** links schlecht, rechts gut~~ – **ersetzt durch D-035 (04.12.):** links gut (grün), rechts schlecht (rot), Beschwerden „keine … stark“, Körper-Stärke 0 … 10. Nur die Darstellung, gespeicherte Werte bleiben. Dazu **D-036** (Wirkungen ohne Medikamente und Maßnahmen, „Hinweis, kein Beweis“) und **D-037** (ein Satz je Tag im Verlauf, 7 letzte Tage).
- **D-022** helles Design nach dem Bild des Eigentümers; ersetzt das Nacht-Design (D-016). Es gibt keinen Dunkelmodus; dunkel bleibt nur die 3D-Bühne. Verbindlich: [DESIGN.md](DESIGN.md).
- **D-023** Stimmung Mittag und Abend getrennt, „stark“ statt „schwer“, Kälte nicht mehr als Begleitbeschwerde am Körper.
- **D-030–D-033 (04.12., Branch `claude/tagesplan`, Teil 1):** „Aktivität“ eintragen (z. B. Skifahren mit Dauer, „läuft noch“ mit „Beenden“) und „＋ Notiz“ bei jeder Beschwerde, auch später ergänzbar; Aufklappen ohne Springen begonnen. Teil 2: **24-Stunden-Tagesansicht** im Verlauf (D-032) – Verlauf › „Tag“, alles automatisch zur Uhrzeit, freie Stelle antippen zum Eintragen (z. B. Skifahren 10–13 Uhr). Teil 3: **Aufklappen ohne Springen überall (D-033)** – der angetippte Knopf bleibt stehen, neuer Inhalt beginnt im Bild, „Zurück“ führt an die alte Stelle (auch auf „Heute“). Teil 4 (Feinschliff nach der Durchsicht, R5-15): die Tagesansicht öffnet beim Aufwachen und behält beim Tagwechsel die Uhrzeit, schmale Streifen nur bei echter Überlappung; „Beenden“ zeigt kurz „✓ beendet · Rückgängig“; Notizen haben „Notiz speichern“; Angefangenes bleibt beim Wechseln von Reiter oder Seite. Noch offen: Aktivitäten und eigene Worte im Arztbericht und in der CSV.
- **D-034 (04.12., Branch `claude/kalender`, R5-16):** Tagesansicht **ziehen wie bei Google Calendar** – freie Stelle antippen legt einen Entwurf (1 Std) mit Punkt zum Ziehen an, gedrückt halten und ziehen zeichnet von–bis; Einträge gedrückt halten und verschieben, Aktivitäten am Griff oben/unten länger oder kürzer ziehen; alles auf 15 Min, mit „Rückgängig“. Im Fenster eines Eintrags dieselben Änderungen ohne Ziehen („15 Min früher/später“). Bewusst nicht: Schlaf-Band ziehen, Zoomen, Duplizieren. Veröffentlicht 04.12. (#75).
- **D-038 (04.12., Branch `claude/gefuehle-moment`, R5-18):** Gefühle gehören zu ihrem Moment wie die Stimmung (D-023): Der Abend beginnt ohne die Gefühle vom Mittag und überschreibt sie nicht; alte Tage zeigen ihre Gefühle beim Mittag (nur Abend → Abend). Befinden je Eintrag bleibt eine eigene, spätere Entscheidung.
- **D-039 K1–K5 (05.12., Branch `claude/vorbelegung-k`, R5-21):** Aktivität „bis …“ heute ohne Beginn = „gerade zu Ende“ (Ende jetzt, Beginn jetzt − letzte Dauer, sonst 30 Min); Beschwerde von–bis mit „vor 30 Min · 1 Std · 2 Std“ und „hält noch an“, beim Nachtragen „Seit wann?“ mit Datum („am Do 03.12.“) statt heute/gestern; Vorschläge und Ein-Tipp-Favoriten für Essen, Trinken, Medikamente zuerst nach Tageszeit (±3 Std); Ja/Nein als zwei Chips ohne Vorauswahl (alte „Nein“ bleiben im Formular „nein“, Arztblatt und Verlauf zeigen „nein“ wie bisher nicht); Befund-Datum und Versuchsstart stehen leer, bis man „heute · gestern · Datum…“ wählt.
- **D-039 Teil 2 (04.12., Branch `claude/vorbelegung-2`, R5-20):** Keine erfundenen Uhrzeiten: Beim Nachtragen muss bei Ereignissen die Uhrzeit gewählt werden, Rückmeldungen nennen das Datum, die Aufwachzeit wird nicht mehr aus der Speicherzeit geschätzt (Freigabe des Eigentümers), Handy weggelegt aus „Schlaf (letzte Nacht)“ zählt zum Vortag (alte Werte bleiben richtig), Favoriten mit „Rückgängig“.
- **D-040 (06.12., Branch `claude/detailplan`):** [DETAILPLAN.md](DETAILPLAN.md) ist das verbindliche Soll je Funktion (114 Funktionen, 40 Querschnitts-Regeln, 190 Lücken). Umgesetzt wird nur in den Paketen P1–P19 in ihrer Reihenfolge. P1 („jetzt“, Zukunft, Startwerte: „jetzt“ bei Aufwach- und Aufstehzeit zu jeder Uhrzeit ab 04:00) kommt zuerst. Neue Funktionen tragen sich dort ein.

<details>
<summary>Erledigte Schritte (bisheriger Verlauf)</summary>

| Schritt | Was | Nachweis |
|---|---|---|
| ✅ **E1a** | **Ein Skala-System** (#44): eine gemeinsame Skala-Taste für alle Bewertungen – gleich große Tasten, Farben rot → grün, Gesichter fürs Befinden (Stimmung, Tag, Schlaf, Energie), Punkte für Beschwerden (keine = grün, stark = rot), Wörter statt Zahlen. Gespeicherte Werte unverändert. Morgen und Abend fragen Beschwerden nur noch auf Wunsch ab. | erledigt, Unit- und Browser-Tests |
| ✅ **E1b** | **Ein Ort fürs Befinden** (#46): Karten „Stimmung“ und „Beschwerden“ in „Mein Tag“ tragen nicht mehr selbst ein. „Stimmung“ führt oben zu „Eintragen“ (Mittag, sonst Beschwerde); „Beschwerden“ zeigt die Liste, „Am Körper“ und „ohne Körperstelle“ → „Eintragen“. Eintragen-Seite heißt jetzt Morgen/Abend wie auf „Heute“. | erledigt, Browser-Tests |
| ✅ **E2** | **Verlauf neu** (#48): oben drei feste Kurven der letzten 30 Tage (Befinden, Beschwerden, Schlaf) mit Hinweis, wie viele Tage noch fehlen; darunter die Tage als Zeilen (Farbe und Gesicht = Befinden, Punkte = Beschwerden wie auf den Tasten). Tag antippen öffnet „Heute“ an diesem Tag (Mein Tag, nachtragen). Monat in denselben Farben. „Auswertung“ sammelt Wochenvergleich, Was auffällt und Wirkungen. Stress-Filter, Linien-Knäuel und die zweite Tagesseite sind weg. | erledigt, Unit- und Browser-Tests |
| ✅ A5 | **3D-Körper** (#45 → #49): Oberfläche, Knochen und Muskeln, nach der Anmeldung aus dem KV-Speicher | veröffentlicht 01.12. |
| ✅ **D1** | **Nacht-Design** (D-016, #51): ganze App dunkelblau/türkis, „Heute“ mit Übersicht nach der Vorlage | veröffentlicht 01.12. |
| ✅ **C1** | **Arztbericht auf einer Seite:** Kopf, Fragen, drei Kurven, häufigste Beschwerden (Tage, meist, stärkste, ggü. davor), Körperstellen, Medikamente, auffällige Laborwerte (Referenz des Labors). Alle Tabellen nur als Anhang auf Wunsch. Druck hochkant, Anhang quer. | Druck ergibt genau eine Seite (Browser-Test) |
| ✅ **H2** | **Heute aufräumen** (Rückmeldung 01.12.): Datum nur einmal (eine Zeile), kein Wochenstreifen, keine „wach seit“-Zeile; Schlaf · Energie · Beschwerden als Kacheln ganz oben, direkt darunter „Eintragen“, danach die Beschwerdeliste | Browser-Test H2 |
| ✅ K1a/K1b | **Mein Körper**: Körperansicht mit „Jetzt“ und „Vorgeschichte“ (frühere Ereignisse an der Körperstelle, mit Befunden und Dokumenten); von dort neue Beschwerde eintragen; Seite im Nacht-Design ordnen | Plan mit dem Eigentümer abstimmen |
| ✅ N1 | **Fünf Reiter** unten: Heute · Verlauf · Körper · Arzt · Mehr, gleich breit | in #56 |
| ✅ **V2** | **Verlauf** lebendiger und „fertig“ (Bauplan 2.2: Zeitraum, Kurven mit uPlot, Tag öffnen) | laut Bauplan Abschnitt 5 erledigt |
| ✅ K1c, L1, A2, K2, K3 | Dokumente an der Vorgeschichte, Befunde-Vergleich, Arzt neu, flache Körperkarte, 3D-Körper Schritt 1 und 2 | Bauplan Abschnitt 7 |

Das Nacht-Design aus D1 (D-016) gilt seit 02.12. nicht mehr (D-022).

</details>

---

## 5. Fünfzig Fragen und Antworten

**Zweck und Nutzer**
1. *Wofür ist die App?* – Damit der Eigentümer festhält, wie es ihm geht und was passiert ist, und das später sich selbst und dem Arzt zeigen kann.
2. *Für wen?* – Für eine Person mit chronischen Beschwerden und oft wenig Energie. Andere Nutzer sind kein aktuelles Ziel.
3. *Was ist die eine wichtigste Funktion?* – Schnell und gleichförmig eintragen. Alles andere lebt davon.
4. *Wie lange darf Eintragen dauern?* – Morgens und abends je unter 30 Sekunden, zwischendurch ein Tipp plus Stärke.
5. *Was darf die App nie tun?* – Diagnosen stellen, Ursachen behaupten, Daten verlieren, Gesundheitsdaten weitergeben.

**Eintragen**
6. *Wie viele Wege zum Eintragen gibt es?* – Heute sechs (Heute-Karte, Tageswerte, Eintragen-Seite, Alle-Felder-Formular, Erzählen, Körper). Das ist die Hauptursache für das Durcheinander.
7. *Wie viele sollen es sein?* – Einer pro Sache: Heute-Karte fürs Regelmäßige, Zwischendurch fürs Einzelne, Erzählen als Alternative. Körper führt in denselben Beschwerde-Ablauf.
8. *Braucht es Morgen, Mittag und Abend?* – Ja. Drei feste Zeitpunkte geben vergleichbare Tage.
9. *Warum steht Stimmung zweimal auf Heute?* – Historisch gewachsen: oben die schnelle Eingabe, unten die Tageswerte-Karte. E1 behebt das.
10. *Welche Skala für Stimmung?* – Gespeichert 1–10 (D-008), gezeigt als 5 Gesichter. Bleibt.
11. *Welche Skala für Beschwerden?* – Gespeichert 0–3 (leicht bis stark), gezeigt künftig mit derselben Taste wie alle anderen Skalen, farbig grün → rot.
12. *Warum nicht alles auf 1–10 umstellen?* – Weil vorhandene Daten dann umgerechnet werden müssten. Einheitlich muss die **Anzeige** sein, nicht die Zahl.
13. *Wo braucht es Gesichter?* – Nur wo es ums Befinden geht (Stimmung, Tag insgesamt). Bei Beschwerden Punkte/Stärke, sonst wirkt es kindlich.
14. *Was ist mit Uhrzeit?* – Jedes Ereignis hat eine Uhrzeit, rückwirkende Einträge landen am richtigen Tag (✅ #37).
15. *Kann man einen vergessenen Tag nachtragen?* – Ja, Wochenleiste antippen (✅).
16. *Was passiert, wenn eine Beschwerde an einem Tag fehlt?* – Hat man an dem Tag irgendetwas eingetragen, zählt sie als 0 (keine Beschwerde). Nur Tage ganz ohne Eintrag bleiben Lücken, denn dort weiß die App nichts.
17. *Ist „Erzählen“ nötig?* – Als Alternative ja; ob die Erkennung zuverlässig ist, wird in E1 geprüft.
18. *Braucht es „Tag abschließen“?* – Nur wenn es sagt, was fehlt. Sonst ist es ein überflüssiger Schalter. Nach E2.

**Tagebuchseite und Rückblick**
19. *Was ist „Mein Tag“?* – Die Tagebuchseite: alle Einträge in Zeitfolge plus Zusammenfassung.
20. *Soll man dort eintragen?* – Nein, nur lesen und gezielt ändern. Eintragen passiert oben.
21. *Was soll der Verlauf zeigen?* – Tage untereinander, jeder mit Befindens-Farbe und Beschwerden – wie ein Tagebuch zum Blättern.
22. *Braucht es einen Monatskalender?* – Ja, farbig; schnellster Überblick über schlechte Phasen.
23. *Wohin mit „Was auffällt“?* – Bleibt im Verlauf, wird in E2 Teil der Kurven.
24. *Wo sind die Wirkungen?* – Im Verlauf, oben verlinkt.

**Auswerten**
25. *Was ist mit Trends?* – Der Reiter war leer und ohne klare Idee, er ist entfernt. Die wichtigen Kurven kommen in den Verlauf.
26. *Welche Kurven braucht es?* – Befinden, Beschwerden (Summe/Stärkste), Schlaf. Mehr nur auf Wunsch.
27. *Ab wann sind Wirkungen sinnvoll?* – Mit etwa 3–4 Wochen Daten; vorher klar sagen „noch X Tage“.
28. *Wie werden Zusammenhänge formuliert?* – Als Beobachtung mit Fallzahl („an 6 von 9 Tagen“), nie als Ursache (D-009).
29. *Braucht es „Ausprobieren“?* – Selten genutzt; einfrieren, nicht löschen.
30. *Braucht es die Körper-Wärmekarte?* – Ja, sie ist bei Schmerzen die verständlichste Auswertung.

**Arzt und Befunde**
31. *Was braucht der Arzt?* – Eine Seite: Zeitraum, Verlauf Befinden/Beschwerden, häufigste Beschwerden mit Stelle, Medikamente, eigene Fragen, auffällige Laborwerte.
32. *Ist der jetzige Bericht gut?* – Zu lang. Kürzen nach E2.
33. *Braucht es den „Arztzettel mit Claude“?* – Nein, er funktioniert in der echten App nicht. Streichen vorgeschlagen.
34. *Wie kommen Befunde in die App?* – Über die Befund-Datei (D-013); einlesen ergänzt, ersetzt nie.
35. *Welche Grenzwerte gelten?* – Die des Labors; weitere Bereiche nur mit Quelle (D-012).
36. *Foto-Erkennung?* – Nicht in der App; zu fehleranfällig bei medizinischen Werten.

**Daten und Sicherheit**
37. *Sind die Daten sicher?* – Ja: Sync mit Revisionen, automatische Sicherung, Wiederherstellung geprüft auf Staging.
38. *Was, wenn das Handy weg ist?* – Anmelden auf neuem Gerät, Daten kommen vom Server.
39. *Kann etwas überschrieben werden?* – Einlesen einer Sicherung legt vorher eine Sicherung an (✅ #37).
40. *Wo liegen echte Gesundheitsdaten?* – Nur auf dem Gerät und im eigenen Cloudflare-Konto, nie in GitHub.

**Technik und Ordnung**
41. *Ist der Code sauber?* – Weitgehend: klare Ordner (core/features/platform), 166 Unit-Tests, 12 Browser-Tests, kaum toter Code.
42. *Was ist unordentlich?* – Die Oberfläche (mehrere Eingabewege, uneinheitliche Skalen) und die Dokumente (15 Dateien, teils doppelt).
43. *Was wird mit den Dokumenten gemacht?* – Diese Übersicht ist der Einstieg. Alte Planungstexte (Einschätzung, Produktspezifikation, Funktionsplan) liegen im Archiv.
44. *Was ist mit 16 CSS-Dateien?* – Historisch geschichtet. Wird nicht auf einmal umgebaut (Risiko fürs Design), sondern bei jedem Schritt aufgeräumt.
45. *Braucht es den Tracker-Baukasten?* – Er ist die technische Grundlage („Mein Befinden“ ist ein Tracker). Die Oberfläche dafür bleibt eingefroren.
46. *Wer macht was?* – Claude: Tagebuch, Auswertung, Daten, Worker. Codex: 3D-Körper (#27).
47. *Wie wird veröffentlicht?* – Nur nach „#NN freigeben“ durch den Eigentümer.
48. *Was ist mit den „Build failed“-Mails?* – Kommen von einer alten Cloudflare-Git-Verbindung „tracking-app“; der Eigentümer trennt sie im Cloudflare-Dashboard.
49. *Was bleibt offen beim Eigentümer?* – Befund-Datei einlesen, Cloudflare-Git-Verbindung trennen, alte PRs #24 und #16 schließen, in den GitHub-Einstellungen „Pages“ ausschalten.
50. *Woran merkt man, dass das Projekt „ordentlich“ ist?* – Jede Sache hat genau einen Ort in der App und eine Zeile in dieser Übersicht; die Liste „Als Nächstes“ wird kürzer statt länger.

---

## 6. Rückmeldung des Eigentümers 01.12.

| Punkt | Erledigt / geplant |
|---|---|
| Band oben „nebelig“ | ✅ #41 |
| Zu viel Leerraum beim Eintragen | ✅ #41 |
| Abend-Gesichter grau | ✅ #41 |
| Kein einheitliches System | ✅ E1a (#44) eine Skala-Taste überall, E1b (#46) ein Ort fürs Eintragen |
| Band oben immer noch milchig | ✅ #42: Band kräftig ohne Schleier, Wochentage als klare Felder, Wolken auch im Verlauf weg |
| Beschwerde nicht eingetragen = 0 | ✅ #42: an Tagen mit Eintrag zählt eine fehlende Beschwerde als 0 (Wirkungen, Beschwerde-Verlauf); Tage ganz ohne Eintrag bleiben Lücken |
| Verlauf bringt wenig | ✅ E2 (#48): Kurven, Tage als Zeilen, Tag öffnet „Heute“ |
| Trends sinnlos | ✅ #42: Reiter entfernt; Wirkungen über Verlauf erreichbar |
| Befunde nicht drin | Datei einlesen (Einstellungen → Befunde → „Befund-Datei einlesen“) |
| Arzttermin & Bericht unfertig | eingefroren bis E2 |

---

## 7. Ordner-Durchsicht (01.12.)

| Ordner | Inhalt | Befund | Erledigt / Vorschlag |
|---|---|---|---|
| `src/app` | Rahmen, Navigation, Router | klar; 3 Reiter (D-028) | ✅ |
| `src/core` (6 Unterordner) | Fachlogik ohne React | sauber getrennt, kein React-Import, gut getestet | ✅ |
| `src/core/diary` | 15 Dateien | zwei Sprach-Erkenner (`diary/speech.ts`, `body/speech.ts`) | lassen, sind verschieden (Tagebuch / Körper) |
| `src/state` | ein Store | gut | ✅ |
| `src/platform` | Sync, Push, Health, Wetter | gemischt: reine Logik und React-Hooks | später: Hooks nach `src/app/hooks` (kein Nutzen für den Eigentümer, nur bei Anlass) |
| `src/components` | gemeinsame Bausteine | 2 Bausteine greifen auf den Store zu (`fieldInputs`, `entryViews`) | hinnehmbar |
| `src/features/today` | Heute | größte Dateien (`TodayPage` 600, `DayCards` 635 Zeilen), doppelte Eingabe | **E1** baut das um und verkleinert |
| `src/features/entry` | zweite Eintragen-Seite | doppelter Weg | **E1**: nur noch „andere Uhrzeit“ |
| `src/features/history` | Verlauf, Wirkungen | Trends entfernt ✅ | **E2** |
| `src/features/body` | Körper | **Fehler: 3D-Fläche wuchs endlos** (Seite wurde immer länger) | ✅ repariert, Browser-Test |
| `src/features/builder` | Tracker-Baukasten | groß (`TrackerBuilder` 590 Zeilen), selten genutzt | 🧊 |
| `src/features/doctor`, `labs`, `settings`, `experiments` | Arzt, Befunde, Einstellungen, Ausprobieren | in Ordnung | 🧊 / ✅ |
| `src/styles` | 15 CSS-Dateien, in Schichten übereinander | **151 Regeln für Klassen, die es nicht mehr gibt** | ✅ entfernt (Bildvergleich aller Seiten hell/dunkel: unverändert) |
| `e2e` | 14 Browser-Tests | gut | ✅ |
| `scripts` | Worker, Build, Staging-Probe | gut | ✅ |
| `public` | Symbole, Manifest, Service Worker | gut | ✅ |
| `docs/` | **alte Web-App-Version für GitHub Pages** (Stand 30.11.) | zweite, veraltete App im Netz; Daten dort nur im Browser – Verwechslungsgefahr | ✅ entfernt (D-014); in den GitHub-Einstellungen → Pages noch ausschalten |
| `dist-artifact`, `build:artifact` | Vorschau für claude.ai | nur für „Arztzettel mit Claude“ nötig | ✅ entfernt (D-014) |
| `package.json` | Schriften Caveat, Montserrat, Playfair | installiert, aber nie geladen | ✅ entfernt |
| `project-docs` | Dokumente | aufgeräumt, Archiv | ✅ |

**Ziel-Struktur der App:** eine App (Cloudflare-Worker), fünf Reiter (Heute · Verlauf · Körper · Arzt · Mehr), ein Eingabeweg je Sache.


## 8. Ordner-Durchsicht und Ausbau (01.12. abends, Etappe 2)

Jeder Ordner durchgesehen und – wo der Bauplan es vorsieht – erweitert. Alles in #56, live seit 01.12.

| Ordner | Erweitert | Nachweis |
|---|---|---|
| `src/core/model` | `HistoryEvent` mit ungefährem Datum (`FuzzyDate`: Tag · Monat · Jahr · „ca.“), Quelle, ärztlich bestätigt, Status, verknüpfte Befunde; `AppData.history` optional; Speichern, Einlesen, Cloud und Zusammenführen nach ID | `history.test.ts` (Migration alter Daten, Sync zweier Geräte) |
| `src/core/body` | neu `history.ts`: Datum als Text („ca. 2018“, „seit März 2020“), Zeitachse nach Jahren, Ereignisse je Körperstelle, Prüfung beim Einlesen, Ende-vor-Beginn | 11 Unit-Tests |
| `src/core/labs` | neu `compare.ts`: zwei Befunde Wert für Wert, Gruppen (Blutbild, Entzündung, Leber, Niere, Blutfette, Zucker, Eisen, Schilddrüse, Vitamine, Mineralstoffe), „näher an / weiter von der Norm“, nicht vergleichbar (Einheit, „neue Formel“), Filter | `labsCompare.test.ts` (7 Tests) |
| `src/state` | Aktionen `history/save`, `history/delete` | über Browser-Tests |
| `src/app` | fünf Reiter (Heute · Verlauf · Körper · Arzt · Mehr), Adresse `/mehr`, `/body?v=vorgeschichte`; Arzt ist Hauptseite ohne Zurück-Leiste | `koerper.spec.ts` N1 |
| `src/features/body` | Kopf mit Umschalter **Jetzt / Vorgeschichte**; Jetzt: Figur, Zeitraum als Knöpfe, Stellen-Fenster, „＋ Beschwerde eintragen“, häufigste Stellen mit Balken; neu `HistoryTab.tsx`: violette Markierungen, Zeitachse, Ereignis anlegen/bearbeiten/löschen | `koerper.spec.ts` |
| `src/features/labs` | dritte Ansicht **Vergleich** (`LabsCompare.tsx`), öffnet sich automatisch ab zwei Befunden; Wert antippen → Verlauf des Werts | `befunde.spec.ts` |
| `src/features/settings` | Hauptseite heißt **Mehr**: Gesundheitsdaten (Befunde, Vorgeschichte, Armband & Schlaf, Wirkungen, Ausprobieren) und Einstellungen; Zeilen sind echte Links | `koerper.spec.ts` N1 |
| `src/features/doctor` | Überschrift „Arzt“ (Reiter) | `diary.spec.ts` |
| `src/styles` | Abschnitte K1a/K1b und L1 in `18-nacht.css`; Bestätigungsfragen liegen über offenen Fenstern (vorher verdeckt – Fehler gefunden und behoben) | Browser-Test „Ereignis löschen“ |
| `e2e` | neu `koerper.spec.ts` (3 Abläufe), `befunde.spec.ts` | 38 Browser-Tests grün |
| `project-docs` | Bauplan-Stand, diese Übersicht, ARCHITECTURE (Daten), DECISIONS D-017/D-018, KI-Kanal M-023 | – |
| `scripts`, `public` | durchgesehen, keine Änderung nötig (Vorgeschichte liegt im vorhandenen Meta-Dokument, kein neuer Speicher) | – |

**Bewusst noch nicht:** Dokumente (Fotos/PDF) an Ereignissen – das ist neue Infrastruktur (Dateien im Speicher) und braucht vorher die Erklärung an den Eigentümer (Masterplan 0.4, Schritt K1c).


## 9. Freie Bausteine statt Eigenbau (Recherche 01.12.)

| Bereich | Kandidat | Lizenz | Entscheidung |
|---|---|---|---|
| Beschwerde erfassen | SOCRATES (ärztliches Schmerz-Schema) | frei | **übernommen** in B2 |
| 2D-Körperkarte | Feldraster der Stanford **CHOIR Body Map** (74 Felder); Formen aus `react-muscle-highlighter` (MIT) oder `body-muscles` (Apache-2.0); Umrisse Servier Medical Art (CC BY 4.0) | frei, Namensnennung | **K2** gebaut: Formen aus `body-muscles` übernommen, vorne+hinten nebeneinander, Region-IDs bleiben |
| 3D-Körper | BodyParts3D ist laut DBCLS seit 02/2025 **CC BY 4.0** (vorher CC BY-SA) – unsere Fassung prüfen; Auswahl per Teil-Index wie „Human Atlas“ (MIT); leichter Körper aus MakeHuman (CC0) | frei | **K3**: Lizenz klären, Auswahl verbessern, leichte Figur prüfen |
| Verlauf | **uPlot** (MIT, ~22 KB, Lücken eingebaut); Kalender/Sparklines eigenes SVG | frei | **V2** gebaut (uPlot, eigener Lade-Teil) |
| Arztbericht | Aufbau wie Megrim/Headi (GPL bzw. MIT – nur als Vorbild); Gliederung nach FHIR IPS; FHIR-Export später | – | **A2** gebaut (Termin, „Was ich sagen will“, Fragen abhaken, Vorgeschichte im Bericht) |
| Vorbild-Apps | Flaredown, drip, Megrim (alle GPL – Code **nicht** übernehmen) | GPL | nur Vorbild |
| Vokabular | SNOMED CT / LOINC (Lizenz nötig, nicht ins öffentliche Repo); Schmerzbeschreibungsliste (CC BY-NC-SA) | eingeschränkt | nur Vorbild, eigene Worte |
