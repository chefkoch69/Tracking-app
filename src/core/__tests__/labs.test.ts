import { describe, expect, it } from 'vitest';
import { labDeviation, labReports, labSeries, labStatus, parseLabNumber } from '../labs/labs';
import type { LabValue } from '../model/types';

const v = (id: string, date: string, name: string, value: number, low?: number, high?: number, lab?: string): LabValue => ({ id, date, name, value, low, high, lab, unit: 'x' });

describe('Befunde (Funktionsplan 2b) – synthetische Werte', () => {
  it('ordnet zum Referenzbereich ein', () => {
    expect(labStatus({ value: 3, low: 1, high: 5 })).toBe('normal');
    expect(labStatus({ value: 6, low: 1, high: 5 })).toBe('hoch');
    expect(labStatus({ value: 0.5, low: 1 })).toBe('niedrig');
    expect(labStatus({ value: 5 })).toBe('ohne Referenz');
    expect(labDeviation({ value: 7.5, high: 5 })).toBe(50);
    expect(labDeviation({ value: 15, low: 30 })).toBe(50);
    expect(labDeviation({ value: 3, low: 1, high: 5 })).toBe(0);
  });
  it('bildet Reihen je Wert über Befunde, auffällige zuerst, mit Richtung', () => {
    const s = labSeries([v('1', '2025-01-10', 'Ferritin', 40, 30, 300), v('2', '2026-11-20', 'ferritin ', 20, 30, 300), v('3', '2026-11-20', 'CRP', 2, 0, 5)]);
    expect(s.map((x) => x.key)).toEqual(['ferritin', 'crp']);
    expect(s[0]).toMatchObject({ status: 'niedrig', trend: 'fällt' });
    expect(s[0].values).toHaveLength(2);
    expect(s[1].trend).toBeNull();
  });
  it('gruppiert Werte gleichen Datums und Labors zu einem Befund', () => {
    const r = labReports([v('1', '2026-11-20', 'CRP', 9, 0, 5, 'Labor A'), v('2', '2026-11-20', 'TSH', 2, 0.4, 4, 'Labor A'), v('3', '2025-03-01', 'CRP', 1, 0, 5)]);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ date: '2026-11-20', lab: 'Labor A', outOfRange: 1 });
    expect(r[0].values.map((x) => x.name)).toEqual(['CRP', 'TSH']);
  });
  it('liest Zahlen wie auf dem Befund', () => {
    expect(parseLabNumber('1,5')).toBe(1.5);
    expect(parseLabNumber(' 12 ')).toBe(12);
    expect(parseLabNumber('<0,5')).toBe(0.5);
    expect(parseLabNumber('1.234,5')).toBe(1234.5);
    expect(parseLabNumber('2.5')).toBe(2.5);
    expect(parseLabNumber('')).toBeUndefined();
    expect(parseLabNumber('abc')).toBeUndefined();
  });
});

describe('Befunde: Text-Ergebnisse, weitere Bereiche, Einlesen ohne Ersetzen', () => {
  it('Text-Ergebnis hat keine Ampel, wird aber angezeigt', async () => {
    const { labResultText } = await import('../labs/labs');
    const t: LabValue = { id: 't', date: '2026-01-01', name: 'Testerreger', text: 'negativ' };
    expect(labStatus(t)).toBe('ohne Referenz');
    expect(labResultText(t)).toBe('negativ');
  });
  it('bewertet gegen einen weiteren Bereich mit Quelle', async () => {
    const { targetStatus, rangeText } = await import('../labs/labs');
    const l = v('1', '2026-01-01', 'Testwert', 9, undefined, 12);
    expect(labStatus(l)).toBe('normal');
    expect(targetStatus(l, { label: 'strenger', low: 10, source: 'Test' })).toBe('niedrig');
    expect(rangeText(undefined, 150, 'mg/dl')).toBe('< 150 mg/dl');
    expect(rangeText(90, undefined)).toBe('> 90');
  });
  it('liest eine Befund-Datei und ergänzt ohne Doppelte', async () => {
    const { readLabsFile, mergeLabs, LABS_FILE_FORMAT } = await import('../labs/labs');
    expect(() => readLabsFile({ labs: [] }, () => 'x')).toThrow();
    let n = 0;
    const incoming = readLabsFile({ format: LABS_FILE_FORMAT, version: 1, labs: [{ date: '2026-01-01', name: 'A', value: 1 }, { date: '2026-01-01', name: 'B', text: 'negativ' }, { date: 'kaputt', name: 'C', value: 1 }] }, () => `n${n++}`);
    expect(incoming).toHaveLength(2);
    const existing = [v('e', '2026-01-01', 'a', 1)];
    const r = mergeLabs(existing, incoming);
    expect(r).toMatchObject({ added: 1, skipped: 1 });
    expect(r.labs).toHaveLength(2);
    expect(mergeLabs(r.labs, incoming).added).toBe(0);
  });
});
