/**
 * Zentrales Datenmodell.
 *
 * Ein Tracker ist reine Konfiguration: eine Liste von Feldern (Bausteinen),
 * ein Zeitplan und die gewünschten Ansichten. Es gibt keinen Code, der für
 * einen bestimmten Anwendungsfall (Liegestütze, Symptomtagebuch, ...)
 * geschrieben wurde – alles wird generisch aus dieser Konfiguration erzeugt.
 */

export type FieldType =
  | 'number'
  | 'measurement'
  | 'scale'
  | 'text'
  | 'select'
  | 'multiselect'
  | 'checkbox'
  | 'datetime'
  | 'timerange'
  | 'time'
  | 'bodymap';

/** Ob ein höherer Wert gut, schlecht oder neutral ist (für Farben & Erkenntnisse). */
export type Polarity = 'higher-worse' | 'higher-better' | 'neutral';

export type BodyMapKind = 'abdomen' | 'body' | 'head';

/** Wie Werte eines Feldes pro Tag/Woche/Monat zusammengefasst werden. */
export type Aggregation = 'sum' | 'avg' | 'max' | 'min' | 'last' | 'count';

export interface FieldConfig {
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Auswahloptionen für select / multiselect. */
  options?: string[];
  /** Beschriftungen der Skalenstufen (Index 0 = min). Ältere Form, siehe levels. */
  scaleLabels?: string[];
  /**
   * Frei definierte Skalenstufen (aufsteigend), z. B. 0 keine, 0,5 sehr leicht, 1 leicht …
   * Hat Vorrang vor min/max/scaleLabels; min/max werden synchron gehalten.
   */
  levels?: ScaleLevel[];
  multiline?: boolean;
  aggregation?: Aggregation;
  polarity?: Polarity;
  /** Welches Lokalisationsschema (Feldtyp bodymap). */
  bodyMap?: BodyMapKind;
  /** Name in Auswertungen, z. B. „Schmerzdauer“ für ein Feld „Uhrzeit von–bis“. */
  metricName?: string;
  /** Text: mehrere Einträge mit Komma (z. B. Lebensmittel) – einzeln ausgewertet. */
  splitList?: boolean;
  /** Zeitraum: Beginn automatisch mit der Aufstehzeit vorbelegen. */
  fromWake?: boolean;
  /** Uhrzeit: Zeiten vor 12 Uhr zählen zum Vorabend (z. B. „Handy weggelegt um 00:30“). */
  overnight?: boolean;
}

/**
 * Feld nur zeigen, wenn ein anderes Feld passt – z. B. Bauchweh-Details erst, wenn
 * „Bauchschmerz“ über 0 liegt. Ohne Angabe: Zahl/Skala über 0 bzw. Häkchen gesetzt.
 */
export interface ShowIf {
  fieldId: string;
  /** Zahl/Skala mindestens so groß. */
  atLeast?: number;
  /** Auswahl gleich bzw. Mehrfachauswahl enthält diesen Wert. */
  equals?: string;
}

export interface ScaleLevel {
  value: number;
  label: string;
}

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  description?: string;
  config: FieldConfig;
  /** Ausgeblendet: erscheint nicht mehr im Eingabeformular, Daten bleiben erhalten. */
  hidden?: boolean;
  /** Abschnitt im Formular (z. B. „Bauch & Verdauung“); Felder ohne Abschnitt stehen unter „Weitere“. */
  group?: string;
  /** Nur zeigen, wenn … (Details, die „aufploppen“). */
  showIf?: ShowIf;
}

/** Zeitraum "HH:MM"–"HH:MM" (Feldtyp timerange). */
export interface TimeRange {
  from: string;
  to: string;
}

export type FieldValue = number | string | boolean | string[] | TimeRange | null;

export type ScheduleMode = 'manual' | 'times' | 'interval';

export interface Schedule {
  mode: ScheduleMode;
  /** Feste Uhrzeiten "HH:MM" (mode = times). */
  times: string[];
  /** Intervall in Minuten (mode = interval). */
  intervalMinutes: number;
  /** Zeitfenster für Intervall-Erinnerungen "HH:MM". */
  intervalStart: string;
  intervalEnd: string;
  /** Aktive Wochentage, 0 = Sonntag … 6 = Samstag. */
  weekdays: number[];
  /** Erneut erinnern nach X Minuten, wenn nicht erledigt (0 = aus). */
  repeatMinutes: number;
  /** Maximale Anzahl Wiederholungen. */
  maxRepeats: number;
}

export type ViewType = 'history' | 'chart' | 'calendar' | 'stats' | 'daily' | 'compare' | 'report' | 'table';

