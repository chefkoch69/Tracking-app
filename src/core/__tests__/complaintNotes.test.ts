import { describe, expect, it } from 'vitest';
import { complaintsInEntry, dayComplaintNotes, latestNote, savedSummary, shortNote, withComplaintNote } from '../diary/complaintNotes';
import { cleanDetail, detailParts, hasDetail } from '../body/anamnesis';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { fieldByLabel } from '../fields/labels';
import { dayOverview } from '../diary/overview';
import { complaintDetail } from '../analysis/verlauf';
import { entryStory } from '../diary/story';
import type { AppData, Entry } from '../model/types';

/** D-031 – Notiz je Beschwerde, nur synthetische Texte. */
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const kopf = fieldByLabel(t, 'Kopfschmerz')!;
const bauch = fieldByLabel(t, 'Bauchschmerz')!;
const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m).toISOString();
const base: Entry = {
  id: 'e1',
  trackerId: t.id,
  timestamp: at(14, 5),
  values: { [kopf.id]: 2, [bauch.id]: 0 },
  symptomDetails: { [kopf.id]: { worse: ['Bücken'] } },
  body: [
    { region: 'knie-l', feature: 'schmerz', level: 2, score: 5 },
    { region: 'fuss-r', feature: 'schmerz', score: 0 },
  ],
  flare: true,
};

describe('Notiz säubern (cleanDetail, hasDetail)', () => {
  it('Notiz allein zählt, wird gekürzt; leer = nichts', () => {
    expect(cleanDetail({ note: '  x ' })).toEqual({ note: 'x' });
    expect(cleanDetail({})).toBeUndefined();
    expect(cleanDetail({ note: '   ' })).toBeUndefined();
    expect(hasDetail({ note: 'beim Bücken schlimmer' })).toBe(true);
    expect(cleanDetail({ note: 'a'.repeat(1500) })!.note).toHaveLength(1000);
    expect(cleanDetail({ worse: ['Bücken'], note: 'abends' })).toEqual({ worse: ['Bücken'], note: 'abends' });
  });
  it('detailParts zeigt die Notiz wörtlich in Anführungszeichen, zuletzt', () => {
    const parts = detailParts({ worse: ['Bücken'], note: 'beim Bücken schlimmer' }, new Date());
    expect(parts[parts.length - 1]).toBe('„beim Bücken schlimmer“');
  });
});

describe('Notiz setzen und entfernen (withComplaintNote)', () => {
  it('Feld-Beschwerde: setzen, andere Angaben bleiben, leeren entfernt nur die Notiz', () => {
    const a = withComplaintNote(base, { entryId: 'e1', kind: 'field', fieldId: kopf.id }, '  hinter den Augen ');
    expect(a.symptomDetails![kopf.id]).toEqual({ worse: ['Bücken'], note: 'hinter den Augen' });
    expect(a.body).toBe(base.body);
    expect(a.flare).toBe(true);
    const b = withComplaintNote(a, { entryId: 'e1', kind: 'field', fieldId: kopf.id }, '');
    expect(b.symptomDetails![kopf.id]).toEqual({ worse: ['Bücken'] });
  });
  it('leere Angaben werden entfernt, symptomDetails ganz, wenn nichts bleibt', () => {
    const plain: Entry = { id: 'p', trackerId: t.id, timestamp: at(9), values: { [kopf.id]: 1 } };
    const a = withComplaintNote(plain, { entryId: 'p', kind: 'field', fieldId: kopf.id }, 'pochend');
    expect(a.symptomDetails).toEqual({ [kopf.id]: { note: 'pochend' } });
    const b = withComplaintNote(a, { entryId: 'p', kind: 'field', fieldId: kopf.id }, '  ');
    expect('symptomDetails' in b).toBe(false);
    expect(b).toEqual(plain);
  });
  it('Körper: Notiz an der Stelle setzen/entfernen, andere Stellen bleiben', () => {
    const a = withComplaintNote(base, { entryId: 'e1', kind: 'body', index: 0 }, 'beim Treppensteigen');
    expect(a.body![0]).toEqual({ region: 'knie-l', feature: 'schmerz', level: 2, score: 5, note: 'beim Treppensteigen' });
    expect(a.body![1]).toBe(base.body![1]);
    const b = withComplaintNote(a, { entryId: 'e1', kind: 'body', index: 0 }, undefined);
    expect(b.body![0]).toEqual(base.body![0]);
    expect(withComplaintNote(base, { entryId: 'e1', kind: 'body', index: 9 }, 'x')).toBe(base);
  });
});

