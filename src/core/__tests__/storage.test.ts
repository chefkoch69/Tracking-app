import { describe, expect, it } from 'vitest';
import { defaultSchedule } from '../diary/schedule';
import { emptyData, normalize } from '../model/storage';
import type { AppData } from '../model/types';
import { createLocalAdapter, DATA_KEY, loadRestorePoint, RESTORE_KEY, saveRestorePoint } from '../../platform/localStore';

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

describe('normalize: kaputte Teile verwerfen (V-02)', () => {
  const tracker = { id: 't1', name: 'Test', fields: [{ id: 'f1', label: 'Wert', type: 'number' }] };
  const ok = { id: 'e1', trackerId: 't1', timestamp: '2026-11-23T10:00:00.000Z', values: { f1: 3 } };

  it('Tracker ohne ID und Felder ohne ID fallen weg, der Rest bleibt', () => {
    const d = normalize({ trackers: [tracker, { name: 'ohne ID' }, null, 'x', { id: 't2', name: 'B', fields: [{ label: 'ohne ID' }, { id: 'f2', label: 'ok', type: 'text', config: 'kaputt' }] }], entries: [] });
    expect(d.trackers.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(d.trackers[1].fields.map((f) => f.id)).toEqual(['f2']);
    expect(d.trackers[1].fields[0].config).toEqual({});
  });

  it('Tracker mit kaputten Feldern (kein Array) oder Plan: leere Felder, Standard-Plan', () => {
    const d = normalize({ trackers: [{ id: 't1', name: 'A', fields: { a: 1 }, schedule: 'täglich' }], entries: [] });
    expect(d.trackers[0].fields).toEqual([]);
    expect(d.trackers[0].schedule.mode).toBe('manual');
  });

  it('Einträge ohne ID, ohne lesbare Zeit oder zu unbekanntem Tracker fallen weg; values ohne Objekt wird {}', () => {
    const d = normalize({
      trackers: [tracker],
      entries: [
        ok,
        { trackerId: 't1', timestamp: ok.timestamp, values: {} },
        { id: 'e2', trackerId: 't1', timestamp: 'gestern', values: {} },
        { id: 'e3', trackerId: 't1', timestamp: 42, values: {} },
        { id: 'e4', trackerId: 'fehlt', timestamp: ok.timestamp, values: {} },
        { id: 'e5', trackerId: 't1', timestamp: ok.timestamp },
        { id: 'e6', trackerId: 't1', timestamp: ok.timestamp, values: [1, 2] },
        null,
      ],
    });
    expect(d.entries.map((e) => e.id)).toEqual(['e1', 'e5', 'e6']);
    expect(d.entries[1].values).toEqual({});
    expect(d.entries[2].values).toEqual({});
    expect(d.entries[0]).toEqual(ok);
  });

  it('Befunde, Körper-Merkmale und Favoriten nur in Mindestform', () => {
    const d = normalize({
      trackers: [],
      entries: [],
      labs: [{ id: 'l1', date: '2026-11-20', name: 'Testwert', value: 1 }, { id: 'l2', date: '2026-11-20' }, { name: 'ohne ID', date: '2026-11-20' }, 7],
      bodyFeatures: [{ id: 'x1', label: 'Testmerkmal' }, { id: 'x2' }, null],
      bodyFavorites: [{ region: 'knee-l', feature: 'pain' }, { region: 'knee-l' }, 'x'],
    });
    expect(d.labs?.map((l) => l.id)).toEqual(['l1']);
    expect(d.bodyFeatures).toEqual([{ id: 'x1', label: 'Testmerkmal' }]);
    expect(d.bodyFavorites).toEqual([{ region: 'knee-l', feature: 'pain' }]);
  });

  it('Listen und Objekte falscher Art werden leer statt die App zu stören', () => {
    const d = normalize({ trackers: [], entries: [], labs: 'x', bodyFeatures: {}, reminders: [], days: [], health: 'x', weather: null });
    expect(d).toMatchObject({ labs: [], bodyFeatures: [], bodyFavorites: [], reminders: {}, days: {}, health: {}, weather: {} });
  });

  it('unbekannte Zusatzfelder an Trackern und Einträgen bleiben erhalten', () => {
    const d = normalize({ trackers: [{ ...tracker, zukunft: 1 }], entries: [{ ...ok, zukunft: 'ja' }] });
    expect((d.trackers[0] as unknown as Record<string, unknown>).zukunft).toBe(1);
    expect((d.entries[0] as unknown as Record<string, unknown>).zukunft).toBe('ja');
  });
});

describe('Wiederherstellungspunkt vor dem Einlesen (V-46)', () => {
  const now = new Date('2026-12-02T10:00:00.000Z');

  it('wird geschrieben, gelesen und durch den nächsten ersetzt', () => {
    const s = memoryStore();
    expect(saveRestorePoint('import', sample(), () => s, now)).toBe(true);
    const p = loadRestorePoint(() => s);
    expect(p).toMatchObject({ savedAt: now.toISOString(), reason: 'import' });
    expect(p?.data.entries.map((e) => e.id)).toEqual(['e1']);
    expect(saveRestorePoint('import', emptyData(), () => s, now)).toBe(true);
    expect(loadRestorePoint(() => s)?.data.entries).toEqual([]);
    expect([...s.m.keys()]).toEqual([RESTORE_KEY]);
  });

  it('Speicher voll: false, damit die App ausdrücklich nachfragt; ein älterer Punkt bleibt', () => {
    const s = memoryStore({}, { quotaAfter: 1 });
    expect(saveRestorePoint('import', sample(), () => s, now)).toBe(true);
    s.m.set('anderes', 'x');
    expect(saveRestorePoint('import', emptyData(), () => s, now)).toBe(false);
    expect(loadRestorePoint(() => s)?.data.entries.map((e) => e.id)).toEqual(['e1']);
  });

  it('kein oder kaputter Punkt → null', () => {
    expect(loadRestorePoint(() => memoryStore())).toBeNull();
    expect(loadRestorePoint(() => memoryStore({ [RESTORE_KEY]: '{kaputt' }))).toBeNull();
    expect(loadRestorePoint(() => memoryStore({ [RESTORE_KEY]: JSON.stringify({ savedAt: 'x', reason: 'import', data: { foo: 1 } }) }))).toBeNull();
  });
});
