import { describe, expect, it } from 'vitest';
import { compare, dayRange, metricsOf } from '../analysis/trends';
import type { AppData } from '../model/types';

describe('Trends', () => {
  const data: AppData = {
    version: 1, trackers: [], entries: [], reminders: {},
    days: { '2026-11-29': { mood: 4, energy: 2 }, '2026-11-30': { mood: 2 }, '2026-11-20': { mood: 5 } },
    health: { '2026-11-30': { date: '2026-11-30', sleepHours: 6.5, source: 'health' } },
  };
  it('sammelt nur Messgrößen mit Werten', () => {
    expect(metricsOf(data).map((m) => m.id)).toEqual(['mood', 'energy', 'h:sleepHours']);
  });
  it('Zeitraum und Vergleich mit dem Zeitraum davor', () => {
    const r = dayRange('2026-11-30', 7);
    expect(r[0]).toBe('2026-11-24');
    expect(r).toHaveLength(7);
    const mood = metricsOf(data).find((m) => m.id === 'mood')!;
    expect(compare(mood, r)).toEqual({ avg: 3, prev: 5, n: 2 });
  });
});
