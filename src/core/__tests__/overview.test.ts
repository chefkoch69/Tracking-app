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

describe('Tagesübersicht: Beschwerden am Körper zählen mit (Durchsicht 02.12.)', () => {
  const body = (t: Tracker, ts: string, obs: Entry['body']): Entry => ({ id: `e${n++}`, trackerId: t.id, timestamp: ts, values: {}, body: obs });

  it('eine Beschwerde nur am Körper erscheint in Kachel und Liste', () => {
    const t = tpl();
    const entries = [body(t, '2026-12-02T11:00:00', [{ region: 'fuss-r', feature: 'schmerz', score: 6, level: 2 }])];
    const o = dayOverview({ entries, trackers: [t] }, t, '2026-12-02');
    expect(o.complaints.map((c) => [c.label, c.level, c.streak])).toEqual([['Fuß rechts · Schmerz', 2, 1]]);
    expect(o.worst).toBe(2);
  });

  it('gleiche Stelle mehrmals → eine Zeile mit der stärksten Angabe, Tage in Folge, Beginn', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const entries = [
      body(t, '2026-12-01T10:00:00', [{ region: 'knie-r', feature: 'schmerz', score: 3, level: 1 }]),
      body(t, '2026-12-02T09:15:00', [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2, onset: { date: '2026-11-30' } }]),
      body(t, '2026-12-02T18:00:00', [{ region: 'knie-r', feature: 'schmerz', score: 2, level: 0.5 }]),
      entry(t, '2026-12-02', { [kopf]: 1 }),
    ];
    const o = dayOverview({ entries, trackers: [t] }, t, '2026-12-02');
    expect(o.complaints.map((c) => [c.label, c.level, c.streak])).toEqual([
      ['Knie rechts · Schmerz', 2, 2],
      ['Kopfschmerz', 1, 1],
    ]);
    expect(o.complaints[0].since).toBe('seit 30.11. (2 Tage)');
    expect(o.worst).toBe(2);
    expect(o.worstDelta).toBe(1);
  });

  it('Stärke 0 ist keine Beschwerde, der Tag zählt aber als eingetragen (0)', () => {
    const t = tpl();
    const entries = [body(t, '2026-12-02T09:00:00', [{ region: 'wade-l', feature: 'schmerz', score: 0 }])];
    const o = dayOverview({ entries, trackers: [t] }, t, '2026-12-02');
    expect(o.complaints).toEqual([]);
    expect(o.worst).toBe(0);
  });

  it('Eintrag nach Mitternacht (vor 4 Uhr) gehört zum Vortag; ohne Stärke als „ohne Stärke“', () => {
    const t = tpl();
    const entries = [body(t, new Date(2026, 11, 3, 2, 30).toISOString(), [{ region: 'knie-l', feature: 'verletzung' }])];
    const o = dayOverview({ entries, trackers: [t] }, t, '2026-12-02');
    expect(o.complaints.map((c) => [c.label, c.level, c.noLevel])).toEqual([['Knie links · Verletzung', 1, true]]);
    expect(dayOverview({ entries, trackers: [t] }, t, '2026-12-03').complaints).toEqual([]);
  });

  it('Körperstellen aus Tagebuch-Feldern zählen nicht doppelt, Beispiel-Tracker nicht neben eigenen', () => {
    const t = tpl();
    const demo: Tracker = { ...tpl(), id: 'demo', demo: true };
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const entries = [entry(t, '2026-12-02', { [kopf]: 2 }), body(demo, '2026-12-02T10:00:00', [{ region: 'fuss-r', feature: 'kaelte', level: 3 }])];
    const o = dayOverview({ entries, trackers: [t, demo] }, t, '2026-12-02');
    expect(o.complaints.map((c) => c.label)).toEqual(['Kopfschmerz']);
    expect(o.worst).toBe(2);
  });
});
