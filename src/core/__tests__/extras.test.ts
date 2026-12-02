import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import {
  CHECKIN_EXTRAS,
  MIDDAY_EXTRAS,
  extraFields,
  extraFilled,
  extraSymptoms,
  helperItems,
  mergeExtras,
  openExtras,
  wasToilet,
  withExtraValues,
  withoutOrphanHelped,
} from '../diary/extras';
import { dayCheckins, momentByKey, withEvent } from '../diary/moments';
import { entryStory } from '../diary/story';
import type { Entry, FieldValue } from '../model/types';

// D-025 „Dazu eintragen“: nur synthetische Werte
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
const vals = (o: Record<string, FieldValue>) => Object.fromEntries(Object.entries(o).map(([l, v]) => [id(l), v]));
const EV = id('Was ist passiert?');
const midday = momentByKey('midday')!;
const evening = momentByKey('evening')!;
const morning = momentByKey('morning')!;

describe('Dazu eintragen: Felder der Blöcke', () => {
  it('nutzt dieselben Felder wie „Zwischendurch“', () => {
    expect(extraFields(t, 'meal').map((f) => f.label)).toEqual(['Was gegessen?', 'Was getrunken?']);
    expect(extraFields(t, 'med').map((f) => f.label)).toEqual(['Medikamente', 'Maßnahmen', 'Hat es geholfen?']);
    expect(extraFields(t, 'toilet').map((f) => f.label)).toEqual(['Stuhl – Form (Bristol)', 'Stuhl – Auffälligkeiten']);
    expect(extraFields(t, 'measure').map((f) => f.label)).toEqual(['Blutdruck oben', 'Blutdruck unten', 'Puls', 'Körpertemperatur', 'Gewicht', 'Sauerstoff']);
    expect(extraFields(t, 'symptom')).toEqual([]);
    expect(CHECKIN_EXTRAS).toEqual(['symptom', 'meal', 'med', 'toilet', 'measure']);
    expect(MIDDAY_EXTRAS).not.toContain('symptom');
  });
  it('lässt weg, was der Moment schon fragt (abends „Was getrunken?“, morgens „Mund trocken“)', () => {
    expect(extraFields(t, 'meal', evening).map((f) => f.label)).toEqual(['Was gegessen?']);
    expect(extraSymptoms(t).map((f) => f.label)).toContain('Mund trocken');
    expect(extraSymptoms(t, morning).map((f) => f.label)).not.toContain('Mund trocken');
  });
  it('erkennt Blöcke mit Angaben und öffnet sie beim Ändern', () => {
    const v = vals({ 'Was gegessen?': 'Brot', Puls: 70, Sodbrennen: 1, 'Was ist passiert?': ['Mittags-Check', 'Toilette'] });
    expect(extraFilled(t, 'meal', v)).toBe(true);
    expect(extraFilled(t, 'med', v)).toBe(false);
    expect(openExtras(t, v, CHECKIN_EXTRAS)).toEqual(['symptom', 'meal', 'toilet', 'measure']);
    expect(openExtras(t, v, MIDDAY_EXTRAS)).toEqual(['meal', 'toilet', 'measure']);
    expect(wasToilet(t, v)).toBe(true);
    expect(openExtras(t, {}, CHECKIN_EXTRAS)).toEqual([]);
  });
});

