import { describe, expect, it } from 'vitest';
import { mainTracker } from '../diary/mainTracker';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { Tracker } from '../model/types';

const make = (id: string, extra: Partial<Tracker> = {}): Tracker => ({ ...trackerFromTemplate(TEMPLATES.find((t) => t.key === 'now')!), id, ...extra });

describe('Haupt-Tagebuch (eine Regel für alle Seiten)', () => {
  it('nimmt den eigenen Schnell-Check-in vor dem Beispiel', () => {
    const demo = make('demo', { quick: true, demo: true });
    const own = make('own', { quick: true });
    expect(mainTracker([demo, own])?.id).toBe('own');
  });
  it('archivierte zählen nie – auch nicht als Rückfall', () => {
    const old = make('old', { quick: true, archived: true });
    expect(mainTracker([old])).toBeUndefined();
    const demo = make('demo', { quick: true, demo: true });
    expect(mainTracker([old, demo])?.id).toBe('demo');
  });
  it('ohne Schnell-Check-in gibt es kein Haupt-Tagebuch (kein Rückfall auf irgendeinen Tracker)', () => {
    expect(mainTracker([make('habit', { quick: false })])).toBeUndefined();
  });
});
