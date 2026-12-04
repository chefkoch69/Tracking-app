import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOUR_PX } from '../diary/dayTimeline';
import {
  AUTOSCROLL_MAX,
  EDGE_PX,
  changeText,
  draftDayNote,
  draftFromDraw,
  draftFromTap,
  draftMove,
  draftResize,
  dragLabel,
  dstNote,
  edgeScroll,
  edgeZone,
  entryBounds,
  moveEntry,
  resizeActivity,
  resizeBy,
  retimeDraft,
  retimeEntry,
  UNDO_CHANGED,
  UNDO_GONE,
  UNDO_NOT_REMOVED,
  sameTimes,
  setActivityEnd,
  shiftEntry,
  snap,
  undoAddBlocked,
  undoFields,
  undoTimes,
  yToTime,
  type DragResult,
} from '../diary/timelineDrag';
import { baseOf, mergeData } from '../model/syncMerge';
import { entryDay } from '../model/dates';
import type { AppData, Entry } from '../model/types';

/**
 * D-034 Tagesansicht ziehen – reine Rechnung, nur synthetische Einträge.
 * Rechnet in der Zeitzone des Eigentümers (Umstellungstage 29.03. und 25.10.2026).
 */
const prevTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Berlin';
});
afterAll(() => {
  if (prevTz === undefined) delete process.env.TZ;
  else process.env.TZ = prevTz;
});

const MIN = 60e3;
const ms = (d: number, h: number, m = 0, mo = 12) => new Date(2026, mo - 1, d, h, m).getTime();
const ts = (d: number, h: number, m = 0, mo = 12) => new Date(2026, mo - 1, d, h, m).toISOString();
const point = (id: string, timestamp: string, extra: Partial<Entry> = {}): Entry => ({ id, trackerId: 't1', timestamp, values: { f1: 2 }, ...extra });
const act = (id: string, timestamp: string, a: Partial<NonNullable<Entry['activity']>>, extra: Partial<Entry> = {}): Entry => ({
  id,
  trackerId: 't1',
  timestamp,
  values: { ev: ['Bewegung'] },
  activity: { name: 'Skifahren', ...a },
  ...extra,
});
/** „jetzt“ für vergangene Tage: 04.12., 15 Uhr (nach dem Umstellen der Zeitzone gerechnet) */
let LATER: Date;
beforeAll(() => {
  LATER = new Date(2026, 11, 4, 15, 0);
});
const ok = (r: DragResult | null): DragResult => {
  expect(r).not.toBeNull();
  return r!;
};
const keysSubset = (out: Entry, input: Entry) => {
  for (const k of Object.keys(out)) expect(Object.keys(input)).toContain(k);
};

describe('Raster und Pixel', () => {
  it('snap rundet bzw. rundet ab auf 15 Min (lokal)', () => {
    expect(snap(ms(1, 13, 37))).toBe(ms(1, 13, 30));
    expect(snap(ms(1, 13, 38))).toBe(ms(1, 13, 45));
    expect(snap(ms(1, 13, 52), 'floor')).toBe(ms(1, 13, 45));
    expect(snap(ms(1, 14, 0))).toBe(ms(1, 14, 0));
  });
  it('yToTime ist linear in echten ms und bleibt auf der Achse', () => {
    const tl = { from: ms(1, 4), to: ms(2, 4) };
    expect(yToTime(tl, 6 * HOUR_PX)).toBe(ms(1, 10));
    expect(yToTime(tl, -50)).toBe(tl.from);
    expect(yToTime(tl, 99999)).toBe(tl.to);
  });
});

