import { describe, expect, it } from 'vitest';
import { fromCloud, toCloud } from '../model/cloudModel';
import { emptyData, exportJson, normalize } from '../model/storage';
import { baseOf, mergeData } from '../model/syncMerge';
import type { AppData } from '../model/types';

/**
 * V-26: Rundweg-Wächter. Die AppData-Schlüssel stehen von Hand in storage.ts (normalize), cloudModel.ts
 * (CloudMeta, toCloud, fromCloud) und syncMerge.ts (MAP_KEYS/ID_ARRAYS). Fehlt ein neues Feld an einer
 * Stelle, ginge es still bei Sicherung oder Abgleich verloren.
 *
 * `satisfies Required<AppData>` sorgt dafür, dass dieses Beispiel JEDEN Schlüssel von AppData befüllt:
 * Wer AppData erweitert, muss hier ergänzen – und die Prüfungen unten zeigen, wo das Feld noch fehlt.
 * Nur synthetische Daten.
 */
const FULL = {
  version: 1,
  trackers: [
    {
      id: 't1',
      name: 'Beispiel-Tagebuch',
      description: 'synthetisch',
      icon: '📈',
      color: '#4c6ef5',
      category: 'Test',
      fields: [
        { id: 'f1', label: 'Bauchweh', type: 'scale', required: false, config: { min: 0, max: 3, polarity: 'higher-worse', levels: [{ value: 0, label: 'keine' }, { value: 3, label: 'stark' }] }, group: 'Bauch', showIf: { fieldId: 'f2', equals: 'x' } },
        { id: 'f2', label: 'Notiz', type: 'text', required: false, config: { multiline: true }, hidden: true },
      ],
      schedule: { mode: 'times', times: ['08:00', '20:00'], intervalMinutes: 120, intervalStart: '08:00', intervalEnd: '20:00', weekdays: [1, 2, 3, 4, 5], repeatMinutes: 15, maxRepeats: 2 },
      views: ['history', 'chart'],
      createdAt: '2026-01-01T08:00:00.000Z',
      quick: true,
      templateSkip: ['Alt'],
    },
  ],
  entries: [
    {
      id: 'e1',
      trackerId: 't1',
      timestamp: '2026-03-28T09:00:00.000Z',
      updatedAt: '2026-03-28T09:05:00.000Z',
      values: { f1: 2, f2: 'Testnotiz' },
      body: [{ region: 'knie-l', feature: 'schmerz', level: 1, score: 4, quality: ['dumpf'], context: ['Treppe'], onset: { date: '2026-03-20', approx: true, mode: 'gradual' }, pattern: 'load', radiates: ['wade-l'] }],
      daily: true,
      flare: true,
      symptomDetails: { f1: { pattern: 'episodes', episode: 'hours', daytime: ['abends'] } },
    },
    // eine Woche später, damit mehrere Wochen-Dokumente entstehen
    { id: 'e2', trackerId: 't1', timestamp: '2026-04-04T18:30:00.000Z', values: { f1: 0 } },
  ],
  reminders: { t1: { lastFiredKey: '08:00#0', snooze: { slot: '20:00', until: '2026-03-28T20:15:00.000Z' }, skippedSlot: '08:00' } },
  profile: { name: 'Test Person', birthdate: '1980-01-01', appointment: '2026-04-10', appointmentWith: 'Hausarzt', questions: 'Frage A\nFrage B', questionsDone: ['Frage A'], summary: 'Kurztext', summaryFrom: '2026-03-01', summaryTo: '2026-03-31' },
  health: { '2026-03-28': { date: '2026-03-28', wake: '06:45', sleepStart: '23:10', sleepHours: 7.5, steps: 8000, restingHr: 58, hrv: 42, activeKcal: 400, exerciseMin: 30, weight: 70, bodyFat: 20, source: 'manual' } },
  experiments: [{ id: 'x1', title: 'Weniger Kaffee', category: 'Ernährung', status: 'running', startedAt: '2026-03-01', verdict: 'unclear', note: 'n', createdAt: '2026-02-28T10:00:00.000Z' }],
  days: { '2026-03-28': { mood: 4, moodScore: 7, moodMidday: 3, moodEvening: 4, feelings: ['ruhig'], feelingsMidday: ['müde'], feelingsEvening: ['gereizt'], moodNote: 'm', note: 'Testtag', energy: 3, sleepHours: 7, strength: { stress: 2 }, closed: true } },
  bodyFavorites: [{ region: 'knie-l', feature: 'schmerz' }],
  bodyFeatures: [{ id: 'eigen-1', label: 'Ziehen' }],
  weather: { '2026-03-28': { date: '2026-03-28', tmax: 14, tmin: 4, pressure: 1012, pressureDelta: -6, precip: 1.2, humidity: 70 } },
  weatherLoc: { lat: 50.1, lon: 8.7, name: 'Teststadt' },
  labs: [{ id: 'l1', date: '2026-03-15', lab: 'Testlabor', name: 'Ferritin', code: 'FER', material: 'Serum', value: 40, unit: 'ng/ml', low: 30, high: 400, targets: [{ label: 'Zielwert', low: 50, source: 'Leitlinie' }], note: 'n' }],
  history: [
    {
      id: 'h1',
      type: 'injury',
      regions: ['schulter-r'],
      start: { date: '2018', precision: 'year', approx: true },
      end: { date: '2018-09', precision: 'month' },
      status: 'healed',
      source: 'patient',
      verified: false,
      title: 'Testverletzung',
      note: 'n',
      docIds: ['0123456789abcdef0123456789abcdef'],
      labIds: ['l1'],
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z',
    },
  ],
  docs: [{ id: '0123456789abcdef0123456789abcdef', name: 'brief.pdf', type: 'application/pdf', size: 1234, kind: 'letter', date: '2018-09-01', addedAt: '2026-01-02T10:00:00.000Z' }],
} satisfies Required<AppData>;

