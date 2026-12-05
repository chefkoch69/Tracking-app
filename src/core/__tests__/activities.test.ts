import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_PRESETS,
  activityEnd,
  activityEntry,
  activityIcon,
  activityNames,
  activitySummary,
  activityText,
  cleanActivity,
  dayActivities,
  ACTIVITY_WHEEL_START,
  defaultActivityStart,
  durationText,
  endActivity,
  endedNowStart,
  finishActivity,
  isActivityOnly,
  minutesBetween,
  presetOf,
  runningActivities,
  withActivity,
} from '../diary/activities';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { fieldByLabel } from '../fields/labels';
import { complaintLevelsByDay, dayOverview } from '../diary/overview';
import { verlaufIndex } from '../analysis/verlauf';
import { daySummary } from '../diary/feedback';
import { entryStory } from '../diary/story';
import { diaryDay } from '../model/dates';
import type { AppData, Entry } from '../model/types';

/** D-030 – nur synthetische Aktivitäten. */
const main = () => trackerFromTemplate(TEMPLATES.find((t) => t.key === 'now')!);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const act = (id: string, ts: string, name: string, extra: Partial<Entry['activity']> = {}): Entry => ({ id, trackerId: 't', timestamp: ts, values: {}, activity: { name, ...extra } });

describe('Vorschläge und Namen (D-030)', () => {
  it('feste Reihenfolge, Skifahren zuerst, Bewegung markiert', () => {
    expect(ACTIVITY_PRESETS.map((p) => p.label).slice(0, 3)).toEqual(['Skifahren', 'Spazieren', 'Radfahren']);
    expect(ACTIVITY_PRESETS.filter((p) => p.move).length).toBe(8);
    expect(presetOf('skifahren')?.icon).toBe('ski');
    expect(activityIcon('Langlauf')).toBe('walk');
  });
  it('eigene Namen zuerst (häufigste, dann zuletzt), ohne Doppelte, nur 180 Tage', () => {
    const now = new Date(2026, 11, 4, 12);
    const es = [
      act('a', at(1, 10), 'Langlauf'),
      act('b', at(2, 10), 'langlauf '),
      act('c', at(3, 10), 'Rodeln'),
      act('d', at(3, 11), 'Skifahren'),
      act('e', new Date(2026, 4, 1).toISOString(), 'Tennis'),
    ];
    const names = activityNames(es, now);
    expect(names.slice(0, 3)).toEqual(['langlauf', 'Skifahren', 'Rodeln']);
    expect(names).not.toContain('Tennis');
    expect(names.filter((n) => n.toLowerCase() === 'skifahren')).toHaveLength(1);
    expect(names).toHaveLength(8);
  });
  it('Dauer als Text', () => {
    expect([15, 60, 90, 120, 125, 180].map(durationText)).toEqual(['15 Min', '1 Std', '1½ Std', '2 Std', '2 Std 5 Min', '3 Std']);
  });
});