export interface Tracker {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  category: string;
  fields: FieldDef[];
  schedule: Schedule;
  views: ViewType[];
  createdAt: string;
  archived?: boolean;
  /** Beispieldaten – lassen sich gesammelt entfernen. */
  demo?: boolean;
  /** Erscheint auf der „Jetzt“-Seite für den schnellen Check-in. */
  quick?: boolean;
  /** Selbst entfernte Vorlagen-Felder (Bezeichnungen) – werden nicht automatisch wieder ergänzt. */
  templateSkip?: string[];
}

export interface Entry {
  id: string;
  trackerId: string;
  /** ISO-Zeitstempel des Eintrags (automatisch, änderbar). */
  timestamp: string;
  /** Zuletzt gespeichert (ISO) – entscheidet bei gleichzeitigen Änderungen auf zwei Geräten. */
  updatedAt?: string;
  values: Record<string, FieldValue>;
  /** Beobachtungen an Körperstellen (Körperkarte), z. B. Knie links: Schmerz mittel. */
  body?: BodyObservation[];
  /** Tageskarte: ein Eintrag je Tag, den die Karten auf „Heute“ ergänzen (Beschwerden, Schlaf, Messwerte …). */
  daily?: boolean;
  /** Als „Schub“ markiert – wird auf „Heute“ und im Arztzettel hervorgehoben. */
  flare?: boolean;
}

/** Eine Beobachtung an einer Körperstelle: Region × Merkmal, optional Stärke, Umstände, Notiz. */
export interface BodyObservation {
  region: string;
  feature: string;
  /** 0,5 sehr leicht … 3 stark; leer = nur „ja“. */
  level?: number;
  context?: string[];
  note?: string;
  /** Stärke 0–10, wenn mit dem Schieber angegeben (level wird daraus abgeleitet). */
  score?: number;
  /** Wie es sich anfühlt, z. B. stechend, dumpf, pochend. */
  quality?: string[];
  /** Was gleichzeitig da war, z. B. müde, übel, schwindelig. */
  with?: string[];
  /** Bauch: Feld(er) im Lokalisationsschema 1–6 (1 Oberbauch Mitte … 6 Nabelregion), optional. */
  zones?: string[];
}

/** Favorit: eine Körperstelle mit einem Merkmal (z. B. Füße · Kälte). */
export interface BodyFavorite {
  region: string;
  feature: string;
}

/** Zustand der Erinnerungen je Tracker (für Wiederholungen / Schlummern). */
export interface ReminderState {
  /** Schlüssel der zuletzt ausgelösten Benachrichtigung (slot#n). */
  lastFiredKey?: string;
  /** Geschlummerter Slot und Zeitpunkt der nächsten Erinnerung. */
  snooze?: { slot: string; until: string };
  /** Slot, der manuell übersprungen wurde. */
  skippedSlot?: string;
}

/** Tageswerte aus Apple Health (per Kurzbefehl) oder manuell. */
export interface HealthDay {
  /** YYYY-MM-DD */
  date: string;
  /** Aufstehzeit "HH:MM". */
  wake?: string;
  /** Einschlafzeit "HH:MM" (Vorabend). */
  sleepStart?: string;
  sleepHours?: number;
  steps?: number;
  restingHr?: number;
  /** Herzfrequenzvariabilität (ms, Tagesmittel) */
  hrv?: number;
  /** Bewegung: aktive Energie (kcal) und Trainingsminuten. */
  activeKcal?: number;
  exerciseMin?: number;
  /** Körperanalyse (z. B. Waage, die in Health schreibt). */
  weight?: number;
  bodyFat?: number;
  source: 'manual' | 'health' | 'demo';
}

/** Optionale Angaben für Berichte (z. B. Arztbogen). */
export interface Profile {
  name?: string;
  birthdate?: string;
  /** Nächster Arzttermin (YYYY-MM-DD). */
  appointment?: string;
  /** Fragen für den Termin, eine pro Zeile. */
  questions?: string;
  /** Arztzettel (von Claude erstellt, selbst bearbeitet) und für welchen Zeitraum. */
  summary?: string;
  summaryFrom?: string;
  summaryTo?: string;
}

/** Etwas, das man ausprobieren will, gerade ausprobiert oder schon ausprobiert hat. */
export interface Experiment {
  id: string;
  title: string;
  category?: string;
  status: 'idea' | 'running' | 'done';
  /** YYYY-MM-DD */
  startedAt?: string;
  endedAt?: string;
  verdict?: 'helped' | 'partly' | 'no' | 'unclear';
  note?: string;
  createdAt: string;
}

