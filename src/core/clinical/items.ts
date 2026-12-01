import { fuzzyKey, fuzzyText, historyStatusLabel, isVague } from '../body/history';
import { regionName } from '../body/regions';
import { parseDayKey } from '../model/dates';
import type { AppData, ClinicalProfile, FuzzyDate, HistoryEvent, LabValue } from '../model/types';
import { provenanceOf, provenanceOfHistory, type ProvenanceTag } from './provenance';

/**
 * Ein gemeinsames Format für alles, was die Arztansicht zeigt (Liste, Zeitachse, Körper, Suche):
 * Titel, Zeitpunkt so genau wie bekannt, Körperstellen mit ausgeschriebener Seite, Herkunft.
 * Nur Umformung – nichts wird bewertet oder ergänzt.
 */

export type ItemKind =
  | 'condition'
  | 'surgery'
  | 'injury'
  | 'exam'
  | 'treatment'
  | 'stay'
  | 'visit'
  | 'medication'
  | 'allergy'
  | 'implant'
  | 'lab'
  | 'document'
  | 'therapy'
  | 'vital'
  | 'complaint'
  | 'family';

export const ITEM_KINDS: { id: ItemKind; label: string }[] = [
  { id: 'complaint', label: 'Beschwerde' },
  { id: 'condition', label: 'Erkrankung' },
  { id: 'surgery', label: 'Operation' },
  { id: 'injury', label: 'Verletzung' },
  { id: 'implant', label: 'Implantat' },
  { id: 'stay', label: 'Krankenhaus / Reha' },
  { id: 'visit', label: 'Termin' },
  { id: 'exam', label: 'Untersuchung' },
  { id: 'treatment', label: 'Behandlung' },
  { id: 'therapy', label: 'Therapie' },
  { id: 'medication', label: 'Medikament' },
  { id: 'allergy', label: 'Allergie' },
  { id: 'lab', label: 'Labor' },
  { id: 'document', label: 'Dokument' },
  { id: 'vital', label: 'Vitalwert' },
  { id: 'family', label: 'Familie' },
];
export const kindLabel = (k: ItemKind) => ITEM_KINDS.find((x) => x.id === k)?.label ?? k;

export interface ClinicalItem {
  /** eindeutig über alle Arten, z. B. „history:abc“ */
  id: string;
  kind: ItemKind;
  title: string;
  detail?: string;
  when?: FuzzyDate;
  until?: FuzzyDate;
  /** „ca. 2006“, „März 2007 – Juni 2007“, „seit 12.10.2026“, „Zeitpunkt nicht erfasst“ */
  whenText: string;
  /** zum Sortieren (fuzzyKey); ungenaue Daten zählen zum Anfang ihres Zeitraums */
  sortKey: string;
  /** Region-IDs */
  regions: string[];
  /** Körperstellen mit ausgeschriebener Seite: „Knie links“ */
  regionText: string;
  status?: string;
  origin: ProvenanceTag[];
  docs: { id: string; title: string }[];
  /** z. B. „widersprüchlich: …“ – wird nie still korrigiert */
  flags: string[];
}

/** TT.MM.JJJJ */
export const dayText = (key: string) => {
  const d = parseDayKey(key.slice(0, 10));
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};
export const dayDate = (key: string): FuzzyDate => ({ date: key.slice(0, 10), precision: 'day' });

/** Körperstellen als Text, Seite immer ausgeschrieben („Knie links“), nie nur „li“. */
export const regionsText = (ids: string[] = []) => ids.map(regionName).join(', ');

export function rangeText(start?: FuzzyDate, end?: FuzzyDate, ongoing = false): string {
  if (!start) return end ? `bis ${fuzzyText(end)}` : 'Zeitpunkt nicht erfasst';
  if (end) return `${fuzzyText(start)} – ${fuzzyText(end)}`;
  return ongoing ? `seit ${fuzzyText(start)}` : fuzzyText(start);
}

export const sortKeyOf = (d?: FuzzyDate) => (d ? fuzzyKey(d) : '');
/** neueste zuerst; ohne Datum ans Ende */
export const byNewest = (a: ClinicalItem, b: ClinicalItem) => b.sortKey.localeCompare(a.sortKey) || a.title.localeCompare(b.title, 'de');

/** Nachschlagen von Dokument-Titeln für Verweise und Herkunft. */
export function docLookup(c: ClinicalProfile | undefined) {
  const map = new Map((c?.documents ?? []).map((d) => [d.id, d.title]));
  return (id: string) => map.get(id);
}