describe('Beschwerden eines Eintrags und eines Tages', () => {
  const noted = withComplaintNote(withComplaintNote(base, { entryId: 'e1', kind: 'field', fieldId: kopf.id }, 'hinter den Augen'), { entryId: 'e1', kind: 'body', index: 0 }, 'beim Treppensteigen');
  it('complaintsInEntry: nur über „keine“, ohne abgeleitete Stellen', () => {
    const cs = complaintsInEntry([t], noted);
    expect(cs.map((c) => c.label)).toEqual(['Kopfschmerz', 'Knie links · Schmerz']);
    expect(cs[0]).toMatchObject({ level: 2, note: 'hinter den Augen', key: kopf.id, target: { kind: 'field', fieldId: kopf.id } });
    expect(cs[1]).toMatchObject({ level: 2, note: 'beim Treppensteigen', key: 'body:knie-l:schmerz', target: { kind: 'body', index: 0 } });
    // „Kopf · Schmerz“ aus dem Feld Kopfschmerz ist abgeleitet und zählt nicht doppelt
    expect(cs.some((c) => c.label.startsWith('Kopf ·'))).toBe(false);
  });
  it('dayComplaintNotes: Schlüssel wie in der Tagesübersicht, neueste zuerst', () => {
    const later: Entry = { id: 'e2', trackerId: t.id, timestamp: at(18), values: { [kopf.id]: 1 } };
    const other: Entry = { id: 'e3', trackerId: t.id, timestamp: new Date(2026, 11, 3, 12).toISOString(), values: { [kopf.id]: 3 }, symptomDetails: { [kopf.id]: { note: 'gestern' } } };
    const data: AppData = { version: 1, trackers: [t], reminders: {}, entries: [noted, later, other] };
    const map = dayComplaintNotes(data.entries, [t], '2026-12-04');
    const keys = dayOverview(data, t, '2026-12-04').complaints.map((c) => c.fieldId);
    expect([...map.keys()].sort()).toEqual([...keys].sort());
    expect(map.get(kopf.id)!.map((m) => m.target.entryId)).toEqual(['e2', 'e1']);
    expect(latestNote(map.get(kopf.id))).toBe('hinter den Augen');
    expect(latestNote(map.get('body:knie-l:schmerz'))).toBe('beim Treppensteigen');
  });
  it('erscheint in Mein Tag und im Verlauf (Feld-Beschwerde)', () => {
    const s = entryStory(t, noted);
    expect(s.symptoms[0].details).toContain('„hinter den Augen“');
    expect(s.body[0]).toContain('„beim Treppensteigen“');
    const data: AppData = { version: 1, trackers: [t], reminders: {}, entries: [noted] };
    const d = complaintDetail(data, 'f:Kopfschmerz', '2026-12-04', 28)!;
    expect(d.moments[0].note).toBe('hinter den Augen');
  });
});

describe('EINTRAG-6: Bestätigung nach dem Speichern', () => {
  it('Beschwerden mit Stärke und gekürzter Notiz, stärkste zuerst; schon verglichene nur mit Notiz', () => {
    const e: Entry = {
      id: 'e9',
      trackerId: t.id,
      timestamp: at(15, 20),
      values: { [kopf.id]: 0.5, [bauch.id]: 1 },
      symptomDetails: { [kopf.id]: { note: 'pochend, rechts hinter dem Auge, seit dem Mittagessen am Bildschirm' } },
    };
    expect(savedSummary([t], e)).toEqual(['Bauchschmerz: leicht ✓', 'Kopfschmerz: sehr leicht ✓', '„pochend, rechts hinter dem Auge, seit…“']);
    expect(savedSummary([t], e, [kopf.id])).toEqual(['Bauchschmerz: leicht ✓', 'Kopfschmerz: „pochend, rechts hinter dem Auge, seit…“']);
    expect(savedSummary([t], { ...e, values: {}, symptomDetails: undefined })).toEqual([]);
  });
  it('shortNote kürzt an einer Wortgrenze', () => {
    expect(shortNote('kurz')).toBe('kurz');
    expect(shortNote('eins zwei drei vier', 12)).toBe('eins zwei…');
  });
});