describe('Verschieben (moveEntry)', () => {
  it('unter einer halben Stufe bleibt alles; 13:37 + 30 Min = 14:00; nur timestamp ändert sich', () => {
    const e = point('k1', ts(1, 13, 37), { updatedAt: '2026-12-01T13:40:00.000Z', symptomDetails: { f1: { note: 'beim Bücken' } } });
    expect(moveEntry(e, 7 * MIN, LATER)).toBeNull();
    expect(moveEntry(e, -7 * MIN, LATER)).toBeNull();
    const r = ok(moveEntry(e, 30 * MIN, LATER));
    expect(r.start).toBe(ms(1, 14, 0));
    expect(r.entry.timestamp).toBe(ts(1, 14, 0));
    expect(r.entry.id).toBe('k1');
    expect({ ...r.entry, timestamp: e.timestamp }).toEqual(e);
    keysSubset(r.entry, e);
  });
  it('dieselbe Zeit nach dem Runden = keine Änderung', () => {
    expect(moveEntry(point('k', ts(1, 14, 0)), 8 * MIN, LATER)).toEqual(expect.objectContaining({ start: ms(1, 14, 15) }));
    // schon an der Grenze (jetzt): nichts zu ändern
    expect(moveEntry(point('k', ts(2, 15, 0)), 30 * MIN, new Date(2026, 11, 2, 15, 0))).toBeNull();
  });
  it('Grenzen: frühestens 04:00, spätestens 03:45 am nächsten Morgen (eigener Tagebuch-Tag)', () => {
    const r = ok(moveEntry(point('k', ts(1, 5, 0)), -3 * 3600e3, LATER));
    expect(r).toMatchObject({ start: ms(1, 4, 0), clamp: 'dayStart' });
    // Eintrag vom Vorabend (30.11. 23:30) bleibt beim 30.11.: höchstens bis 03:45
    const eve = point('v', ts(30, 23, 30, 11));
    const r2 = ok(moveEntry(eve, 6 * 3600e3, LATER));
    expect(r2).toMatchObject({ start: ms(1, 3, 45), clamp: 'dayEnd' });
    expect(entryDay(r2.entry.timestamp)).toBe('2026-11-30');
    expect(dragLabel(r2.start, r2.end, r2.clamp)).toBe('bis 03:45 · gehört zu gestern');
  });
  it('heute: ein Zeitpunkt höchstens jetzt, eine beendete Aktivität endet höchstens jetzt', () => {
    const now = new Date(2026, 11, 2, 15, 7);
    const r = ok(moveEntry(point('k', ts(2, 13, 30)), 3 * 3600e3, now));
    expect(r).toMatchObject({ start: ms(2, 15, 7), clamp: 'now' });
    expect(dragLabel(r.start, r.end, r.clamp)).toBe('15:07 · spätestens jetzt');
    const ski = act('s', ts(2, 10, 0), { minutes: 180 });
    const r2 = ok(moveEntry(ski, 3 * 3600e3, now));
    expect(r2.end).toBe(ms(2, 15, 7));
    expect(r2.start).toBe(ms(2, 12, 7));
    expect(r2.clamp).toBe('now');
    expect(entryBounds(ski, now)).toMatchObject({ min: ms(2, 4), max: ms(2, 12, 7), cause: 'now' });
  });
  it('laufende Aktivität: Verschieben behält „läuft noch“, Beginn höchstens jetzt', () => {
    const now = new Date(2026, 11, 2, 15, 0);
    const run = act('r', ts(2, 13, 0), { ongoing: true });
    const r = ok(moveEntry(run, 30 * MIN, now));
    expect(r.entry.activity).toEqual({ name: 'Skifahren', ongoing: true });
    expect(r.start).toBe(ms(2, 13, 30));
    expect(ok(moveEntry(run, 5 * 3600e3, now)).start).toBe(ms(2, 15, 0));
  });
  it('Fenster: 15 Min früher/später genau, Uhrzeit am eigenen Tagebuch-Tag (vor 04:00 = nächster Kalendertag)', () => {
    const e = point('k', ts(1, 13, 37));
    expect(ok(shiftEntry(e, -15, LATER)).start).toBe(ms(1, 13, 22));
    expect(ok(shiftEntry(e, 15, LATER)).start).toBe(ms(1, 13, 52));
    expect(ok(retimeEntry(e, '01:30', LATER)).start).toBe(ms(2, 1, 30));
    expect(retimeEntry(e, '13:37', LATER)).toBeNull();
    expect(retimeEntry(e, '1:3', LATER)).toBeNull();
    const today = new Date(2026, 11, 2, 14, 5);
    expect(ok(retimeEntry(point('t', ts(2, 9, 0)), '18:00', today))).toMatchObject({ start: ms(2, 14, 5), clamp: 'now' });
  });
});

