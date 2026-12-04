import { describe, expect, it } from 'vitest';
import { normLabel } from '../fields/labels';
import { TEMPLATES } from '../fields/templates';
import { setupState, templateUpgrades } from '../fields/trackerEdit';
import type { Entry, Tracker } from '../model/types';
import { dayWord, valueWord, whenText } from '../diary/whenText';

const tpl = () => TEMPLATES.find((t) => t.key === 'now')!.build();

describe('Smooth Heute: Vorlagen-Abgleich schnell und unverändert (HEUTE-5)', () => {
  it('normLabel bleibt gleich, auch aus dem Zwischenspeicher', () => {
    expect(normLabel(' Übelkeit ')).toBe('übelkeit');
    expect(normLabel(' Übelkeit ')).toBe('übelkeit');
    expect(normLabel('KÄLTE')).toBe('kälte');
  });

  it('eine vollständige Vorlage hat nichts zu ergänzen; ein fehlendes Feld und eine fehlende Option werden erkannt', () => {
    const full: Tracker = { id: 't', name: 'Mein Befinden', icon: '💙', color: '#000', quick: true, ...tpl() } as Tracker;
    const up = templateUpgrades(full, tpl());
    expect(up.fields).toEqual([]);
    expect(up.options).toEqual([]);
    const sel = full.fields.find((f) => f.type === 'multiselect' && (f.config.options?.length ?? 0) > 1)!;
    const missing = full.fields.find((f) => f.type === 'scale')!;
    const less: Tracker = {
      ...full,
      fields: full.fields.filter((f) => f.id !== missing.id).map((f) => (f.id === sel.id ? { ...f, config: { ...f.config, options: f.config.options!.slice(1).map((o) => o.toUpperCase()) } } : f)),
    };
    const up2 = templateUpgrades(less, tpl());
    expect(up2.fields.map((f) => f.label)).toEqual([missing.label]);
    expect(up2.options).toEqual([{ fieldId: sel.id, label: sel.label, add: [sel.config.options![0]] }]);
  });

  it('setupState zählt Einträge je Tracker richtig (leer, zusammenführbar)', () => {
    const quick: Tracker = { id: 'q', name: 'Mein Befinden', icon: '💙', color: '#000', quick: true, ...tpl() } as Tracker;
    const other: Tracker = { id: 'o', name: 'Kopf', icon: '🧠', color: '#000', fields: [quick.fields.find((f) => f.label === 'Kopfschmerz')!] } as unknown as Tracker;
    const empty: Tracker = { id: 'e', name: 'Leer', icon: '·', color: '#000', fields: [] } as unknown as Tracker;
    const entries: Entry[] = [{ id: '1', trackerId: 'o', timestamp: '2026-12-01T10:00:00Z', values: {} }];
    const s = setupState([quick, other, empty], entries, tpl());
    expect(s.mergeable.map((t) => t.id)).toEqual(['o']);
    expect(s.empty.map((t) => t.id)).toEqual(['e']);
  });

  it('der Abgleich mit der ganzen Vorlage bleibt schnell (O(n) statt O(n²))', () => {
    const quick: Tracker = { id: 'q', name: 'Mein Befinden', icon: '💙', color: '#000', quick: true, ...tpl() } as Tracker;
    const template = tpl();
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) setupState([quick], [], template);
    expect((performance.now() - t0) / 50).toBeLessThan(25);
  });
});

describe('Smooth Heute: „zuletzt …“ mit Wort und Tag (HEUTE-9)', () => {
  const t = { ...tpl(), id: 't' } as unknown as Tracker;
  const f = (l: string) => t.fields.find((x) => x.label === l)!;

  it('gleicher Tagebuch-Tag: nur die Uhrzeit; Vortag: „gestern“; früher: Wochentag und Datum', () => {
    expect(whenText(new Date(2026, 11, 2, 12, 30), '2026-12-02')).toBe('12:30');
    expect(whenText(new Date(2026, 11, 1, 12, 30), '2026-12-02')).toBe('gestern 12:30');
    // 1 Uhr nachts zählt noch zum Vortag (Tag beginnt um 4 Uhr)
    expect(dayWord(new Date(2026, 11, 2, 1, 0), '2026-12-02')).toBe('gestern');
    expect(dayWord(new Date(2026, 10, 30, 9, 0), '2026-12-02')).toMatch(/^Mo\., 30\.11\.?$/);
  });

  it('Werte als Wort wie auf den Tasten, keine rohen Zahlen', () => {
    expect(valueWord(f('Bauchschmerz'), 0)).toBe('keine');
    expect(valueWord(f('Müdigkeit'), 0.5)).toBe('sehr leicht');
    expect(valueWord(f('Kopfschmerz'), 2)).toBe('mittel');
    expect(valueWord(f('Schlafqualität'), 1)).not.toMatch(/\d/);
  });
});
