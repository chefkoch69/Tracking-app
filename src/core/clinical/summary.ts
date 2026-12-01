import { labSeries, labStatus, rangeText as labRange, labResultText } from '../labs/labs';
import { addDays, dayKey, parseDayKey } from '../model/dates';
import { questionList } from '../diary/feedback';
import type { AppData, CareDirective, ClinicalOrigin, LabValue, NoneKnown } from '../model/types';
import { complaintSummaries, diaryMedicationUse, trackedDays, type ComplaintSummary, type MedUse } from './complaints';
import { findInconsistencies, type Inconsistency } from './inconsistencies';
import { byNewest, clinicalItems, dayText, docLookup, type ClinicalItem } from './items';
import { provenanceOf, type ProvenanceTag } from './provenance';

/**
 * Arztansicht: alle Angaben einer Person in der Reihenfolge der klassischen Anamnese,
 * jeweils mit Herkunft und – bei sicherheitsrelevanten Angaben – im Dreizustand
 * (erfasst · ausdrücklich verneint · nicht erfasst). Reine Daten, ohne React (D-009: keine Deutung).
 */

export type TriState<T> =
  /** `alsoNone`: zusätzlich liegt ein widersprechendes „keine“ vor – beides wird gezeigt */
  | { state: 'recorded'; items: T[]; alsoNone?: { atText: string; origin: ProvenanceTag[] } }
  | { state: 'none'; at: string; atText: string; origin: ProvenanceTag[] }
  | { state: 'unrecorded' };

export const NOT_RECORDED = 'nicht erfasst';

export interface FactRow {
  label: string;
  /** „nicht erfasst“, wenn nichts vorliegt */
  text: string;
  origin: ProvenanceTag[];
  recorded: boolean;
}

export interface LabRow {
  name: string;
  unit?: string;
  lab?: string;
  /** Referenzbereich des Labors (D-012) */
  rangeText: string;
  values: { date: string; dateText: string; text: string; position: LabPosition }[];
  /** letzter Wert außerhalb des Labor-Referenzbereichs */
  outside: boolean;
}
export type LabPosition = 'über dem Referenzbereich' | 'unter dem Referenzbereich' | 'im Referenzbereich' | 'ohne Referenzbereich';

export interface TherapyRow {
  item: ClinicalItem;
  sessions: { date: string; dateText: string; effectText: string; note?: string }[];
  /** Wirkung laut Patient, gezählt */
  effects: { better: number; same: number; worse: number; unclear: number; none: number };
}

export interface CareTeamRow {
  role: string;
  name: string;
  place?: string;
  lastSeen?: string;
  origin: ProvenanceTag[];
}

export interface ShareScope {
  /** Zeitraum der freigegebenen Daten (YYYY-MM-DD) */
  from: string;
  to: string;
  areas: string[];
  /** gültig bis (Text) */
  validUntil: string;
  demo: boolean;
}

export interface ClinicalSummary {
  generatedAt: string;
  from: string;
  to: string;
  patient: { name: string; birthText: string; age: number | null; identityComplete: boolean };
  cave: {
    allergies: TriState<ClinicalItem>;
    anticoagulants: TriState<ClinicalItem>;
    implants: TriState<ClinicalItem>;
    /** nur wenn erfasst */
    pregnancy: FactRow | null;
    directives: FactRow[];
  };
  share: ShareScope;
  visit: { reason?: string; questions: string[]; appointmentText?: string; lastVisit?: ClinicalItem };
  complaints: ComplaintSummary[];
  /** Tage mit Tagebuch-Eintrag im Beschwerde-Zeitraum (0 = Tagebuch nicht geführt) */
  diaryDays: number;
  /** aktive Probleme: aktuelle Beschwerden (letzte 30 Tage) und aktive/chronische Vorgeschichte */
  problems: ClinicalItem[];
  history: { conditions: ClinicalItem[]; surgeries: ClinicalItem[]; injuries: ClinicalItem[]; stays: ClinicalItem[]; other: ClinicalItem[] };
  /** OPs, Brüche/Verletzungen, Implantate, chronische Erkrankungen – für den Überblick */
  important: ClinicalItem[];
  medications: { state: TriState<ClinicalItem>; regular: ClinicalItem[]; asNeeded: ClinicalItem[]; supplements: ClinicalItem[]; past: ClinicalItem[]; diaryUse: MedUse[] };
  findings: { labs: LabRow[]; documents: ClinicalItem[]; vitals: FactRow[] };
  therapies: TherapyRow[];
  vegetative: FactRow[];
  social: FactRow[];
  family: TriState<ClinicalItem>;
  careTeam: CareTeamRow[];
  inconsistencies: Inconsistency[];
  /** alle Einträge (für Zeitachse, Körper, Suche, Fachfilter) */
  items: ClinicalItem[];
}