describe('Dauer ziehen (resizeActivity)', () => {
  it('Ende: 10:00 + 180 → bis 13:30 = 210; alles andere bleibt', () => {
    const ski = act('s', ts(1, 10, 0), { minutes: 180, effort: 'hard', place: 'outdoor', note: 'Neuschnee' }, { updatedAt: 'x' });
    const r = ok(resizeActivity(ski, 'end', ms(1, 13, 28), LATER));
    expect(r.entry.activity).toEqual({ name: 'Skifahren', minutes: 210, effort: 'hard', place: 'outdoor', note: 'Neuschnee' });
    expect(r.entry.timestamp).toBe(ski.timestamp);
    expect(r.entry.values).toBe(ski.values);
    keysSubset(r.entry, ski);
    expect(dragLabel(r.start, r.end, r.clamp)).toBe('10:00 – 13:30 · 3½ Std');
    expect(changeText(ski, r.entry, 'Skifahren')).toBe('Skifahren: bis 13:30 · 3½ Std');
    expect(resizeActivity(ski, 'end', ms(1, 13, 2), LATER)).toBeNull();
  });
  it('Grenzen 15 Min und 16 Std; heute bis jetzt', () => {
    const ski = act('s', ts(1, 10, 0), { minutes: 60 });
    expect(ok(resizeActivity(ski, 'end', ms(1, 9, 0), LATER))).toMatchObject({ end: ms(1, 10, 15), clamp: 'short' });
    expect(ok(resizeActivity(ski, 'end', ms(2, 3, 0), LATER))).toMatchObject({ end: ms(2, 2, 0), clamp: 'long', entry: { activity: { minutes: 960 } } });
    const now = new Date(2026, 11, 2, 15, 7);
    const r = ok(resizeActivity(act('t', ts(2, 13, 0), { minutes: 30 }), 'end', ms(2, 18, 0), now));
    expect(r).toMatchObject({ end: ms(2, 15, 7), clamp: 'now' });
  });
  it('laufende Aktivität: Ende ziehen setzt die Dauer und entfernt „läuft noch“; Beginn ziehen lässt sie laufen', () => {
    const now = new Date(2026, 11, 2, 15, 0);
    const run = act('r', ts(2, 13, 0), { ongoing: true });
    const r = ok(resizeActivity(run, 'end', ms(2, 14, 0), now));
    expect(r.entry.activity).toEqual({ name: 'Skifahren', minutes: 60 });
    expect('ongoing' in r.entry.activity!).toBe(false);
    const s = ok(resizeActivity(run, 'start', ms(2, 12, 30), now));
    expect(s.entry.activity).toEqual({ name: 'Skifahren', ongoing: true });
    expect(s.start).toBe(ms(2, 12, 30));
  });
  it('Beginn: das Ende bleibt, höchstens Ende − 15 Min, frühestens 04:00', () => {
    const ski = act('s', ts(1, 10, 0), { minutes: 180 });
    const r = ok(resizeActivity(ski, 'start', ms(1, 9, 30), LATER));
    expect(r.entry.timestamp).toBe(ts(1, 9, 30));
    expect(r.entry.activity?.minutes).toBe(210);
    expect(r.end).toBe(ms(1, 13, 0));
    expect(changeText(ski, r.entry, 'Skifahren')).toBe('Skifahren: ab 09:30 · 3½ Std');
    expect(ok(resizeActivity(ski, 'start', ms(1, 14, 0), LATER))).toMatchObject({ start: ms(1, 12, 45), clamp: 'short' });
    expect(ok(resizeActivity(ski, 'start', ms(1, 1, 0), LATER))).toMatchObject({ start: ms(1, 4, 0), clamp: 'dayStart' });
  });
  it('über Mitternacht: 22:00 bis 01:00 = 180 (Fenster „bis“), Fehlertexte wie im Formular', () => {
    const night = act('n', ts(1, 22, 0), { minutes: 60 });
    const r = setActivityEnd(night, '01:00', LATER) as DragResult;
    expect(r.entry.activity?.minutes).toBe(180);
    const day = act('d', ts(1, 10, 0), { minutes: 60 });
    expect(setActivityEnd(day, '09:00', LATER)).toEqual({ error: 'Ende liegt vor dem Beginn' });
    expect(setActivityEnd(act('x', ts(1, 6, 0), { minutes: 60 }), '23:30', LATER)).toEqual({ error: 'Länger als 16 Std? Bitte prüfen' });
    expect(setActivityEnd(day, '11:00', LATER)).toBeNull();
  });
  it('kürzer/länger um 15 Min', () => {
    const ski = act('s', ts(1, 10, 0), { minutes: 180 });
    expect(ok(resizeBy(ski, 15, LATER)).entry.activity?.minutes).toBe(195);
    expect(ok(resizeBy(ski, -15, LATER)).entry.activity?.minutes).toBe(165);
    expect(resizeBy(act('k', ts(1, 10, 0), { minutes: 15 }), -15, LATER)).toBeNull();
  });
});

