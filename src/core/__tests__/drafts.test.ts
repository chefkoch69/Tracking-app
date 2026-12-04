import { describe, expect, it } from 'vitest';
import { RESUME_MS, draftKey, draftTime, hasContent, readDraft, resumeTab, tabDraftKey, writeDraft } from '../diary/drafts';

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
  it('R3-1: gleicher Inhalt noch einmal geschrieben erneuert den Zeitpunkt nicht', () => {
    const key = draftKey('qc', '2026-12-02', 'midday', 't1');
    const t0 = new Date(2026, 11, 2, 17, 50).getTime();
    writeDraft(key, { levels: { kopf: 1 }, more: {} }, t0);
    // „Heute“ nur geöffnet: das Formular schreibt denselben Stand (neues Objekt) noch einmal
    writeDraft(key, { levels: { kopf: 1 }, more: {} });
    expect(draftTime(key)).toBe(t0);
    // etwas geändert: das zählt als Benutzung
    writeDraft(key, { levels: { kopf: 2 }, more: {} });
    expect(draftTime(key)).toBeGreaterThan(t0);
    // ein ausdrücklicher Zeitpunkt gilt immer
    writeDraft(key, { levels: { kopf: 2 }, more: {} }, t0 + 1);
    expect(draftTime(key)).toBe(t0 + 1);
    writeDraft(key, undefined);
    expect(draftTime(key)).toBeUndefined();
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
  const t = (h: number, m = 0) => new Date(2026, 11, 2, h, m).getTime();
  const at = <T extends string>(tab: T, ms: number) => ({ tab, at: ms });
  it('ohne Angefangenes oder nach dem Speichern zählt wieder die Tageszeit', () => {
    // 07:30 Morgen gespeichert (Entwurf weg) → um 12:30 nicht mehr „Morgen“
    expect(resumeTab(at('morning', t(7, 30)), day, 't1', { morning: { timestamp: 'x' } }, t(7, 31), 'midday')).toBeUndefined();
    // nur angetippt, nichts angefangen
    expect(resumeTab(at('activity', t(12, 30)), day, 't1', {}, t(12, 31), 'midday')).toBeUndefined();
    expect(resumeTab(at('evening', t(12, 30)), day, 't1', {}, t(12, 31), 'midday')).toBeUndefined();
    expect(resumeTab(undefined, day, 't1', {}, t(12, 31), 'midday')).toBeUndefined();
  });
  it('mit Angefangenem kommt der Reiter wieder – auch „Beschwerde“', () => {
    writeDraft(tabDraftKey('midday', day, 't1'), { levels: { kopf: 1 } }, t(10));
    writeDraft(tabDraftKey('symptom', day, 't1'), { levels: { bauch: 0.5 } }, t(13));
    expect(resumeTab(at('midday', t(10)), day, 't1', {}, t(10, 5), 'morning')).toBe('midday');
    expect(resumeTab(at('symptom', t(13)), day, 't1', { midday: {} }, t(13, 5), 'midday')).toBe('symptom');
    // ist der Moment inzwischen eingetragen, gilt er nicht mehr
    expect(resumeTab(at('midday', t(13)), day, 't1', { midday: {} }, t(13, 5), 'midday')).toBeUndefined();
    // anderer Tag, anderer Tracker: nichts
    expect(resumeTab(at('midday', t(13)), '2026-12-03', 't1', {}, t(13, 5), 'midday')).toBeUndefined();
    expect(resumeTab(at('midday', t(13)), day, 't2', {}, t(13, 5), 'midday')).toBeUndefined();
    writeDraft(tabDraftKey('midday', day, 't1'), undefined);
    writeDraft(tabDraftKey('symptom', day, 't1'), undefined);
  });
  it('R2-2: ein alter Entwurf hält den Reiter nicht Stunden später fest', () => {
    writeDraft(tabDraftKey('midday', day, 't1'), { levels: { kopf: 1 } }, t(12, 30));
    writeDraft(tabDraftKey('symptom', day, 't1'), { levels: { bauch: 0.5 } }, t(12, 30));
    // 12:30 angefangen, 20:30 zurück: Abend ist dran → nicht Mittag (der Entwurf bleibt fürs Antippen)
    expect(resumeTab(at('midday', t(12, 30)), day, 't1', { morning: {} }, t(20, 30), 'evening')).toBeUndefined();
    expect(readDraft(tabDraftKey('midday', day, 't1'))).toBeDefined();
    expect(resumeTab(at('symptom', t(12, 30)), day, 't1', { morning: {} }, t(20, 30), 'evening')).toBeUndefined();
    // der Reiter ist ohnehin noch dran: er kommt wieder
    expect(resumeTab(at('midday', t(12, 30)), day, 't1', { morning: {} }, t(16), 'midday')).toBe('midday');
    // kurz weg (bis 30 Min nach der letzten Benutzung) – zählt auch, wann am Entwurf zuletzt etwas geändert wurde
    writeDraft(tabDraftKey('midday', day, 't1'), { levels: { kopf: 1 } }, t(10));
    expect(resumeTab(at('midday', t(10)), day, 't1', {}, t(10) + RESUME_MS, 'morning')).toBe('midday');
    expect(resumeTab(at('midday', t(10)), day, 't1', {}, t(10) + RESUME_MS + 1, 'morning')).toBeUndefined();
    writeDraft(tabDraftKey('midday', day, 't1'), { levels: { kopf: 2 } }, t(10, 35));
    expect(draftTime(tabDraftKey('midday', day, 't1'))).toBe(t(10, 35));
    expect(resumeTab(at('midday', t(10)), day, 't1', {}, t(10, 50), 'morning')).toBe('midday');
    writeDraft(tabDraftKey('midday', day, 't1'), undefined);
    writeDraft(tabDraftKey('symptom', day, 't1'), undefined);
  });
});
