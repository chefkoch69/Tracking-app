import { describe, expect, it } from 'vitest';
import { draftKey, hasContent, readDraft, writeDraft } from '../diary/drafts';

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