describe('Umstellungstage', () => {
  it('29.03.2026: 01:30 + 1 Std (echte Zeit) = 03:30 Sommerzeit, Beschriftung stimmt', () => {
    const e = point('d', ts(29, 1, 30, 3));
    const r = ok(moveEntry(e, 3600e3, LATER));
    expect(r.start - ms(29, 1, 30, 3)).toBe(3600e3);
    expect(dragLabel(r.start)).toBe('03:30');
    // Aktivität 01:00 + 90 Min (echte Minuten) endet 03:30 Sommerzeit
    const a = act('a', ts(29, 1, 0, 3), { minutes: 90 });
    expect(dragLabel(new Date(a.timestamp).getTime(), new Date(a.timestamp).getTime() + 90 * MIN)).toBe('01:00 – 03:30 · 1½ Std');
  });
  it('25.10.2026: 02:30 zweimal – Verschieben rechnet in echten ms', () => {
    const e = point('w', ts(25, 1, 30, 10));
    const r = ok(moveEntry(e, 2 * 3600e3, LATER));
    expect(r.start - new Date(e.timestamp).getTime()).toBe(2 * 3600e3);
    expect(dragLabel(r.start)).toBe('02:30');
  });
});

describe('#76 §3-5: getippte Uhrzeit an Umstellungstagen (Wien)', () => {
  beforeAll(() => {
    process.env.TZ = 'Europe/Vienna';
  });
  afterAll(() => {
    process.env.TZ = 'Europe/Berlin';
  });
  const GAP = '02:30 gibt es am 29.03. nicht (Zeitumstellung) – es gilt 03:30.';
  const TWICE = '02:30 gibt es am 25.10. zweimal – es gilt die erste (Sommerzeit).';
  it('29.03.2026: 02:30 gibt es nicht – es gilt 03:30, mit Hinweis (Uhrzeit, „bis“)', () => {
    // 29.03. 01:15 Winterzeit, Tagebuch-Tag 28.03.
    const k = point('k', '2026-03-29T00:15:00.000Z');
    const r = ok(retimeEntry(k, '02:30', LATER));
    expect(r.entry.timestamp).toBe('2026-03-29T01:30:00.000Z');
    expect(r.clamp).toBeUndefined();
    expect(r.dst).toBe(GAP);
    expect(ok(retimeEntry(k, '01:45', LATER)).dst).toBeUndefined();
    expect(ok(retimeEntry(k, '03:30', LATER)).dst).toBeUndefined();
    // Aktivität ab 01:00 „bis 02:30“: echte 90 Minuten bis 03:30
    const a = act('a', '2026-03-29T00:00:00.000Z', { minutes: 30 });
    const e = ok(setActivityEnd(a, '02:30', LATER) as DragResult | null);
    expect(e.entry.activity?.minutes).toBe(90);
    expect(e.dst).toBe(GAP);
    expect(dstNote('02:30', new Date('2026-03-29T01:30:00.000Z').getTime())).toBe(GAP);
  });
  it('25.10.2026: 02:30 gibt es zweimal – es gilt die erste (Sommerzeit), mit Hinweis', () => {
    // 25.10. 01:15 Sommerzeit, Tagebuch-Tag 24.10.
    const k = point('k', '2026-10-24T23:15:00.000Z');
    const r = ok(retimeEntry(k, '02:30', LATER));
    expect(r.entry.timestamp).toBe('2026-10-25T00:30:00.000Z');
    expect(r.dst).toBe(TWICE);
    expect(ok(retimeEntry(k, '03:30', LATER)).dst).toBeUndefined();
    const a = act('a', '2026-10-24T23:00:00.000Z', { minutes: 30 });
    const e = ok(setActivityEnd(a, '02:30', LATER) as DragResult | null);
    expect(e.entry.activity?.minutes).toBe(90);
    expect(e.dst).toBe(TWICE);
    // an gewöhnlichen Tagen nie
    expect(dstNote('02:30', new Date(2026, 11, 2, 2, 30).getTime())).toBeUndefined();
  });
});

