import { describe, expect, it } from 'vitest';
import { defaultSchedule } from '../diary/schedule';
import { emptyData } from '../model/storage';
import type { AppData } from '../model/types';
import { createLocalAdapter, DATA_KEY } from '../../platform/localStore';

/** Synthetische Testdaten – keine echten Gesundheitsdaten. */
function memoryStore(init: Record<string, string> = {}, opts: { quotaAfter?: number } = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts.quotaAfter !== undefined && m.size >= opts.quotaAfter) throw new DOMException('voll', 'QuotaExceededError');
      m.set(k, v);
    },
    removeItem: (k: string) => void m.delete(k),
  };
}

const sample = (): AppData => ({
  ...emptyData(),
  trackers: [{ id: 't1', name: 'Test', description: '', icon: '📈', color: '#000', category: '', fields: [], schedule: defaultSchedule(), views: [], createdAt: '2026-11-01T00:00:00.000Z' }],
  entries: [{ id: 'e1', trackerId: 't1', timestamp: '2026-11-23T10:00:00.000Z', values: {} }],
});

describe('Lokaler Speicher: unlesbarer Stand (V-01)', () => {
  it('lesbarer Stand wird geladen, nichts wird beiseitegelegt', () => {
    const s = memoryStore({ [DATA_KEY]: JSON.stringify(sample()), 'byot:dirty': '1', 'byot:sync-base': '{}' });
    const a = createLocalAdapter(() => s, () => '2026-12-02');
    expect(a.load()?.entries.map((e) => e.id)).toEqual(['e1']);
    expect(a.loadProblem?.()).toBeNull();
    expect(s.m.get('byot:dirty')).toBe('1');
    expect(s.m.get('byot:sync-base')).toBe('{}');
  });

  it('unlesbarer Stand: Rohwert unverändert kopiert, Abgleich-Merker entfernt, Original wird erst danach überschrieben', () => {
    const raw = '{"trackers": [kaputt';
    const s = memoryStore({ [DATA_KEY]: raw, 'byot:dirty': '1', 'byot:sync-base': '{"entries":{}}' });
    const a = createLocalAdapter(() => s, () => '2026-12-02');
    expect(a.load()).toBeNull();
    expect(a.loadProblem?.()).toEqual({ kind: 'unreadable', keptAs: 'byot:data-unreadable-2026-12-02' });
    expect(s.m.get('byot:data-unreadable-2026-12-02')).toBe(raw);
    expect(s.m.has('byot:dirty')).toBe(false);
    expect(s.m.has('byot:sync-base')).toBe(false);
    // jetzt darf der leere Start-Stand gespeichert werden – die Kopie bleibt
    expect(a.save(emptyData())).toBe(true);
    expect(s.m.get('byot:data-unreadable-2026-12-02')).toBe(raw);
  });

  it('Stand mit gültigem JSON, aber ohne Tracker-Daten zählt ebenfalls als unlesbar', () => {
    const s = memoryStore({ [DATA_KEY]: '{"foo":1}' });
    const a = createLocalAdapter(() => s, () => '2026-12-02');
    expect(a.load()).toBeNull();
    expect(a.loadProblem?.()?.keptAs).toBe('byot:data-unreadable-2026-12-02');
  });

  it('zweiter unlesbarer Stand am selben Tag überschreibt die erste Kopie nicht; gleicher Rohwert wird nicht doppelt abgelegt', () => {
    const s = memoryStore({ [DATA_KEY]: 'A', 'byot:data-unreadable-2026-12-02': 'B' });
    const a = createLocalAdapter(() => s, () => '2026-12-02');
    a.load();
    expect(a.loadProblem?.()?.keptAs).toBe('byot:data-unreadable-2026-12-02-2');
    expect(s.m.get('byot:data-unreadable-2026-12-02')).toBe('B');
    a.load();
    expect(a.loadProblem?.()?.keptAs).toBe('byot:data-unreadable-2026-12-02-2');
    expect([...s.m.keys()].filter((k) => k.startsWith('byot:data-unreadable-'))).toHaveLength(2);
  });

  it('Kopie scheitert (Speicher voll): Original wird nicht überschrieben, Speichern meldet false', () => {
    const raw = 'nicht lesbar';
    const s = memoryStore({ [DATA_KEY]: raw, 'byot:dirty': '1', 'byot:sync-base': '{}' }, { quotaAfter: 0 });
    const a = createLocalAdapter(() => s, () => '2026-12-02');
    expect(a.load()).toBeNull();
    expect(a.loadProblem?.()).toEqual({ kind: 'unreadable', keptAs: null });
    expect(s.m.has('byot:dirty')).toBe(false);
    expect(s.m.has('byot:sync-base')).toBe(false);
    expect(a.save(emptyData())).toBe(false);
    expect(s.m.get(DATA_KEY)).toBe(raw);
  });

  it('kein lokaler Stand, aber noch ein gemeinsamer Stand: Merker werden vergessen (sonst gälte alles als gelöscht)', () => {
    const s = memoryStore({ 'byot:dirty': '1', 'byot:sync-base': '{}' });
    const a = createLocalAdapter(() => s);
    expect(a.load()).toBeNull();
    expect(a.loadProblem?.()).toBeNull();
    expect(s.m.size).toBe(0);
  });

  it('Speichern bei vollem Speicher meldet false statt nur zu loggen', () => {
    const s = memoryStore({}, { quotaAfter: 0 });
    expect(createLocalAdapter(() => s).save(emptyData())).toBe(false);
  });

  it('Browser-Speicher gesperrt: Laden liefert null, Speichern false – ohne Ausnahme', () => {
    const a = createLocalAdapter(() => {
      throw new DOMException('gesperrt', 'SecurityError');
    });
    expect(a.load()).toBeNull();
    expect(a.save(emptyData())).toBe(false);
  });
});
