import type { ObservationAnamnesis } from '../clinical/complaints';
import { addDays, dayKey, startOfDay } from './dates';
import type { AppData, BodyObservation, ClinicalOrigin, DayNote, Entry, FieldValue, FuzzyDate, HealthDay, HistoryEvent, LabValue, Tracker } from './types';

/**
 * HT-10 – synthetische Patientenfälle für die Arztansicht (Demo-Modus, HT-11).
 * ALLES ERFUNDEN. Namen, Daten, Einrichtungen und Geräte sind Beispiele ohne Bezug zu echten Personen.
 * Zeitangaben der letzten Monate sind relativ zu `now`, damit „Seit letztem Termin“ immer Inhalt hat;
 * die Vorgeschichte hat feste (ungefähre) Daten.
 */

export type DemoPatientId = 'markus' | 'anna' | 'lena' | 'unklar';

export const DEMO_PATIENTS: { id: DemoPatientId; label: string; hint: string }[] = [
  { id: 'markus', label: 'Markus Muster', hint: 'Knie links, Orthopädie/Physio' },
  { id: 'anna', label: 'Anna Beispiel', hint: 'Bauchbeschwerden, „keine Allergien bekannt“' },
  { id: 'lena', label: 'Lena Probe', hint: 'Schrittmacher, Gerinnungshemmer, Verfügung' },
  { id: 'unklar', label: 'Kim Unklar', hint: 'widersprüchliche und ungenaue Angaben' },
];

const TRACKER_ID = 'demo-akte-tracker';
const F = { med: 'f-med', bristol: 'f-bristol', ersch: 'f-ersch', appetit: 'f-appetit' } as const;

function tracker(): Tracker {
  return {
    id: TRACKER_ID,
    name: 'Mein Befinden (Demo)',
    description: 'Synthetische Beispieldaten',
    icon: '🌿',
    color: '#4c6ef5',
    category: '',
    fields: [
      { id: F.med, label: 'Medikamente', type: 'text', required: false, config: { splitList: true } },
      { id: F.bristol, label: 'Stuhl – Form (Bristol)', type: 'select', required: false, config: { options: ['1', '2', '3', '4', '5', '6', '7'] } },
      { id: F.ersch, label: 'Erschöpfung', type: 'scale', required: false, config: { min: 0, max: 3, polarity: 'higher-worse' } },
      { id: F.appetit, label: 'Appetit', type: 'select', required: false, config: { options: ['wenig', 'normal', 'viel'] } },
    ],
    schedule: { mode: 'manual', times: [], intervalMinutes: 60, intervalStart: '08:00', intervalEnd: '20:00', weekdays: [0, 1, 2, 3, 4, 5, 6], repeatMinutes: 0, maxRepeats: 0 },
    views: ['history'],
    createdAt: '2026-01-01T00:00:00.000Z',
    demo: true,
  };
}

type Obs = BodyObservation & ObservationAnamnesis;

/** kleiner, fester Zufallsgenerator – gleiche Demo bei jedem Start */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function builder(now: Date, seed: number) {
  const today = startOfDay(now);
  const rnd = rng(seed);
  const ago = (n: number) => dayKey(addDays(today, -n));
  const at = (day: string, hour: number) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, hour, Math.floor(rnd() * 50)).toISOString();
  };
  const entries: Entry[] = [];
  const days: Record<string, DayNote> = {};
  const health: Record<string, HealthDay> = {};
  let n = 0;
  const entry = (day: string, hour: number, values: Record<string, FieldValue>, body?: Obs[], flare?: boolean) => {
    const timestamp = at(day, hour);
    if (new Date(timestamp) > now) return;
    entries.push({ id: `e${seed}-${n++}`, trackerId: TRACKER_ID, timestamp, values, ...(body ? { body: body as BodyObservation[] } : {}), ...(flare ? { flare } : {}) });
  };
  return { today, rnd, ago, entries, days, health, entry, fd: (n: number): FuzzyDate => ({ date: ago(n), precision: 'day' }) };
}

