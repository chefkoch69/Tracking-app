import type { LabTarget, LabValue } from '../model/types';

/**
 * Befunde (Funktionsplan 2b): Laborwerte einordnen, gruppieren und verfolgen.
 * Nur Einordnung gegenüber dem Referenzbereich des Befunds – keine Diagnose (D-009).
 */

export type LabStatus = 'niedrig' | 'normal' | 'hoch' | 'ohne Referenz';

/** Lage eines Werts zum Referenzbereich (Labor-Referenz oder ein weiterer Bereich). */
export function labStatus(l: Pick<LabValue, 'value' | 'low' | 'high'>): LabStatus {
  if (l.value === undefined) return 'ohne Referenz';
  if (l.low === undefined && l.high === undefined) return 'ohne Referenz';
  if (l.low !== undefined && l.value < l.low) return 'niedrig';
  if (l.high !== undefined && l.value > l.high) return 'hoch';
  return 'normal';
}

/** Abstand außerhalb des Bereichs in Prozent der überschrittenen Grenze (0, wenn im Bereich). */
export function labDeviation(l: Pick<LabValue, 'value' | 'low' | 'high'>): number {
  const s = labStatus(l);
  if (l.value === undefined) return 0;
  if (s === 'hoch' && l.high) return Math.round(((l.value - l.high) / Math.abs(l.high)) * 100);
  if (s === 'niedrig' && l.low) return Math.round(((l.low - l.value) / Math.abs(l.low)) * 100);
  return 0;
}

/** Name vereinheitlichen, damit „crp“ und „CRP “ derselbe Wert sind. */
export const labKey = (name: string) => name.trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ');

export interface LabSeries {
  key: string;
  name: string;
  unit?: string;
  values: LabValue[];
  last: LabValue;
  status: LabStatus;
  /** Richtung gegenüber dem vorherigen Wert */
  trend: 'steigt' | 'fällt' | 'gleich' | null;
}

/** Je Laborwert die Reihe über alle Befunde, auffällige zuerst, dann nach Name. */
export function labSeries(labs: LabValue[]): LabSeries[] {
  const by = new Map<string, LabValue[]>();
  for (const l of labs) by.set(labKey(l.name), [...(by.get(labKey(l.name)) ?? []), l]);
  const out: LabSeries[] = [];
  for (const [key, vs] of by) {
    const values = [...vs].sort((a, b) => a.date.localeCompare(b.date));
    const last = values[values.length - 1];
    const prev = values[values.length - 2];
    out.push({
      key,
      name: last.name.trim(),
      unit: last.unit,
      values,
      last,
      status: labStatus(last),
      trend: prev && last.value !== undefined && prev.value !== undefined ? (last.value > prev.value ? 'steigt' : last.value < prev.value ? 'fällt' : 'gleich') : null,
    });
  }
  const rank = (s: LabStatus) => (s === 'hoch' || s === 'niedrig' ? 0 : 1);
  return out.sort((a, b) => rank(a.status) - rank(b.status) || a.name.localeCompare(b.name, 'de-DE'));
}

export interface LabReport {
  id: string;
  date: string;
  lab?: string;
  values: LabValue[];
  outOfRange: number;
}

