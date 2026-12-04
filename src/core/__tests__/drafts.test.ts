import { describe, expect, it } from 'vitest';
import { draftKey, hasContent, readDraft, resumeTab, tabDraftKey, writeDraft } from '../diary/drafts';

/** HEUTE-2/EINTRAG-8: Entwurfsspeicher beim Eintragen – nur synthetische Werte. */
describe('Entwürfe beim Eintragen', () => {
  it('je Tag und Art getrennt; leer = vergessen', () => {
    const abend = draftKey('mc', '2026-12-04', 'evening', 't1');
    const gestern = draftKey('mc', '2026-12-03', 'evening', 't1');
    writeDraft(abend, { values: { kopf: 1 }, sym: { kopf: { note: 'seit dem Nachmittag' } } });
    expect(readDraft<{ sym: Record<string, { note: string }> }>(abend)?.sym.kopf.note).toBe('seit dem Nachmittag');
    expect(readDraft(gestern)).toBeUndefined();
    writeDraft(abend, undefined);
    expect(readDraft(abend)).toBeUndefined();
    // ohne Schlüssel (z. B. beim Ändern eines Eintrags) wird nichts gemerkt
    writeDraft(null, { x: 1 });
    expect(readDraft(null)).toBeUndefined();
  });
  it('hasContent: leere Felder zählen nicht, eine Stufe oder ein Wort schon', () => {
    expect(hasContent({ levels: {}, more: { kopf: { note: '  ' } }, extra: { a: null, b: false, c: [] } })).toBe(false);
    expect(hasContent({ levels: { kopf: 0.5 } })).toBe(true);
    expect(hasContent({ more: { kopf: { note: 'pochend' } } })).toBe(true);
    expect(hasContent({ toilet: true })).toBe(true);
  });
});

/** R-1: der gemerkte Reiter gilt nur mit Angefangenem und offenem Moment. */
describe('Gemerkter Reiter beim Eintragen', () => {
  const day = '2026-12-02';
  it('ohne Angefangenes oder nach dem Speichern zählt wieder die Tageszeit', () => {
    // 07:30 Morgen gespeichert (Entwurf weg) → um 12:30 nicht mehr „Morgen“
    expect(resumeTab('morning', day, 't1', { morning: { timestamp: 'x' } })).toBeUndefined();
    // nur angetippt, nichts angefangen
    expect(resumeTab('activity', day, 't1', {})).toBeUndefined();
    expect(resumeTab('evening', day, 't1', {})).toBeUndefined();
    expect(resumeTab(undefined, day, 't1', {})).toBeUndefined();
  });
  it('mit Angefangenem kommt der Reiter wieder – auch „Beschwerde“', () => {
    writeDraft(tabDraftKey('midday', day, 't1'), { levels: { kopf: 1 } });
    writeDraft(tabDraftKey('symptom', day, 't1'), { levels: { bauch: 0.5 } });
    expect(resumeTab('midday', day, 't1', {})).toBe('midday');
    expect(resumeTab('symptom', day, 't1', { midday: {} })).toBe('symptom');
    // ist der Moment inzwischen eingetragen, gilt er nicht mehr
    expect(resumeTab('midday', day, 't1', { midday: {} })).toBeUndefined();
    // anderer Tag, anderer Tracker: nichts
    expect(resumeTab('midday', '2026-12-03', 't1', {})).toBeUndefined();
    expect(resumeTab('midday', day, 't2', {})).toBeUndefined();
    writeDraft(tabDraftKey('midday', day, 't1'), undefined);
    writeDraft(tabDraftKey('symptom', day, 't1'), undefined);
  });
});