const P = (recordedAt?: string): ClinicalOrigin => ({ source: 'patient', ...(recordedAt ? { recordedAt } : {}) });
const DOC = (docId: string, verified = false): ClinicalOrigin => ({ source: 'document', docId, ...(verified ? { verified } : {}) });
const DR: ClinicalOrigin = { source: 'doctor', verified: true };
const Y = (y: number, approx = false): FuzzyDate => ({ date: String(y), precision: 'year', ...(approx ? { approx } : {}) });
const M = (y: number, m: number): FuzzyDate => ({ date: `${y}-${String(m).padStart(2, '0')}`, precision: 'month' });
const D = (s: string): FuzzyDate => ({ date: s, precision: 'day' });
const CHILD: FuzzyDate = { date: '', precision: 'phase', phase: 'childhood' };
const UNKNOWN: FuzzyDate = { date: '', precision: 'unknown' };

const hist = (h: Omit<HistoryEvent, 'createdAt' | 'updatedAt'>): HistoryEvent => ({ ...h, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });
const lab = (id: string, date: string, name: string, value: number, unit: string, low?: number, high?: number, labName = 'Labor Beispielstadt'): LabValue => ({ id, date, lab: labName, name, value, unit, low, high });

function base(name: string, birthdate: string, questions: string): AppData {
  return { version: 1, trackers: [tracker()], entries: [], reminders: {}, profile: { name, birthdate, questions }, history: [], labs: [], health: {}, days: {} };
}

