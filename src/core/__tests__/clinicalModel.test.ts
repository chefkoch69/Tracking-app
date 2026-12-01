import { describe, expect, it } from 'vitest';
import { cleanHistory, endBeforeStart, fuzzyKey, fuzzyText, historyTimeline, isFuzzy } from '../body/history';
import { cleanClinical } from '../clinical/clean';
import { fromCloud, toCloud } from '../model/cloudModel';
import { baseOf, mergeData } from '../model/syncMerge';
import { normalize } from '../model/storage';
import type { AppData, ClinicalProfile, HistoryEvent } from '../model/types';

/** Arztansicht – Kerntypen: Dreizustand, Herkunft, ungenaue Daten. Migration alter Daten (D-007). */

const empty = (): AppData => ({ version: 1, trackers: [], entries: [], reminders: {} });
const patient = { source: 'patient' as const, recordedAt: '2026-11-20' };

const clinical: ClinicalProfile = {
  allergies: [{ id: 'a1', substance: 'Penicillin', reaction: 'Hautausschlag', since: { date: '', precision: 'phase', phase: 'childhood' }, origin: patient }],
  implantsNone: { at: '2026-11-20', origin: patient },
  medications: [{ id: 'm1', name: 'Ibuprofen 400', dose: '400 mg', use: 'as-needed', origin: patient }],
};

describe('Datenmodell Arztansicht: Migration', () => {
  it('alte Daten ohne clinical bleiben unverändert lesbar – nichts wird zu „keine“', () => {
    const old = normalize({ version: 1, trackers: [], entries: [], reminders: {} });
    expect(old.clinical).toBeUndefined();
    const cloud = fromCloud(toCloud(old).meta, []);
    expect(cloud.clinical).toBeUndefined();
    // altes Meta-Dokument ohne neues Feld: Fingerabdruck unverändert (kein unnötiges Schreiben)
    expect('clinical' in toCloud(old).meta).toBe(false);
  });

  it('erfasste und verneinte Angaben überstehen Speichern, Cloud und Einlesen', () => {
    const data = { ...empty(), clinical };
    expect(normalize(JSON.parse(JSON.stringify(data))).clinical).toEqual(clinical);
    expect(fromCloud(toCloud(data).meta, []).clinical).toEqual(clinical);
  });

  it('ungültige Einträge werden verworfen, nichts erfunden', () => {
    const out = cleanClinical({
      allergies: [{ id: 'x', substance: '', origin: patient }, { id: 'y', substance: 'Nuss' }, clinical.allergies![0]],
      allergiesNone: { at: 'gestern', origin: patient },
      medications: [{ id: 'm', name: 'A', use: 'immer', origin: patient }],
      vitals: [{ id: 'v', date: '2026-11-01', kind: 'bp', value: Number.NaN, unit: 'mmHg', origin: patient }],
    });
    expect(out?.allergies).toEqual([clinical.allergies![0]]);
    expect(out?.allergiesNone).toBeUndefined();
    expect(out?.medications).toEqual([]);
    expect(out?.vitals).toEqual([]);
    expect(cleanClinical('kaputt')).toBeUndefined();
  });

  it('Sync zweier Geräte: clinical ist eine Einheit, die andere Fassung bleibt als Konflikt erhalten', () => {
    const base = { ...empty(), clinical };
    const local = { ...base, clinical: { ...clinical, allergiesNone: undefined, allergies: [...clinical.allergies!, { id: 'a2', substance: 'Latex', origin: patient }] } };
    const remote = { ...base, clinical: { ...clinical, medicationsNone: undefined, medications: [] } };
    const { merged, conflicts } = mergeData(local, remote, baseOf(base));
    expect(merged.clinical?.allergies?.map((a) => a.substance)).toEqual(['Penicillin', 'Latex']);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].key).toBe('clinical');
    // nur eine Seite ändert → Änderung gilt
    const one = mergeData(local, base, baseOf(base));
    expect(one.conflicts).toHaveLength(0);
    expect(one.merged.clinical?.allergies).toHaveLength(2);
  });
});

describe('Ungenaue Daten bleiben ungenau', () => {
  it('„Kindheit“ und „unbekannt“ werden nie zu einem Datum', () => {
    expect(fuzzyText({ date: '', precision: 'phase', phase: 'childhood' })).toBe('Kindheit');
    expect(fuzzyText({ date: '', precision: 'phase', phase: 'youth', approx: true })).toBe('ca. Jugend');
    expect(fuzzyText({ date: '', precision: 'unknown' })).toBe('Datum unbekannt');
    expect(fuzzyText({ date: '2006', precision: 'year', approx: true })).toBe('ca. 2006');
    expect(isFuzzy({ date: '', precision: 'phase' })).toBe(false);
    expect(isFuzzy({ date: '', precision: 'unknown' })).toBe(true);
  });

  it('ohne Jahr: eigene Gruppe am Ende der Zeitachse, kein „Ende vor Beginn“', () => {
    const ev = (id: string, start: HistoryEvent['start']): HistoryEvent => ({ id, type: 'surgery', status: 'healed', source: 'patient', verified: false, title: id, start, createdAt: '', updatedAt: '' });
    const events = cleanHistory([ev('alt', { date: '2006', precision: 'year', approx: true }), ev('kind', { date: '', precision: 'phase', phase: 'childhood' }), ev('weg', { date: '', precision: 'unknown' })]);
    expect(events).toHaveLength(3);
    const t = historyTimeline(events);
    expect(t.map((g) => g.year)).toEqual([2006, null]);
    expect(t[1].events.map((e) => e.id)).toEqual(['kind', 'weg']);
    expect(endBeforeStart({ date: '2010', precision: 'year' }, { date: '', precision: 'unknown' })).toBe(false);
    expect(fuzzyKey({ date: '', precision: 'unknown' }) < fuzzyKey({ date: '1950', precision: 'year' })).toBe(true);
  });
});