/** Werte mit gleichem Datum und Labor bilden einen Befund; neueste zuerst. */
export function labReports(labs: LabValue[]): LabReport[] {
  const by = new Map<string, LabValue[]>();
  for (const l of labs) {
    const id = `${l.date}|${(l.lab ?? '').trim()}`;
    by.set(id, [...(by.get(id) ?? []), l]);
  }
  return [...by.entries()]
    .map(([id, values]) => ({
      id,
      date: values[0].date,
      lab: values[0].lab?.trim() || undefined,
      values: [...values].sort((a, b) => a.name.localeCompare(b.name, 'de-DE')),
      outOfRange: values.filter((v) => ['hoch', 'niedrig'].includes(labStatus(v))).length,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Zahl aus einem Befund lesen: „1,5“, „ 12 “, „<0,5“ (Grenzwert → Zahl). Leer/ungültig → undefined. */
export function parseLabNumber(s: string): number | undefined {
  let t = s.trim().replace(/^[<>≤≥]\s*/, '');
  // Mit Komma: Punkte sind Tausender-Trennzeichen („1.234,5“); ohne Komma ist der Punkt das Dezimalzeichen.
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Einordnung gegenüber einem weiteren Bereich (Leitlinie, Land, Arzt). */
export const targetStatus = (l: LabValue, t: LabTarget): LabStatus => labStatus({ value: l.value, low: t.low, high: t.high });

/** Kurzer Text des Ergebnisses: Zahl mit Einheit oder Text-Ergebnis. */
export function labResultText(l: LabValue): string {
  if (l.value !== undefined) return `${l.value.toLocaleString('de-DE', { maximumFractionDigits: 3 })}${l.unit ? ` ${l.unit}` : ''}`;
  return l.text ?? '–';
}

/** Referenzbereich als Text: „135–150“, „< 1,1“, „> 90“. */
export function rangeText(low?: number, high?: number, unit?: string): string {
  const f = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 3 });
  const u = unit ? ` ${unit}` : '';
  if (low !== undefined && high !== undefined) return `${f(low)}–${f(high)}${u}`;
  if (high !== undefined) return `< ${f(high)}${u}`;
  if (low !== undefined) return `> ${f(low)}${u}`;
  return '';
}

/** Dateiformat zum Weitergeben/Einlesen von Befunden (ohne Personendaten). */
export const LABS_FILE_FORMAT = 'mein-befinden/befunde';
export interface LabsFile {
  format: typeof LABS_FILE_FORMAT;
  version: 1;
  labs: LabValue[];
}

/** Datei prüfen; wirft bei falschem Format. Fehlende IDs werden ergänzt. */
export function readLabsFile(raw: unknown, makeId: () => string): LabValue[] {
  const f = raw as Partial<LabsFile>;
  if (!f || f.format !== LABS_FILE_FORMAT || !Array.isArray(f.labs)) throw new Error('Keine Befund-Datei von „Mein Befinden“.');
  return f.labs
    .filter((l) => l && typeof l.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(l.date)) && (typeof l.value === 'number' || typeof l.text === 'string'))
    .map((l) => ({ ...l, id: typeof l.id === 'string' && l.id ? l.id : makeId(), name: l.name.trim() }));
}

/**
 * Eingelesene Werte ergänzen – nie ersetzen. Doppelt (gleiches Datum, gleicher Wert-Name,
 * gleiches Ergebnis) wird übersprungen, ebenso eine schon vorhandene ID.
 */
export function mergeLabs(existing: LabValue[], incoming: LabValue[]): { labs: LabValue[]; added: number; skipped: number } {
  const sig = (l: LabValue) => `${l.date}|${labKey(l.name)}|${l.value ?? ''}|${(l.text ?? '').toLocaleLowerCase('de-DE')}`;
  const ids = new Set(existing.map((l) => l.id));
  const sigs = new Set(existing.map(sig));
  const out = [...existing];
  let added = 0;
  let skipped = 0;
  for (const l of incoming) {
    if (ids.has(l.id) || sigs.has(sig(l))) {
      skipped++;
      continue;
    }
    out.push(l);
    ids.add(l.id);
    sigs.add(sig(l));
    added++;
  }
  return { labs: out, added, skipped };
}

/** Häufige Laborwerte mit üblicher Einheit (Referenzbereich immer vom Befund übernehmen). */
export const COMMON_LABS: { name: string; unit: string }[] = [
  { name: 'CRP', unit: 'mg/l' },
  { name: 'Hämoglobin', unit: 'g/dl' },
  { name: 'Leukozyten', unit: 'G/l' },
  { name: 'Thrombozyten', unit: 'G/l' },
  { name: 'Ferritin', unit: 'µg/l' },
  { name: 'Eisen', unit: 'µg/dl' },
  { name: 'Transferrinsättigung', unit: '%' },
  { name: 'Vitamin D (25-OH)', unit: 'ng/ml' },
  { name: 'Vitamin B12', unit: 'pg/ml' },
  { name: 'Folsäure', unit: 'ng/ml' },
  { name: 'TSH', unit: 'µU/ml' },
  { name: 'Calprotectin (Stuhl)', unit: 'µg/g' },
  { name: 'Kreatinin', unit: 'mg/dl' },
  { name: 'GPT (ALT)', unit: 'U/l' },
  { name: 'GOT (AST)', unit: 'U/l' },
  { name: 'Gamma-GT', unit: 'U/l' },
  { name: 'Lipase', unit: 'U/l' },
  { name: 'Glukose (nüchtern)', unit: 'mg/dl' },
  { name: 'HbA1c', unit: '%' },
  { name: 'Cholesterin', unit: 'mg/dl' },
  { name: 'LDL-Cholesterin', unit: 'mg/dl' },
  { name: 'HDL-Cholesterin', unit: 'mg/dl' },
  { name: 'Triglyceride', unit: 'mg/dl' },
  { name: 'Natrium', unit: 'mmol/l' },
  { name: 'Kalium', unit: 'mmol/l' },
  { name: 'Magnesium', unit: 'mmol/l' },
  { name: 'Omega-3-Index', unit: '%' },
];