// ---------------------------------------------------------------------------
// Markus Muster – Knie links (Orthopädie/Physio, erster Anwendungsfall)
// ---------------------------------------------------------------------------
function markus(now: Date): AppData {
  const b = builder(now, 11);
  const lastVisit = 45;
  for (let i = 110; i >= 0; i--) {
    const day = b.ago(i);
    if (b.rnd() < 0.12 && i > 2) continue; // einzelne Tage ohne Eintrag (Lücken)
    const body: Obs[] = [];
    if (i <= 100) {
      const trend = i > lastVisit ? 5.5 + (100 - i) * 0.015 : 6.2 - (lastVisit - i) * 0.06;
      const score = Math.max(1, Math.min(9, Math.round(trend + (b.rnd() - 0.5) * 2)));
      body.push({ region: 'knie-l', feature: 'schmerz', score, level: score <= 2 ? 0.5 : score <= 4 ? 1 : score <= 6 ? 2 : 3, quality: ['stechend'], with: b.rnd() > 0.8 ? ['steif'] : [], onset: { date: b.ago(100), approx: true, mode: 'gradual' }, pattern: 'load', daytime: ['abends'], worse: ['Treppen', 'Belastung'], better: ['Ruhe', 'Hochlegen'] });
      if (score >= 6 && b.rnd() > 0.5) body.push({ region: 'knie-l', feature: 'schwellung', level: 1 });
    }
    if (i <= 12) {
      const score = 3 + Math.round(b.rnd());
      body.push({ region: 'ruecken-unten-r', feature: 'schmerz', score, level: score <= 4 ? 1 : 2, quality: ['ziehend'], context: ['nach schwerem Heben'], onset: { date: b.ago(12), mode: 'sudden' }, radiates: ['gesaess-r'], pattern: 'constant' });
    }
    const pain = body.find((o) => o.region === 'knie-l')?.score ?? 0;
    const meds = pain >= 6 && b.rnd() > 0.3 ? 'Ibuprofen 400 mg' : '';
    b.entry(day, 20, { ...(meds ? { [F.med]: meds } : {}), [F.ersch]: pain >= 7 ? 2 : pain >= 5 ? 1 : 0 }, body.length ? body : undefined, i === 60 || i === 52);
    b.days[day] = { energy: pain >= 7 ? 2 : pain >= 5 ? 3 : 4 };
    b.health[day] = { date: day, sleepHours: Math.round((6.4 + b.rnd() * 1.6 - (pain >= 7 ? 0.6 : 0)) * 10) / 10, steps: Math.round(4000 + b.rnd() * 5000 - pain * 300), restingHr: 62 + Math.round(b.rnd() * 6), source: 'health' };
  }
  const d = base('Markus Muster', '1974-03-14', 'Ist die Schwellung im linken Knie ein Grund für eine erneute Arthroskopie?\nDarf ich weiter Rad fahren?\nWie lange noch Physiotherapie?');
  d.entries = b.entries;
  d.days = b.days;
  d.health = b.health;
  d.history = [
    hist({ id: 'm-h1', type: 'injury', title: 'Vorderer Kreuzbandriss', regions: ['knie-l'], start: Y(2006, true), status: 'healed', source: 'patient', verified: false, note: 'beim Fußball', docIds: ['m-d1'] }),
    hist({ id: 'm-h2', type: 'surgery', title: 'Kreuzbandplastik (Sehnentransplantat)', regions: ['knie-l'], start: M(2007, 3), status: 'healed', source: 'document', verified: true, note: 'Klinikum Beispielstadt', docIds: ['m-d1'] }),
    hist({ id: 'm-h3', type: 'surgery', title: 'Arthroskopie mit Teilentfernung Innenmeniskus', regions: ['knie-l'], start: D('2019-06-12'), status: 'healed', source: 'doctor', verified: true, note: 'ambulant, Orthopädie am Markt (Beispiel)', docIds: ['m-d2'] }),
    hist({ id: 'm-h4', type: 'injury', title: 'Sprunggelenk umgeknickt', regions: ['knoechel-r'], start: Y(2015, true), status: 'healed', source: 'patient', verified: false }),
    hist({ id: 'm-h5', type: 'illness', title: 'Bluthochdruck (dokumentierte Diagnose)', start: M(2020, 5), status: 'chronic', source: 'doctor', verified: true }),
  ];
  d.labs = [
    lab('m-l1', b.ago(200), 'CRP', 2.1, 'mg/l', undefined, 5),
    lab('m-l2', b.ago(200), 'Kreatinin', 0.98, 'mg/dl', 0.7, 1.2),
    lab('m-l3', b.ago(200), 'Leukozyten', 6.8, '/nl', 4, 10),
    lab('m-l4', b.ago(20), 'CRP', 6.4, 'mg/l', undefined, 5),
    lab('m-l5', b.ago(20), 'Kreatinin', 1.02, 'mg/dl', 0.7, 1.2),
    lab('m-l6', b.ago(20), 'Leukozyten', 7.4, '/nl', 4, 10),
    lab('m-l7', b.ago(20), 'Harnsäure', 7.6, 'mg/dl', 3.4, 7.0),
  ];
  d.clinical = {
    visitReason: 'Knieschmerzen links seit dem Sommer, Kontrolle nach MRT; seit knapp zwei Wochen Schmerzen im unteren Rücken rechts',
    allergies: [
      { id: 'm-a1', substance: 'Penicillin', kind: 'allergy', reaction: 'Hautausschlag', since: CHILD, origin: P(b.ago(45)) },
      { id: 'm-a2', substance: 'Pflaster (Klebstoff)', kind: 'intolerance', reaction: 'Hautrötung', since: Y(2015, true), origin: P(b.ago(45)) },
    ],
    anticoagulantsNone: { at: b.ago(45), origin: P() },
    implants: [{ id: 'm-i1', title: 'Interferenzschrauben nach Kreuzbandplastik', material: 'Titan', regions: ['knie-l'], since: M(2007, 3), passHeldBy: 'Patient (Ordner zu Hause)', origin: DOC('m-d1', true) }],
    medications: [
      { id: 'm-m1', name: 'Ramipril 5 mg', substance: 'Ramipril', dose: '5 mg', schedule: '1-0-0', use: 'regular', start: M(2020, 5), origin: DR },
      { id: 'm-m2', name: 'Ibuprofen 400 mg', substance: 'Ibuprofen', dose: '400 mg', schedule: 'bei Bedarf, höchstens 3× täglich', use: 'as-needed', start: b.fd(95), origin: P(b.ago(45)) },
      { id: 'm-m3', name: 'Pantoprazol 20 mg', substance: 'Pantoprazol', dose: '20 mg', schedule: '1-0-0 an Tagen mit Ibuprofen', use: 'regular', start: b.fd(30), origin: { source: 'doctor', verified: true, recordedAt: b.ago(30) } },
      { id: 'm-m4', name: 'Diclofenac-Gel', substance: 'Diclofenac', dose: 'dünn auftragen', schedule: 'bei Bedarf', use: 'as-needed', start: b.fd(120), end: b.fd(40), stopReason: 'Hautreizung', origin: P(b.ago(40)) },
      { id: 'm-m5', name: 'Magnesium 300 mg', dose: '300 mg', schedule: '0-0-1', use: 'regular', supplement: true, start: Y(2025), origin: P() },
    ],
    directives: [
      { id: 'm-v1', kind: 'emergency-contact', status: 'present', contact: 'Ehefrau Sabine Muster (Beispiel)', heldBy: 'Notfallkarte im Portemonnaie', at: b.ago(45), origin: P() },
      { id: 'm-v2', kind: 'living-will', status: 'none', at: b.ago(45), origin: P() },
    ],
    documents: [
      { id: 'm-d1', title: 'OP-Bericht Kreuzbandplastik links', kind: 'surgery-report', date: M(2007, 3), facility: 'Klinikum Beispielstadt', regions: ['knie-l'], heldBy: 'Ordner zu Hause (Kopie)', origin: { source: 'document' } },
      { id: 'm-d2', title: 'Arztbrief Arthroskopie linkes Knie', kind: 'letter', date: D('2019-06-20'), facility: 'Orthopädie am Markt (Beispiel)', regions: ['knie-l'], heldBy: 'Hausarztpraxis', origin: { source: 'document' } },
      { id: 'm-d3', title: 'MRT linkes Knie', kind: 'imaging', date: b.fd(28), facility: 'Radiologie Beispielstadt', regions: ['knie-l'], heldBy: 'Orthopädie-Praxis (Original), Befundtext beim Patienten', origin: { source: 'document' } },
    ],
    therapies: [
      {
        id: 'm-t1',
        kind: 'physio',
        title: 'Krankengymnastik Knie links',
        regions: ['knie-l'],
        start: b.fd(38),
        frequency: '2× pro Woche',
        provider: 'Physiopraxis Beispiel',
        sessions: [38, 35, 31, 28, 24, 21, 17, 14, 10, 7, 3].map((x, k) => ({ date: b.ago(x), effect: k < 3 ? ('same' as const) : k === 6 ? ('worse' as const) : ('better' as const), ...(k === 6 ? { note: 'nach Treppenübungen stärker' } : {}) })),
        origin: P(),
      },
    ],
    encounters: [
      { id: 'm-e1', kind: 'visit', start: b.fd(lastVisit), who: 'Orthopädie, Dr. Beispiel', place: 'Orthopädie am Markt (Beispiel)', reason: 'Knieschmerz links', origin: P() },
      { id: 'm-e2', kind: 'visit', start: b.fd(200), who: 'Hausärztin Dr. Muster-Hausarzt', reason: 'Blutdruckkontrolle', origin: P() },
      { id: 'm-e3', kind: 'inpatient', start: M(2007, 3), who: 'Unfallchirurgie', place: 'Klinikum Beispielstadt', reason: 'Kreuzbandplastik', docIds: ['m-d1'], origin: DOC('m-d1') },
      { id: 'm-e4', kind: 'rehab', start: M(2007, 4), end: M(2007, 6), place: 'Reha-Zentrum Beispiel', origin: P() },
    ],
    careTeam: [
      { id: 'm-c1', role: 'Hausärztin', name: 'Dr. Muster-Hausarzt', place: 'Praxis Beispielstraße', origin: P() },
      { id: 'm-c2', role: 'Orthopädie', name: 'Dr. Beispiel', place: 'Orthopädie am Markt (Beispiel)', origin: P() },
      { id: 'm-c3', role: 'Physiotherapie', name: 'Physiopraxis Beispiel', origin: P() },
    ],
    vitals: [
      ...[60, 45, 30, 14, 3].map((x, k) => ({ id: `m-v-bp${k}`, date: b.ago(x), kind: 'bp' as const, value: 138 - k * 2, value2: 86 - k, unit: 'mmHg', origin: { source: 'device' as const, device: 'Oberarm-Blutdruckmessgerät (Beispielmodell)', deviceValidated: true } })),
      { id: 'm-v-w', date: b.ago(5), kind: 'weight', value: 88.4, unit: 'kg', origin: P() },
    ],
    social: { occupation: 'Lagerist', load: ['Schichtarbeit', 'schweres Heben'], sport: 'früher Fußball, jetzt Radfahren 2× pro Woche', smoking: 'Nichtraucher', alcohol: 'gelegentlich am Wochenende', at: b.ago(45), origin: P() },
    family: [{ id: 'm-f1', relation: 'Vater', condition: 'Herzinfarkt mit ca. 60 Jahren', origin: P() }],
  };
  return d;
}