describe('Dazu eintragen: Werte und Ereignisse zusammenführen', () => {
  it('Mittag + Essen + Medizin: ein Eintrag mit allen Ereignissen', () => {
    const own = withEvent(t, midday, vals({ Kopfschmerz: 1, 'Was gegessen?': 'Brot', Medikamente: 'Ibuprofen 400 mg' }));
    const out = mergeExtras(t, own, { moment: midday });
    expect(out[EV]).toEqual(['Mittags-Check', 'gegessen', 'Medikament genommen']);
    expect(out[id('Kopfschmerz')]).toBe(1);
    expect(out[id('Was gegessen?')]).toBe('Brot');
    // „Mein Tag“ und Verlauf lesen daraus wie bisher „Gegessen“ und „Medikament“
    const e: Entry = { id: 'x', trackerId: t.id, timestamp: '2026-12-02T12:00:00.000Z', values: out };
    expect(entryStory(t, e).title).toBe('Mittag · Medikament: Ibuprofen 400 mg · Gegessen: Brot');
    expect(dayCheckins(t, [e], '2026-12-02').midday?.id).toBe('x');
  });
  it('nur getrunken → „getrunken“; Maßnahme ohne Medikament → kein „Medikament genommen“', () => {
    const out = mergeExtras(t, vals({ 'Was ist passiert?': ['aufgestanden'], 'Was getrunken?': 'Tee', Maßnahmen: 'Wärmflasche' }), { moment: morning });
    expect(out[EV]).toEqual(['aufgestanden', 'getrunken']);
  });
  it('abends zählt das Getränk vor dem Schlafen nicht als „getrunken“-Block, Essen schon', () => {
    const drink = mergeExtras(t, vals({ 'Was ist passiert?': ['schlafen gegangen'], 'Was getrunken?': 'Wasser' }), { moment: evening });
    expect(drink[EV]).toEqual(['schlafen gegangen']);
    const food = mergeExtras(t, vals({ 'Was ist passiert?': ['schlafen gegangen'], 'Was getrunken?': 'Wasser', 'Was gegessen?': 'Apfel' }), { moment: evening });
    expect(food[EV]).toEqual(['schlafen gegangen', 'gegessen']);
  });
  it('Toilette: mit Angaben oder als Wahl allein', () => {
    expect(mergeExtras(t, vals({ 'Stuhl – Form (Bristol)': '4 – glatt, weich' }))[EV]).toEqual(['Toilette']);
    expect(mergeExtras(t, {}, { toilet: true })[EV]).toEqual(['Toilette']);
    expect(mergeExtras(t, {}, {})).toEqual({});
  });
  it('ändert nichts ohne Zusatz-Angaben (gleiches Objekt)', () => {
    const v = vals({ 'Was ist passiert?': ['Mittags-Check'], Kopfschmerz: 2 });
    expect(mergeExtras(t, v, { moment: midday })).toBe(v);
  });
  it('beim Ändern: geleerter Block verliert sein Ereignis, andere Ereignisse bleiben', () => {
    const before = vals({ 'Was ist passiert?': ['Mittags-Check', 'gegessen', 'Medikament genommen', 'Stress'], 'Was gegessen?': 'Brot', Medikamente: 'Ibu' });
    const now = vals({ 'Was ist passiert?': ['Mittags-Check', 'gegessen', 'Medikament genommen', 'Stress'], Medikamente: 'Ibu' });
    expect(mergeExtras(t, now, { moment: midday, before })[EV]).toEqual(['Mittags-Check', 'Medikament genommen', 'Stress']);
    // aus Essen wird nur Getränk: „gegessen“ → „getrunken“
    const drink = vals({ 'Was ist passiert?': ['Mittags-Check', 'gegessen'], 'Was getrunken?': 'Kaffee' });
    expect(mergeExtras(t, drink, { moment: midday, before })[EV]).toEqual(['Mittags-Check', 'getrunken']);
    // ohne `before` (neuer Eintrag) wird nichts entfernt
    expect(mergeExtras(t, now, { moment: midday })[EV]).toEqual(['Mittags-Check', 'gegessen', 'Medikament genommen', 'Stress']);
  });
  it('alle Ereignisse weg → Feld entfällt (keine leere Liste)', () => {
    const before = vals({ 'Was ist passiert?': ['Toilette'] });
    expect(mergeExtras(t, before, { before })).toEqual({});
  });
  it('withExtraValues setzt Ausgefülltes, entfernt Geleertes, lässt anderes stehen', () => {
    const fields = extraFields(t, 'meal');
    const base = vals({ 'Was gegessen?': 'Brot', 'Was getrunken?': 'Tee', Kopfschmerz: 1 });
    const out = withExtraValues(base, fields, { [id('Was gegessen?')]: 'Suppe', [id('Was getrunken?')]: '' });
    expect(out).toEqual(vals({ 'Was gegessen?': 'Suppe', Kopfschmerz: 1 }));
    expect(base[id('Was getrunken?')]).toBe('Tee');
  });
});

describe('Dazu eintragen: „Hat es geholfen?“ nur mit Maßnahme (Review D-025)', () => {
  it('ohne Maßnahme zählt die Antwort nicht als Angabe des Blocks', () => {
    expect(extraFilled(t, 'med', vals({ 'Hat es geholfen?': 'etwas' }))).toBe(false);
    expect(openExtras(t, vals({ 'Hat es geholfen?': 'etwas' }), CHECKIN_EXTRAS)).toEqual([]);
    expect(extraFilled(t, 'med', vals({ Maßnahmen: 'Wärmflasche', 'Hat es geholfen?': 'etwas' }))).toBe(true);
  });
  it('wird beim Speichern ohne Maßnahme nicht gespeichert (Mittag + Essen)', () => {
    const own = withEvent(t, midday, vals({ 'Was gegessen?': 'Brot', 'Hat es geholfen?': 'etwas' }));
    const out = mergeExtras(t, own, { moment: midday });
    expect(out).toEqual(vals({ 'Was ist passiert?': ['Mittags-Check', 'gegessen'], 'Was gegessen?': 'Brot' }));
  });
  it('mit Maßnahme bleibt die Antwort', () => {
    const v = vals({ Maßnahmen: 'Wärmflasche', 'Hat es geholfen?': 'etwas' });
    expect(withoutOrphanHelped(t, v)).toBe(v);
  });
  it('beim Ändern: Maßnahme entfernt → Antwort fällt weg; alter Eintrag, schon ohne Maßnahme, bleibt unverändert', () => {
    const before = vals({ Maßnahmen: 'Wärmflasche', 'Hat es geholfen?': 'etwas', Kopfschmerz: 1 });
    expect(withoutOrphanHelped(t, vals({ 'Hat es geholfen?': 'etwas', Kopfschmerz: 1 }), before)).toEqual(vals({ Kopfschmerz: 1 }));
    const legacy = vals({ 'Hat es geholfen?': 'nein', Kopfschmerz: 1 });
    expect(withoutOrphanHelped(t, legacy, legacy)).toBe(legacy);
    // neue, andere Antwort ohne Maßnahme wird nicht gespeichert
    expect(withoutOrphanHelped(t, vals({ 'Hat es geholfen?': 'etwas', Kopfschmerz: 1 }), legacy)).toEqual(vals({ Kopfschmerz: 1 }));
  });
});

describe('Dazu eintragen: Hilfen', () => {
  it('helperItems liest „Was hilft“ wie bisher', () => {
    expect(helperItems('Wärmflasche, hingelegt;  Tee ')).toEqual(['Wärmflasche', 'hingelegt', 'Tee']);
    expect(helperItems(null)).toEqual([]);
  });
});