describe('Entwurf', () => {
  // erst nach dem Umstellen der Zeitzone gerechnet
  let tl: { from: number; to: number };
  beforeAll(() => {
    tl = { from: ms(1, 4), to: ms(2, 4) };
  });
  const y = (h: number, m = 0) => ((ms(1, h, m) - tl.from) / 3600e3) * HOUR_PX;
  it('Antippen: auf 15 Min abgerundet, 1 Std lang', () => {
    expect(draftFromTap(tl, y(15, 40), LATER, false)).toEqual({ start: ms(1, 15, 30), end: ms(1, 16, 30) });
    expect(draftFromTap(tl, y(3, 50) + 24 * HOUR_PX, LATER, false).start).toBe(ms(2, 3, 45));
  });
  it('heute: höchstens bis jetzt, kurz vor jetzt ein Zeitpunkt, in der Zukunft „jetzt“', () => {
    const now = new Date(2026, 12 - 1, 1, 15, 20);
    expect(draftFromTap(tl, y(14, 40), now, true)).toEqual({ start: ms(1, 14, 30), end: ms(1, 15, 15) });
    expect(draftFromTap(tl, y(15, 10), now, true)).toEqual({ start: ms(1, 15, 0), end: ms(1, 15, 15) });
    expect(draftFromTap(tl, y(15, 10), new Date(2026, 11, 1, 15, 12), true)).toEqual({ start: ms(1, 15, 0) });
    expect(draftFromTap(tl, y(18, 0), now, true)).toEqual({ start: ms(1, 15, 20), atNow: true });
  });
  it('KALENDER C2: ein Entwurf „jetzt“ mit neuem Beginn hat eine feste Uhrzeit (außer bei „jetzt“)', () => {
    const d: { start: number; end?: number; atNow?: boolean; kind: string } = { start: ms(1, 15, 0), atNow: true, kind: 'activity' };
    expect(retimeDraft(d, { start: ms(1, 13, 0) })).toEqual({ start: ms(1, 13, 0), kind: 'activity' });
    expect(retimeDraft(d, { start: ms(1, 15, 0), end: undefined })).toEqual({ ...d, end: undefined });
    expect(retimeDraft(d, { start: ms(1, 15, 3) }, 'now')).toEqual({ ...d, start: ms(1, 15, 3) });
    expect(retimeDraft({ start: ms(1, 10), end: ms(1, 11) }, { start: ms(1, 9), end: ms(1, 10) })).toEqual({ start: ms(1, 9), end: ms(1, 10) });
  });
  it('Zeichnen: nach unten das Ende, nach oben folgt der Beginn', () => {
    expect(draftFromDraw(tl, y(10, 5), y(13, 0), LATER, false)).toEqual({ start: ms(1, 10), end: ms(1, 13) });
    expect(draftFromDraw(tl, y(10, 5), y(8, 20), LATER, false)).toEqual({ start: ms(1, 8, 15), end: ms(1, 10, 15) });
    expect(draftFromDraw(tl, y(10, 5), y(10, 6), LATER, false)).toEqual({ start: ms(1, 10), end: ms(1, 10, 15) });
    const now = new Date(2026, 11, 1, 12, 10);
    expect(draftFromDraw(tl, y(10, 0), y(14, 0), now, true)).toEqual({ start: ms(1, 10), end: ms(1, 12) });
  });
  it('Griff ziehen: 15 Min bis 16 Std, heute bis jetzt; Entwurf verschieben behält die Länge', () => {
    expect(draftResize({ start: ms(1, 15, 30) }, ms(1, 17, 2), tl, LATER, false)).toEqual({ end: ms(1, 17) });
    expect(draftResize({ start: ms(1, 15, 30) }, ms(1, 15, 0), tl, LATER, false)).toEqual({ end: ms(1, 15, 45), clamp: 'short' });
    const now = new Date(2026, 11, 1, 16, 10);
    expect(draftResize({ start: ms(1, 15, 30) }, ms(1, 18, 0), tl, now, true)).toEqual({ end: ms(1, 16), clamp: 'now' });
    expect(draftMove({ start: ms(1, 10), end: ms(1, 11) }, 2 * 3600e3, tl, LATER, false)).toEqual({ start: ms(1, 12), end: ms(1, 13) });
    expect(draftMove({ start: ms(1, 10), end: ms(1, 11) }, 9 * 3600e3, tl, now, true)).toEqual({ start: ms(1, 15), end: ms(1, 16), clamp: 'now' });
    expect(draftMove({ start: ms(1, 5) }, -3 * 3600e3, tl, LATER, false)).toEqual({ start: ms(1, 4) });
  });
});

