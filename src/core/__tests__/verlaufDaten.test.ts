import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { fieldByLabel } from '../diary/moments';
import { daySummary } from '../diary/feedback';
import { dailyCurves } from '../analysis/curves';
import { complaintLevel, observationText } from '../body/complaints';
import type { AppData, BodyObservation, Entry, FieldValue, Tracker } from '../model/types';

// Nur synthetische Testdaten. Zeiten ohne „Z“ = Ortszeit; der Tagebuch-Tag beginnt um 4 Uhr.
const tpl = (): Tracker => trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
let n = 0;
const entry = (t: Tracker, at: string, values: Record<string, FieldValue>, body?: BodyObservation[]): Entry => ({
  id: `e${n++}`,
  trackerId: t.id,
  timestamp: at,
  values,
  ...(body ? { body } : {}),
});

describe('Körper-Beschwerden: Stärke wie auf „Heute“ und der Figur', () => {
  it('Schieber 0 und Stufe 0 sind keine Beschwerde, ohne Stärke zählt „ja“ als leicht', () => {
    expect(complaintLevel({ region: 'knie-l', feature: 'schmerz', score: 0 })).toBeUndefined();
    expect(complaintLevel({ region: 'knie-l', feature: 'schmerz', level: 0 })).toBeUndefined();
    expect(complaintLevel({ region: 'knie-l', feature: 'schmerz', score: 5 })).toBe(2);
    expect(complaintLevel({ region: 'knie-l', feature: 'schmerz', score: 8, level: 3 })).toBe(3);
    expect(complaintLevel({ region: 'knie-l', feature: 'schmerz', level: 0.5 })).toBe(0.5);
    expect(complaintLevel({ region: 'hand-r', feature: 'verletzung' })).toBe(1);
  });

  it('beschreibt eine Angabe kurz', () => {
    expect(observationText({ region: 'knie-l', feature: 'schmerz', score: 7, level: 3, quality: ['stechend'] })).toBe('stark · 7/10 · stechend');
    expect(observationText({ region: 'nacken', feature: 'verspannung', score: 0 })).toBe('keine · 0/10');
    expect(observationText({ region: 'hand-r', feature: 'verletzung', note: ' Schnitt ' })).toBe('ja · Schnitt');
  });
});

describe('Verlauf: Tagesübersicht mit Körper-Beschwerden (Durchsicht 21)', () => {
  it('zählt Beschwerden von der Körperkarte mit Stelle und Merkmal', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const bauch = fieldByLabel(t, 'Bauchschmerz')!.id;
    const entries = [
      entry(t, '2026-11-22T09:00:00', { [kopf]: 0, [bauch]: 0 }),
      entry(t, '2026-11-22T16:00:00', {}, [{ region: 'knie-l', feature: 'schmerz', level: 3 }]),
    ];
    const s = daySummary([t], entries, '2026-11-22');
    expect(s.symptoms).toEqual([{ label: 'Knie links · Schmerz', value: 3, level: 1 }]);
    expect(s.worst).toMatchObject({ label: 'Knie links · Schmerz', value: 3, text: '3 · stark' });
  });

  it('nimmt den Schieber 0–10 wie „Heute“: 0 ist keine Beschwerde, sonst zählt die Stärke', () => {
    const t = tpl();
    const entries = [
      entry(t, '2026-11-23T08:00:00', {}, [{ region: 'nacken', feature: 'verspannung', score: 0 }]),
      entry(t, '2026-11-23T09:00:00', {}, [{ region: 'ruecken-unten-r', feature: 'schmerz', score: 5, level: 2 }]),
    ];
    const s = daySummary([t], entries, '2026-11-23');
    expect(s.symptoms.map((x) => [x.label, x.value])).toEqual([['unterer Rücken rechts · Schmerz', 2]]);
  });

  it('zählt Kopf- und Bauchschmerz aus den Feldern nicht doppelt und nimmt je Stelle den Tageshöchstwert', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const entries = [
      entry(t, '2026-11-24T08:00:00', { [kopf]: 2 }),
      entry(t, '2026-11-24T10:00:00', {}, [{ region: 'knie-l', feature: 'schmerz', level: 1 }]),
      entry(t, '2026-11-24T18:00:00', {}, [{ region: 'knie-l', feature: 'schmerz', level: 2 }]),
    ];
    const s = daySummary([t], entries, '2026-11-24');
    expect(s.symptoms.map((x) => [x.label, x.value])).toEqual([
      ['Kopfschmerz', 2],
      ['Knie links · Schmerz', 2],
    ]);
  });

  it('ordnet eine Beobachtung nach Mitternacht dem Tagebuch-Tag davor zu (Tag beginnt um 4 Uhr)', () => {
    const t = tpl();
    const entries = [entry(t, '2026-11-25T01:30:00', {}, [{ region: 'knie-l', feature: 'schmerz', level: 1 }])];
    expect(daySummary([t], entries, '2026-11-24').symptoms.map((x) => x.label)).toEqual(['Knie links · Schmerz']);
    expect(daySummary([t], entries, '2026-11-25').symptoms).toEqual([]);
  });

  it('nennt eigene Merkmale mit ihrem Namen', () => {
    const t = tpl();
    const entries = [entry(t, '2026-11-26T10:00:00', {}, [{ region: 'knie-r', feature: 'eigen-knacken', level: 1 }])];
    expect(daySummary([t], entries, '2026-11-26', undefined, undefined, [{ id: 'eigen-knacken', label: 'Knacken im Gelenk' }]).symptoms[0].label).toBe('Knie rechts · Knacken im Gelenk');
    expect(daySummary([t], entries, '2026-11-26').symptoms[0].label).toBe('Knie rechts · Knacken');
  });

  it('Kurve und Kurven-Auswahl kennen die Beschwerde von der Körperkarte', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const data = {
      version: 1,
      trackers: [t],
      entries: [
        entry(t, '2026-11-21T09:00:00', { [kopf]: 0 }),
        entry(t, '2026-11-22T09:00:00', { [kopf]: 0 }),
        entry(t, '2026-11-22T16:00:00', {}, [{ region: 'knie-l', feature: 'schmerz', level: 3 }]),
        entry(t, '2026-11-23T09:00:00', {}, [{ region: 'nacken', feature: 'verspannung', score: 0 }]),
      ],
      days: {},
      reminders: {},
    } as unknown as AppData;
    const c = dailyCurves(data, '2026-11-23', 3);
    expect(c.symptoms).toEqual([0, 3, 0]);
    expect(c.complaints).toEqual([{ label: 'Knie links · Schmerz', values: [0, 3, 0], daysWith: 1 }]);
  });
});

describe('Verlauf: ½ (sehr leicht) in der Tagesliste (Durchsicht 24)', () => {
  it('zeigt auch eine sehr leichte Beschwerde', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const s = daySummary([t], [entry(t, '2026-11-20T12:00:00', { [kopf]: 0.5 })], '2026-11-20');
    expect(s.symptoms.map((x) => [x.label, x.value])).toEqual([['Kopfschmerz', 0.5]]);
    expect(s.worst?.label).toBe('Kopfschmerz');
  });

  it('„keine“ bleibt ohne Beschwerde', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const s = daySummary([t], [entry(t, '2026-11-20T12:00:00', { [kopf]: 0 })], '2026-11-20');
    expect(s.symptoms).toEqual([]);
    expect(s.worst).toBeUndefined();
  });
});
