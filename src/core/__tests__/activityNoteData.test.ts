import { describe, expect, it } from 'vitest';
import { exportJson, normalize } from '../model/storage';
import { fromCloud, toCloud } from '../model/cloudModel';
import { baseOf, mergeData } from '../model/syncMerge';
import { reducer } from '../../state/store';
import { cleanDetail } from '../body/anamnesis';
import { endActivity } from '../diary/activities';
import { withComplaintNote } from '../diary/complaintNotes';
import type { AppData, Entry, Tracker } from '../model/types';

/**
 * D-030 / D-031: neue optionale Angaben (Entry.activity, symptomDetails[f].note, body[i].note)
 * überstehen jeden Weg – Speicher, Sicherung, Online-Abgleich, Zusammenführen, Bearbeiten.
 * Alte Daten bleiben unverändert. Nur synthetische Daten.
 */

const tracker: Tracker = {
  id: 't1', name: 'Mein Befinden (Test)', description: '', icon: '📈', color: '#4c6ef5', category: '', createdAt: '2026-01-01T00:00:00.000Z', quick: true,
  views: ['history'],
  schedule: { mode: 'manual', times: [], intervalMinutes: 60, intervalStart: '08:00', intervalEnd: '20:00', weekdays: [0, 1, 2, 3, 4, 5, 6], repeatMinutes: 0, maxRepeats: 0 },
  fields: [
    { id: 'kopf', label: 'Kopfschmerz', type: 'scale', required: false, config: { min: 0, max: 3, step: 0.5, polarity: 'higher-worse' } },
    { id: 'ev', label: 'Was ist passiert?', type: 'multiselect', required: false, config: { options: ['Bewegung', 'Stress'] } },
  ],
};

