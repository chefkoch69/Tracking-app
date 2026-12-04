import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { dayFieldValue, dayRhythm, levelText, MOODS, symptomStep, symptomWord } from '../diary/feedback';
import { MOOD_WORD } from '../diary/mood';
import { entryStory } from '../diary/story';
import type { Entry, FieldValue } from '../model/types';

/** Durchsicht „Heute · Tageswerte“ (02.12.) – nur synthetische Werte. */
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const f = (l: string) => t.fields.find((x) => x.label === l)!;
let n = 0;
const entry = (ts: string, vals: Record<string, FieldValue>, extra: Partial<Entry> = {}): Entry => ({
  id: `h${n++}`,
  trackerId: t.id,
  timestamp: new Date(ts).toISOString(),
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [f(l).id, v])),
  ...extra,
});

describe('Tageswert aus Einträgen mit Uhrzeit (Messen, Toilette)', () => {
  it('Messwert, Auswahl und Mehrfachauswahl erscheinen auch ohne Tageseintrag', () => {
    const es = [
      entry('2026-12-02T09:00', { 'Blutdruck oben': 120, Puls: 70 }),
      entry('2026-12-02T14:00', { 'Blutdruck oben': 130, 'Stuhl – Form (Bristol)': '4 – glatt, weich', 'Stuhl – Auffälligkeiten': ['Schleim'] }),
      entry('2026-12-02T18:00', { 'Stuhl – Form (Bristol)': '6 – breiig', 'Stuhl – Auffälligkeiten': ['Schleim', 'sehr dringend'] }),
    ];
    expect(dayFieldValue(f('Blutdruck oben'), es)).toBe(125); // wie im Verlauf: Durchschnitt
    expect(dayFieldValue(f('Puls'), es)).toBe(70);
    expect(dayFieldValue(f('Stuhl – Form (Bristol)'), es)).toBe('6 – breiig'); // letzte Angabe
    expect(dayFieldValue(f('Stuhl – Auffälligkeiten'), es)).toEqual(['Schleim', 'sehr dringend']);
    expect(dayFieldValue(f('Gewicht'), es)).toBeUndefined();
  });
  it('der Tageseintrag hat Vorrang, Skalen nehmen den höchsten Wert', () => {
    const daily = entry('2026-12-02T12:00', { Puls: 80 }, { daily: true });
    const es = [entry('2026-12-02T09:00', { Puls: 70, Kopfschmerz: 1 }), entry('2026-12-02T13:00', { Kopfschmerz: 2 }), daily];
    expect(dayFieldValue(f('Puls'), es, daily)).toBe(80);
    expect(dayFieldValue(f('Kopfschmerz'), es, daily)).toBe(2);
  });
});

describe('Stärke einer Beschwerde überall gleich (D-035)', () => {
  it('Wort statt Zahl, „schwer“ heißt „stark“', () => {
    const kopf = f('Kopfschmerz');
    expect([0.5, 1, 2, 3].map((v) => symptomWord(kopf, v))).toEqual(['sehr leicht', 'leicht', 'mittel', 'stark']);
    expect(levelText(kopf, 3)).toBe('3 · stark');
    expect(levelText(f('Schlafqualität'), 4)).toBe('4 · gut');
  });
  it('Punkte wie auf den Tasten: 4 Stufen über „keine“', () => {
    const kopf = f('Kopfschmerz');
    expect([0.5, 1, 2, 3].map((v) => symptomStep(kopf, v).step)).toEqual([1, 2, 3, 4]);
    expect(symptomStep(kopf, 2).of).toBe(4);
  });
  it('„Mein Tag“ zeigt das Wort', () => {
    const s = entryStory(t, entry('2026-12-02T13:00', { Kopfschmerz: 3, Bauchschmerz: 0.5 }));
    expect(s.symptoms.map((x) => x.word)).toEqual(['stark', 'sehr leicht']);
  });
});

describe('Stimmung mit denselben Wörtern wie Schlaf und Befinden (D-035)', () => {
  it('Werte 1–5: sehr schlecht … sehr gut (angezeigt gut links, D-035)', () => {
    expect(MOODS.map((m) => m.label)).toEqual(['sehr schlecht', 'schlecht', 'okay', 'gut', 'sehr gut']);
    const sleepWords = t.fields.find((x) => x.label === 'Schlafqualität')!.config.levels!.map((l) => l.label);
    expect(MOODS.map((m) => m.label)).toEqual(sleepWords);
    expect([2, 4, 6, 8, 10].map(MOOD_WORD)).toEqual(['sehr schlecht', 'schlecht', 'okay', 'gut', 'sehr gut']);
  });
});

describe('„Mein Tag“ heißt wie die Knöpfe beim Eintragen', () => {
  it('Morgen, Mittag, Abend, Was hilft, Messen', () => {
    const title = (vals: Record<string, FieldValue>) => entryStory(t, entry('2026-12-02T13:00', vals)).title;
    expect(title({ 'Was ist passiert?': ['aufgestanden'] })).toBe('Morgen');
    expect(title({ 'Was ist passiert?': ['Mittags-Check'], Kopfschmerz: 1 })).toBe('Mittag');
    expect(title({ 'Was ist passiert?': ['schlafen gegangen'] })).toBe('Abend');
    expect(title({ Maßnahmen: 'Wärmflasche' })).toBe('Was hilft: Wärmflasche');
    expect(title({ 'Blutdruck oben': 128, Puls: 72 })).toBe('Messen');
  });
});

describe('Tagesverlauf', () => {
  it('„Mittags-Check“ ist kein Essen, Tageswerte ohne Uhrzeit fehlen auf der Achse', () => {
    const es = [
      entry('2026-12-02T13:00', { 'Was ist passiert?': ['Mittags-Check'], Kopfschmerz: 2 }),
      entry('2026-12-02T14:00', { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Brot' }),
      entry('2026-12-02T11:49', { 'Was ist passiert?': ['Stress'], Bauchschmerz: 1 }, { daily: true }),
    ];
    const r = dayRhythm(t, es, new Date('2026-12-02T12:00'));
    expect(r.events.map((e) => [e.label, e.kind])).toEqual([['Brot', 'meal']]);
    expect(r.rows.map((x) => x.field.label)).toEqual(['Kopfschmerz']);
  });
});