// ---------------------------------------------------------------------------
// Anna Beispiel – Bauchbeschwerden; „keine Allergien bekannt“ ausdrücklich angegeben
// ---------------------------------------------------------------------------
function anna(now: Date): AppData {
  const b = builder(now, 23);
  for (let i = 90; i >= 0; i--) {
    const day = b.ago(i);
    if (b.rnd() < 0.1 && i > 1) continue;
    const score = b.rnd() > 0.45 ? Math.round(2 + b.rnd() * 5) : 0;
    const body: Obs[] = score ? [{ region: b.rnd() > 0.5 ? 'unterbauch' : 'oberbauch', feature: 'schmerz', score, quality: ['krampfartig'], with: b.rnd() > 0.6 ? ['übel'] : [], pattern: 'episodes', daytime: ['nach dem Essen'], better: ['Wärme'] }] : [];
    b.entry(day, 19, { [F.bristol]: String(score >= 5 ? 6 : score ? 5 : 4), [F.appetit]: score >= 5 ? 'wenig' : 'normal', ...(score >= 5 && b.rnd() > 0.4 ? { [F.med]: 'Buscopan 10 mg' } : {}), [F.ersch]: score >= 5 ? 2 : 1 }, body.length ? body : undefined);
    b.days[day] = { energy: score >= 5 ? 2 : 3, sleepHours: Math.round((6 + b.rnd() * 2) * 10) / 10 };
  }
  const d = base('Anna Beispiel', '1992-07-08', 'Kann ich das Eisenpräparat absetzen?\nWas kann ich bei den Krämpfen nach dem Essen tun?');
  d.entries = b.entries;
  d.days = b.days;
  d.history = [
    hist({ id: 'a-h1', type: 'illness', title: 'Reizdarmsyndrom (dokumentierte Diagnose)', start: M(2021, 9), status: 'chronic', source: 'document', verified: true, docIds: ['a-d1'] }),
    hist({ id: 'a-h2', type: 'surgery', title: 'Blinddarm-Operation', regions: ['unterbauch'], start: Y(2004, true), status: 'healed', source: 'patient', verified: false }),
    hist({ id: 'a-h3', type: 'exam', title: 'Magen- und Darmspiegelung', regions: ['oberbauch', 'unterbauch'], start: M(2021, 8), status: 'healed', source: 'document', verified: true, docIds: ['a-d1'] }),
  ];
  d.labs = [
    lab('a-l1', b.ago(150), 'Ferritin', 14, 'ng/ml', 15, 150),
    lab('a-l2', b.ago(150), 'Hämoglobin', 12.1, 'g/dl', 12, 16),
    lab('a-l3', b.ago(25), 'Ferritin', 22, 'ng/ml', 15, 150),
    lab('a-l4', b.ago(25), 'Hämoglobin', 12.6, 'g/dl', 12, 16),
    lab('a-l5', b.ago(25), 'TSH', 1.8, 'mU/l', 0.4, 4.0),
  ];
  d.clinical = {
    visitReason: 'Bauchkrämpfe nach dem Essen, Kontrolle Eisenwerte',
    allergiesNone: { at: b.ago(60), origin: P() },
    implantsNone: { at: b.ago(60), origin: P() },
    anticoagulantsNone: { at: b.ago(60), origin: P() },
    pregnancy: { status: 'not-pregnant', at: b.ago(60), origin: P() },
    medications: [
      { id: 'a-m1', name: 'Buscopan 10 mg', substance: 'Butylscopolamin', dose: '10 mg', schedule: 'bei Bedarf', use: 'as-needed', start: Y(2022), origin: P() },
      { id: 'a-m2', name: 'Eisen(II)-sulfat 100 mg', dose: '100 mg', schedule: '1-0-0 jeden zweiten Tag', use: 'regular', start: b.fd(150), origin: DR },
      { id: 'a-m3', name: 'Vitamin D 1000 I.E.', dose: '1000 I.E.', schedule: '1-0-0', use: 'regular', supplement: true, start: Y(2024), origin: P() },
    ],
    documents: [{ id: 'a-d1', title: 'Arztbrief Gastroenterologie', kind: 'letter', date: M(2021, 9), facility: 'Gastroenterologische Praxis Beispiel', regions: ['oberbauch', 'unterbauch'], heldBy: 'Patientin (Ordner)', origin: { source: 'document' } }],
    encounters: [{ id: 'a-e1', kind: 'visit', start: b.fd(60), who: 'Hausarzt Dr. Probe-Hausarzt', reason: 'Bauchschmerzen', origin: P() }],
    careTeam: [{ id: 'a-c1', role: 'Hausarzt', name: 'Dr. Probe-Hausarzt', origin: P() }],
    social: { occupation: 'Grafikerin (Büro)', load: ['überwiegend sitzend'], sport: 'Yoga 1× pro Woche', smoking: 'Nichtraucherin', alcohol: 'selten', at: b.ago(60), origin: P() },
    familyNone: { at: b.ago(60), origin: P() },
    directives: [{ id: 'a-v1', kind: 'emergency-contact', status: 'present', contact: 'Partner Tom (Beispiel)', heldBy: 'Handy-Notfallpass', at: b.ago(60), origin: P() }],
  };
  return d;
}