const oldEntries: Entry[] = [
  { id: 'o1', trackerId: 't1', timestamp: '2026-11-20T08:00:00.000Z', values: { kopf: 1 }, symptomDetails: { kopf: { worse: ['Bücken'] } } },
  { id: 'o2', trackerId: 't1', timestamp: '2026-11-21T08:00:00.000Z', values: {}, body: [{ region: 'knie-l', feature: 'schmerz', level: 2 }] },
];
const newEntries: Entry[] = [
  { id: 'n1', trackerId: 't1', timestamp: '2026-12-02T09:00:00.000Z', values: { ev: ['Bewegung'] }, activity: { name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor', note: 'Neuschnee' } },
  { id: 'n2', trackerId: 't1', timestamp: '2026-12-03T09:00:00.000Z', values: { ev: ['Bewegung'] }, activity: { name: 'Spazieren', ongoing: true } },
  { id: 'n3', trackerId: 't1', timestamp: '2026-12-03T13:00:00.000Z', values: { kopf: 0.5 }, symptomDetails: { kopf: { note: 'beim Bücken schlimmer' } } },
  { id: 'n4', trackerId: 't1', timestamp: '2026-12-03T15:00:00.000Z', values: {}, body: [{ region: 'knie-l', feature: 'schmerz', level: 2, score: 5, note: 'beim Treppensteigen' }] },
];
const appData = (entries: Entry[]): AppData => ({ version: 1, trackers: [tracker], reminders: {}, entries });
const roundtrip = (d: AppData) => {
  const { meta, weeks } = toCloud(d);
  return fromCloud(JSON.parse(JSON.stringify(meta)), JSON.parse(JSON.stringify([...weeks.values()])));
};

describe('1. Alte Daten bleiben, wie sie sind', () => {
  it('normalize → Sicherung → normalize: nichts kommt dazu', () => {
    const a = normalize(appData(oldEntries));
    const b = normalize(JSON.parse(exportJson(a)));
    expect(b.entries).toEqual(oldEntries);
    for (const e of b.entries) {
      expect('activity' in e).toBe(false);
      expect(e.symptomDetails?.kopf && 'note' in e.symptomDetails.kopf).toBeFalsy();
    }
  });
});

describe('2. Neue Angaben überstehen Speicher, Sicherung und Abgleich', () => {
  it('normalize behält Aktivität, Notizen und die halbe Stufe', () => {
    const d = normalize(JSON.parse(JSON.stringify(appData([...oldEntries, ...newEntries]))));
    expect(d.entries.slice(2)).toEqual(newEntries);
    expect(d.entries.find((e) => e.id === 'n3')!.values.kopf).toBe(0.5);
  });
  it('Sicherung (exportJson) und Wiederherstellen (normalize)', () => {
    const restored = normalize(JSON.parse(exportJson(appData(newEntries))));
    expect(restored.entries).toEqual(newEntries);
  });
  it('toCloud/fromCloud ist verlustfrei', () => {
    const d = appData([...oldEntries, ...newEntries]);
    expect(roundtrip(d).entries).toEqual(d.entries);
  });
  it('Fingerabdruck ändert sich, wenn nur die Notiz oder die Aktivität sich ändert', () => {
    const d = appData(newEntries);
    const h = baseOf(d).entries;
    const noteChanged = appData(newEntries.map((e) => (e.id === 'n3' ? withComplaintNote(e, { entryId: 'n3', kind: 'field', fieldId: 'kopf' }, 'anders') : e)));
    expect(baseOf(noteChanged).entries.n3).not.toBe(h.n3);
    expect(baseOf(noteChanged).entries.n1).toBe(h.n1);
    const bodyChanged = appData(newEntries.map((e) => (e.id === 'n4' ? withComplaintNote(e, { entryId: 'n4', kind: 'body', index: 0 }, 'anders') : e)));
    expect(baseOf(bodyChanged).entries.n4).not.toBe(h.n4);
    const ended = appData(newEntries.map((e) => (e.id === 'n2' ? endActivity(e, new Date('2026-12-03T10:00:00.000Z')) : e)));
    expect(baseOf(ended).entries.n2).not.toBe(h.n2);
  });
  it('Beenden entfernt „läuft noch“ – nach dem Abgleich gleicher Fingerabdruck (keine endlosen Änderungen)', () => {
    const ended = appData(newEntries.map((e) => (e.id === 'n2' ? endActivity(e, new Date('2026-12-03T10:00:00.000Z')) : e)));
    expect(ended.entries[1].activity).toEqual({ name: 'Spazieren', minutes: 60 });
    expect(baseOf(roundtrip(ended)).entries).toEqual(baseOf(ended).entries);
  });
});

describe('3. Zusammenführen (mergeData)', () => {
  const base = appData(newEntries);
  const withNote = (d: AppData, text: string, updatedAt: string) =>
    appData(d.entries.map((e) => (e.id === 'n3' ? { ...withComplaintNote(e, { entryId: 'n3', kind: 'field', fieldId: 'kopf' }, text), updatedAt } : e)));
  it('nur hier eine Notiz ergänzt: die lokale Fassung gilt', () => {
    const local = withNote(base, 'neu hier', '2026-12-04T10:00:00.000Z');
    const r = mergeData(local, base, baseOf(base));
    expect(r.conflicts).toEqual([]);
    expect(r.merged.entries.find((e) => e.id === 'n3')!.symptomDetails!.kopf.note).toBe('neu hier');
  });
  it('anderswo die Aktivität beendet: die entfernte Fassung gilt', () => {
    const remote = appData(base.entries.map((e) => (e.id === 'n2' ? { ...endActivity(e, new Date('2026-12-03T11:00:00.000Z')), updatedAt: '2026-12-04T10:00:00.000Z' } : e)));
    const r = mergeData(base, remote, baseOf(base));
    expect(r.conflicts).toEqual([]);
    expect(r.merged.entries.find((e) => e.id === 'n2')!.activity).toEqual({ name: 'Spazieren', minutes: 120 });
  });
  it('beide geändert: die neuere gilt, die andere bleibt als Konflikt', () => {
    const local = withNote(base, 'hier', '2026-12-04T10:00:00.000Z');
    const remote = withNote(base, 'dort', '2026-12-04T11:00:00.000Z');
    const r = mergeData(local, remote, baseOf(base));
    expect(r.merged.entries.find((e) => e.id === 'n3')!.symptomDetails!.kopf.note).toBe('dort');
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatchObject({ kind: 'entry', key: 'n3', reason: 'both-changed', kept: 'remote' });
    expect((r.conflicts[0].other as Entry).symptomDetails!.kopf.note).toBe('hier');
  });
  it('ohne gemeinsamen Stand: online gilt, die lokale Notiz bleibt als Konflikt', () => {
    const local = withNote(base, 'offline geschrieben', '2026-12-04T10:00:00.000Z');
    const r = mergeData(local, base, null);
    expect(r.merged.entries.find((e) => e.id === 'n3')!.symptomDetails!.kopf.note).toBe('beim Bücken schlimmer');
    expect(r.conflicts[0]).toMatchObject({ key: 'n3', reason: 'no-base', kept: 'remote' });
    expect((r.conflicts[0].other as Entry).symptomDetails!.kopf.note).toBe('offline geschrieben');
  });
});

describe('4. Bearbeiten mit älteren Formularen behält die neuen Angaben', () => {
  it('EntryForm-Weg ({ ...entry, values }) und Speichern über den Store', () => {
    let state = appData(newEntries);
    const ski = newEntries[0];
    // wie EntryForm: Eintrag ausbreiten, nur Werte neu
    state = reducer(state, { type: 'entry/save', entry: { ...ski, values: { ...ski.values, ev: ['Bewegung', 'Stress'] } } });
    const saved = state.entries.find((e) => e.id === 'n1')!;
    expect(saved.activity).toEqual(ski.activity);
    expect(saved.updatedAt).toBeTruthy();
    const n3 = newEntries[2];
    state = reducer(state, { type: 'entry/save', entry: { ...n3, values: { kopf: 1 } } });
    expect(state.entries.find((e) => e.id === 'n3')!.symptomDetails).toEqual({ kopf: { note: 'beim Bücken schlimmer' } });
  });
});

describe('5. cleanDetail', () => {
  it('Notiz gesäubert, leer = nichts', () => {
    expect(cleanDetail({ note: '  x ' })).toEqual({ note: 'x' });
    expect(cleanDetail({})).toBeUndefined();
  });
});
