import type { LabValue } from '../model/types';
import { labKey, labReports, labStatus, type LabReport, type LabStatus } from './labs';

/**
 * L1 – Zwei Befunde vergleichen (z. B. Mai gegen November).
 * „Näher an der Norm“ / „weiter weg“ misst nur den Abstand zum Referenzbereich des Labors –
 * keine Bewertung der Gesundheit, keine Diagnose (D-009).
 */

export const LAB_GROUPS = ['Blutbild', 'Entzündung', 'Leber', 'Niere', 'Blutfette', 'Zucker', 'Eisen', 'Schilddrüse', 'Vitamine', 'Mineralstoffe', 'Sonstige'] as const;
export type LabGroup = (typeof LAB_GROUPS)[number];

const GROUP_RULES: [LabGroup, RegExp][] = [
  ['Blutfette', /cholesterin|\bldl\b|\bhdl\b|triglycerid|lp\s*\(a\)|lipoprotein|apo\s*b/i],
  ['Zucker', /glu[ck]ose|hba1c|blutzucker|insulin/i],
  ['Eisen', /ferritin|eisen|transferrin/i],
  ['Schilddrüse', /\btsh\b|\bf?t3\b|\bf?t4\b|thyr|schilddrüse/i],
  ['Vitamine', /vitamin|\bb12\b|fols[äa]ure|25-oh|holo-?tc/i],
  ['Leber', /\bgot\b|\bgpt\b|\balt\b|\bast\b|gamma|\bggt\b|γ-?gt|bilirubin|alkalische|\bap\b|cholinesterase|albumin/i],
  ['Niere', /kreatinin|creatinin|egfr|\bgfr\b|harnstoff|harnsäure|cystatin|urea/i],
  ['Entzündung', /\bcrp\b|blutsenkung|\bbsg\b|procalcitonin/i],
  ['Mineralstoffe', /natrium|kalium|calcium|kalzium|magnesium|phosphat|chlorid|zink/i],
  ['Blutbild', /h[äa]moglobin|\bhb\b|erythro|leuko|thrombo|h[äa]matokrit|\bmcv\b|\bmch\b|\bmchc\b|lympho|neutro|mono[cz]yt|eosino|baso|\brdw\b|retikulo/i],
];

/** Gruppe eines Laborwerts anhand des Namens (oder Kürzels). */
export function labGroup(l: Pick<LabValue, 'name' | 'code'>): LabGroup {
  const s = `${l.name} ${l.code ?? ''}`;
  return GROUP_RULES.find(([, re]) => re.test(s))?.[0] ?? 'Sonstige';
}

/** Abstand außerhalb des Referenzbereichs (relativ zur Grenze); 0 = im Bereich, undefined = nicht bestimmbar. */
export function rangeDistance(l: Pick<LabValue, 'value' | 'low' | 'high'>): number | undefined {
  const s = labStatus(l);
  if (s === 'ohne Referenz' || l.value === undefined) return undefined;
  if (s === 'hoch') return (l.value - l.high!) / Math.max(Math.abs(l.high!), 1e-9);
  if (s === 'niedrig') return (l.low! - l.value) / Math.max(Math.abs(l.low!), 1e-9);
  return 0;
}

export type CompareChange = 'closer' | 'further' | 'in-range' | 'unchanged' | 'new' | 'gone' | 'not-comparable' | 'no-range';

export interface CompareRow {
  key: string;
  name: string;
  group: LabGroup;
  unit?: string;
  a?: LabValue;
  b?: LabValue;
  statusA?: LabStatus;
  statusB?: LabStatus;
  change: CompareChange;
  /** Änderung des Zahlenwerts in Prozent (B gegenüber A), wenn vergleichbar */
  pct?: number;
  direction?: 'up' | 'down' | 'same';
  /** eigener Kommentar (aus dem späteren, sonst dem früheren Befund) */
  note?: string;
}

const normUnit = (u?: string) => (u ?? '').replace(/\s+/g, '').replace('µ', 'u').replace('μ', 'u').toLowerCase();
const NOT_COMPARABLE = /nicht vergleichbar|neue formel|andere methode|methodenwechsel/i;
const outside = (s?: LabStatus) => s === 'hoch' || s === 'niedrig';

function changeOf(a?: LabValue, b?: LabValue): Pick<CompareRow, 'change' | 'pct' | 'direction'> {
  if (a && !b) return { change: 'gone' };
  if (!a && b) return { change: 'new' };
  if (!a || !b) return { change: 'no-range' };
  if (a.value === undefined || b.value === undefined) return { change: a.text === b.text ? 'unchanged' : 'not-comparable' };
  if (normUnit(a.unit) !== normUnit(b.unit) || NOT_COMPARABLE.test(`${a.note ?? ''} ${b.note ?? ''}`)) return { change: 'not-comparable' };
  const direction = b.value > a.value ? 'up' : b.value < a.value ? 'down' : 'same';
  const pct = a.value !== 0 ? Math.round(((b.value - a.value) / Math.abs(a.value)) * 100) : undefined;
  const da = rangeDistance(a);
  const db = rangeDistance(b);
  if (da === undefined || db === undefined) return { change: direction === 'same' ? 'unchanged' : 'no-range', pct, direction };
  if (da === 0 && db === 0) return { change: 'in-range', pct, direction };
  // kleine Schwankung (< 2 % der Grenze) zählt als unverändert
  if (Math.abs(db - da) < 0.02) return { change: 'unchanged', pct, direction };
  return { change: db < da ? 'closer' : 'further', pct, direction };
}

