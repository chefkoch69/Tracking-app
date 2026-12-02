import { describe, expect, it } from 'vitest';
import { complaintGoodness, complaintSummary, complaintWord, moodSummary, typicalValue } from '../analysis/curveSummary';
import { trendInsights } from '../analysis/insights';
import { healthAsTracker } from '../diary/health';
import { levelColor, levelLooks } from '../fields/levelLook';
import { addDays, dayKey } from '../model/dates';
import { symptomField } from '../fields/templates';
import { scaleLevels } from '../fields/fieldTypes';
import type { Entry, HealthDay, Tracker } from '../model/types';

/** Durchsicht Verlauf (02.12.) – nur synthetische Werte. */

describe('Kurven-Zeile im Verlauf: was wirklich vorkam statt Durchschnitt', () => {
  it('nennt Tage mit Beschwerde und die häufigste Stufe – nie eine Stufe, die es nicht gab', () => {
    // Übelkeit nur „leicht“ an 7 von 26 Tagen: früher „meist sehr leicht“ (Durchschnitt 0,27)
    const v = [...Array(7).fill(1), ...Array(19).fill(0)];
    expect(complaintSummary(v)).toBe('an 7 von 26 Tagen · meist leicht');
    expect(complaintSummary([0, 0, null, 0])).toBe('keine an 3 Tagen');
    expect(complaintSummary([null, null])).toBe('noch keine Werte');
    expect(complaintSummary([2, 2, 1, 0, null])).toBe('an 3 von 4 Tagen · meist mittel');
  });

  it('Befinden: häufigste Stufe; bei Gleichstand die, die näher am Schnitt liegt', () => {
    expect(moodSummary([4, 4, 4, 1, 1, null])).toBe('meist gut');
    expect(moodSummary([])).toBe('noch keine Werte');
    expect(typicalValue([1, 1, 3, 3, 3.5, 2.8])).toBe(3);
    expect(typicalValue([2, 4])).toBe(2);
  });

  it('Wörter für die Stufen wie auf den Tasten', () => {
    expect([0, 0.5, 1, 2, 3].map(complaintWord)).toEqual(['keine', 'sehr leicht', 'leicht', 'mittel', 'stark']);
  });
});

describe('Farbe einer Beschwerde: dieselbe wie auf den Tasten (#26)', () => {
  it('„leicht“ ist gelb, „sehr leicht“ hellgrün, wie bei den Beschwerde-Tasten', () => {
    const looks = levelLooks(scaleLevels(symptomField('Bauchschmerz').config), 'higher-worse');
    for (const l of looks) expect(levelColor(complaintGoodness(l.value))).toBe(l.color);
    expect(levelColor(complaintGoodness(1))).toBe('#E9C35A');
    expect(levelColor(complaintGoodness(0.5))).toBe('#8DBA5E');
  });
});

describe('„Was auffällt“: Trend mit Richtung und passenden Zahlen (#38)', () => {
  const now = new Date(2026, 11, 2, 10);
  const health = (f: (o: number) => Partial<HealthDay>): Record<string, HealthDay> => {
    const out: Record<string, HealthDay> = {};
    for (let o = 0; o < 28; o++) {
      const k = dayKey(addDays(new Date(2026, 11, 2), -o));
      out[k] = { date: k, source: 'health', ...f(o) } as HealthDay;
    }
    return out;
  };

  it('fallende Schritte: Richtung „down“, ganze Zahlen, Prozent aus den gezeigten Werten', () => {
    const h = healthAsTracker(health((o) => ({ steps: o < 14 ? 6622.4 : 7745.7 })))!;
    const t = trendInsights(h.tracker, h.entries, now).find((i) => i.title.startsWith('Schritte'))!;
    expect(t.direction).toBe('down');
    expect(t.detail).toContain('6.622 statt 7.746');
    expect(t.detail).not.toMatch(/\d,\d/);
    expect(t.metric).toBe('−15 %');
  });

  it('Bewertung: Differenz passt zu den gerundeten Werten (0,9 statt 1,4 → −0,5)', () => {
    const tr: Tracker = { id: 't', name: 'T', icon: '', color: '', category: '', description: '', fields: [{ ...symptomField('Kopfschmerz'), id: 'k' }], schedule: {} as Tracker['schedule'], views: [], createdAt: '' };
    const entries: Entry[] = [];
    for (let o = 0; o < 28; o++) {
      const d = addDays(new Date(2026, 11, 2), -o);
      d.setHours(12);
      // letzte 14 Tage Schnitt 0,93, davor 1,36 (Differenz genau −0,43)
      const v = o < 14 ? (o < 13 ? 1 : 0) : o < 19 ? 2 : 1;
      entries.push({ id: `e${o}`, trackerId: 't', timestamp: d.toISOString(), values: { k: v } });
    }
    const t = trendInsights(tr, entries, now)[0];
    expect(t.direction).toBe('down');
    expect(t.detail).toContain('im Schnitt 0,9 statt 1,4');
    expect(t.metric).toBe('−0,5');
  });
});