const HISTORY_KIND: Record<HistoryEvent['type'], ItemKind> = { injury: 'injury', surgery: 'surgery', illness: 'condition', exam: 'exam', treatment: 'treatment' };

export function historyItem(e: HistoryEvent, doc: (id: string) => string | undefined): ClinicalItem {
  const ongoing = e.status === 'active' || e.status === 'chronic';
  return {
    id: `history:${e.id}`,
    kind: HISTORY_KIND[e.type],
    title: e.title,
    detail: e.note,
    when: e.start,
    until: e.end,
    whenText: rangeText(e.start, e.end, ongoing),
    sortKey: fuzzyKey(e.start),
    regions: e.regions ?? [],
    regionText: regionsText(e.regions),
    status: historyStatusLabel(e.status),
    origin: provenanceOfHistory(e, doc),
    docs: (e.docIds ?? []).map((id) => ({ id, title: doc(id) ?? 'Dokument (nicht in der Liste)' })),
    flags: [],
  };
}

/** Alle Einträge aus Vorgeschichte und Angaben der Arztansicht als gemeinsame Liste. */
export function clinicalItems(data: AppData): ClinicalItem[] {
  const c = data.clinical;
  const doc = docLookup(c);
  const docs = (ids: string[] | undefined) => (ids ?? []).map((id) => ({ id, title: doc(id) ?? 'Dokument (nicht in der Liste)' }));
  const out: ClinicalItem[] = (data.history ?? []).map((e) => historyItem(e, doc));

  for (const a of c?.allergies ?? [])
    out.push({
      id: `allergy:${a.id}`,
      kind: 'allergy',
      title: a.substance,
      detail: [a.kind === 'intolerance' ? 'Unverträglichkeit' : a.kind === 'allergy' ? 'Allergie' : '', a.reaction ? `Reaktion: ${a.reaction}` : 'Reaktion nicht erfasst', a.note].filter(Boolean).join(' · '),
      when: a.since,
      whenText: a.since ? `seit ${fuzzyText(a.since)}` : 'seit wann: nicht erfasst',
      sortKey: sortKeyOf(a.since),
      regions: [],
      regionText: '',
      origin: provenanceOf(a.origin, doc),
      docs: docs(a.origin.docId ? [a.origin.docId] : []),
      flags: [],
    });

  for (const i of c?.implants ?? [])
    out.push({
      id: `implant:${i.id}`,
      kind: 'implant',
      title: i.title,
      detail: [i.material, i.passHeldBy ? `Implantatausweis: ${i.passHeldBy}` : '', i.note].filter(Boolean).join(' · ') || undefined,
      when: i.since,
      whenText: i.since ? `seit ${fuzzyText(i.since)}` : 'seit wann: nicht erfasst',
      sortKey: sortKeyOf(i.since),
      regions: i.regions ?? [],
      regionText: i.regions?.length ? regionsText(i.regions) : 'Körperstelle nicht erfasst',
      origin: provenanceOf(i.origin, doc),
      docs: docs(i.origin.docId ? [i.origin.docId] : []),
      flags: [],
    });

  for (const m of c?.medications ?? []) out.push(medicationItem(m, doc));

  for (const t of c?.therapies ?? [])
    out.push({
      id: `therapy:${t.id}`,
      kind: 'therapy',
      title: t.title,
      detail: [t.frequency, t.provider].filter(Boolean).join(' · ') || undefined,
      when: t.start,
      until: t.end,
      whenText: rangeText(t.start, t.end, !t.end),
      sortKey: fuzzyKey(t.start),
      regions: t.regions ?? [],
      regionText: regionsText(t.regions),
      status: t.end ? 'beendet' : 'laufend',
      origin: provenanceOf(t.origin, doc),
      docs: [],
      flags: [],
    });

  for (const e of c?.encounters ?? [])
    out.push({
      id: `encounter:${e.id}`,
      kind: e.kind === 'visit' ? 'visit' : 'stay',
      title: e.kind === 'visit' ? `Termin${e.who ? `: ${e.who}` : ''}` : `${e.kind === 'rehab' ? 'Reha' : 'Krankenhaus'}${e.place ? `: ${e.place}` : ''}`,
      detail: [e.kind !== 'visit' && e.who, e.kind === 'visit' && e.place, e.reason ? `Anlass: ${e.reason}` : ''].filter(Boolean).join(' · ') || undefined,
      when: e.start,
      until: e.end,
      whenText: rangeText(e.start, e.end),
      sortKey: fuzzyKey(e.start),
      regions: [],
      regionText: '',
      origin: provenanceOf(e.origin, doc),
      docs: docs(e.docIds),
      flags: [],
    });

  for (const d of c?.documents ?? [])
    out.push({
      id: `document:${d.id}`,
      kind: 'document',
      title: d.title,
      detail: [d.facility, d.heldBy ? `liegt bei: ${d.heldBy}` : 'Ablageort nicht erfasst'].filter(Boolean).join(' · '),
      when: d.date,
      whenText: fuzzyText(d.date),
      sortKey: fuzzyKey(d.date),
      regions: d.regions ?? [],
      regionText: regionsText(d.regions),
      origin: provenanceOf(d.origin, doc),
      docs: [{ id: d.id, title: d.title }],
      flags: [],
    });

  for (const f of c?.family ?? [])
    out.push({
      id: `family:${f.id}`,
      kind: 'family',
      title: `${f.relation}: ${f.condition}`,
      detail: f.note,
      whenText: '',
      sortKey: '',
      regions: [],
      regionText: '',
      origin: provenanceOf(f.origin, doc),
      docs: [],
      flags: [],
    });

  for (const r of labReportItems(data.labs ?? [])) out.push(r);
  return out;
}