const full = (): AppData => structuredClone(FULL) as AppData;

describe('AppData-Rundweg (jeder Schlüssel überlebt)', () => {
  it('das Beispiel füllt jeden Schlüssel, die Cloud-Metadaten führen jeden außer version/entries', () => {
    const appKeys = Object.keys(FULL).filter((k) => k !== 'version' && k !== 'entries');
    expect(Object.keys(toCloud(full()).meta).filter((k) => k !== 'v').sort()).toEqual(appKeys.sort());
  });

  it('Sicherung: exportJson → JSON.parse → normalize', () => {
    expect(normalize(JSON.parse(exportJson(full())))).toEqual(FULL);
  });

  it('Cloud: toCloud → fromCloud (auch über JSON wie beim Speichern)', () => {
    const { meta, weeks } = toCloud(full());
    expect(weeks.size).toBe(2);
    expect(fromCloud(meta, [...weeks.values()])).toEqual(FULL);
    const stored = JSON.parse(JSON.stringify({ meta, weeks: [...weeks.values()] }));
    expect(fromCloud(stored.meta, stored.weeks)).toEqual(FULL);
  });

  it('Zusammenführen mit sich selbst, mit und ohne gemeinsamen Stand: unverändert, ohne Konflikte', () => {
    const withBase = mergeData(full(), full(), baseOf(full()));
    expect(withBase.conflicts).toEqual([]);
    expect(withBase.merged).toEqual(FULL);
    const noBase = mergeData(full(), full(), null);
    expect(noBase.conflicts).toEqual([]);
    expect(noBase.merged).toEqual(FULL);
  });

  it('Zusammenführen: Neues nur auf einer Seite kommt vollständig an (lokal wie online)', () => {
    const base = baseOf(emptyData());
    const localOnly = mergeData(full(), emptyData(), base);
    expect(localOnly.conflicts).toEqual([]);
    expect(localOnly.merged).toEqual(FULL);
    const remoteOnly = mergeData(emptyData(), full(), base);
    expect(remoteOnly.conflicts).toEqual([]);
    expect(remoteOnly.merged).toEqual(FULL);
  });
});