export interface SummaryOptions {
  now: Date;
  /** Beschwerde-Zeitraum, Standard: letzte 90 Tage */
  from?: string;
  to?: string;
  share?: ShareScope;
}

const fmt = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('de-DE');

export function ageAt(birthdate: string | undefined, now: Date): number | null {
  if (!birthdate || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) return null;
  const b = parseDayKey(birthdate);
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age;
}

function tri(items: ClinicalItem[], none: NoneKnown | undefined, doc: (id: string) => string | undefined): TriState<ClinicalItem> {
  if (items.length) return { state: 'recorded', items, ...(none ? { alsoNone: { atText: dayText(none.at), origin: provenanceOf(none.origin, doc) } } : {}) };
  if (none) return { state: 'none', at: none.at, atText: dayText(none.at), origin: provenanceOf(none.origin, doc) };
  return { state: 'unrecorded' };
}

export function labPosition(l: Pick<LabValue, 'value' | 'low' | 'high'>): LabPosition {
  const s = labStatus(l);
  return s === 'hoch' ? 'über dem Referenzbereich' : s === 'niedrig' ? 'unter dem Referenzbereich' : s === 'normal' ? 'im Referenzbereich' : 'ohne Referenzbereich';
}

const DIRECTIVES: { kind: CareDirective['kind']; label: string }[] = [
  { kind: 'living-will', label: 'Patientenverfügung' },
  { kind: 'power-of-attorney', label: 'Vorsorgevollmacht' },
  { kind: 'emergency-contact', label: 'Notfallkontakt' },
];

const EFFECT_TEXT = { better: 'besser laut Patient', same: 'unverändert laut Patient', worse: 'schlechter laut Patient', unclear: 'unklar laut Patient' } as const;
const VITAL_LABEL = { bp: 'Blutdruck', pulse: 'Puls', weight: 'Gewicht', spo2: 'Sauerstoffsättigung (SpO₂)', temp: 'Temperatur' } as const;

const fact = (label: string, text: string | undefined, origin: ProvenanceTag[] = []): FactRow => ({ label, text: text?.trim() ? text : NOT_RECORDED, origin: text?.trim() ? origin : [], recorded: !!text?.trim() });

/** Herkunft von Werten aus `HealthDay`: Apple Health (Gerät unbekannt) oder eigene Angabe. */
const healthOrigin = (source: string): ClinicalOrigin => (source === 'manual' ? { source: 'patient' } : { source: 'device', device: source === 'health' ? 'Apple Health (Gerät nicht angegeben)' : 'Beispielgerät (Demo)', deviceValidated: false });

