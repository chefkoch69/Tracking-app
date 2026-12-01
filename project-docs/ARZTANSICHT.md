# Arztansicht („Ärzteportal“) – Datenlücken und Aufbau

Stand: 01.12.2026 · Route `#/arzt/akte` · nur synthetische Daten (Demo-Modus), bis HT-24 (sichere Freigabe) und Tor G5 erreicht sind.

**Ziel:** Eine Ärztin versteht in **30 Sekunden**, was sicherheitsrelevant ist, findet in **2 Minuten** die relevante Vorgeschichte zur aktuellen Beschwerde und sieht in **5 Minuten** den Verlauf seit dem letzten Termin – ohne ein PDF zu öffnen.

**Grenzen:** gleiche App (D-002), nur lesen, keine Diagnosen, keine Bewertung, keine Warnlogik (D-009). Herkunft steht an jeder Angabe als Symbol **und** Text. „Nicht erfasst“ ist nie „keine“. Seiten werden ausgeschrieben. Ungenaue Daten bleiben ungenau.

---

## 1. Datenlücken: Angabe → heute im Modell?

Geprüft gegen `src/core/model/types.ts` (Stand #56) und den offenen PR #57 (B2, Beschwerde genau beschreiben).
**Legende:** ✅ vorhanden · 🟡 teilweise · ❌ fehlt · 🆕 Kerntyp in diesem PR angelegt (Datenmodell steht, Erfassung auf der Patientenseite fehlt noch).

### 1.1 Sicherheitsrelevant (Patientenkopf)

| Angabe | heute | Feld / Datei | Bemerkung |
|---|---|---|---|
| Name, Geburtsdatum | ✅ | `Profile.name`, `Profile.birthdate` | Alter wird berechnet |
| Allergien und Unverträglichkeiten (Stoff, Reaktion, seit wann) | 🆕 | `ClinicalProfile.allergies: Allergy[]`, `allergiesNone: NoneKnown` | Dreizustand: Liste · „keine bekannt“ mit Datum · nichts = nicht erfasst |
| Gerinnungshemmer | 🆕 | `Medication.anticoagulant`, `ClinicalProfile.anticoagulantsNone` | im CAVE-Bereich, wenn in der Medikation; sonst „nicht erfasst“ |
| Implantate (Schrittmacher, Gelenkersatz, Metall, Stents) mit Körperstelle | 🆕 | `ClinicalProfile.implants: Implant[]` (Region-IDs), `implantsNone` | Implantatausweis nur als Verweis (`passHeldBy`) |
| Schwangerschaft | 🆕 | `ClinicalProfile.pregnancy` | nur anzeigen, wenn erfasst |
| Patientenverfügung, Vorsorgevollmacht, Notfallkontakt | 🆕 | `ClinicalProfile.directives: CareDirective[]` | nur Verweis „liegt bei …“ |
| Freigabe-Umfang (Zeitraum, Bereiche, gültig bis) | ❌ | – | kommt mit HT-24; die Demo zeigt einen festen Demo-Umfang |

### 1.2 Jetzige Beschwerden

| Angabe | heute | Feld / Datei | Bemerkung |
|---|---|---|---|
| Anlass und Fragen | 🟡 | `Profile.questions` ✅, `ClinicalProfile.visitReason` 🆕 | |
| Ort und Seite | ✅ | `BodyObservation.region` (`knie-l` …) | Seite steckt in der Region-ID |
| Ausstrahlung | 🟡 | #57: `BodyObservation.radiates` | bis zum Merge von #57 nur in synthetischen Daten |
| Beginn (plötzlich/schleichend, seit wann) | 🟡 | #57: `BodyObservation.onset {date, approx, mode}` | dito |
| Charakter | ✅ | `BodyObservation.quality` | |
| Stärke 0–10 und Verlauf | ✅ | `BodyObservation.score` (0–10), sonst `level` (0,5–3) | Kurve je Stelle |
| Zeitliches Muster | 🟡 | #57: `pattern`, `episode`, `daytime` | |
| Auslöser / was lindert | 🟡 | `context` ✅, #57: `worse`, `better` | |
| Begleitbeschwerden | ✅ | `BodyObservation.with` | |
| Schübe | ✅ | `Entry.flare` | |
| Bedarfsmedikation-Verbrauch | 🟡 | Freitext-Feld „Medikamente“ (`isMedField`) je Eintrag; `Medication.use = 'as-needed'` 🆕 | gezählt wird je Tag, ohne Bewertung |

### 1.3 Eigenanamnese (Vorgeschichte)

| Angabe | heute | Feld / Datei | Bemerkung |
|---|---|---|---|
| Chronische Erkrankungen, Diagnosen mit Herkunft | ✅ | `HistoryEvent` `type: 'illness'`, `status: 'chronic'`, `source`, `verified` | Diagnosen nur, wie dokumentiert oder angegeben |
| Operationen (was, wo am Körper, wann, wo durchgeführt) | 🟡 | `HistoryEvent` `type: 'surgery'`, `regions`, `start` | „wo durchgeführt“ nur in `note` bzw. über `Encounter.place` |
| Unfälle, Brüche, Verletzungen mit ungefährem Datum | ✅ | `HistoryEvent` `type: 'injury'`, `FuzzyDate` | |
| „Kindheit“, „unbekannt“ | 🆕 | `FuzzyDate.precision: 'phase' \| 'unknown'` | nie auf ein Datum gerundet; Eingabe auf der Patientenseite fehlt noch |
| Krankenhausaufenthalte, Reha | 🆕 | `ClinicalProfile.encounters` (`kind: 'inpatient' \| 'rehab'`) | |
| Status, Dokument-Verweise | ✅ | `HistoryEvent.status`, `docIds`, `labIds` | Dokumente selbst 🆕 `DocumentRef` |

### 1.4 Medikamentenanamnese

| Angabe | heute | Feld / Datei | Bemerkung |
|---|---|---|---|
| Aktuelle Medikation: Präparat, Wirkstoff, Dosis, Schema, Dauer/Bedarf, seit wann | 🆕 | `ClinicalProfile.medications: Medication[]` | bisher nur Freitext je Eintrag („Buscopan 10 mg“) |
| Frühere Medikation und Absetzgrund | 🆕 | `Medication.end`, `stopReason` | |
| Nahrungsergänzung getrennt | 🆕 | `Medication.supplement` | |
| „keine Medikamente“ | 🆕 | `medicationsNone` | |

### 1.5 Befunde, Labor, Bildgebung, Vitalwerte

| Angabe | heute | Feld / Datei | Bemerkung |
|---|---|---|---|
| Laborwerte mit Referenz des Labors, Trend | ✅ | `LabValue`, `labSeries`, `labStatus` (D-012) | |
| Bildgebung, Arztbriefe als Verweis mit Körperstelle | 🆕 | `ClinicalProfile.documents: DocumentRef[]` | Upload (K1c) bleibt eigene Aufgabe |
| Ruhepuls, Gewicht, Schlaf, Schritte (Gerät) | ✅ | `HealthDay` (`source: 'health'`) | Gerätename fehlt → „Apple Health (Gerät nicht angegeben)“ |
| Blutdruck, Puls (Hand) | 🟡 | Messwert-Felder in der Vorlage („Blutdruck oben/unten“, „Puls“) | |
| SpO₂, Temperatur, Gerätename, „nicht medizinisch validiert“ | 🆕 | `ClinicalProfile.vitals: VitalSign[]` mit `origin.device`, `deviceValidated` | |

### 1.6 – 1.9 Therapien, vegetative, soziale und Familienanamnese, Behandelnde

| Angabe | heute | Feld / Datei | Bemerkung |
|---|---|---|---|
| Physio, Massage, Osteopathie, Reha, Übungen – wann, wie oft, Wirkung laut Patient | 🆕 | `ClinicalProfile.therapies: Therapy[]` mit `sessions[].effect` | `Experiment` (Ausprobieren) und `HistoryEvent` `treatment` gibt es schon |
| Schlaf (Dauer, Qualität, Gerät/Angabe) | ✅ | `HealthDay.sleepHours`, `DayNote.sleepHours`, Feld „Schlafqualität“ | |
| Appetit, Verdauung (Bristol), Energie, Erschöpfung | ✅ | Tagebuch-Felder („Stuhl – Form (Bristol)“, „Erschöpfung“), `DayNote.energy` | Bindung über Feldnamen (R2-07) |
| Gewichtsverlauf | ✅ | `HealthDay.weight` | |
| Fieber, Nachtschweiß | ❌ | – | als Merkmal oder Feld ergänzen (nicht dringlich) |
| Beruf, Belastung, Sport, Rauchen, Alkohol | 🆕 | `ClinicalProfile.social` | |
| Familienanamnese | 🆕 | `ClinicalProfile.family`, `familyNone` | immer „Patientenangabe“ |
| Behandelnde, wer hat wann gesehen | 🆕 | `ClinicalProfile.careTeam`, `encounters` | |

---

## 2. Vorschläge für die Patientenseite (sicherheitsrelevant zuerst)

Jeder Vorschlag ist in wenigen Tipps zu erfassen und speichert immer das Datum der Angabe. Die Arztansicht wartet nicht darauf: Fehlendes steht dort als **„nicht erfasst“**.

| # | Angabe | Erfassung in wenigen Tipps | Ort |
|---|---|---|---|
| P1 | **Allergien** | Frage „Hast du Allergien oder Unverträglichkeiten?“ mit drei Antworten: **„Keine bekannt“** (1 Tipp, speichert `allergiesNone` mit Datum) · **„Ja“** → Stoff aus Liste (Penicillin, Kontrastmittel, Latex, Nüsse … oder frei), Reaktion als Chips (Ausschlag, Atemnot, Schwellung, Magen-Darm, weiß nicht), „seit“ mit Jahr/„Kindheit“/„weiß nicht“ · **„Später“** (bleibt „nicht erfasst“) | Mehr › Gesundheitsdaten › Sicherheit |
| P2 | **Aktuelle Medikation** | Liste mit „＋ Medikament“: Name (Vorschläge aus den Tagebuch-Einträgen), Dosis (Chips 1/2 Tablette, mg-Feld), **Dauer** oder **bei Bedarf**, Schema als Tasten (morgens · mittags · abends · nachts), „seit“ ungefähr. Schalter „blutverdünnend“ mit Hinweis „steht auf dem Beipackzettel oder hat die Ärztin gesagt“. Antwort „nehme keine“ speichert `medicationsNone`. Absetzen = Enddatum + Grund (Chips: Nebenwirkung, nicht mehr nötig, Arzt hat geändert, sonst) | Mehr › Sicherheit, Sprung aus „Zwischendurch › Medizin“ |
| P3 | **Gerinnungshemmer** | ergibt sich aus P2; eigene Frage nur, wenn P2 leer ist: „Nimmst du Blutverdünner?“ Ja (→ P2) / Nein (`anticoagulantsNone`) / weiß nicht | dito |
| P4 | **Implantate** | Über die **Körperkarte**: „＋ Implantat“ → Stelle antippen (Seite wird ausgeschrieben bestätigt: „Knie links – richtig?“) → Art (Gelenkersatz, Schrauben/Platte, Schrittmacher, Stent, Spirale, sonstiges) → seit wann → „Implantatausweis liegt bei …“. „Keine Implantate“ als eigene Antwort | Körper › Vorgeschichte |
| P5 | **Notfallkontakt, Patientenverfügung, Vorsorgevollmacht** | drei Zeilen mit je „vorhanden – liegt bei …“ / „nicht vorhanden“ / leer. Nur Verweis, kein Upload | Mehr › Sicherheit |
| P6 | Schwangerschaft (falls zutreffend) | optionale Frage im Profil, mit Datum; jederzeit löschbar | Mehr › Sicherheit |

**Risiko beim Ausrollen (Sync):** Ältere App-Versionen kennen `clinical` und die neuen Datumsarten noch nicht und würden sie beim nächsten Speichern weglassen. Vor P1–P6 also sicherstellen, dass alle Geräte aktualisiert sind (Auto-Update läuft), und `clinical` erst dann von der Patientenseite schreiben lassen.

---

## 3. Aufbau der Arztansicht (umgesetzt in diesem PR)

| Teil | Datei | Inhalt |
|---|---|---|
| Fachlogik | `src/core/clinical/` | `buildClinicalSummary`, `changesSince`, `filterBySpecialty`, `toPlainTextSummary`, `buildTimeline` (HT-04), `searchClinical`, Widersprüche (`findInconsistencies`), Zugriffsprotokoll-Schnittstelle, Sperr-Logik, Freigabe-Schalter |
| Demo-Patienten | `src/core/model/demoPatients.ts` | Anna, Markus, Lena, „Unklar“ (HT-10) – erfunden |
| Oberfläche | `src/features/doctor/akte/` | Patientenkopf mit CAVE, drei Modi, Körper 2D mit Jetzt/Vorgeschichte, Zeitachse, sechs Reiter, Suche (Strg+K) |
| Styles | `src/styles/20-akte.css` | ruhig, dicht, hell (W7), Druck eine Seite |
| Tests | `src/core/__tests__/clinical*.test.ts`, `e2e/akte.spec.ts`, `e2e/akte-ohne-webgl.spec.ts` | |

**Tastatur:** `Alt+1/2/3` Modi · `Alt+A/V/B/T/D/R` Reiter · `Strg+K` Suche · `Esc` schließt.

**Erreichbarkeit (HT-11 Demo-Modus):** lokal (`npm run dev`, Test-Build) und auf Staging (`VITE_STAGE=staging`). Im Produktions-Build (`build:worker` ohne Staging) zeigt die Route nur „nicht freigegeben“ – siehe `akteAvailable()` und Test.

**Sicherheit auf geteilten Rechnern:** keine Patientendaten in localStorage, sessionStorage, IndexedDB oder im Service-Worker-Cache (der Akte-Baustein wird vom Service Worker nicht zwischengespeichert); Sperre nach 5 Minuten ohne Eingabe und beim Zurückkehren in den Tab, wenn abgelaufen; Ausdruck und Text tragen Name, Geburtsdatum, Zeitpunkt und „vertraulich“; Zugriffsprotokoll als Schnittstelle (`AccessLog`), Speicherung mit HT-24; keine Anfragen an fremde Adressen.

**Zuordnung der Pakete aus dem Auftrag:** HT-03 Vorgeschichte = K1b (`HistoryEvent`, #56, gemergt) · HT-04 `buildTimeline` = `core/clinical/timeline.ts` (dieser PR) · HT-10 synthetische Patienten = `core/model/demoPatients.ts` · HT-11 Demo-Modus = Band „Demo – erfundene Daten“, Freigabe-Schalter `AKTE_ENABLED` · HT-24 sichere Freigabe = später.

**Unabhängige Prüfung (Rolle „Datenschutz“, 01.12.):** keine Blocker. Übernommen: fehlende Stärke zählt nicht mehr als „leicht“; Kurve setzt 0 nur an Tagen mit Körper-Angaben (sonst Lücke); Vergleich „vorher/seither“ zählt Tage mit Körper-Angaben richtig; „nicht erfasst (Laborwerte)“ statt vermischter Zustände; Prüfer für Diagnosesprache erweitert (V. a., Risiko, Ursache, Warnung, muss, besser/schlechter nur „laut Patient“ …); Markenname in Demo-Daten ersetzt; Druck über das Browsermenü zeigt immer die Kurzfassung mit „vertraulich“; Hinweis zur Zwischenablage; Deploy-Schranke `check-akte-gate.mjs`. Bewusst so gelassen: „Aktive Probleme“ und „Wichtige Vorgeschichte“ (Begriffe aus dem Auftrag, mit Erklärung „Auswahl nach Art, ohne Bewertung“); Schwangerschaft nur, wenn erfasst (Auftrag).

**Bekannte Grenzen:** Datumsfelder (`<input type="date">`) zeigen das Format der Browsersprache – auf deutschen Rechnern TT.MM.JJJJ. Seitenleiste „Körperstelle“ überdeckt rechts die Zeitachse, bis sie geschlossen wird (Esc).

## 4. Ausbaustufen (nicht jetzt, aber nicht verbaut)

- **HT-24 Freigabe:** Link mit Ablauf und Code, Widerruf, Protokoll. Die Oberfläche bekommt Daten dann über eine Quelle statt aus `demoPatients` (`AkteSource`); Freigabe-Umfang ersetzt den Demo-Umfang.
- **Ärztliche Einträge:** eigenes Ereignis mit Autorrolle (`ClinicalOrigin.source = 'doctor'`); Patientenangaben werden nie überschrieben.
- **Patientenliste** für Praxen (setzt Weiche W-A voraus).
- **ELGA, e-Befund, e-Medikation:** später gezielt importieren, Quelle als `document` anzeigen.