/** Tagebuch-Notiz eines Tages: Gesamteindruck (1 = schlecht … 5 = sehr gut) und ein Satz. */
export interface DayNote {
  /** Stimmung 1–5 (für Auswertungen; bei Eingabe 1–10 abgeleitet) */
  mood?: number;
  /** Stimmung 1–10, wie eingegeben */
  moodScore?: number;
  /** Gefühle zur Stimmung, z. B. „müde“, „ruhig“ */
  feelings?: string[];
  /** Notiz zur Stimmung */
  moodNote?: string;
  note?: string;
  /** Energie 1 (leer) – 5 (voll) */
  energy?: number;
  /** Schlafdauer letzte Nacht von Hand (h), wenn kein Armband-Wert da ist */
  sleepHours?: number;
  /** Stärke der Einflüsse des Tages: 1 wenig · 2 mittel · 3 viel (Schlüssel = Einfluss) */
  strength?: Record<string, number>;
  /** Tag bewusst abgeschlossen („alles eingetragen“) */
  closed?: boolean;
}

export interface AppData {
  version: 1;
  trackers: Tracker[];
  entries: Entry[];
  reminders: Record<string, ReminderState>;
  profile?: Profile;
  /** Gesundheitsdaten je Tag (Schlüssel YYYY-MM-DD). */
  health?: Record<string, HealthDay>;
  /** Was ich ausprobieren will / ausprobiere / ausprobiert habe. */
  experiments?: Experiment[];
  /** Je Tag (YYYY-MM-DD): „Wie war der Tag?“ */
  days?: Record<string, DayNote>;
  /** Körperkarte: Favoriten und eigene Merkmale. */
  bodyFavorites?: BodyFavorite[];
  bodyFeatures?: { id: string; label: string }[];
  /** Wetter je Tag (automatisch geladen) und der ungefähre Ort dafür. */
  weather?: Record<string, WeatherDay>;
  weatherLoc?: { lat: number; lon: number; name?: string } | null;
  /** Blutwerte und andere Laborwerte vom Arzt. */
  labs?: LabValue[];
  /** Vorgeschichte: frühere Verletzungen, Operationen, Erkrankungen … (K1b). */
  history?: HistoryEvent[];
  /** Sicherheitsrelevante und weitere Angaben für die Arztansicht (Allergien, Medikation, Implantate …). */
  clinical?: ClinicalProfile;
}

export interface WeatherDay {
  date: string;
  tmax?: number;
  tmin?: number;
  /** Luftdruck (hPa, Tagesmittel) und Änderung zum Vortag */
  pressure?: number;
  pressureDelta?: number;
  precip?: number;
  humidity?: number;
}

/** Weiterer Normbereich zu einem Laborwert, z. B. aus einer Leitlinie oder eines anderen Landes – immer mit Quelle. */
export interface LabTarget {
  /** z. B. „Zielwert bei niedrigem Risiko“, „ESC/EAS-Leitlinie“, „Empfehlung Hausarzt“ */
  label: string;
  low?: number;
  high?: number;
  /** woher der Bereich stammt (Befund, Leitlinie, Land, Ärztin/Arzt) */
  source?: string;
}

export interface LabValue {
  id: string;
  date: string;
  /** Labor oder Praxis des Befunds (optional) – Werte mit gleichem Datum und Labor bilden einen Befund */
  lab?: string;
  name: string;
  /** Kürzel auf dem Befund, z. B. „FER“ – hilft beim Zusammenführen gleicher Werte */
  code?: string;
  /** Material, z. B. „Serum“, „Stuhl“ */
  material?: string;
  /** Zahlenergebnis; fehlt bei Text-Ergebnissen */
  value?: number;
  /** Text-Ergebnis, z. B. „negativ“ */
  text?: string;
  unit?: string;
  /** Referenzbereich des Labors (vom Befund) */
  low?: number;
  high?: number;
  /** weitere Bereiche mit Quelle (Leitlinie, Land, Arzt) – die Labor-Referenz bleibt maßgeblich */
  targets?: LabTarget[];
  note?: string;
}

/** Art eines früheren Ereignisses (Vorgeschichte). */
export type HistoryType = 'injury' | 'surgery' | 'illness' | 'exam' | 'treatment';
/** Wie genau ein Datum bekannt ist – ungefähre Angaben bleiben ungefähr (Masterplan). */
export type DatePrecision = 'day' | 'month' | 'year';
/** Noch ungenauer: nur ein Lebensabschnitt („Kindheit“) oder ganz unbekannt – nie auf ein Datum gerundet. */
export type VaguePrecision = 'phase' | 'unknown';
export type LifePhase = 'childhood' | 'youth' | 'adulthood';