// ---------------------------------------------------------------------------
// Lena Probe – Schrittmacher, Gerinnungshemmer, Hüftprothese, Verfügung
// ---------------------------------------------------------------------------
function lena(now: Date): AppData {
  const b = builder(now, 37);
  for (let i = 60; i >= 0; i--) {
    const day = b.ago(i);
    if (b.rnd() < 0.2 && i > 1) continue;
    const score = Math.round(2 + b.rnd() * 3);
    b.entry(day, 18, {}, [{ region: 'huefte-r', feature: 'schmerz', score, quality: ['dumpf'], pattern: 'load', worse: ['Gehen'] }]);
    b.health[day] = { date: day, sleepHours: Math.round((5.8 + b.rnd() * 1.5) * 10) / 10, steps: Math.round(2500 + b.rnd() * 2500), source: 'health' };
  }
  const d = base('Lena Probe', '1955-02-02', 'Muss das Apixaban vor der Zahnbehandlung pausiert werden?');
  d.entries = b.entries;
  d.health = b.health;
  d.history = [
    hist({ id: 'l-h1', type: 'illness', title: 'Vorhofflimmern (dokumentierte Diagnose)', start: M(2021, 8), status: 'chronic', source: 'document', verified: true, docIds: ['l-d1'] }),
    hist({ id: 'l-h2', type: 'surgery', title: 'Herzschrittmacher-Implantation', regions: ['brust-l'], start: D('2021-09-14'), status: 'healed', source: 'document', verified: true, docIds: ['l-d1'] }),
    hist({ id: 'l-h3', type: 'surgery', title: 'Hüftprothese (Totalendoprothese)', regions: ['huefte-r'], start: M(2019, 11), status: 'healed', source: 'document', verified: true, docIds: ['l-d2'] }),
    hist({ id: 'l-h4', type: 'injury', title: 'Handgelenksbruch nach Sturz', regions: ['handgelenk-l'], start: Y(2012, true), status: 'healed', source: 'patient', verified: false }),
  ];
  d.labs = [lab('l-l1', b.ago(40), 'Kreatinin', 1.1, 'mg/dl', 0.5, 1.0), lab('l-l2', b.ago(40), 'Hämoglobin', 12.9, 'g/dl', 12, 16)];
  d.clinical = {
    visitReason: 'Kontrolle, geplante Zahnbehandlung',
    allergies: [{ id: 'l-a1', substance: 'Jodhaltiges Kontrastmittel', kind: 'allergy', reaction: 'Hautausschlag und Atemnot', since: Y(2017), origin: DOC('l-d3', true) }],
    implants: [
      { id: 'l-i1', title: 'Herzschrittmacher', regions: ['brust-l'], since: D('2021-09-14'), passHeldBy: 'Patientin trägt den Ausweis bei sich', origin: DOC('l-d1', true) },
      { id: 'l-i2', title: 'Hüftprothese', material: 'Titan/Keramik', regions: ['huefte-r'], since: M(2019, 11), passHeldBy: 'Ordner zu Hause', origin: DOC('l-d2', true) },
    ],
    medications: [
      { id: 'l-m1', name: 'Apixaban 5 mg', substance: 'Apixaban', dose: '5 mg', schedule: '1-0-1', use: 'regular', anticoagulant: true, start: M(2021, 8), origin: DR },
      { id: 'l-m2', name: 'Bisoprolol 2,5 mg', substance: 'Bisoprolol', dose: '2,5 mg', schedule: '1-0-0', use: 'regular', start: M(2021, 8), origin: DR },
      { id: 'l-m3', name: 'Paracetamol 500 mg', dose: '500 mg', schedule: 'bei Bedarf', use: 'as-needed', start: Y(2020), origin: P() },
    ],
    directives: [
      { id: 'l-v1', kind: 'living-will', status: 'present', heldBy: 'Hausärztin Dr. Beispiel-Allgemein und Tochter', at: b.ago(90), origin: P() },
      { id: 'l-v2', kind: 'power-of-attorney', status: 'present', heldBy: 'Tochter Julia Probe (Beispiel)', at: b.ago(90), origin: P() },
      { id: 'l-v3', kind: 'emergency-contact', status: 'present', contact: 'Tochter Julia Probe (Beispiel)', heldBy: 'Notfallkarte', at: b.ago(90), origin: P() },
    ],
    documents: [
      { id: 'l-d1', title: 'Entlassbrief Kardiologie (Schrittmacher)', kind: 'letter', date: D('2021-09-17'), facility: 'Herzzentrum Beispiel', regions: ['brust-l'], heldBy: 'Hausärztin', origin: { source: 'document' } },
      { id: 'l-d2', title: 'OP-Bericht Hüftprothese rechts', kind: 'surgery-report', date: M(2019, 11), facility: 'Orthopädische Klinik Beispiel', regions: ['huefte-r'], heldBy: 'Ordner zu Hause', origin: { source: 'document' } },
      { id: 'l-d3', title: 'Allergiepass', kind: 'other', date: Y(2017), heldBy: 'Patientin', origin: { source: 'document' } },
    ],
    encounters: [
      { id: 'l-e1', kind: 'inpatient', start: D('2021-09-13'), end: D('2021-09-17'), place: 'Herzzentrum Beispiel', reason: 'Schrittmacher', docIds: ['l-d1'], origin: DOC('l-d1') },
      { id: 'l-e2', kind: 'inpatient', start: M(2019, 11), place: 'Orthopädische Klinik Beispiel', reason: 'Hüftprothese', docIds: ['l-d2'], origin: DOC('l-d2') },
      { id: 'l-e3', kind: 'rehab', start: M(2019, 12), end: Y(2020), place: 'Reha-Klinik Beispiel', origin: P() },
      { id: 'l-e4', kind: 'visit', start: b.fd(30), who: 'Hausärztin Dr. Beispiel-Allgemein', reason: 'Kontrolle', origin: P() },
    ],
    careTeam: [
      { id: 'l-c1', role: 'Hausärztin', name: 'Dr. Beispiel-Allgemein', origin: P() },
      { id: 'l-c2', role: 'Kardiologie', name: 'Herzzentrum Beispiel', origin: P() },
    ],
    vitals: [
      ...[28, 21, 14, 7, 1].map((x, k) => ({ id: `l-v-bp${k}`, date: b.ago(x), kind: 'bp' as const, value: 132 + (k % 2) * 6, value2: 78, unit: 'mmHg', origin: { source: 'device' as const, device: 'Handgelenk-Blutdruckmessgerät (Beispielmodell)', deviceValidated: false } })),
      ...[14, 7, 1].map((x, k) => ({ id: `l-v-sp${k}`, date: b.ago(x), kind: 'spo2' as const, value: 95 + k, unit: '%', origin: { source: 'device' as const, device: 'Fingerclip-Messgerät (Beispielmodell)', deviceValidated: false } })),
    ],
    social: { occupation: 'Rentnerin, früher Verkäuferin', sport: 'Spaziergänge', smoking: 'Nichtraucherin seit 1995', alcohol: 'kein', at: b.ago(90), origin: P() },
    family: [{ id: 'l-f1', relation: 'Mutter', condition: 'Schlaganfall', origin: P() }],
  };
  return d;
}

