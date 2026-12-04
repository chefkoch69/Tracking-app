import { describe, expect, it } from 'vitest';
import { onePageText } from '../analysis/onePage';
import { fromCloud, toCloud } from '../model/cloudModel';
import { baseOf, mergeData } from '../model/syncMerge';
import { exportJson, normalize } from '../model/storage';
import type { AppData, DocFile, HistoryEvent } from '../model/types';

/**
 * D-028 Schritt 1: Die Vorgeschichte ist in der App ausgeblendet (Mehr, Körper, Arztbericht).
 * Die Daten – Ereignisse und Dokument-Angaben – bleiben gespeichert, im Abgleich und in jeder Sicherung.
 * Nur synthetische Daten.
 */
const event: HistoryEvent = {
  id: 'h-syn-1',
  type: 'surgery',
  regions: ['knie-l'],
  start: { date: '2015-06', precision: 'month' },
  status: 'healed',
  source: 'doctor',
  verified: true,
  title: 'Testereignis Knie',
  note: 'synthetisch',
  docIds: ['0123456789abcdef0123456789abcdef'],
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};
const doc: DocFile = { id: '0123456789abcdef0123456789abcdef', name: 'Testbrief.pdf', type: 'application/pdf', size: 1200, kind: 'letter', date: '2015-06-20', addedAt: '2026-11-01T10:00:00.000Z' };
const stand = (): AppData => ({ version: 1, trackers: [], entries: [], reminders: {}, history: [event], docs: [doc] });

describe('D-028: Vorgeschichte ausgeblendet, Daten bleiben', () => {
  it('Einlesen (normalize) behält Ereignisse und Dokumente unverändert', () => {
    const d = normalize(JSON.parse(JSON.stringify(stand())));
    expect(d.history).toEqual([event]);
    expect(d.docs).toEqual([doc]);
  });

  it('„Als Datei sichern“ enthält sie, und die Sicherung lässt sich vollständig wieder einlesen', () => {
    const file = JSON.parse(exportJson(normalize(stand())));
    expect(file.history).toEqual([event]);
    expect(file.docs).toEqual([doc]);
    const back = normalize(file);
    expect(back.history).toEqual([event]);
    expect(back.docs).toEqual([doc]);
  });

  it('bleibt im Online-Speicher und im Abgleich zweier Geräte erhalten', () => {
    const cloud = fromCloud(toCloud(stand()).meta, []);
    expect(cloud.history).toEqual([event]);
    expect(cloud.docs).toEqual([doc]);
    // ein Gerät ändert etwas anderes (z. B. einen Tageswert) – die Vorgeschichte geht dabei nicht verloren
    const base = stand();
    const local = { ...base, days: { '2026-12-04': { date: '2026-12-04', mood: 4 } } };
    const r = mergeData(local, base, baseOf(base));
    expect(r.merged.history).toEqual([event]);
    expect(r.merged.docs).toEqual([doc]);
    expect(r.conflicts).toEqual([]);
  });

  it('der Arztbericht nimmt sie nur noch auf ausdrücklichen Wunsch mit', () => {
    expect(onePageText(stand(), [], '2026-11-01', '2026-11-30')).not.toContain('VORGESCHICHTE');
    expect(onePageText(stand(), [], '2026-11-01', '2026-11-30', { history: true })).toContain('Testereignis Knie');
  });
});
