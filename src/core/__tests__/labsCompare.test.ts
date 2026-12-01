import { describe, expect, it } from 'vitest';
import { compareReports, filterRows, labGroup, rangeDistance } from '../labs/compare';
import type { LabValue } from '../model/types';

// Synthetische Werte (nicht die des Eigentümers): zwei Befunde Mai/November.
let n = 0;
const v = (date: string, name: string, value: number | undefined, unit: string, low?: number, high?: number, extra: Partial<LabValue> = {}): LabValue => ({ id: `l${n++}`, date, lab: 'Testlabor', name, value, unit, low, high, ...extra });
const MAY = '2026-05-10';
const NOV = '2026-11-12';
const labs: LabValue[] = [
  v(MAY, 'Ferritin', 18, 'ng/ml', 30, 400),
  v(NOV, 'Ferritin', 26, 'ng/ml', 30, 400),
  v(MAY, 'LDL-Cholesterin', 150, 'mg/dl', undefined, 115),
  v(NOV, 'LDL-Cholesterin', 170, 'mg/dl', undefined, 115),
  v(MAY, 'TSH', 1.8, 'mU/l', 0.4, 4.0),
  v(NOV, 'TSH', 1.9, 'mU/l', 0.4, 4.0),
  v(MAY, 'eGFR', 88, 'ml/min', 60),
  v(NOV, 'eGFR', 95, 'ml/min/1,73m²', 60, undefined, { note: 'neue Formel' }),
  v(MAY, 'CRP', 0.3, 'mg/dl', undefined, 0.5),
  v(NOV, 'Vitamin D (25-OH)', 22, 'ng/ml', 30, 100),
];

describe('L1: Befunde vergleichen', () => {
  const c = compareReports(labs)!;
  const row = (name: string) => c.rows.find((r) => r.name === name)!;

  it('nimmt ohne Auswahl die beiden neuesten Befunde, älterer links', () => {
    expect(c.a.date).toBe(MAY);
    expect(c.b.date).toBe(NOV);
  });
  it('näher an der Norm / weiter weg / im Bereich', () => {
    expect(row('Ferritin').change).toBe('closer');
    expect(row('Ferritin').direction).toBe('up');
    expect(row('Ferritin').pct).toBe(44);
    expect(row('LDL-Cholesterin').change).toBe('further');
    expect(row('TSH').change).toBe('in-range');
  });
  it('kennzeichnet nicht Vergleichbares (andere Einheit/Formel), neu und weggefallen', () => {
    expect(row('eGFR').change).toBe('not-comparable');
    expect(row('Vitamin D (25-OH)').change).toBe('new');
    expect(row('CRP').change).toBe('gone');
    expect(c.counts).toMatchObject({ closer: 1, further: 1, notComparable: 1, outsideA: 2, outsideB: 3 });
  });
  it('gruppiert nach Leber, Blutfette, Eisen …', () => {
    expect(labGroup({ name: 'Gamma-GT' })).toBe('Leber');
    expect(labGroup({ name: 'LDL-Cholesterin' })).toBe('Blutfette');
    expect(labGroup({ name: 'Ferritin' })).toBe('Eisen');
    expect(labGroup({ name: 'Hämoglobin' })).toBe('Blutbild');
    expect(labGroup({ name: 'fT4' })).toBe('Schilddrüse');
    expect(labGroup({ name: 'Irgendwas' })).toBe('Sonstige');
    expect(c.rows.map((r) => r.group)).toEqual([...c.rows.map((r) => r.group)].sort((x, y) => ['Entzündung', 'Niere', 'Blutfette', 'Eisen', 'Schilddrüse', 'Vitamine'].indexOf(x) - ['Entzündung', 'Niere', 'Blutfette', 'Eisen', 'Schilddrüse', 'Vitamine'].indexOf(y)));
  });
  it('Filter: nur auffällige · nur veränderte · alle', () => {
    expect(filterRows(c.rows, 'abnormal').map((r) => r.name).sort()).toEqual(['Ferritin', 'LDL-Cholesterin', 'Vitamin D (25-OH)']);
    expect(filterRows(c.rows, 'changed').map((r) => r.name)).not.toContain('TSH');
    expect(filterRows(c.rows, 'all')).toHaveLength(6);
  });
  it('braucht zwei verschiedene Befunde', () => {
    expect(compareReports(labs.filter((l) => l.date === MAY))).toBeNull();
    expect(compareReports(labs, `${MAY}|Testlabor`, `${MAY}|Testlabor`)).toBeNull();
    // Reihenfolge der Auswahl egal
    expect(compareReports(labs, `${NOV}|Testlabor`, `${MAY}|Testlabor`)!.a.date).toBe(MAY);
  });
  it('Abstand zur Norm', () => {
    expect(rangeDistance({ value: 5, low: 1, high: 10 })).toBe(0);
    expect(rangeDistance({ value: 12, high: 10 })).toBeCloseTo(0.2);
    expect(rangeDistance({ value: 5 })).toBeUndefined();
  });
});