// ---------------------------------------------------------------------------
// Kim Unklar – widersprüchliche und ungenaue Angaben (nichts wird still korrigiert)
// ---------------------------------------------------------------------------
function unklar(now: Date): AppData {
  const b = builder(now, 53);
  for (let i = 80; i >= 0; i -= 1 + Math.floor(b.rnd() * 6)) {
    const day = b.ago(i);
    b.entry(day, 17, b.rnd() > 0.5 ? { [F.med]: 'Schmerztablette (Name unbekannt)' } : {}, [{ region: b.rnd() > 0.5 ? 'leiste-r' : 'leiste-l', feature: 'schmerz', level: b.rnd() > 0.5 ? 1 : 2 }]);
  }
  const d = base('Kim Unklar', '1980-10-01', 'Woher kommen die Leistenschmerzen?');
  d.entries = b.entries;
  d.history = [
    hist({ id: 'u-h1', type: 'surgery', title: 'Leistenbruch-Operation', regions: ['leiste-r'], start: Y(2010, true), status: 'healed', source: 'patient', verified: false }),
    hist({ id: 'u-h2', type: 'surgery', title: 'Leistenbruch-Operation', regions: ['leiste-l'], start: M(2011, 2), status: 'healed', source: 'document', verified: false, docIds: ['u-d1'] }),
    hist({ id: 'u-h3', type: 'surgery', title: 'Blinddarm-Operation', regions: ['unterbauch'], start: CHILD, status: 'healed', source: 'patient', verified: false }),
    hist({ id: 'u-h4', type: 'surgery', title: 'Blinddarm-Operation', regions: ['unterbauch'], start: Y(1992, true), status: 'healed', source: 'patient', verified: false, note: 'zweite Angabe der Person' }),
    hist({ id: 'u-h5', type: 'injury', title: 'Rippenprellung', regions: ['brust-r'], start: Y(2019), end: Y(2018), status: 'healed', source: 'patient', verified: false }),
    hist({ id: 'u-h6', type: 'illness', title: 'Asthma (Angabe der Person)', start: UNKNOWN, status: 'unknown', source: 'patient', verified: false }),
  ];
  d.labs = [{ id: 'u-l1', date: b.ago(70), name: 'Vitamin B12', value: 310, unit: 'pg/ml' }, { id: 'u-l2', date: b.ago(10), name: 'Vitamin B12', value: 290, unit: 'pmol/l', low: 150, high: 650 }];
  d.clinical = {
    allergiesNone: { at: '2026-03-10', origin: P() },
    allergies: [{ id: 'u-a1', substance: 'Ibuprofen', reaction: 'Magenschmerzen', origin: P('2026-09-02') }],
    anticoagulantsNone: { at: '2026-03-10', origin: P() },
    medications: [
      { id: 'u-m1', name: 'ASS', schedule: 'täglich', use: 'regular', anticoagulant: true, start: UNKNOWN, origin: P('2026-09-02') },
      { id: 'u-m2', name: 'Schmerztablette (Name unbekannt)', use: 'as-needed', origin: P() },
    ],
    documents: [{ id: 'u-d1', title: 'Entlassbrief Chirurgie (Kopie, schlecht lesbar)', kind: 'letter', date: M(2011, 2), heldBy: 'Person weiß es nicht mehr', origin: { source: 'document' } }],
    encounters: [{ id: 'u-e1', kind: 'visit', start: b.fd(35), who: 'Notaufnahme (Beispiel)', origin: P() }],
  };
  return d;
}

const BUILD: Record<DemoPatientId, (now: Date) => AppData> = { markus, anna, lena, unklar };

/** Ein synthetischer Patientenfall – nur im Arbeitsspeicher, wird nie gespeichert. */
export function demoPatient(id: DemoPatientId, now = new Date()): AppData {
  return BUILD[id](now);
}
