import { describe, expect, it } from 'vitest';
import { normLabel } from '../fields/labels';
import { TEMPLATES } from '../fields/templates';
import { setupState, templateUpgrades } from '../fields/trackerEdit';
import type { Entry, Tracker } from '../model/types';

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
    const other: Tracker = { id: 'o', name: 'Kopf', icon: '🧠', color: '#000', fields: [quick.fields.find((f) => f.label === 'Kopfschmerz')!] } as Tracker;
    const empty: Tracker = { id: 'e', name: 'Leer', icon: '·', color: '#000', fields: [] } as Tracker;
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