describe('Zeiten (D-030)', () => {
  it('bis-Uhrzeit: über Mitternacht, höchstens 16 Std', () => {
    expect(minutesBetween(new Date(2026, 11, 3, 22, 0), '01:00')).toBe(180);
    expect(minutesBetween(new Date(2026, 11, 3, 10, 0), '13:00')).toBe(180);
    expect(minutesBetween(new Date(2026, 11, 3, 10, 0), '09:00')).toBeNull();
    expect(minutesBetween(new Date(2026, 11, 3, 10, 0), 'xx')).toBeNull();
  });
  it('läuft noch: Ende = jetzt, höchstens 16 Std; Beenden entfernt ongoing', () => {
    const e = act('r', at(4, 10, 15), 'Spazieren', { ongoing: true });
    const now = new Date(2026, 11, 4, 12, 20);
    expect(activityEnd(e, now)).toMatchObject({ ongoing: true, capped: false });
    expect(activityEnd(e, now).end.getTime()).toBe(now.getTime());
    const late = new Date(2026, 11, 5, 9, 0);
    const capped = activityEnd(e, late);
    expect(capped.capped).toBe(true);
    expect(capped.end.getTime() - new Date(e.timestamp).getTime()).toBe(16 * 3600e3);
    expect(runningActivities([e, act('x', at(4, 8), 'Arbeit', { minutes: 30 })], now).map((x) => x.id)).toEqual(['r']);
    expect(runningActivities([e], late)).toEqual([]);
    const ended = endActivity(e, now);
    expect(ended.activity).toEqual({ name: 'Spazieren', minutes: 125 });
    expect('ongoing' in ended.activity!).toBe(false);
    expect(activityEnd(ended, late).end.getTime()).toBe(new Date(e.timestamp).getTime() + 125 * 60000);
  });
  it('Beenden im Formular: Notiz, Anstrengung und Ort bleiben, Ende höchstens 16 Std nach dem Beginn', () => {
    const t = main();
    const e = act('s', at(1, 10), 'Skifahren', { ongoing: true });
    // was im Formular geändert wurde, kommt zuerst dazu – dann das Ende
    const edited = withActivity(t, e, { name: 'Skifahren', ongoing: true, effort: 'hard', place: 'outdoor', note: 'Neuschnee' });
    const late = finishActivity(edited, new Date(2026, 11, 3, 10, 0));
    expect(late.activity).toEqual({ name: 'Skifahren', minutes: 16 * 60, effort: 'hard', place: 'outdoor', note: 'Neuschnee' });
    expect('ongoing' in late.activity!).toBe(false);
    const soon = finishActivity(edited, new Date(2026, 11, 1, 13, 0));
    expect(soon.activity).toMatchObject({ minutes: 180, note: 'Neuschnee', effort: 'hard' });
    // Beginn in der Zukunft: nie negativ
    expect(finishActivity(edited, new Date(2026, 11, 1, 9, 0)).activity?.minutes).toBe(1);
  });
  it('nachgetragen „gerade zu Ende“: Beginn = jetzt − Dauer, nicht vor 04:00 (T6)', () => {
    const now = new Date(2026, 11, 4, 15, 2);
    const s = endedNowStart('2026-12-04', now, 180)!;
    expect([s.getHours(), s.getMinutes()]).toEqual([12, 0]);
    expect(endedNowStart('2026-12-04', new Date(2026, 11, 4, 5, 0), 120)).toBeNull();
  });
  it('vorbelegter Beginn: heute jetzt (5 Min), Uhrzeit am Tag, früherer Tag leer (D-039 (4)), vor 4 Uhr nächster Kalendertag', () => {
    const now = new Date(2026, 11, 4, 14, 23);
    expect(defaultActivityStart(diaryDay(now), now)!.getMinutes()).toBe(20);
    // Review K1: früherer Tag ohne Uhrzeit – kein erfundenes 12:00; erst ein Tipp aufs Rad setzt den Startwert sichtbar
    expect(defaultActivityStart('2026-12-01', now)).toBeNull();
    expect(ACTIVITY_WHEEL_START).toBe('12:00');
    const night = defaultActivityStart('2026-12-01', now, '01:30')!;
    expect([night.getDate(), night.getHours(), night.getMinutes()]).toEqual([2, 1, 30]);
    expect(diaryDay(night)).toBe('2026-12-01');
  });
});

