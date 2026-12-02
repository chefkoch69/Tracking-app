import { describe, expect, it } from 'vitest';
import { emptyData } from '../model/storage';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';

/** D-024: Ein frischer Start enthält nur die eigenen Daten – keine Beispiel-Tracker, keine Beispiel-Einträge. */
describe('Frischer Start ohne Beispieldaten', () => {
  it('leerer Speicher hat weder Tracker noch Einträge noch Vorgeschichte', () => {
    const d = emptyData();
    expect(d.trackers).toEqual([]);
    expect(d.entries).toEqual([]);
    expect(d.history ?? []).toEqual([]);
    expect(d.docs ?? []).toEqual([]);
    expect(Object.keys(d.health ?? {})).toEqual([]);
  });
  it('kein Vorlagen-Tracker ist als Beispiel markiert', () => {
    for (const t of TEMPLATES) expect(trackerFromTemplate(t).demo, t.key).toBeFalsy();
  });
});
