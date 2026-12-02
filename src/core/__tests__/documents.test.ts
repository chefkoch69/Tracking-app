import { describe, expect, it } from 'vitest';
import { cleanDocs, docKindLabel, docProblem, docsOf, guessKind, sizeText } from '../docs/documents';
import { fromCloud, toCloud } from '../model/cloudModel';
import { baseOf, mergeData } from '../model/syncMerge';
import { normalize } from '../model/storage';
import { reducer } from '../../state/store';
import type { AppData, DocFile } from '../model/types';

const doc = (id: string, p: Partial<DocFile> = {}): DocFile => ({ id: id.repeat(32).slice(0, 32), name: 'Testbrief.pdf', type: 'application/pdf', size: 120000, kind: 'letter', addedAt: '2026-12-01T10:00:00.000Z', ...p });
const empty = (): AppData => ({ version: 1, trackers: [], entries: [], reminders: {} });

describe('K1c: Dokumente', () => {
  it('Regeln: nur Fotos/PDF, höchstens 10 MB', () => {
    expect(docProblem('application/pdf', 1000)).toBeNull();
    expect(docProblem('image/svg+xml', 1000)).toMatch(/Nur Fotos/);
    expect(docProblem('application/pdf', 11 * 1024 * 1024)).toMatch(/10 MB/);
    expect(docProblem('image/jpeg', 0)).toMatch(/leer/);
  });
  it('Art wird vorgeschlagen, Größe lesbar', () => {
    expect(guessKind('application/pdf', 'MRT Schulter 2018.pdf')).toBe('imaging');
    expect(guessKind('application/pdf', 'Entlassbrief.pdf')).toBe('letter');
    expect(guessKind('image/jpeg', 'IMG_1234.jpg')).toBe('photo');
    expect(sizeText(840 * 1024)).toBe('840 KB');
    expect(sizeText(2.4 * 1024 * 1024)).toBe('2,4 MB');
  });
  it('Einlesen verwirft Unvollständiges; Reihenfolge je Ereignis bleibt', () => {
    expect(cleanDocs([doc('a'), { id: 'kurz', name: 'x' }, doc('b', { size: 'groß' as unknown as number }), doc('c', { kind: '' as DocFile['kind'] })]).map((d) => d.id[0])).toEqual(['a']);
    expect(docsOf([doc('a'), doc('b')], [doc('b').id, 'kaputt', doc('a').id]).map((d) => d.id[0])).toEqual(['b', 'a']);
    // Angaben fehlen (älterer App-Stand hat sie beim Abgleich nicht gekannt): Datei bleibt erreichbar
    expect(docsOf([], [doc('c').id])).toEqual([expect.objectContaining({ id: doc('c').id, name: 'Dokument', kind: 'other' })]);
    expect(sizeText(0)).toBe('Größe unbekannt');
  });
  it('alte Daten ohne Dokumente bleiben lesbar; Speichern und Sync je ID', () => {
    expect(fromCloud({ v: 1, trackers: [], reminders: {}, profile: null, health: {} }, []).docs).toEqual([]);
    expect(normalize({ version: 1, trackers: [], entries: [], reminders: {} }).docs).toEqual([]);
    const d = { ...empty(), docs: [doc('a')] };
    expect(fromCloud(toCloud(d).meta, []).docs).toEqual(d.docs);
    const base = { ...empty(), docs: [] };
    const r = mergeData({ ...base, docs: [doc('a')] }, { ...base, docs: [doc('b')] }, baseOf(base));
    expect((r.merged.docs ?? []).map((x) => x.id[0]).sort()).toEqual(['a', 'b']);
  });
  it('Löschen entfernt auch den Verweis am Ereignis', () => {
    const a = doc('a');
    const s = reducer({ ...empty(), docs: [a], history: [{ id: 'h', type: 'injury', title: 'X', start: { date: '2018', precision: 'year' }, status: 'healed', source: 'patient', verified: false, docIds: [a.id], createdAt: '', updatedAt: '' }] }, { type: 'doc/delete', id: a.id });
    expect(s.docs).toEqual([]);
    expect(s.history?.[0].docIds).toEqual([]);
  });
});

describe('Dokumente vorwärtskompatibel (V-32)', () => {
  it('unbekannte Art einer neueren App-Version bleibt erhalten und heißt „Dokument“', () => {
    const neu = doc('d', { kind: 'vaccination-card' as DocFile['kind'] });
    expect(cleanDocs([neu])).toEqual([neu]);
    expect(docKindLabel(neu.kind)).toBe('Dokument');
  });
  it('überlebt den Weg über den Online-Speicher und das Einlesen', () => {
    const neu = doc('e', { kind: 'zukunft' as DocFile['kind'] });
    const d = { ...empty(), docs: [neu] };
    expect(fromCloud(toCloud(d).meta, []).docs).toEqual([neu]);
    expect(normalize({ ...d }).docs).toEqual([neu]);
  });
});