export interface LabComparison {
  a: LabReport;
  b: LabReport;
  rows: CompareRow[];
  counts: { closer: number; further: number; outsideA: number; outsideB: number; notComparable: number };
}

/** Zwei Befunde (IDs aus labReports) Wert für Wert gegenüberstellen; ohne IDs: die beiden neuesten. */
export function compareReports(labs: LabValue[], aId?: string, bId?: string): LabComparison | null {
  const reports = labReports(labs);
  if (reports.length < 2) return null;
  let a = reports.find((r) => r.id === aId) ?? reports[1];
  let b = reports.find((r) => r.id === bId) ?? reports[0];
  if (a.id === b.id) return null;
  if (a.date > b.date) [a, b] = [b, a];
  const byKey = new Map<string, { a?: LabValue; b?: LabValue }>();
  for (const v of a.values) byKey.set(labKey(v.name), { ...byKey.get(labKey(v.name)), a: v });
  for (const v of b.values) byKey.set(labKey(v.name), { ...byKey.get(labKey(v.name)), b: v });
  const rows: CompareRow[] = [...byKey.entries()].map(([key, { a: va, b: vb }]) => {
    const last = (vb ?? va)!;
    const note = vb?.note ?? va?.note;
    return {
      key,
      name: last.name.trim(),
      group: labGroup(last),
      unit: last.unit,
      a: va,
      b: vb,
      statusA: va ? labStatus(va) : undefined,
      statusB: vb ? labStatus(vb) : undefined,
      ...changeOf(va, vb),
      ...(note ? { note } : {}),
    };
  });
  rows.sort((x, y) => LAB_GROUPS.indexOf(x.group) - LAB_GROUPS.indexOf(y.group) || x.name.localeCompare(y.name, 'de-DE'));
  return {
    a,
    b,
    rows,
    counts: {
      closer: rows.filter((r) => r.change === 'closer').length,
      further: rows.filter((r) => r.change === 'further').length,
      outsideA: rows.filter((r) => outside(r.statusA)).length,
      outsideB: rows.filter((r) => outside(r.statusB)).length,
      notComparable: rows.filter((r) => r.change === 'not-comparable').length,
    },
  };
}

/**
 * Auswahl „früher“ / „später“ immer in zeitlicher Reihenfolge: Wer unter „früher“ einen neueren
 * Befund wählt als unter „später“, bekommt beide Auswahlen getauscht (statt still getauschter Spalten).
 */
export function orderPick<T extends string | undefined>(reports: LabReport[], aId: T, bId: T): [T, T] {
  const a = reports.find((r) => r.id === aId);
  const b = reports.find((r) => r.id === bId);
  return a && b && a.date > b.date ? [bId, aId] : [aId, bId];
}

/** Kurzer Name eines Befunds für die Auswahl: Datum und Zahl der Werte; das Labor nur, wenn am selben Tag mehrere Befunde sind. */
export function reportLabel(r: LabReport, reports: LabReport[]): string {
  const [y, m, d] = r.date.split('-').map(Number);
  const sameDay = reports.some((x) => x.id !== r.id && x.date === r.date);
  return `${d}.${m}.${y}${sameDay && r.lab ? ` · ${r.lab}` : ''} (${r.values.length})`;
}

export type CompareFilter = 'abnormal' | 'changed' | 'all';

/** nur auffällige (in einem der Befunde außerhalb) · nur veränderte · alle */
export function filterRows(rows: CompareRow[], f: CompareFilter): CompareRow[] {
  if (f === 'abnormal') return rows.filter((r) => outside(r.statusA) || outside(r.statusB));
  if (f === 'changed') return rows.filter((r) => ['closer', 'further', 'new', 'gone', 'not-comparable'].includes(r.change) || (r.direction !== undefined && r.direction !== 'same' && Math.abs(r.pct ?? 0) >= 10));
  return rows;
}

export const CHANGE_TEXT: Record<CompareChange, string> = {
  closer: 'näher an der Norm',
  further: 'weiter von der Norm',
  'in-range': 'im Bereich',
  unchanged: 'unverändert',
  new: 'neu',
  gone: 'nicht mehr gemessen',
  'not-comparable': 'nicht vergleichbar',
  'no-range': 'ohne Referenz',
};