export interface FuzzyDate {
  /** YYYY, YYYY-MM oder YYYY-MM-DD – passend zur Genauigkeit; leer bei 'phase' und 'unknown' */
  date: string;
  precision: DatePrecision | VaguePrecision;
  /** „ca.“ – der Wert ist geschätzt */
  approx?: boolean;
  /** Lebensabschnitt bei precision = 'phase' */
  phase?: LifePhase;
}

/**
 * Ein Ereignis der Vorgeschichte, z. B. „ca. 2018 Schlüsselbein rechts gebrochen“.
 * Bewusst so geschnitten, dass es später ein HealthEvent (Masterplan 3a) wird.
 * Patientenangabe, ärztlich bestätigt und Vermutung bleiben über `source` und `verified` getrennt.
 */
export interface HistoryEvent {
  id: string;
  type: HistoryType;
  /** Körperstellen (Region-IDs); fehlt = Ereignis ohne Stelle, erscheint nur in der Zeitachse */
  regions?: string[];
  start: FuzzyDate;
  end?: FuzzyDate;
  status: 'active' | 'healed' | 'chronic' | 'unknown';
  /** Woher die Angabe stammt */
  source: 'patient' | 'doctor' | 'document';
  /** ärztlich bestätigt */
  verified: boolean;
  title: string;
  note?: string;
  /** verknüpfte Dokumente (K1c) und Laborwerte – nur IDs, nichts wird kopiert */
  docIds?: string[];
  labIds?: string[];
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Arztansicht: sicherheitsrelevante Angaben mit Herkunft und Dreizustand
// (erfasst · ausdrücklich verneint · nicht erfasst). Alles optional (D-007).
// „Nicht erfasst“ ist das Fehlen der Liste UND der Verneinung – nie „keine“.
// ---------------------------------------------------------------------------

/** Woher eine Angabe stammt. */
export type ClinicalSource = 'patient' | 'document' | 'doctor' | 'device';

export interface ClinicalOrigin {
  source: ClinicalSource;
  /** ärztlich bestätigt (unabhängig davon, wer es eingetragen hat) */
  verified?: boolean;
  /** Gerätename bei source = 'device', z. B. „Blutdruckmessgerät Oberarm“ */
  device?: string;
  /** true nur, wenn das Gerät als Medizinprodukt validiert ist; sonst Hinweis „nicht medizinisch validiert“ */
  deviceValidated?: boolean;
  /** Dokument, aus dem die Angabe stammt (ClinicalProfile.documents) */
  docId?: string;
  /** Datum der Angabe YYYY-MM-DD */
  recordedAt?: string;
}

/** Ausdrücklich verneint, z. B. „keine Allergien bekannt“ – mit Datum der Angabe. */
export interface NoneKnown {
  /** YYYY-MM-DD */
  at: string;
  origin: ClinicalOrigin;
}

export interface Allergy {
  id: string;
  /** Stoff, z. B. „Penicillin“ */
  substance: string;
  /** Reaktion, wie angegeben, z. B. „Hautausschlag“ */
  reaction?: string;
  /** Allergie oder Unverträglichkeit, wie angegeben */
  kind?: 'allergy' | 'intolerance';
  since?: FuzzyDate;
  origin: ClinicalOrigin;
  note?: string;
}

export interface Implant {
  id: string;
  /** z. B. „Herzschrittmacher“, „Schrauben nach Kreuzband-OP“ */
  title: string;
  /** Körperstellen (Region-IDs) */
  regions?: string[];
  material?: string;
  since?: FuzzyDate;
  /** Wo der Implantatausweis liegt (nur Verweis) */
  passHeldBy?: string;
  origin: ClinicalOrigin;
  note?: string;
}

export interface Medication {
  id: string;
  /** Präparat wie angegeben */
  name: string;
  /** Wirkstoff, falls erfasst */
  substance?: string;
  /** z. B. „400 mg“ */
  dose?: string;
  /** Einnahmeschema, z. B. „1-0-1“ oder „bei Bedarf, höchstens 3× täglich“ */
  schedule?: string;
  /** Dauer- oder Bedarfsmedikation */
  use: 'regular' | 'as-needed';
  /** Nahrungsergänzungsmittel – werden getrennt gezeigt */
  supplement?: boolean;
  /** als Gerinnungshemmer/Blutverdünner angegeben oder dokumentiert */
  anticoagulant?: boolean;
  start?: FuzzyDate;
  /** abgesetzt am (fehlt = aktuell) */
  end?: FuzzyDate;
  stopReason?: string;
  origin: ClinicalOrigin;
  note?: string;
}

/** Patientenverfügung, Vorsorgevollmacht, Notfallkontakt – nur als Verweis („liegt bei …“). */
export interface CareDirective {
  id: string;
  kind: 'living-will' | 'power-of-attorney' | 'emergency-contact';
  /** vorhanden oder ausdrücklich nicht vorhanden */
  status: 'present' | 'none';
  /** wo das Dokument liegt bzw. wer es hat */
  heldBy?: string;
  /** Notfallkontakt: Name und Beziehung, wie angegeben */
  contact?: string;
  /** YYYY-MM-DD der Angabe */
  at: string;
  origin: ClinicalOrigin;
}

/** Verweis auf ein Dokument (Arztbrief, Bildgebung …). Der Inhalt wird nicht kopiert (D-013). */
export interface DocumentRef {
  id: string;
  title: string;
  kind: 'letter' | 'imaging' | 'lab' | 'surgery-report' | 'other';
  date: FuzzyDate;
  facility?: string;
  regions?: string[];
  /** wo das Original liegt, z. B. „Ordner zu Hause“, „Hausarztpraxis“ */
  heldBy?: string;
  origin: ClinicalOrigin;
}

/** Physiotherapie, Massage, Osteopathie, Reha, Übungen – mit Wirkung laut Patient. */
export interface Therapy {
  id: string;
  kind: 'physio' | 'massage' | 'osteopathy' | 'rehab' | 'exercise' | 'other';
  title: string;
  regions?: string[];
  start: FuzzyDate;
  end?: FuzzyDate;
  /** z. B. „2× pro Woche“ */
  frequency?: string;
  provider?: string;
  sessions?: TherapySession[];
  origin: ClinicalOrigin;
}

export interface TherapySession {
  /** YYYY-MM-DD */
  date: string;
  /** subjektive Wirkung laut Patient */
  effect?: 'better' | 'same' | 'worse' | 'unclear';
  note?: string;
}

/** Termin, Krankenhausaufenthalt oder Reha. */
export interface Encounter {
  id: string;
  kind: 'visit' | 'inpatient' | 'rehab';
  start: FuzzyDate;
  end?: FuzzyDate;
  /** wer, z. B. „Orthopädie, Dr. Beispiel“ */
  who?: string;
  place?: string;
  reason?: string;
  docIds?: string[];
  origin: ClinicalOrigin;
}

export interface CareTeamMember {
  id: string;
  /** z. B. „Hausärztin“, „Orthopädie“, „Physiotherapie“ */
  role: string;
  name: string;
  place?: string;
  origin: ClinicalOrigin;
}

export interface VitalSign {
  id: string;
  /** YYYY-MM-DD oder ISO-Zeitstempel */
  date: string;
  kind: 'bp' | 'pulse' | 'weight' | 'spo2' | 'temp';
  value: number;
  /** zweiter Wert, z. B. diastolischer Blutdruck */
  value2?: number;
  unit: string;
  origin: ClinicalOrigin;
}

export interface SocialHistory {
  occupation?: string;
  /** körperliche Belastung, z. B. „Schichtarbeit“, „schweres Heben“ */
  load?: string[];
  sport?: string;
  smoking?: string;
  alcohol?: string;
  /** YYYY-MM-DD der Angabe */
  at: string;
  origin: ClinicalOrigin;
}

/** Familienanamnese – immer Angabe des Patienten. */
export interface FamilyHistoryItem {
  id: string;
  relation: string;
  condition: string;
  note?: string;
  origin: ClinicalOrigin;
}

export interface PregnancyStatus {
  status: 'pregnant' | 'not-pregnant';
  week?: number;
  /** YYYY-MM-DD der Angabe */
  at: string;
  origin: ClinicalOrigin;
}

export interface ClinicalProfile {
  allergies?: Allergy[];
  allergiesNone?: NoneKnown;
  implants?: Implant[];
  implantsNone?: NoneKnown;
  medications?: Medication[];
  medicationsNone?: NoneKnown;
  /** ausdrücklich „keine Gerinnungshemmer“ */
  anticoagulantsNone?: NoneKnown;
  pregnancy?: PregnancyStatus;
  directives?: CareDirective[];
  documents?: DocumentRef[];
  therapies?: Therapy[];
  encounters?: Encounter[];
  careTeam?: CareTeamMember[];
  vitals?: VitalSign[];
  social?: SocialHistory;
  family?: FamilyHistoryItem[];
  familyNone?: NoneKnown;
  /** Anlass des Termins in eigenen Worten */
  visitReason?: string;
}
