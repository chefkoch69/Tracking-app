import { describe, expect, it } from 'vitest';
import { OWN_SYMPTOM_GROUP, extraSymptomTiles, lastValueBefore, mergeQuickValues } from '../diary/quickEntry';
import type { FieldDef } from '../model/types';
import type { Entry } from '../model/types';

// Nur synthetische Werte.
const at = (d: number, h: number) => new Date(2026, 11, d, h, 0).toISOString();
const e = (id: string, ts: string, values: Entry['values']): Entry => ({ id, trackerId: 't', timestamp: ts, values });

describe('„zuletzt …“ beim Eintragen und Nachtragen', () => {
  const entries = [
    e('a', at(1, 7), { nase: 1 }),
    e('b', at(2, 9), { nase: 2, schlaf: 4 }),
    e('c', at(2, 13), { bauch: 0.5 }),
  ];
  it('heute: der letzte Wert davor', () => {
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 16))?.v).toBe(2);
    expect(lastValueBefore(entries, 'bauch', new Date(2026, 11, 2, 16))?.v).toBe(0.5);
  });
  it('Vortag nachtragen: keine Werte aus späteren Stunden oder Tagen', () => {
    const ref = new Date(2026, 11, 1, 8);
    expect(lastValueBefore(entries, 'nase', ref)).toEqual({ v: 1, t: new Date(at(1, 7)) });
    expect(lastValueBefore(entries, 'schlaf', ref)).toBeNull();
    expect(lastValueBefore(entries, 'bauch', ref)).toBeNull();
  });
  it('höchstens 24 Stunden zurück; der Zeitpunkt selbst zählt nicht (Ändern eines Eintrags)', () => {
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 6))?.v).toBe(1);
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 8))).toBeNull();
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 6), 12)).toBeNull();
    expect(lastValueBefore(entries, 'schlaf', new Date(at(2, 9)))).toBeNull();
    expect(lastValueBefore(entries, 'nase', new Date(at(2, 13)))?.v).toBe(2);
  });
});

describe('Schnell-Eintrag ändern (Mittag, Beschwerde)', () => {
  const base = { ev: ['Mittags-Check'], kopf: 3, art: ['drückend'], zeit: '10:00–11:00', bauch: 0.5, uebel: 0, notiz: 'x' };
  const symptoms = [
    { id: 'kopf', detailIds: ['art', 'zeit'] },
    { id: 'bauch', detailIds: [] },
    { id: 'uebel', detailIds: [] },
  ];
  it('abgewählte Beschwerde fällt samt Details weg, Unberührtes bleibt', () => {
    expect(mergeQuickValues(base, symptoms, { bauch: 0.5 })).toEqual({ ev: ['Mittags-Check'], bauch: 0.5, uebel: 0, notiz: 'x' });
  });
  it('geänderte Stufe und Details ersetzen die alten; 0 ohne Antippen bleibt', () => {
    expect(mergeQuickValues(base, symptoms, { kopf: 1, zeit: '10:00–11:00', bauch: 0.5 })).toEqual({ ev: ['Mittags-Check'], kopf: 1, zeit: '10:00–11:00', bauch: 0.5, uebel: 0, notiz: 'x' });
  });
  it('neu gewählte Beschwerde kommt dazu (auch statt 0)', () => {
    expect(mergeQuickValues(base, symptoms, { kopf: 3, art: ['drückend'], zeit: '10:00–11:00', bauch: 0.5, uebel: 1 }).uebel).toBe(1);
  });
});

describe('weitere Beschwerden als Kachel', () => {
  const f = (id: string, group?: string) => ({ id, label: id, type: 'scale', config: {}, group }) as FieldDef;
  const more = [f('sodbrennen', 'Bauch & Verdauung'), f('schwindel', OWN_SYMPTOM_GROUP), f('halskratzen', 'Nacht & Nase')];
  const ref = new Date(2026, 11, 2, 13);
  it('selbst angelegte bleiben, kürzlich eingetragene kommen dazu, alte und 0 nicht', () => {
    const entries = [e('a', at(1, 9), { sodbrennen: 2, halskratzen: 0 }), e('b', new Date(2026, 10, 1, 9).toISOString(), { halskratzen: 1 })];
    expect(extraSymptomTiles(more, entries, ref).map((x) => x.id)).toEqual(['sodbrennen', 'schwindel']);
    expect(extraSymptomTiles(more, [], ref).map((x) => x.id)).toEqual(['schwindel']);
  });
});