export function medicationItem(m: NonNullable<ClinicalProfile['medications']>[number], doc: (id: string) => string | undefined): ClinicalItem {
  const detail = [
    m.substance ? `Wirkstoff: ${m.substance}` : '',
    m.dose ? m.dose : 'Dosis nicht erfasst',
    m.schedule ? m.schedule : m.use === 'as-needed' ? 'bei Bedarf' : 'Schema nicht erfasst',
    m.use === 'as-needed' ? 'Bedarfsmedikation' : 'Dauermedikation',
    m.supplement ? 'Nahrungsergänzung' : '',
    m.anticoagulant ? 'Gerinnungshemmer' : '',
    m.end && m.stopReason ? `abgesetzt: ${m.stopReason}` : m.end ? 'abgesetzt, Grund nicht erfasst' : '',
    m.note,
  ].filter(Boolean);
  return {
    id: `medication:${m.id}`,
    kind: 'medication',
    title: m.name,
    detail: detail.join(' · '),
    when: m.start,
    until: m.end,
    whenText: m.start || m.end ? rangeText(m.start, m.end, !m.end) : 'seit wann: nicht erfasst',
    sortKey: sortKeyOf(m.start),
    regions: [],
    regionText: '',
    status: m.end ? 'abgesetzt' : 'aktuell',
    origin: provenanceOf(m.origin, doc),
    docs: m.origin.docId ? [{ id: m.origin.docId, title: doc(m.origin.docId) ?? 'Dokument' }] : [],
    flags: [],
  };
}

/** Ein Laborbefund (gleiches Datum und Labor) als ein Eintrag der Zeitachse. */
export function labReportItems(labs: LabValue[]): ClinicalItem[] {
  const by = new Map<string, LabValue[]>();
  for (const l of labs) by.set(`${l.date}|${l.lab ?? ''}`, [...(by.get(`${l.date}|${l.lab ?? ''}`) ?? []), l]);
  return [...by.entries()].map(([k, vs]) => {
    const [date, lab] = k.split('|');
    const outside = vs.filter((v) => v.value !== undefined && ((v.low !== undefined && v.value < v.low) || (v.high !== undefined && v.value > v.high)));
    return {
      id: `lab:${k}`,
      kind: 'lab' as const,
      title: `Laborbefund${lab ? ` ${lab}` : ''}`,
      detail: `${vs.length} Werte${outside.length ? `, außerhalb des Labor-Referenzbereichs: ${outside.map((v) => v.name).join(', ')}` : ''}`,
      when: dayDate(date),
      whenText: dayText(date),
      sortKey: date,
      regions: [],
      regionText: '',
      origin: [{ kind: 'document' as const, text: 'Dokument liegt vor: Laborbefund' }],
      docs: [],
      flags: [],
    };
  });
}

/** Liegt der (ungefähre) Zeitpunkt sicher nach dem Tag `since` (YYYY-MM-DD)? Ungenaue Daten nur, wenn ihr ganzer Zeitraum danach liegt. */
export function startsAfter(d: FuzzyDate | undefined, since: string): boolean {
  if (!d || isVague(d)) return false;
  if (d.precision === 'day') return d.date > since;
  if (d.precision === 'month') return d.date > since.slice(0, 7);
  return d.date > since.slice(0, 4);
}
