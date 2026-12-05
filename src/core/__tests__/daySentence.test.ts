import { describe, expect, it } from 'vitest';
import { NO_ENTRIES, ONLY_MORNING, daySentence, hoursText, partOfDay } from '../diary/daySentence';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { Entry, FieldValue } from '../model/types';

// D-037: nur synthetische Beispieldaten
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (label: string) => t.fields.find((f) => f.label === label)!.id;
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
let n = 0;
const entry = (ts: string, vals: Record<string, FieldValue>, extra: Partial<Entry> = {}): Entry => ({
  id: `s${++n}`,
  trackerId: t.id,
  timestamp: ts,
  values: Object.fromEntries(Object.entries(vals).map(([k, v]) => [id(k), v])),
  ...extra,
});
const sentence = (entries: Entry[], date = '2026-12-03', more: Partial<Parameters<typeof daySentence>[0]> = {}, today = '2026-12-04') =>
  daySentence({ trackers: [t], entries, ...more }, date, today);

describe('D-037: ein Satz je Tag', () => {
  it('leerer Tag: „Keine Einträge.“', () => {
    const s = sentence([]);
    expect(s.text).toBe(`${NO_ENTRIES}.`);
    expect(s.empty).toBe(true);
  });

  it('Tag nur mit Gefühlen oder Stimmung je Moment ist nicht leer (D-038)', () => {
    for (const day of [{ feelingsEvening: ['ruhig'] }, { feelingsMidday: ['müde'] }, { feelings: ['müde'] }, { moodEvening: 3 }, { moodMidday: 4 }]) {
      const s = sentence([], '2026-12-03', { days: { '2026-12-03': day } });
      expect(s.empty).toBe(false);
      expect(s.text).not.toBe(`${NO_ENTRIES}.`);
    }
    // nur „Tag abgeschlossen“ bleibt leer
    expect(sentence([], '2026-12-03', { days: { '2026-12-03': { closed: true } } }).empty).toBe(true);
  });

  it('Schlaf, stärkste Beschwerde mit Tageszeit, Verlauf – höchstens 3 Teilsätze in fester Reihenfolge', () => {
    const es = [
      entry(at(3, 8), { Bauchschmerz: 0 }),
      entry(at(3, 13, 30), { Bauchschmerz: 1 }),
      entry(at(3, 15), { Bauchschmerz: 1, Kopfschmerz: 0.5 }),
      entry(at(3, 20), { Bauchschmerz: 0 }),
    ];
    const s = sentence(es, '2026-12-03', { health: { '2026-12-03': { date: '2026-12-03', sleepHours: 7.5, source: 'health' } } });
    expect(s.parts).toEqual(['Gut geschlafen (7½ h)', 'Bauchschmerz mittags und nachmittags leicht (+1 weitere)', 'abends besser']);
    expect(s.text).toBe('Gut geschlafen (7½ h), Bauchschmerz mittags und nachmittags leicht (+1 weitere), abends besser.');
  });

  it('Beschwerde zu drei und mehr Tageszeiten: „den ganzen Tag“', () => {
    const es = [entry(at(3, 8), { Müdigkeit: 2 }), entry(at(3, 13), { Müdigkeit: 2 }), entry(at(3, 19), { Müdigkeit: 2 })];
    expect(sentence(es).parts).toContain('Müdigkeit den ganzen Tag mittel');
  });

  it('Tageszeit gehört zur Stufe: fallender Tag nennt nur die Zeit des Höchstwerts (L1)', () => {
    const es = [entry(at(3, 13), { Bauchschmerz: 2 }), entry(at(3, 20), { Bauchschmerz: 1 })];
    expect(sentence(es).text).toBe('Bauchschmerz mittags mittel, abends besser.');
    const es2 = [entry(at(3, 8), { Bauchschmerz: 3 }), entry(at(3, 13), { Bauchschmerz: 3 }), entry(at(3, 20), { Bauchschmerz: 1 })];
    expect(sentence(es2).text).toBe('Bauchschmerz morgens und mittags stark, abends besser.');
  });

  it('Tageszeit gehört zur Stufe: steigender Tag nennt die Zeit des Höchstwerts (L1)', () => {
    const es = [entry(at(3, 8), { Bauchschmerz: 1 }), entry(at(3, 20), { Bauchschmerz: 3 })];
    expect(sentence(es).text).toBe('Bauchschmerz abends stark.');
  });

  it('nur Morgen eingetragen (vergangener Tag): Hinweis auf die Lücke klein im Satz, heute nicht (L4)', () => {
    const es = [entry(at(3, 7, 30), { Kopfschmerz: 1 })];
    expect(sentence(es).parts).toEqual(['Kopfschmerz morgens leicht', ONLY_MORNING]);
    expect(sentence(es).text).toBe('Kopfschmerz morgens leicht, nur Morgen eingetragen.');
    expect(sentence([entry(at(3, 7), { Kopfschmerz: 0 })]).text).toBe('Ohne Beschwerden, nur Morgen eingetragen.');
    expect(sentence(es, '2026-12-03', {}, '2026-12-03').parts).toEqual(['Kopfschmerz morgens leicht']);
  });

  it('nur Morgen eingetragen: eine Aktivität am Morgen bleibt im Satz (L4)', () => {
    const es = [entry(at(3, 7, 30), { Kopfschmerz: 1 }), entry(at(3, 9), {}, { activity: { name: 'Skifahren', minutes: 120 } })];
    expect(sentence(es).text).toBe('Kopfschmerz morgens leicht, 2 Std Skifahren, nur Morgen eingetragen.');
    const only = [entry(at(3, 9), {}, { activity: { name: 'Skifahren', minutes: 120 } })];
    expect(sentence(only).text).toBe('2 Std Skifahren, nur Morgen eingetragen.');
  });

  it('Aktivität mit Dauer als Besonderes', () => {
    const es = [entry(at(3, 10), {}, { activity: { name: 'Skifahren', minutes: 120 } }), entry(at(3, 18), { Kopfschmerz: 0 })];
    const s = sentence(es);
    expect(s.parts).toEqual(['ohne Beschwerden', '2 Std Skifahren']);
    expect(s.text).toBe('Ohne Beschwerden, 2 Std Skifahren.');
  });

  it('Tageswechsel um 04:00: ein Eintrag um 02:00 gehört zum Vortag, nachts', () => {
    const es = [entry(at(3, 20), { Kopfschmerz: 0 }), entry(at(4, 2), { Kopfschmerz: 2 })];
    expect(sentence(es, '2026-12-03').parts).toContain('Kopfschmerz nachts mittel');
    expect(sentence(es, '2026-12-04', {}, '2026-12-05').empty).toBe(true);
  });

  it('Health-Schlaf geht vor dem Tagebuch-Schlaf; ohne Health zählt die Tageskarte', () => {
    const days = { '2026-12-03': { sleepHours: 5 } };
    expect(sentence([], '2026-12-03', { days }).parts).toEqual(['Kurz geschlafen (5 h)']);
    const health = { '2026-12-03': { date: '2026-12-03', sleepHours: 8, source: 'health' as const } };
    expect(sentence([], '2026-12-03', { days, health }).parts).toEqual(['Gut geschlafen (8 h)']);
  });

  it('Schlafqualität bestimmt das Wort, die Dauer steht dabei', () => {
    const es = [entry(at(3, 7), { Schlafqualität: 1 })];
    expect(sentence(es, '2026-12-03', { days: { '2026-12-03': { sleepHours: 8 } } }, '2026-12-03').parts[0]).toBe('Schlecht geschlafen (8 h)');
  });

  it('Körperkarte zählt wie eine Beschwerde (stärkste zuerst)', () => {
    const es = [
      entry(at(3, 9), { Kopfschmerz: 0.5 }, { body: [{ region: 'knie-l', feature: 'schmerz', score: 8, level: 3 }] as Entry['body'] }),
    ];
    const s = sentence(es, '2026-12-03', {}, '2026-12-03');
    expect(s.parts[0]).toMatch(/^Knie links · Schmerz morgens stark \(\+1 weitere\)$/);
  });

  it('nur Tageswerte (z. B. Befinden) ohne Einträge', () => {
    expect(sentence([], '2026-12-03', { days: { '2026-12-03': { mood: 4 } } }).text).toBe('Nur Tageswerte eingetragen.');
  });

  it('Hilfen: Tageszeit und Stunden', () => {
    expect([5, 12, 15, 20, 2].map(partOfDay)).toEqual(['morgens', 'mittags', 'nachmittags', 'abends', 'nachts']);
    expect([7.5, 5, 6.3, 6.8].map(hoursText)).toEqual(['7½', '5', '6½', '7']);
  });
});