describe('Mitrollen beim Ziehen (KALENDER T1)', () => {
  const NONE = { top: false, bottom: false };
  it('Zone höchstens ein Viertel des sichtbaren Rasters, unter 200 px gar keine', () => {
    expect(edgeZone({ top: 100, bottom: 700 })).toBe(EDGE_PX);
    expect(edgeZone({ top: 100, bottom: 300 })).toBe(50);
    expect(edgeZone({ top: 110, bottom: 236 })).toBe(0);
    expect(edgeZone({ top: 110, bottom: 186 })).toBe(0);
  });
  it('zu wenig Raster sichtbar (großes Fenster offen): nie mitrollen', () => {
    const area = { top: 110, bottom: 236 };
    expect(edgeScroll(230, area, { top: true, bottom: true }).v).toBe(0);
    expect(edgeScroll(112, area, { top: true, bottom: true }).v).toBe(0);
  });
  it('erst, wenn der Finger in eine Zone HINEIN bewegt wurde – nicht, wenn er dort abhebt', () => {
    const area = { top: 100, bottom: 700 };
    // in der unteren Zone abgehoben: kein Mitrollen, auch tiefer in der Zone nicht
    let s = edgeScroll(680, area, NONE);
    expect(s.v).toBe(0);
    s = edgeScroll(695, area, s.armed);
    expect(s.v).toBe(0);
    // Zone verlassen, wieder hinein: jetzt rollt es mit (unten = nach unten, voll am Rand)
    s = edgeScroll(500, area, s.armed);
    expect(s.v).toBe(0);
    s = edgeScroll(700, area, s.armed);
    expect(s.v).toBe(AUTOSCROLL_MAX);
    // oben: in der Mitte abgehoben, nach oben in die Zone = nach oben rollen
    const t = edgeScroll(400, area, NONE);
    expect(edgeScroll(100 + EDGE_PX / 2, area, t.armed).v).toBeCloseTo(-AUTOSCROLL_MAX / 2);
  });
});