describe('Eintrag und Bewegung (D-030)', () => {
  it('Bewegung nur bei Bewegungs-Vorschlägen und nur, wenn die Auswahl existiert', () => {
    const t = main();
    const ev = fieldByLabel(t, 'Was ist passiert?')!;
    const ski = activityEntry(t, { timestamp: at(4, 10), activity: { name: ' Skifahren ', minutes: 180, effort: 'hard', place: 'outdoor' } })!;
    expect(ski.activity).toEqual({ name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor' });
    expect(ski.values[ev.id]).toEqual(['Bewegung']);
    expect(ski.trackerId).toBe(t.id);
    const work = activityEntry(t, { timestamp: at(4, 10), activity: { name: 'Arbeit', minutes: 60 } })!;
    expect(work.values).toEqual({});
    const noEvent = { ...t, fields: t.fields.filter((f) => f.id !== ev.id) };
    expect(activityEntry(noEvent, { timestamp: at(4, 10), activity: { name: 'Skifahren' } })!.values).toEqual({});
    expect(activityEntry(t, { timestamp: at(4, 10), activity: { name: '  ' } })).toBeUndefined();
  });
  it('Ändern: Bewegung neu bestimmt, andere Ereignisse bleiben', () => {
    const t = main();
    const ev = fieldByLabel(t, 'Was ist passiert?')!;
    const ski = activityEntry(t, { timestamp: at(4, 10), activity: { name: 'Skifahren', minutes: 60 } })!;
    const withStress = { ...ski, values: { ...ski.values, [ev.id]: ['Bewegung', 'Stress'] } };
    const work = withActivity(t, withStress, { name: 'Arbeit', minutes: 60 });
    expect(work.values[ev.id]).toEqual(['Stress']);
    const back = withActivity(t, work, { name: 'Wandern', minutes: 90 }, at(4, 11));
    expect(back.values[ev.id]).toEqual(['Stress', 'Bewegung']);
    expect(back.timestamp).toBe(at(4, 11));
    // ohne gültigen Namen bleibt alles, wie es war
    expect(withActivity(t, back, { name: '' })).toBe(back);
    const plain = activityEntry(t, { timestamp: at(4, 10), activity: { name: 'Arbeit' } })!;
    expect(withActivity(t, plain, { name: 'Haushalt' }).values).toEqual({});
  });
  it('säubern: Grenzen, feste Werte, läuft noch nur ohne Dauer, Notiz', () => {
    expect(cleanActivity({ name: 'X', minutes: 0 })).toEqual({ name: 'X' });
    expect(cleanActivity({ name: 'X', minutes: 2000 })).toEqual({ name: 'X' });
    expect(cleanActivity({ name: 'X', minutes: 44.6, ongoing: true })).toEqual({ name: 'X', minutes: 45 });
    expect(cleanActivity({ name: 'X', ongoing: true })).toEqual({ name: 'X', ongoing: true });
    expect(cleanActivity({ name: 'X', effort: 'extrem' as never, place: 'mond' as never })).toEqual({ name: 'X' });
    expect(cleanActivity({ name: 'X', note: '   ' })).toEqual({ name: 'X' });
    expect(cleanActivity({ name: 'X', note: 'a'.repeat(1200) })!.note).toHaveLength(1000);
    expect(cleanActivity(undefined)).toBeUndefined();
  });
  it('Text, Zusammenfassung und Tageszeile', () => {
    expect(activityText({ name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor', note: 'Neuschnee' })).toBe('Skifahren · 3 Std · anstrengend · draußen');
    expect(activityText({ name: 'Skifahren', note: 'Neuschnee' }, { withNote: true })).toBe('Skifahren · „Neuschnee“');
    expect(activityText({ name: 'Spazieren', ongoing: true }, { start: new Date(2026, 11, 4, 10, 15) })).toBe('Spazieren · läuft seit 10:15');
    const es = [act('a', at(2, 10), 'Skifahren', { minutes: 180 }), act('b', at(3, 10), 'Skifahren', { minutes: 120 }), act('c', at(3, 15), 'Spazieren', { minutes: 30 }), act('d', at(10, 15), 'Spazieren', { minutes: 30 })];
    expect(activitySummary(es, '2026-12-01', '2026-12-04')).toEqual([
      { name: 'Skifahren', count: 2, minutes: 300 },
      { name: 'Spazieren', count: 1, minutes: 30 },
    ]);
    expect(dayActivities([es[2], es[1], act('e', at(3, 16), 'Radfahren', { ongoing: true })])).toEqual(['Skifahren 2 Std', 'Spazieren 30 Min', 'Radfahren (läuft)']);
  });
});

describe('Nur eine Aktivität ist kein „ohne Beschwerden“ (D-030)', () => {
  const t = main();
  const ski = activityEntry(t, { timestamp: at(4, 10), activity: { name: 'Skifahren', minutes: 180 } })!;
  const kopf = fieldByLabel(t, 'Kopfschmerz')!;
  const data: AppData = { version: 1, trackers: [t], reminders: {}, entries: [ski] };
  it('isActivityOnly', () => {
    expect(isActivityOnly(ski)).toBe(true);
    expect(isActivityOnly({ ...ski, values: { ...ski.values, [kopf.id]: 1 } })).toBe(false);
    expect(isActivityOnly({ ...ski, activity: undefined })).toBe(false);
  });
  it('Tagesübersicht, Verlauf und Tageszeile', () => {
    expect(complaintLevelsByDay(t, data.entries).has('2026-12-04')).toBe(false);
    expect(dayOverview(data, t, '2026-12-04').worst).toBeUndefined();
    expect(verlaufIndex(data, '2026-12-01', '2026-12-04').days.get('2026-12-04')?.tracked ?? false).toBe(false);
    const s = daySummary([t], data.entries, '2026-12-04');
    expect(s.activities).toEqual(['Skifahren 3 Std']);
    expect(s.activityOnly).toBe(1);
    // mit Beschwerde zählt der Tag wie immer
    const both = { ...data, entries: [ski, { id: 'k', trackerId: t.id, timestamp: at(4, 14), values: { [kopf.id]: 0 } }] };
    expect(verlaufIndex(both, '2026-12-01', '2026-12-04').days.get('2026-12-04')?.tracked).toBe(true);
  });
  it('Mein Tag: Titel ist die Aktivität, Notiz darunter', () => {
    const s = entryStory(t, { ...ski, activity: { name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor', note: 'Neuschnee' } });
    expect(s.title).toBe('Skifahren · 3 Std · anstrengend · draußen');
    expect(s.icon).toBe('ski');
    expect(s.note).toBe('Neuschnee');
    expect(s.symptoms).toEqual([]);
  });
});