export function buildClinicalSummary(data: AppData, options: SummaryOptions): ClinicalSummary {
  const now = options.now;
  const today = dayKey(now);
  const to = options.to ?? today;
  const from = options.from ?? dayKey(addDays(parseDayKey(to), -89));
  const c = data.clinical ?? {};
  const doc = docLookup(c);
  const inconsistencies = findInconsistencies(data);
  const items = clinicalItems(data).sort(byNewest);
  for (const inc of inconsistencies) for (const ref of inc.refs) items.find((i) => i.id === ref)?.flags.push(`widersprüchlich: ${inc.text}`);
  const pick = (kind: ClinicalItem['kind']) => items.filter((i) => i.kind === kind);

  // 3.1 Sicherheitsrelevant
  const meds = pick('medication');
  const currentMeds = meds.filter((m) => m.status === 'aktuell');
  const medById = new Map((c.medications ?? []).map((m) => [`medication:${m.id}`, m]));
  const anti = currentMeds.filter((m) => medById.get(m.id)?.anticoagulant);
  const directives = DIRECTIVES.map((d) => {
    const x = (c.directives ?? []).filter((y) => y.kind === d.kind).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (!x) return fact(d.label, undefined);
    const text = x.status === 'none' ? `nicht vorhanden (Angabe vom ${dayText(x.at)})` : `vorhanden${x.contact ? `: ${x.contact}` : ''}${x.heldBy ? ` – liegt bei ${x.heldBy}` : ' – Ablageort nicht erfasst'}`;
    return fact(d.label, text, provenanceOf(x.origin, doc));
  });
  const pregnancy = c.pregnancy
    ? fact('Schwangerschaft', `${c.pregnancy.status === 'pregnant' ? `schwanger${c.pregnancy.week ? `, ${c.pregnancy.week}. Woche` : ''}` : 'nicht schwanger'} (Angabe vom ${dayText(c.pregnancy.at)})`, provenanceOf(c.pregnancy.origin, doc))
    : null;

  // Termin und letzter Termin
  const visits = pick('visit').filter((v) => v.when && v.sortKey <= today);
  const appointment = data.profile?.appointment;

  // 3.2 Beschwerden
  const complaints = complaintSummaries(data, from, to);
  const recentFrom = dayKey(addDays(parseDayKey(to), -29));
  const activeComplaints: ClinicalItem[] = complaints
    .filter((x) => x.series.some((p) => p.date >= recentFrom && (p.value ?? 0) > 0))
    .map((x) => ({
      id: `complaint:${x.key}`,
      kind: 'complaint',
      title: `${x.featureText} ${x.regionText}`,
      detail: `${x.days} Tage mit Angabe seit ${dayText(from)}, ${x.avgText}, höchstens ${x.maxText}`,
      whenText: x.onsetText ?? `erste Angabe im Zeitraum ${dayText(x.firstAt)}`,
      sortKey: x.firstAt.slice(0, 10),
      regions: [x.region],
      regionText: x.regionText,
      status: 'aktuell',
      origin: [{ kind: 'patient', text: 'Patientenangabe (Tagebuch)' }],
      docs: [],
      flags: [],
    }));
  const allItems = [...items, ...activeComplaints];

  // 3.3 Vorgeschichte
  const conditions = pick('condition');
  const history = {
    conditions,
    surgeries: pick('surgery'),
    injuries: pick('injury'),
    stays: pick('stay'),
    other: [...pick('exam'), ...pick('treatment')].sort(byNewest),
  };
  const activeHistory = items.filter((i) => ['condition', 'injury', 'surgery', 'treatment', 'exam'].includes(i.kind) && (i.status === 'aktiv' || i.status === 'chronisch'));
  const important = [...history.surgeries, ...history.injuries, ...pick('implant'), ...conditions.filter((x) => x.status === 'chronisch' || x.status === 'aktiv'), ...history.stays].sort(byNewest);

  // 3.4 Medikation
  const isSupp = (m: ClinicalItem) => !!(c.medications ?? []).find((x) => `medication:${x.id}` === m.id)?.supplement;
  const useOf = (m: ClinicalItem) => medById.get(m.id)?.use;

  // 3.5 Befunde
  const labs: LabRow[] = labSeries(data.labs ?? [])
    .map((s) => ({
      name: s.name,
      unit: s.unit,
      lab: s.last.lab,
      rangeText: labRange(s.last.low, s.last.high, s.last.unit) || 'kein Referenzbereich angegeben',
      values: [...s.values].reverse().map((v) => ({ date: v.date, dateText: dayText(v.date), text: labResultText(v), position: labPosition(v) })),
      outside: ['hoch', 'niedrig'].includes(labStatus(s.last)),
    }))
    .sort((a, b) => Number(b.outside) - Number(a.outside) || a.name.localeCompare(b.name, 'de'));

  const vitals: FactRow[] = [];
  const vlist = [...(c.vitals ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  for (const kind of ['bp', 'pulse', 'weight', 'spo2', 'temp'] as const) {
    const vs = vlist.filter((v) => v.kind === kind);
    const fromHealth = kind === 'pulse' || kind === 'weight' ? Object.values(data.health ?? {}).filter((h) => (kind === 'pulse' ? h.restingHr : h.weight) !== undefined).sort((a, b) => b.date.localeCompare(a.date)) : [];
    if (vs.length) {
      const last = vs[0];
      const val = (v: typeof last) => `${fmt(v.value)}${v.value2 !== undefined ? `/${fmt(v.value2)}` : ''} ${v.unit}`;
      const span = vs.length > 1 ? ` · ${vs.length} Messungen seit ${dayText(vs[vs.length - 1].date)}, Spanne ${val(vs.reduce((a, b) => (b.value < a.value ? b : a)))} bis ${val(vs.reduce((a, b) => (b.value > a.value ? b : a)))}` : '';
      vitals.push(fact(VITAL_LABEL[kind], `${val(last)} am ${dayText(last.date)}${span}`, provenanceOf(last.origin, doc)));
    } else if (fromHealth.length) {
      const h = fromHealth[0];
      const v = kind === 'pulse' ? `Ruhepuls ${h.restingHr} /min` : `${fmt(h.weight!)} kg`;
      vitals.push(fact(VITAL_LABEL[kind], `${v} am ${dayText(h.date)} · ${fromHealth.length} Tageswerte`, provenanceOf(healthOrigin(h.source), doc)));
    } else vitals.push(fact(VITAL_LABEL[kind], undefined));
  }

  // 3.6 Therapien
  const therapies: TherapyRow[] = (c.therapies ?? []).map((t) => {
    const item = items.find((i) => i.id === `therapy:${t.id}`)!;
    const sessions = [...(t.sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date));
    const effects = { better: 0, same: 0, worse: 0, unclear: 0, none: 0 };
    for (const s of sessions) effects[s.effect ?? 'none']++;
    return { item, effects, sessions: sessions.map((s) => ({ date: s.date, dateText: dayText(s.date), effectText: s.effect ? EFFECT_TEXT[s.effect] : 'Wirkung nicht erfasst', note: s.note })) };
  });

  // 3.7 Vegetativ
  const last30 = (d: string) => d >= recentFrom && d <= to;
  const sleepDev = Object.values(data.health ?? {}).filter((h) => last30(h.date) && h.sleepHours !== undefined);
  const sleepOwn = Object.entries(data.days ?? {}).filter(([k, d]) => last30(k) && d.sleepHours !== undefined && !data.health?.[k]?.sleepHours);
  const sleepVals = [...sleepDev.map((h) => h.sleepHours!), ...sleepOwn.map(([, d]) => d.sleepHours!)];
  const sleepOrigin: ProvenanceTag[] = [...(sleepDev.length ? provenanceOf(healthOrigin(sleepDev[0].source), doc) : []), ...(sleepOwn.length ? [{ kind: 'patient' as const, text: 'Patientenangabe' }] : [])];
  const energy = Object.entries(data.days ?? {}).filter(([k, d]) => last30(k) && d.energy !== undefined).map(([, d]) => d.energy!);
  const weights = [
    ...Object.values(data.health ?? {}).filter((h) => h.weight !== undefined).map((h) => ({ date: h.date, weight: h.weight!, origin: healthOrigin(h.source) })),
    ...(c.vitals ?? []).filter((v) => v.kind === 'weight').map((v) => ({ date: v.date.slice(0, 10), weight: v.value, origin: v.origin })),
  ]
    .filter((w) => w.date >= from && w.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
  const fieldValues = (label: RegExp) => {
    const out: string[] = [];
    for (const t of data.trackers) {
      const f = t.fields.find((x) => label.test(x.label));
      if (!f) continue;
      for (const e of data.entries) if (e.trackerId === t.id && e.timestamp.slice(0, 10) >= recentFrom && e.values[f.id] !== undefined && e.values[f.id] !== null && e.values[f.id] !== '') out.push(String(e.values[f.id]));
    }
    return out;
  };
  const countText = (vals: string[]) => {
    const by = new Map<string, number>();
    for (const v of vals) by.set(v, (by.get(v) ?? 0) + 1);
    return [...by.entries()].sort((a, b) => b[1] - a[1]).map(([v, n]) => `${v} (${n}×)`).join(', ');
  };
  const bristol = fieldValues(/bristol/i);
  const appetite = fieldValues(/^appetit/i);
  const fever = fieldValues(/fieber|körpertemperatur/i);
  const sweat = fieldValues(/nachtschwei/i);
  const exhaustion = fieldValues(/^erschöpfung$/i);
  const patientTag: ProvenanceTag[] = [{ kind: 'patient', text: 'Patientenangabe (Tagebuch)' }];
  const vegetative: FactRow[] = [
    fact('Schlaf', sleepVals.length ? `Ø ${fmt(sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length)} h an ${sleepVals.length} von 30 Nächten` : undefined, sleepOrigin),
    fact('Energie', energy.length ? `Ø ${fmt(energy.reduce((a, b) => a + b, 0) / energy.length)} von 5 an ${energy.length} Tagen (letzte 30 Tage)` : undefined, patientTag),
    fact('Erschöpfung', exhaustion.length ? `an ${exhaustion.filter((v) => Number(v) > 0).length} von ${exhaustion.length} Einträgen angegeben (letzte 30 Tage)` : undefined, patientTag),
    fact('Appetit', appetite.length ? countText(appetite) : undefined, patientTag),
    fact('Gewicht', weights.length ? `${fmt(weights[weights.length - 1].weight!)} kg am ${dayText(weights[weights.length - 1].date)}${weights.length > 1 ? `, ${fmt(weights[0].weight!)} kg am ${dayText(weights[0].date)}` : ''}` : undefined, weights.length ? provenanceOf(weights[weights.length - 1].origin, doc) : []),
    fact('Verdauung (Bristol-Skala)', bristol.length ? countText(bristol) : undefined, patientTag),
    fact('Fieber', fever.length ? countText(fever) : undefined, patientTag),
    fact('Nachtschweiß', sweat.length ? countText(sweat) : undefined, patientTag),
  ];

  // 3.8 Sozial und Familie
  const s = c.social;
  const sTags = s ? provenanceOf(s.origin, doc) : [];
  const social: FactRow[] = [
    fact('Beruf', s?.occupation, sTags),
    fact('Körperliche Belastung', s?.load?.join(', '), sTags),
    fact('Sport', s?.sport, sTags),
    fact('Rauchen', s?.smoking, sTags),
    fact('Alkohol', s?.alcohol, sTags),
  ];

  // 3.9 Behandelnde
  const encounters = c.encounters ?? [];
  const careTeam: CareTeamRow[] = (c.careTeam ?? []).map((m) => {
    const seen = encounters.filter((e) => e.who?.includes(m.name) && e.start.precision === 'day').sort((a, b) => b.start.date.localeCompare(a.start.date))[0];
    return { role: m.role, name: m.name, place: m.place, lastSeen: seen ? dayText(seen.start.date) : undefined, origin: provenanceOf(m.origin, doc) };
  });

  const name = data.profile?.name?.trim();
  const birth = data.profile?.birthdate;
  return {
    generatedAt: now.toISOString(),
    from,
    to,
    patient: { name: name || 'Name nicht erfasst', birthText: birth ? dayText(birth) : 'Geburtsdatum nicht erfasst', age: ageAt(birth, now), identityComplete: !!name && !!birth },
    cave: {
      allergies: tri(pick('allergy'), c.allergiesNone, doc),
      anticoagulants: tri(anti, c.anticoagulantsNone, doc),
      implants: tri(pick('implant'), c.implantsNone, doc),
      pregnancy,
      directives,
    },
    share: options.share ?? { from, to, areas: ['alle Bereiche'], validUntil: 'Ende dieser Sitzung', demo: true },
    visit: {
      reason: c.visitReason,
      questions: questionList(data.profile?.questions),
      appointmentText: appointment ? dayText(appointment) : undefined,
      lastVisit: visits[0],
    },
    complaints,
    diaryDays: [...trackedDays(data)].filter((d) => d >= from && d <= to).length,
    problems: [...activeComplaints, ...activeHistory],
    history,
    important,
    medications: {
      state: tri(currentMeds, c.medicationsNone, doc),
      regular: currentMeds.filter((m) => useOf(m) === 'regular' && !isSupp(m)),
      asNeeded: currentMeds.filter((m) => useOf(m) === 'as-needed' && !isSupp(m)),
      supplements: currentMeds.filter(isSupp),
      past: meds.filter((m) => m.status === 'abgesetzt'),
      diaryUse: diaryMedicationUse(data, from, to),
    },
    findings: { labs, documents: pick('document'), vitals },
    therapies,
    vegetative,
    social,
    family: tri(pick('family'), c.familyNone, doc),
    careTeam,
    inconsistencies,
    items: allItems,
  };
}