describe('Texte', () => {
  it('#76 §3-2: Entwurf in der Nacht – Kalenderdatum und Tag, zu dem er zählt', () => {
    // Seite 01.12. (Di): 01:15 am Mittwoch zählt zum Dienstag
    expect(draftDayNote(ms(2, 1, 15), '2026-12-01', '2026-12-01')).toBe('Mi 02.12. 01:15 · zählt zum Di 01.12.');
    // Vorabend oben auf der Achse: zählt zum Vortag
    expect(draftDayNote(ms(30, 23, 45, 11), '2026-11-30', '2026-12-01')).toBe('Mo 30.11. 23:45 · zählt zum Vortag');
    // tagsüber und abends am eigenen Tag: kein Zusatz
    expect(draftDayNote(ms(1, 15, 0), '2026-12-01', '2026-12-01')).toBeNull();
    expect(draftDayNote(ms(1, 23, 45), '2026-12-01', '2026-12-01')).toBeNull();
    // Umstellungstag: 03:30 Sommerzeit am 29.03. zählt zum 28.03.
    expect(draftDayNote(ms(29, 3, 30, 3), '2026-03-28', '2026-03-28')).toBe('So 29.03. 03:30 · zählt zum Sa 28.03.');
  });
  it('Blase und Rückgängig-Zeile', () => {
    expect(dragLabel(ms(1, 14, 15))).toBe('14:15');
    expect(dragLabel(ms(1, 10), ms(1, 13, 30))).toBe('10:00 – 13:30 · 3½ Std');
    expect(dragLabel(ms(1, 4), undefined, 'dayStart')).toBe('frühestens 04:00');
    const k = point('k', ts(1, 13, 30));
    expect(changeText(k, { ...k, timestamp: ts(1, 14, 0) }, 'Kopfschmerz')).toBe('Kopfschmerz: 13:30 → 14:00');
    const ski = act('s', ts(1, 10), { minutes: 180 });
    expect(changeText(ski, { ...ski, timestamp: ts(1, 11) }, 'Skifahren')).toBe('Skifahren: 10:00 → 11:00');
  });
});

