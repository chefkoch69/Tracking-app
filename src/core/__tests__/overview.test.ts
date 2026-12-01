import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { dayOverview, streakText } from '../diary/overview';
import { fieldByLabel } from '../diary/moments';
import type { Entry, FieldValue, Tracker } from '../model/types';

// Nur synthetische Testdaten.
const tpl = (): Tracker => trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
let n = 0;
const entry = (t: Tracker, day: string, values: Record<string, FieldValue>): Entry => ({ id: `e${n++}`, trackerId: t.id, timestamp: `${day}T12:00:00`, values });

describe('Tagesübersicht (D-016)', () => {
  it('zeigt Beschwerden mit Stärke und Tagen in Folge, stärkste zuerst', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const bauch = fieldByLabel(t, 'Bauchschmerz')!.id;
    const entries = [
      entry(t, '2026-11-28', { [kopf]: 1 }),
      entry(t, '2026-11-29', { [kopf]: 2 }),
      entry(t, '2026-11-30', { [kopf]: 1, [bauch]: 0 }),
      entry(t, '2026-11-30', { [kopf]: 2 }),
      entry(t, '2026-11-30', { [bauch]: 3 }),
    ];
    const o = dayOverview({ entries }, t, '2026-11-30');
    expect(o.complaints.map((c) => [c.label, c.level, c.streak])).toEqual([
      ['Bauchschmerz', 3, 1],
      ['Kopfschmerz', 2, 3],
    ]);
    expect(o.worst).toBe(3);
    expect(o.worstDelta).toBe(1);
    expect(streakText(1)).toBe('heute');
    expect(streakText(3)).toBe('seit 3 Tagen');
  });

  it('ein eingetragener Tag ohne Beschwerde zählt als 0, ein leerer Tag als unbekannt', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const entries = [entry(t, '2026-11-29', { [kopf]: 2 }), entry(t, '2026-11-30', {})];
    expect(dayOverview({ entries }, t, '2026-11-30').worst).toBe(0);
    expect(dayOverview({ entries }, t, '2026-11-30').worstDelta).toBe(-2);
    expect(dayOverview({ entries }, t, '2026-12-01').worst).toBeUndefined();
  });

  it('Schlaf, Energie und Stimmung mit Vergleich zum Vortag', () => {
    const o = dayOverview(
      {
        entries: [],
        health: { '2026-11-30': { date: '2026-11-30', sleepHours: 6.5, source: 'manual' } },
        days: { '2026-11-29': { sleepHours: 7, energy: 2 }, '2026-11-30': { energy: 4, moodScore: 7 } },
      },
      undefined,
      '2026-11-30',
    );
    expect(o.sleepHours).toBe(6.5);
    expect(o.sleepDelta).toBe(-0.5);
    expect(o.energy).toBe(4);
    expect(o.energyDelta).toBe(2);
    expect(o.moodScore).toBe(7);
    expect(o.week).toHaveLength(7);
    expect(o.week[6]).toBe(7);
  });
});
