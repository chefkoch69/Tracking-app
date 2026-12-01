import type { LabValue } from '../model/types';

/**
 * Befunde (Funktionsplan 2b): Laborwerte einordnen, gruppieren und verfolgen.
 * Nur Einordnung gegenüber dem Referenzbereich des Befunds – keine Diagnose (D-009).
 */

export type LabStatus = 'niedrig' | 'normal' | 'hoch' | 'ohne Referenz';

/** Lage eines Werts zum Referenzbereich. */
export function labStatus(l: Pick<LabValue, 'value' | 'low' | 'high'>): LabStatus {
  if (l.low === undefined && l.high === undefined) return 'ohne Referenz';
  if (l.low !== undefined && l.value < l.low) return 'niedrig';
  if (l.high !== undefined && l.value > l.high) return 'hoch';
  return 'normal';
}

/** Abstand außerhalb des Bereichs in Prozent der überschrittenen Grenze (0, wenn im Bereich). */
export function labDeviation(l: Pick<LabValue, 'value' | 'low' | 'high'>): number {
  const s = labStatus(l);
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
      trend: prev ? (last.value > prev.value ? 'steigt' : last.value < prev.value ? 'fällt' : 'gleich') : null,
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