describe('Daten sicher', () => {
  it('Rückgängig nimmt nur Uhrzeit und Dauer zurück – eine inzwischen getippte Notiz bleibt', () => {
    const ski = act('s', ts(1, 10), { minutes: 180, note: 'alt' });
    const moved = ok(resizeActivity(ski, 'end', ms(1, 13, 30), LATER)).entry;
    const edited: Entry = { ...moved, activity: { ...moved.activity!, note: 'neu' }, symptomDetails: { f1: { note: 'später' } } };
    const back = undoFields(edited, ski);
    expect(back.activity).toEqual({ name: 'Skifahren', minutes: 180, note: 'neu' });
    expect(back.symptomDetails).toEqual({ f1: { note: 'später' } });
    expect(sameTimes(back, ski)).toBe(true);
    const run = act('r', ts(2, 9), { ongoing: true });
    const ended = ok(resizeActivity(run, 'end', ms(2, 10), new Date(2026, 11, 2, 15))).entry;
    expect(undoFields(ended, run).activity).toEqual({ name: 'Skifahren', ongoing: true });
    const k = point('k', ts(1, 13, 30));
    expect(undoFields({ ...k, timestamp: ts(1, 14) }, k)).toEqual(k);
  });

  it('#76 §2-4: Rückgängig nur auf die gespeicherte Fassung – nie still über eine spätere Änderung', () => {
    const k = point('k', ts(1, 13, 30), { updatedAt: '2026-12-04T10:00:00.000Z' });
    const after = ok(moveEntry(k, 30 * MIN, LATER)).entry;
    // unverändert (eine Notiz darf dazugekommen sein): zurück auf 13:30
    const noted: Entry = { ...after, symptomDetails: { f1: { note: 'später' } } };
    expect(undoTimes(noted, after, k)).toEqual({ ...noted, timestamp: k.timestamp });
    // im Fenster bzw. auf einem anderen Gerät inzwischen auf 14:15 bzw. 16:00: nichts schreiben
    expect(undoTimes({ ...after, timestamp: ts(1, 14, 15) }, after, k)).toBe(UNDO_CHANGED);
    expect(undoTimes({ ...after, timestamp: ts(1, 16, 0), updatedAt: '2026-12-04T11:00:00.000Z' }, after, k)).toBe(UNDO_CHANGED);
    // inzwischen gelöscht
    expect(undoTimes(undefined, after, k)).toBe(UNDO_GONE);
    // Aktivität: Dauer inzwischen geändert bzw. Beenden danach verschoben
    const ski = act('s', ts(1, 10), { minutes: 180 });
    const longer = ok(resizeActivity(ski, 'end', ms(1, 13, 30), LATER)).entry;
    expect(undoTimes({ ...longer, timestamp: ts(1, 10, 15) }, longer, ski)).toBe(UNDO_CHANGED);
    expect(undoTimes({ ...longer, activity: { ...longer.activity!, minutes: 225 } }, longer, ski)).toBe(UNDO_CHANGED);
    expect(undoTimes(longer, longer, ski)).toEqual({ ...longer, activity: { name: 'Skifahren', minutes: 180 } });
    const run = act('r', ts(2, 13), { ongoing: true });
    const ended = ok(resizeActivity(run, 'end', ms(2, 15), new Date(2026, 11, 2, 15))).entry;
    expect(undoTimes({ ...ended, timestamp: ts(2, 12, 45) }, ended, run)).toBe(UNDO_CHANGED);
    expect((undoTimes(ended, ended, run) as Entry).activity).toEqual({ name: 'Skifahren', ongoing: true });
  });

  it('#76 §2-2: neu angelegt – Rückgängig entfernt ihn nur, solange er seit dem Speichern unverändert ist', () => {
    const saved = point('n', ts(1, 18, 30), { updatedAt: '2026-12-04T10:00:00.000Z', symptomDetails: { f1: { note: 'a' } } });
    expect(undoAddBlocked(saved, saved)).toBeNull();
    // gleicher Inhalt, andere Schlüssel-Reihenfolge (z. B. nach dem Abgleich)
    const { values, ...rest } = saved;
    expect(undoAddBlocked({ ...rest, values } as Entry, saved)).toBeNull();
    // Uhrzeit bzw. Notiz inzwischen geändert – neues updatedAt, auch per Abgleich
    expect(undoAddBlocked({ ...saved, timestamp: ts(1, 18, 45), updatedAt: '2026-12-04T10:00:05.000Z' }, saved)).toBe(UNDO_NOT_REMOVED);
    expect(undoAddBlocked({ ...saved, updatedAt: '2026-12-04T10:00:05.000Z' }, saved)).toBe(UNDO_NOT_REMOVED);
    // geändert in derselben Millisekunde (gleiches updatedAt): der Inhalt zählt
    expect(undoAddBlocked({ ...saved, timestamp: ts(1, 18, 45) }, saved)).toBe(UNDO_NOT_REMOVED);
    expect(undoAddBlocked({ ...saved, symptomDetails: { f1: { note: 'b' } } }, saved)).toBe(UNDO_NOT_REMOVED);
    expect(undoAddBlocked(undefined, saved)).toBe(UNDO_GONE);
    // gespeicherte Fassung unbekannt: sicherheitshalber nicht entfernen
    expect(undoAddBlocked(saved, undefined)).toBe(UNDO_NOT_REMOVED);
  });

  const data = (entries: Entry[]): AppData => ({ version: 1, trackers: [], reminders: {}, entries });
  it('ein verschobener Eintrag (neueres updatedAt) gewinnt beim Zusammenführen', () => {
    const base = point('k', ts(1, 13, 30), { updatedAt: '2026-12-01T13:00:00.000Z' });
    const local = { ...ok(moveEntry(base, 30 * MIN, LATER)).entry, updatedAt: '2026-12-04T10:00:00.000Z' };
    const remote = { ...base, values: { f1: 3 }, updatedAt: '2026-12-03T10:00:00.000Z' };
    const { merged } = mergeData(data([local]), data([remote]), baseOf(data([base])));
    expect(merged.entries.find((e) => e.id === 'k')?.timestamp).toBe(ts(1, 14, 0));
  });
  it('ein gelöschter und wiederhergestellter Eintrag (dieselbe ID) bleibt, wenn der gemeinsame Stand ihn nicht mehr kennt', () => {
    const k = point('k', ts(1, 13, 30), { updatedAt: '2026-12-04T10:00:00.000Z' });
    const other = point('o', ts(1, 9, 0));
    const { merged } = mergeData(data([other, k]), data([other]), baseOf(data([other])));
    expect(merged.entries.map((e) => e.id).sort()).toEqual(['k', 'o']);
  });
});
