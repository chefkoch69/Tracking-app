import { describe, expect, it } from 'vitest';
import { cleanDocs, cleanTrash, docFromTrash, docKindLabel, docProblem, docList, docsOf, guessKind, sizeText, trashLeftText } from '../docs/documents';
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


describe('V-15: Papierkorb für Dokumente', () => {
  const id = 'd'.repeat(32);
  const now = new Date('2026-12-02T12:00:00.000Z');
  it('Liste vom Worker: Unvollständiges verworfen, neueste zuerst, fehlende Angaben ersetzt', () => {
    const list = cleanTrash({
      files: [
        { id, name: 'Befund.pdf', type: 'application/pdf', size: 900, at: '2026-11-01T08:00:00.000Z', deletedAt: '2026-11-20T08:00:00.000Z', expiresAt: '2026-12-20T08:00:00.000Z' },
        { id: 'e'.repeat(32), name: '', size: 'x', deletedAt: '2026-11-30T08:00:00.000Z', expiresAt: null },
        { id: '../auth:pw', name: 'böse' },
        null,
      ],
    });
    expect(list.map((t) => t.id[0])).toEqual(['e', 'd']);
    expect(list[0]).toEqual({ id: 'e'.repeat(32), name: 'Dokument', type: 'application/octet-stream', size: 0, deletedAt: '2026-11-30T08:00:00.000Z', expiresAt: null });
    expect(cleanTrash(null)).toEqual([]);
    expect(cleanTrash({ files: 'x' })).toEqual([]);
  });
  it('Restzeit in Tagen', () => {
    expect(trashLeftText('2026-12-20T08:00:00.000Z', now)).toBe('noch 18 Tage');
    expect(trashLeftText('2026-12-03T08:00:00.000Z', now)).toBe('noch 1 Tag');
    expect(trashLeftText('2026-12-02T08:00:00.000Z', now)).toBe('läuft heute ab');
    expect(trashLeftText(null, now)).toBe('');
  });
  it('Wiederhergestellt: gültige Angaben, Art neu vorgeschlagen, zurück im Tagebuch', () => {
    const d = docFromTrash({ id, name: 'MRT Knie.pdf', type: 'application/pdf', size: 900, at: '2026-11-01T08:00:00.000Z' }, now);
    expect(d).toEqual({ id, name: 'MRT Knie.pdf', type: 'application/pdf', size: 900, kind: 'imaging', addedAt: '2026-11-01T08:00:00.000Z' });
    expect(cleanDocs([d])).toEqual([d]);
    expect(docFromTrash({ id, name: 'x.jpg', type: 'image/jpeg', size: 1 }, now).addedAt).toBe(now.toISOString());
    const gone = reducer({ ...empty(), docs: [d] }, { type: 'doc/delete', id });
    expect(gone.docs).toEqual([]);
    expect(reducer(gone, { type: 'doc/add', doc: d }).docs).toEqual([d]);
  });
});

describe('D-028 Durchsicht: Dokumente bleiben ohne Vorgeschichte erreichbar', () => {
  it('alle gespeicherten Dateien, dazu IDs nur am Ereignis; mit den Ereignissen, neueste zuerst', () => {
    const a = doc('a', { name: 'Testbrief.pdf', date: '2026-03-01' });
    const b = doc('b', { name: 'Testfoto.jpg', type: 'image/jpeg', kind: 'photo', addedAt: '2026-11-20T08:00:00.000Z' });
    const lost = 'c'.repeat(32);
    const list = docList([a, b], [
      { title: 'Test-OP', docIds: [a.id, lost, 'kaputt'] },
      { title: 'Teststurz', docIds: [a.id] },
    ]);
    expect(list.map((x) => [x.doc.name, x.events])).toEqual([
      ['Testfoto.jpg', []],
      ['Testbrief.pdf', ['Test-OP', 'Teststurz']],
      // Angaben fehlen (älterer Abgleich) – trotzdem zu öffnen, als „Dokument“
      ['Dokument', ['Test-OP']],
    ]);
    expect(list[2].doc.id).toBe(lost);
  });
  it('nichts gespeichert: leer; doppelte IDs nur einmal', () => {
    expect(docList(undefined, undefined)).toEqual([]);
    const a = doc('a');
    expect(docList([a, a], [{ title: 'X', docIds: [a.id, a.id] }])).toHaveLength(1);
  });
});
