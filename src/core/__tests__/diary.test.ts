import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { entryStory } from '../diary/story';
import { weekReview } from '../diary/week';
import { parseHealthText } from '../diary/health';
import type { Entry, FieldValue } from '../model/types';

const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
let n = 0;
const entry = (ts: string, vals: Record<string, FieldValue>): Entry => ({
  id: `e${n++}`, trackerId: t.id, timestamp: new Date(ts).toISOString(),
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [id(l), v])),
});

describe('Eintrag als lesbare Zeile', () => {
  it('Essen mit Getränk als Titel', () => {
    const s = entryStory(t, entry('2026-11-24T08:00', { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Apfel, Joghurt', 'Was getrunken?': 'Kaffee' }));
    expect(s.icon).toBe('🍽');
    expect(s.title).toBe('Gegessen: Apfel, Joghurt · Getrunken: Kaffee');
    expect(s.facts).toEqual([]);
  });
  it('Beschwerden mit Details, keine-Angaben getrennt', () => {
    const s = entryStory(t, entry('2026-11-24T14:00', { Bauchschmerz: 2, 'Art der Bauchschmerzen': ['krampfartig'], Übelkeit: 0, Stuhlgang: 3 }));
    expect(s.icon).toBe('🤕');
    expect(s.symptoms[0].label).toBe('Bauchschmerz');
    expect(s.symptoms[0].details).toEqual(['krampfartig']);
    expect(s.none).toEqual(['Übelkeit']);
    expect(s.facts[0]).toMatch(/^Stuhlgang: 3/);
  });
  it('Morgen mit Schlaf (heißt wie der Knopf beim Eintragen)', () => {
    const s = entryStory(t, entry('2026-11-24T06:30', { 'Was ist passiert?': ['aufgestanden'], Schlafqualität: 4 }));
    expect(s.title).toBe('Morgen');
    expect(s.facts[0]).toMatch(/^Schlaf: 4/);
  });
});

describe('Wochenrückblick', () => {
  it('vergleicht mit denselben Tagen der Vorwoche', () => {
    const es = [
      entry('2026-11-16T10:00', { Bauchschmerz: 2 }),
      entry('2026-11-17T10:00', { Bauchschmerz: 3 }),
      entry('2026-11-18T10:00', { Bauchschmerz: 1 }),
      entry('2026-11-23T10:00', { Bauchschmerz: 1 }),
      entry('2026-11-24T10:00', { Bauchschmerz: 0 }),
      entry('2026-11-25T10:00', { Kopfschmerz: 2 }),
    ];
    const r = weekReview([t], es, new Date('2026-11-25T18:00'), { '2026-11-23': { mood: 2 }, '2026-11-24': { mood: 4 } });
    expect(r.from).toBe('2026-11-23');
    expect(r.span).toBe(3);
    expect(r.logged).toBe(3);
    const belly = r.symptoms.find((s) => s.label === 'Bauchschmerz')!;
    expect([belly.days, belly.prevDays, belly.direction]).toEqual([1, 3, 'better']);
    expect(r.symptoms.find((s) => s.label === 'Kopfschmerz')!.direction).toBe('worse');
    expect(r.mood).toBe(3);
    expect(r.best).toBe('2026-11-24');
  });
});

describe('Kurzbefehl: Datumsformate vom iPhone', () => {
  it('liest die Aufwachzeit aus deutschen Datumsangaben', () => {
    for (const w of ['25.11.2026, 06:42', '25.11.26, 06:42', '25. Nov. 2026 um 06:42', '06:42', '6.42'])
      expect(parseHealthText(JSON.stringify({ wake: w }))[0].wake).toBe('06:42');
  });
});

import { correctText } from '../diary/autocorrect';
describe('Einträge ausbessern', () => {
  it('korrigiert Diktier- und Tippfehler', () => {
    expect(correctText('Brathuhn, Mod Kartoffeln')).toBe('Brathuhn mit Kartoffeln');
    expect(correctText('brathuhn mod kartofeln')).toBe('Brathuhn mit Kartoffeln');
    expect(correctText('Brathuhn MOT Kartoffeln')).toBe('Brathuhn mit Kartoffeln');
    expect(correctText('2 scheiben brot mit kaese unt marmelade')).toBe('2 Scheiben Brot mit Käse und Marmelade');
    expect(correctText('kafee, 0,5 l wasser')).toBe('Kaffee, 0,5 l Wasser');
    expect(correctText('ibuprofen 400 mg')).toBe('Ibuprofen 400 mg');
    expect(correctText('Aökohol')).toBe('Alkohol');
    expect(correctText('30 zropfen')).toBe('30 Tropfen');
  });
  it('lässt Richtiges und Unbekanntes in Ruhe', () => {
    expect(correctText('Reis mit Eis')).toBe('Reis mit Eis');
    expect(correctText('Omas Spezialauflauf')).toBe('Omas Spezialauflauf');
    expect(correctText('Linsensuppe, Tee')).toBe('Linsensuppe, Tee');
  });
});

import { checkinForHour, dayCheckins } from '../diary/moments';
describe('Drei feste Einträge pro Tag', () => {
  it('findet Morgen, Mittag und Abend am Ereignis', () => {
    const es = [
      entry('2026-11-26T06:40', { 'Was ist passiert?': ['aufgestanden'], 'Nase zu': 2 }),
      entry('2026-11-26T09:00', { 'Was gegessen?': 'Brot' }),
      entry('2026-11-26T13:00', { 'Was ist passiert?': ['Mittags-Check'], Bauchschmerz: 1 }),
    ];
    const c = dayCheckins(t, es, '2026-11-26');
    expect(c.morning?.id).toBe(es[0].id);
    expect(c.midday?.id).toBe(es[2].id);
    expect(c.evening).toBeUndefined();
    expect([checkinForHour(7), checkinForHour(13), checkinForHour(21)]).toEqual(['morning', 'midday', 'evening']);
  });
});

import { entryDay } from '../model/dates';
describe('Tagebuch-Tag bis 4 Uhr früh', () => {
  it('Einträge nach Mitternacht gehören zum Vortag', () => {
    expect(entryDay(new Date('2026-11-27T00:46').toISOString())).toBe('2026-11-26');
    expect(entryDay(new Date('2026-11-27T03:59').toISOString())).toBe('2026-11-26');
    expect(entryDay(new Date('2026-11-27T04:00').toISOString())).toBe('2026-11-27');
    const late = entry('2026-11-27T00:46', { 'Was ist passiert?': ['schlafen gegangen'] });
    expect(dayCheckins(t, [late], '2026-11-26').evening?.id).toBe(late.id);
  });
});

import { parseZeppExport } from '../diary/zeppImport';
describe('Zepp-Export', () => {
  it('liest Schlaf, Schritte und Ruhepuls', () => {
    const r = parseZeppExport([
      { name: 'SLEEP/SLEEP_1.csv', text: 'date,deepSleepTime,shallowSleepTime,wakeTime,start,stop,REMTime,naps\n2026-11-29,160,365,5,2026-11-29 22:23:00+0000,2026-11-30 09:24:00+0000,131,\n' },
      { name: 'ACTIVITY/ACTIVITY_1.csv', text: 'date,steps,distance,runDistance,calories\n2026-11-29,6512,4800,0,210\n' },
      { name: 'HEARTRATE_AUTO/HEARTRATE_AUTO_1.csv', text: 'date,time,heartRate\n2026-11-30,02:10,46\n2026-11-30,03:10,48\n2026-11-30,12:00,80\n' },
    ]);
    const mon = r.days.find((d) => d.date === dayKeyOf('2026-11-30T09:24:00Z'))!;
    expect(mon.sleepHours).toBeCloseTo(10.93, 1);
    expect(mon.wake).toBe(clock('2026-11-30T09:24:00Z'));
    expect(mon.restingHr).toBe(46);
    expect(r.days.find((d) => d.date === '2026-11-29')!.steps).toBe(6512);
    expect([r.sleepNights, r.stepDays]).toEqual([1, 1]);
  });
});
function dayKeyOf(iso: string) { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function clock(iso: string) { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

import { parseShortcutDate } from '../diary/healthSamples';
describe('Kurzbefehl: Rohdaten mehrerer Tage', () => {
  it('liest Datumsformate', () => {
    const iso = parseShortcutDate('2026-11-30T10:24:00+01:00')!;
    expect(iso.toISOString()).toBe('2026-11-30T09:24:00.000Z');
    const en = parseShortcutDate('Nov 30, 2026 at 10:24 AM')!;
    expect([en.getDate(), en.getHours(), en.getMinutes()]).toEqual([30, 10, 24]);
    const de = parseShortcutDate('30.11.2026, 22:05')!;
    expect([de.getMonth(), de.getHours()]).toEqual([10, 22]);
  });
  it('macht aus Schlafphasen Nächte und füllt mehrere Tage nach', () => {
    const lines = [
      // Nacht 27./28.: Phasen vom Armband
      'S|Nov 27, 2026 at 11:40 PM|Nov 28, 2026 at 3:00 AM|Core|Zepp Life',
      'S|Nov 28, 2026 at 3:00 AM|Nov 28, 2026 at 4:30 AM|Deep|Zepp Life',
      'S|Nov 28, 2026 at 4:30 AM|Nov 28, 2026 at 4:35 AM|Awake|Zepp Life',
      'S|Nov 28, 2026 at 4:35 AM|Nov 28, 2026 at 7:50 AM|REM|Zepp Life',
      'S|Nov 28, 2026 at 1:00 PM|Nov 28, 2026 at 1:40 PM|Core|Zepp Life', // Nickerchen
      // Nacht 29./30.
      'S|Nov 29, 2026 at 11:23 PM|Nov 30, 2026 at 10:24 AM|Asleep|Zepp Life',
      'S|Nov 29, 2026 at 11:00 PM|Nov 30, 2026 at 10:40 AM|In Bed|iPhone',
      // Schritte: Armband und iPhone → nicht doppelt
      'T|Nov 28, 2026 at 9:00 AM|Nov 28, 2026 at 10:00 AM|3.000|Zepp Life',
      'T|Nov 28, 2026 at 12:00 PM|Nov 28, 2026 at 1:00 PM|2,500|Zepp Life',
      'T|Nov 28, 2026 at 9:00 AM|Nov 28, 2026 at 10:00 AM|2800|iPhone',
    ].join('\n');
    const days = parseHealthText(lines);
    const d28 = days.find((d) => d.date === '2026-11-28')!;
    expect(d28.wake).toBe('07:50');
    expect(d28.sleepStart).toBe('23:40');
    expect(d28.sleepHours).toBeCloseTo(8.08, 1);
    expect(d28.steps).toBe(5500);
    const d30 = days.find((d) => d.date === '2026-11-30')!;
    expect([d30.wake, d30.sleepHours]).toEqual(['10:24', 11.02]);
  });
});

import { sampleKind } from '../diary/healthSamples';
describe('Kurzbefehl: Ruhepuls, HRV, Training, Gewicht', () => {
  it('liest britisches und deutsches Datum mit 24 Stunden', () => {
    const uk = parseShortcutDate('4 Dec 2026 at 06:49')!;
    expect([uk.getMonth(), uk.getDate(), uk.getHours(), uk.getMinutes()]).toEqual([11, 4, 6, 49]);
    const de = parseShortcutDate('4. Dez. 2026 um 06:49')!;
    expect([de.getMonth(), de.getDate(), de.getHours()]).toEqual([11, 4, 6]);
  });
  it('erkennt Buchstaben und Typnamen', () => {
    expect(['S', 'Sleep', 'Schlafanalyse', 'Steps', 'Schritte', 'Resting Heart Rate', 'Ruheherzfrequenz', 'Heart Rate Variability', 'Heart Rate', 'Exercise Minutes', 'Trainingsminuten', 'Active Energy', 'Weight', 'Gewicht', 'Runny Nose'].map(sampleKind))
      .toEqual(['S', 'S', 'S', 'T', 'T', 'R', 'R', 'V', 'H', 'E', 'E', 'A', 'W', 'W', null]);
  });
  it('übernimmt HRV, Ruhepuls, Trainingsminuten und Gewicht je Tag', () => {
    const lines = [
      'V|4 Dec 2026 at 03:10|4 Dec 2026 at 03:11|40|Zepp Life',
      'V|4 Dec 2026 at 05:10|4 Dec 2026 at 05:11|50|Zepp Life',
      'R|4 Dec 2026 at 00:00|4 Dec 2026 at 23:59|52|Zepp Life',
      'H|4 Dec 2026 at 03:00|4 Dec 2026 at 03:00|60|Zepp Life',
      'E|4 Dec 2026 at 10:00|4 Dec 2026 at 10:20|20|Zepp Life',
      'E|4 Dec 2026 at 17:00|4 Dec 2026 at 17:15|15|Zepp Life',
      'E|4 Dec 2026 at 17:00|4 Dec 2026 at 17:10|10|iPhone',
      'A|4 Dec 2026 at 17:00|4 Dec 2026 at 17:10|123,4|Zepp Life',
      'W|4 Dec 2026 at 07:00|4 Dec 2026 at 07:00|72,5|Waage',
      'W|4 Dec 2026 at 20:00|4 Dec 2026 at 20:00|73.1|Waage',
      'Resting Heart Rate|3 Dec 2026 at 00:00|3 Dec 2026 at 23:59|55|Zepp Life',
    ].join('\n');
    const days = parseHealthText(lines);
    const d4 = days.find((d) => d.date === '2026-12-04')!;
    expect(d4).toMatchObject({ hrv: 45, restingHr: 52, exerciseMin: 35, activeKcal: 123, weight: 73.1 });
    expect(days.find((d) => d.date === '2026-12-03')!.restingHr).toBe(55);
  });
});

import { observationsOf, regionStats } from '../body/observations';
describe('Körperkarte: ein System mit dem Tagebuch', () => {
  it('leitet Körperstellen aus Kälte, Kopf und Bauch ab und nimmt direkte Einträge dazu', () => {
    const e1 = entry('2026-11-30T09:00', { Kälteempfinden: 2, 'Wo kalt?': ['Zehen'], 'Kälte – welche Seite?': 'rechts kälter' });
    const e2 = entry('2026-11-30T12:00', { Bauchschmerz: 1, Lokalisation: ['1', '6'] });
    const e3 = { ...entry('2026-11-30T13:00', {}), body: [{ region: 'knie-l', feature: 'schmerz', level: 2, context: ['nach Sport'] }] };
    const obs = observationsOf([t], [e1, e2, e3]);
    // „rechts kälter“: beide Seiten kalt, rechts stärker (Durchsicht 02.12.)
    expect(obs.map((o) => `${o.region}:${o.feature}`).sort()).toEqual(['knie-l:schmerz', 'oberbauch:schmerz', 'zehen-l:kaelte', 'zehen-r:kaelte']);
    const pain = regionStats(obs, { feature: 'schmerz' });
    expect(Object.keys(pain).sort()).toEqual(['knie-l', 'oberbauch']);
    expect(pain['knie-l'].max).toBe(2);
  });
});

import { defaultCheckin } from '../diary/moments';
describe('Heute öffnet morgens den Morgen (Rückmeldung 02.12.)', () => {
  it('spät aufgestanden: bis 15 Uhr zuerst der Morgen, solange er fehlt', () => {
    expect(defaultCheckin(11, {})).toBe('morning');
    expect(defaultCheckin(14, {})).toBe('morning');
    expect(defaultCheckin(11, { morning: {} })).toBe('midday');
    expect(defaultCheckin(15, {})).toBe('midday');
    expect(defaultCheckin(20, {})).toBe('evening');
    expect(defaultCheckin(2, {})).toBe('evening');
  });
});
