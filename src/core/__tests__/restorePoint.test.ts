import { beforeEach, describe, expect, it } from 'vitest';
import { loadRestorePoint, saveRestorePoint } from '../../platform/cloudSync';
import type { AppData } from '../model/types';

/** V-07: Wiederherstellungspunkt vor dem Zusammenführen – lesbar, nur der letzte, Speicher voll wird gemeldet. Synthetische Daten. */

const KEY = 'byot:backup-before-merge';
const data = (id: string): AppData => ({ version: 1, trackers: [], reminders: {}, entries: [{ id, trackerId: 't1', timestamp: '2026-11-20T08:00:00.000Z', values: {} }] });

let store: Map<string, string>;
let full = false;
const events: string[] = [];
beforeEach(() => {
  store = new Map();
  full = false;
  events.length = 0;
  const g = globalThis as unknown as Record<string, unknown>;
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new DOMException('voll', 'QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => store.delete(k),
  };
  g.window = { dispatchEvent: (e: Event) => events.push(e.type) };
});

describe('Wiederherstellungspunkt (V-07)', () => {
  it('speichert nur den letzten Punkt mit Zeit und Anlass und meldet die Änderung', () => {
    expect(saveRestorePoint('merge', data('a'))).toBe(true);
    expect(saveRestorePoint('import', data('b'))).toBe(true);
    const p = loadRestorePoint();
    expect(p?.reason).toBe('import');
    expect(p?.data.entries.map((e) => e.id)).toEqual(['b']);
    expect(Number.isNaN(Date.parse(p!.savedAt))).toBe(false);
    expect([...store.keys()]).toEqual([KEY]);
    expect(events).toEqual(['byot:restore-point', 'byot:restore-point']);
  });

  it('liest auch die bisherige Form ohne Anlass; Unlesbares ergibt null statt eines Fehlers', () => {
    store.set(KEY, JSON.stringify({ savedAt: '2026-11-01T10:00:00.000Z', data: data('alt') }));
    expect(loadRestorePoint()).toMatchObject({ savedAt: '2026-11-01T10:00:00.000Z', reason: 'merge' });
    store.set(KEY, '{kaputt');
    expect(loadRestorePoint()).toBeNull();
    store.set(KEY, JSON.stringify({ savedAt: 5, data: null }));
    expect(loadRestorePoint()).toBeNull();
  });

  it('Speicher voll: false (der Aufrufer meldet es), der vorige Punkt bleibt erhalten', () => {
    saveRestorePoint('merge', data('vorher'));
    full = true;
    expect(saveRestorePoint('merge', data('neu'))).toBe(false);
    expect(loadRestorePoint()?.data.entries[0].id).toBe('vorher');
  });
});
