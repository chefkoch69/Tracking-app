import { describe, expect, it } from 'vitest';
import { cardValueSource, entriesForDay, noSymptomsPatch } from '../diary/dayCards';
import { makeField, TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { emptyData, exportJson, normalize } from '../model/storage';
import type { Entry, FieldValue } from '../model/types';
import { reducer } from '../../state/store';

const tracker = trackerFromTemplate(TEMPLATES.find((t) => t.key === 'now')!);
const field = (label: string) => tracker.fields.find((f) => f.label === label)!;
const belly = field('Bauchschmerz');
const sleep = field('Schlafqualität');
const event = field('Was ist passiert?');
const day = '2026-11-29';
const at = (localTime: string) => new Date(localTime).toISOString();
const sample = (id: string, values: Record<string, FieldValue>, time = day + 'T12:00', daily = false): Entry => ({
  id, trackerId: tracker.id, values, timestamp: at(time), daily,
});
const start = { ...emptyData(), trackers: [tracker] };
const patch = (entries: Entry[], values: Record<string, FieldValue | undefined>, existingId?: string) =>
  reducer({ ...start, entries }, { type: 'entry/cardPatch', target: sample('new-card', {}, day + 'T12:00', true), patch: values, existingId }).entries;

describe('Tageskarten', () => {
  it('verwendet für Beschwerden das Maximum einschließlich der Einträge nach Mitternacht', () => {
    const entries = [
      sample('late', { [belly.id]: 3 }, '2026-11-30T02:00'),
      sample('card', { [belly.id]: 1 }, day + 'T12:00', true),
      sample('next', { [belly.id]: 3 }, '2026-11-30T04:00'),
      sample('unknown', { [belly.id]: null }, day + 'T18:00'),
    ];
    const sameDay = entriesForDay(entries, tracker.id, day);
    expect(sameDay).toHaveLength(3);
    expect(cardValueSource(sameDay, belly, true)?.id).toBe('late');
  });

  it('ändert Schlafqualität direkt im vorhandenen Morgen-Eintrag', () => {
    const original = sample('morning', { [sleep.id]: 2, [event.id]: ['aufgestanden'] });
    expect(patch([original], { [sleep.id]: 3 }, original.id)).toEqual([
      { ...original, values: { ...original.values, [sleep.id]: 3 } },
    ]);
  });

  it('übernimmt eine neue Schlafangabe im Check-in in die bestehende Tageskarte', () => {
    const card = sample('card', { [sleep.id]: 2 }, day + 'T08:00', true);
    const checkin = sample('morning', { [sleep.id]: 3, [event.id]: ['aufgestanden'], [belly.id]: 0 });
    const state = reducer({ ...start, entries: [card] }, { type: 'entry/save', entry: checkin });
    expect(state.entries).toEqual([
      { ...card, values: { [sleep.id]: 3 } },
      { ...checkin, values: { [event.id]: ['aufgestanden'], [belly.id]: 0 } },
    ]);
    expect(normalize(JSON.parse(exportJson(state))).entries).toEqual(state.entries);
  });

  it('setzt nur fehlende Werte auf Null, wenn die Skala Null ausdrücklich anbietet', () => {
    const other = field('Übelkeit');
    const noZero = makeField('scale', 'Ohne Nullstufe', { min: 1, max: 3 });
    const dependent = { ...other, id: 'dependent', showIf: { fieldId: belly.id } };
    const existing = [sample('moment', { [belly.id]: 0, [other.id]: null })];
    expect(noSymptomsPatch([belly, other, noZero, dependent], existing)).toEqual({ [other.id]: 0 });
    expect(cardValueSource(existing, belly, true)?.values[belly.id]).toBe(0);
    expect(cardValueSource(existing, other, true)).toBeUndefined();
  });

  it('führt zwei Änderungen im selben Tageseintrag zusammen und setzt fehlende Werte nicht zurück', () => {
    const first = patch([], { [belly.id]: 0 });
    const second = patch(first, { [sleep.id]: 2 });
    expect(second).toHaveLength(1);
    expect(second[0].values).toEqual({ [belly.id]: 0, [sleep.id]: 2 });
    expect(patch(second, { [belly.id]: undefined })[0].values).toEqual({ [sleep.id]: 2 });
    expect(patch([], { [belly.id]: 1 }, 'deleted')).toEqual([]);
  });
});
