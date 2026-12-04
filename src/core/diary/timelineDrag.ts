import { dayKey, entryDay, parseDayKey } from '../model/dates';
import type { Entry } from '../model/types';
import { MAX_ACTIVITY_HOURS, activityEnd, durationText, minutesBetween } from './activities';
import { HOUR_PX, clockText, diaryDayRange, type DayTimeline } from './dayTimeline';
import { clockOnDiaryDay } from './entryTime';

/**
 * D-034 Tagesansicht ziehen (wie Google Calendar): Entwurf mit Länge, Verschieben, Dauer ziehen,
 * Uhrzeiten im Fenster – nur die Rechnung, ohne React und ohne Browser. Alle Zeiten in ms (lokal).
 *
 * Grundsätze:
 *  - Alles rastet auf 15 Minuten ein (lokales Raster, an Umstellungstagen richtig).
 *  - Ein Eintrag bleibt in seinem Tagebuch-Tag (04:00 bis 03:45 am nächsten Morgen).
 *  - Nichts nach jetzt (TAG-4); Aktivitäten 15 Min bis 16 Std.
 *  - Geschrieben werden nur vorhandene Felder: `timestamp`, `activity.minutes`, `activity.ongoing` (entfernt).
 */

/** Raster in Minuten. */
export const SNAP_MIN = 15;
/** Gedrückt halten, bis ein Eintrag „abhebt“ (ms). */
export const LONG_PRESS_MS = 450;
/** So viele Pixel darf sich der Finger beim Gedrückthalten bewegen (mehr = Scrollen). */
export const SLOP_PX = 8;
/** Abstand zum Rand des sichtbaren Bereichs, ab dem die Seite beim Ziehen mitrollt. */
export const EDGE_PX = 56;
/** Höchstes Tempo beim Mitrollen (Pixel je Bild). */
export const AUTOSCROLL_MAX = 14;
/** Unter so viel sichtbarem Raster (Pixel) rollt die Seite beim Ziehen gar nicht mit (sonst läuft sie davon). */
export const MIN_AUTOSCROLL_AREA = 200;
/** Tippfläche eines Griffs (der sichtbare Punkt ist 12 px). */
export const HANDLE_HIT = 44;
/** Oberer bzw. unterer Rand eines Blocks, an dem Gedrückthalten die Dauer zieht. */
export const EDGE_GRAB_PX = 20;
/** Länge eines neuen Entwurfs nach dem Antippen (Minuten, wie Google Calendar). */
export const DRAFT_MIN = 60;

const MIN = 60e3;
const HOUR = 3600e3;
const STEP = SNAP_MIN * MIN;
const MAX_MS = MAX_ACTIVITY_HOURS * HOUR;

export type Clamp = 'dayStart' | 'dayEnd' | 'now' | 'short' | 'long';

export interface DragResult {
  entry: Entry;
  start: number;
  end?: number;
  clamp?: Clamp;
  /** #76 §3-5: getippte Uhrzeit gibt es an diesem Tag nicht bzw. zweimal (Zeitumstellung) – Hinweis dazu */
  dst?: string;
}

/** Pixel auf der Achse → Zeitpunkt (linear in echten ms, also auch an Umstellungstagen richtig), auf die Achse begrenzt. */
export const yToTime = (tl: Pick<DayTimeline, 'from' | 'to'>, yPx: number): number => Math.min(tl.to, Math.max(tl.from, tl.from + (yPx / HOUR_PX) * HOUR));

/** Auf das lokale 15-Minuten-Raster (`round` beim Ziehen, `floor` beim Antippen). */
export function snap(t: number, mode: 'round' | 'floor' = 'round'): number {
  const off = new Date(t).getTimezoneOffset() * MIN;
  const local = t - off;
  const q = mode === 'floor' ? Math.floor(local / STEP) : Math.round(local / STEP);
  return q * STEP + off;
}

/** Jetzt auf die volle Minute abgerundet (gespeichert wird immer mit Sekunde 0). */
const minuteOf = (now: Date) => Math.floor(now.getTime() / MIN) * MIN;
const startOf = (e: Entry) => new Date(e.timestamp).getTime();
const iso = (t: number) => new Date(Math.round(t / MIN) * MIN).toISOString();

/**
 * Erlaubter Bereich für den BEGINN eines Eintrags: sein eigener Tagebuch-Tag (04:00 bis 03:45),
 * nicht nach jetzt – bei einer beendeten Aktivität endet sie spätestens jetzt.
 * `cause` sagt, woher die obere Grenze kommt (für den Hinweis beim Ziehen).
 */
export function entryBounds(e: Entry, now: Date): { min: number; max: number; cause: 'dayEnd' | 'now' } {
  const range = diaryDayRange(entryDay(e.timestamp));
  const dayMax = range.end - STEP;
  // beendete Aktivität: das Ende liegt spätestens jetzt; laufende und Zeitpunkte: der Beginn
  const minutes = e.activity?.minutes;
  const nowMax = minuteOf(now) - (minutes ? minutes * MIN : 0);
  let max = Math.min(dayMax, nowMax);
  const cause = nowMax < dayMax ? 'now' : 'dayEnd';
  // ein Eintrag, der schon später liegt, wird durch Anfassen nicht vorgerückt
  max = Math.max(max, Math.min(dayMax, startOf(e)));
  const min = range.start;
  return { min, max: Math.max(min, max), cause };
}

function clampStart(e: Entry, t: number, now: Date): { start: number; clamp?: Clamp } {
  const b = entryBounds(e, now);
  if (t < b.min) return { start: b.min, clamp: 'dayStart' };
  if (t > b.max) return { start: b.max, clamp: b.cause };
  return { start: t };
}

function resultOf(e: Entry, start: number, now: Date, clamp?: Clamp): DragResult {
  const entry: Entry = { ...e, timestamp: iso(start) };
  const end = e.activity ? (e.activity.minutes ? start + e.activity.minutes * MIN : e.activity.ongoing ? Math.max(start, activityEnd(entry, now).end.getTime()) : undefined) : undefined;
  return { entry, start, ...(end !== undefined ? { end } : {}), ...(clamp ? { clamp } : {}) };
}

/**
 * Verschieben um `deltaMs` (Finger-Weg): unter einer halben Rasterstufe bleibt alles, wie es ist
 * (ein schiefes 13:37 springt beim versehentlichen Anfassen nicht); sonst Beginn auf 15 Min gerundet.
 * Ändert nur `timestamp` – eine Aktivität behält ihre Dauer (auch „läuft noch“). null = keine Änderung.
 */
export function moveEntry(e: Entry, deltaMs: number, now: Date): DragResult | null {
  if (Math.abs(deltaMs) < STEP / 2) return null;
  const orig = startOf(e);
  const c = clampStart(e, snap(orig + deltaMs), now);
  if (Math.round(c.start / MIN) === Math.round(orig / MIN)) return null;
  return resultOf(e, c.start, now, c.clamp);
}

/** Genau um so viele Minuten früher/später (Knöpfe „15 Min früher/später“ im Fenster), ohne Raster. */
export function shiftEntry(e: Entry, minutes: number, now: Date): DragResult | null {
  const orig = startOf(e);
  const c = clampStart(e, Math.round((orig + minutes * MIN) / MIN) * MIN, now);
  if (Math.round(c.start / MIN) === Math.round(orig / MIN)) return null;
  return resultOf(e, c.start, now, c.clamp);
}

/** Neue Uhrzeit „HH:MM“ (Fenster „Uhrzeit“ bzw. „von“): am eigenen Tagebuch-Tag, vor 04:00 = nächster Kalendertag. */
export function retimeEntry(e: Entry, clock: string, now: Date): DragResult | null {
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(clock)) return null;
  const orig = startOf(e);
  const t = clockOnDiaryDay(entryDay(e.timestamp), clock).getTime();
  const c = clampStart(e, t, now);
  if (Math.round(c.start / MIN) === Math.round(orig / MIN)) return null;
  const dst = dstNote(clock, t);
  return { ...resultOf(e, c.start, now, c.clamp), ...(dst ? { dst } : {}) };
}

/**
 * #76 §3-5: getippte Uhrzeit „HH:MM“ an einem Umstellungstag, umgerechnet zu `t`. Gibt es sie nicht (Ende
 * März, die Uhr springt vor), gilt die Uhrzeit eine Stunde später; gibt es sie zweimal (Ende Oktober), gilt
 * die erste (Sommerzeit) – beides nie still, sondern mit diesem Hinweis. Sonst undefined.
 */
export function dstNote(typed: string, t: number): string | undefined {
  const d = new Date(t);
  const date = `${two(d.getDate())}.${two(d.getMonth() + 1)}.`;
  if (clockText(t) !== typed) return `${typed} gibt es am ${date} nicht (Zeitumstellung) – es gilt ${clockText(t)}.`;
  if (clockText(t + HOUR) === typed) return `${typed} gibt es am ${date} zweimal – es gilt die erste (Sommerzeit).`;
  if (clockText(t - HOUR) === typed) return `${typed} gibt es am ${date} zweimal – es gilt die zweite (Winterzeit).`;
  return undefined;
}

/**
 * Aktivität mit neuem Beginn und neuer Dauer: nur `minutes` wird gesetzt und „läuft noch“ entfernt (wie
 * endActivity); Name, Anstrengung, Ort, Notiz und alles Weitere bleiben Zeichen für Zeichen erhalten.
 */
function withMinutes(e: Entry, start: number, minutes: number): Entry {
  const { ongoing: _o, ...rest } = e.activity!;
  const m = Math.min(1440, Math.max(1, Math.round(minutes)));
  return { ...e, timestamp: Math.round(start / MIN) === Math.round(startOf(e) / MIN) ? e.timestamp : iso(start), activity: { ...rest, minutes: m } };
}

/**
 * Dauer ziehen (nur Aktivitäten). Ende: Dauer 15 Min bis 16 Std, heute höchstens bis jetzt, eine laufende
 * Aktivität wird damit beendet. Beginn: das Ende bleibt, der Beginn bleibt im eigenen Tagebuch-Tag und
 * mindestens 15 Min vor dem Ende. Eine laufende Aktivität behält beim Beginn-Ziehen „läuft noch“.
 */
export function resizeActivity(e: Entry, edge: 'start' | 'end', targetMs: number, now: Date): DragResult | null {
  if (!e.activity) return null;
  const start = startOf(e);
  const nowMin = minuteOf(now);
  if (edge === 'end') {
    const lo = start + STEP;
    let hi = start + MAX_MS;
    let hiCause: Clamp = 'long';
    if (nowMin < hi) {
      hi = nowMin;
      hiCause = 'now';
    }
    if (hi < lo) return null;
    const t = snap(targetMs);
    let end = t;
    let clamp: Clamp | undefined;
    if (t < lo) {
      end = lo;
      clamp = 'short';
    } else if (t > hi) {
      end = hi;
      clamp = hiCause;
    }
    const minutes = Math.round((end - start) / MIN);
    if (!e.activity.ongoing && e.activity.minutes === minutes) return null;
    return { entry: withMinutes(e, start, minutes), start, end, ...(clamp ? { clamp } : {}) };
  }
  // Beginn
  const range = diaryDayRange(entryDay(e.timestamp));
  if (e.activity.ongoing && !e.activity.minutes) {
    // läuft noch: nur der Beginn wandert, die Aktivität läuft weiter (spätestens jetzt)
    const t = snap(targetMs);
    const hi = Math.min(nowMin, range.end - STEP);
    let s = t;
    let clamp: Clamp | undefined;
    if (t < range.start) {
      s = range.start;
      clamp = 'dayStart';
    } else if (t > hi) {
      s = hi;
      clamp = 'now';
    }
    if (Math.round(s / MIN) === Math.round(start / MIN)) return null;
    return resultOf(e, s, now, clamp);
  }
  const end = start + (e.activity.minutes ?? 0) * MIN;
  if (end <= start) return null;
  let lo = range.start;
  let loCause: Clamp = 'dayStart';
  if (end - MAX_MS > lo) {
    lo = end - MAX_MS;
    loCause = 'long';
  }
  const hi = Math.min(end - STEP, range.end - STEP);
  if (hi < lo) return null;
  const t = snap(targetMs);
  let s = t;
  let clamp: Clamp | undefined;
  if (t < lo) {
    s = lo;
    clamp = loCause;
  } else if (t > hi) {
    s = hi;
    clamp = 'short';
  }
  if (Math.round(s / MIN) === Math.round(start / MIN)) return null;
  const minutes = Math.round((end - s) / MIN);
  return { entry: withMinutes(e, s, minutes), start: s, end, ...(clamp ? { clamp } : {}) };
}

/** Dauer um ±Minuten ändern (Knöpfe „kürzer/länger“): 15 Min bis 16 Std, heute höchstens bis jetzt. */
export function resizeBy(e: Entry, minutes: number, now: Date): DragResult | null {
  if (!e.activity) return null;
  const start = startOf(e);
  const end = activityEnd(e, now).end.getTime();
  const target = Math.round((end + minutes * MIN) / MIN) * MIN;
  const nowMin = minuteOf(now);
  const lo = start + STEP;
  let hi = start + MAX_MS;
  let hiCause: Clamp = 'long';
  if (nowMin < hi) {
    hi = nowMin;
    hiCause = 'now';
  }
  if (hi < lo) return null;
  let t = target;
  let clamp: Clamp | undefined;
  if (t < lo) {
    t = lo;
    clamp = 'short';
  } else if (t > hi) {
    t = hi;
    clamp = hiCause;
  }
  const m = Math.round((t - start) / MIN);
  if (!e.activity.ongoing && e.activity.minutes === m) return null;
  return { entry: withMinutes(e, start, m), start, end: t, ...(clamp ? { clamp } : {}) };
}

/**
 * Ende als Uhrzeit „HH:MM“ (Fenster „bis“): über Mitternacht erlaubt („bis 01:00“ nach 22:00),
 * Fehlertexte wie im Aktivitäts-Formular; heute höchstens bis jetzt. null = unverändert.
 */
export function setActivityEnd(e: Entry, clock: string, now: Date): DragResult | { error: string } | null {
  if (!e.activity || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(clock)) return null;
  const startDate = new Date(e.timestamp);
  const minutes = minutesBetween(startDate, clock);
  if (minutes === null) return { error: clock < clockText(startDate) ? 'Ende liegt vor dem Beginn' : 'Länger als 16 Std? Bitte prüfen' };
  const start = startDate.getTime();
  let end = start + minutes * MIN;
  let clamp: Clamp | undefined;
  const nowMin = minuteOf(now);
  if (end > nowMin) {
    if (nowMin <= start) return { error: 'Beginn liegt noch in der Zukunft' };
    end = nowMin;
    clamp = 'now';
  }
  const m = Math.max(1, Math.round((end - start) / MIN));
  if (!e.activity.ongoing && e.activity.minutes === m) return null;
  const dst = dstNote(clock, start + minutes * MIN);
  return { entry: withMinutes(e, start, m), start, end: start + m * MIN, ...(clamp ? { clamp } : {}), ...(dst ? { dst } : {}) };
}

// ---------------------------------------------------------------------------
// Mitrollen beim Ziehen (KALENDER T1)

/** Sichtbarer Bereich des Rasters (Bildschirm-Koordinaten): unter dem Kopf, über Tab-Leiste bzw. Fenster. */
export interface VisibleArea {
  top: number;
  bottom: number;
}
/** Welche Zone (oben/unten) darf mitrollen? Erst, wenn der Finger einmal außerhalb von ihr war. */
export interface EdgeArmed {
  top: boolean;
  bottom: boolean;
}

/** Höhe der Mitroll-Zone oben und unten: höchstens EDGE_PX und ein Viertel des sichtbaren Rasters; unter MIN_AUTOSCROLL_AREA keine. */
export function edgeZone(area: VisibleArea): number {
  const h = area.bottom - area.top;
  return h < MIN_AUTOSCROLL_AREA ? 0 : Math.min(EDGE_PX, h / 4);
}

/**
 * Tempo beim Mitrollen (Pixel je Bild, − = nach oben) für den Finger bei `y` – wie Google Calendar erst,
 * wenn er in eine Zone HINEIN bewegt wurde: Wer in einer Zone abhebt (Griff unten über dem Fenster),
 * muss sie erst verlassen. `armed` merkt das; vor dem ersten Aufruf beide false.
 */
export function edgeScroll(y: number, area: VisibleArea, armed: EdgeArmed): { v: number; armed: EdgeArmed } {
  const zone = edgeZone(area);
  if (!zone) return { v: 0, armed };
  const inTop = y < area.top + zone;
  const inBottom = y > area.bottom - zone;
  const next = { top: armed.top || !inTop, bottom: armed.bottom || !inBottom };
  let v = 0;
  if (inTop && next.top) v = -AUTOSCROLL_MAX * Math.min(1, (area.top + zone - y) / zone);
  else if (inBottom && next.bottom) v = AUTOSCROLL_MAX * Math.min(1, (y - (area.bottom - zone)) / zone);
  return { v, armed: next };
}

// ---------------------------------------------------------------------------
// Entwurf (nur Oberfläche, gespeichert wird erst mit dem Formular)

export interface DraftSpan {
  start: number;
  /** fehlt = Zeitpunkt ohne Länge */
  end?: number;
  /** heute in der Zukunft angetippt: „jetzt“ (TAG-4) */
  atNow?: boolean;
}

/**
 * KALENDER C2: Entwurf auf einen neuen Beginn bzw. ein neues Ende setzen. Ein Entwurf „jetzt“ (＋ heute,
 * in der Zukunft angetippt) hat danach eine feste Uhrzeit – außer der Beginn bleibt oder rastet an „jetzt“ ein.
 */
export function retimeDraft<T extends DraftSpan>(d: T, patch: Partial<T> & { start: number }, clamp?: Clamp): T {
  const next: T = { ...d, ...patch };
  if (d.atNow && patch.start !== d.start && clamp !== 'now') delete next.atNow;
  return next;
}

/**
 * Freie Stelle antippen: Beginn auf 15 Min abgerundet, 1 Std lang (Google Calendar). Heute endet der
 * Entwurf spätestens jetzt (mindestens 15 Min, sonst ein Zeitpunkt); in der Zukunft = „jetzt“ (TAG-4).
 */
export function draftFromTap(tl: Pick<DayTimeline, 'from' | 'to'>, yPx: number, now: Date, isToday: boolean): DraftSpan {
  const start = Math.min(snap(yToTime(tl, yPx), 'floor'), tl.to - STEP);
  if (isToday && start > now.getTime()) {
    const d = new Date(now);
    d.setMinutes(Math.floor(d.getMinutes() / 5) * 5, 0, 0);
    return { start: d.getTime(), atNow: true };
  }
  let end = Math.min(start + DRAFT_MIN * MIN, tl.to);
  if (isToday) end = Math.min(end, snap(now.getTime(), 'floor'));
  if (end - start < STEP) return { start };
  return { start, end };
}

/**
 * Gedrückt halten und ziehen: ein Block von–bis. Beginn ist die gedrückte Rasterstufe; zieht man darüber,
 * folgt der Beginn dem Finger (das Ende bleibt am Ende der gedrückten Stufe). 15 Min bis 16 Std, heute bis jetzt.
 */
export function draftFromDraw(tl: Pick<DayTimeline, 'from' | 'to'>, y0: number, y1: number, now: Date, isToday: boolean): { start: number; end: number } {
  const a = Math.min(snap(yToTime(tl, y0), 'floor'), tl.to - STEP);
  const b = snap(yToTime(tl, y1));
  let start = a;
  let end = Math.max(b, a + STEP);
  if (b < a) {
    start = b;
    end = a + STEP;
  }
  start = Math.max(start, tl.from);
  end = Math.min(end, tl.to, start + MAX_MS);
  if (isToday) {
    const cap = snap(now.getTime(), 'floor');
    if (end > cap) end = cap;
    if (start > end - STEP) start = end - STEP;
  }
  return { start, end };
}

/** Griff am Entwurf ziehen: neues Ende, 15 Min bis 16 Std, auf der Achse, heute bis jetzt. */
export function draftResize(d: { start: number }, targetMs: number, tl: Pick<DayTimeline, 'to'>, now: Date, isToday: boolean): { end: number; clamp?: Clamp } {
  const lo = d.start + STEP;
  let hi = Math.min(d.start + MAX_MS, tl.to);
  let cause: Clamp = 'long';
  if (isToday && snap(now.getTime(), 'floor') < hi) {
    hi = snap(now.getTime(), 'floor');
    cause = 'now';
  }
  const t = snap(targetMs);
  if (hi < lo) return { end: lo, clamp: cause };
  if (t < lo) return { end: lo, clamp: 'short' };
  if (t > hi) return { end: hi, clamp: cause };
  return { end: t };
}

/** Entwurf als Ganzes verschieben (Länge bleibt): auf der Achse, heute nicht nach jetzt. */
export function draftMove(d: DraftSpan, deltaMs: number, tl: Pick<DayTimeline, 'from' | 'to'>, now: Date, isToday: boolean): DraftSpan & { clamp?: Clamp } {
  const len = d.end !== undefined ? d.end - d.start : 0;
  if (Math.abs(deltaMs) < STEP / 2) return { start: d.start, ...(d.end !== undefined ? { end: d.end } : {}) };
  let start = snap(d.start + deltaMs);
  let hi = tl.to - (len || STEP);
  let clamp: Clamp | undefined;
  let capped = false;
  if (isToday) {
    const hiNow = len ? snap(now.getTime(), 'floor') - len : minuteOf(now);
    if (hiNow < hi) {
      hi = hiNow;
      capped = true;
    }
  }
  if (start < tl.from) start = tl.from;
  else if (start > hi) {
    start = Math.max(tl.from, hi);
    if (capped) clamp = 'now';
  }
  return { start, ...(len ? { end: start + len } : {}), ...(clamp ? { clamp } : {}) };
}

// ---------------------------------------------------------------------------
// Texte

const range = (start: number, end: number) => `${clockText(start)} – ${clockText(end)} · ${durationText((end - start) / MIN)}`;

/**
 * Text der Zeit-Blase beim Ziehen: „14:15“, „10:00 – 13:30 · 3½ Std“; mit Grenze z. B.
 * „14:05 · spätestens jetzt“, „04:00 · frühestens 04:00“, „bis 03:45 · gehört zu gestern“.
 */
export function dragLabel(start: number, end?: number, clamp?: Clamp): string {
  const base = end !== undefined && end > start ? range(start, end) : clockText(start);
  switch (clamp) {
    case 'now':
      return `${base} · spätestens jetzt`;
    case 'dayStart':
      return end !== undefined && end > start ? `${base} · frühestens ${clockText(start)}` : `frühestens ${clockText(start)}`;
    case 'dayEnd':
      return end !== undefined && end > start ? `${base} · gehört zu gestern` : `bis ${clockText(start)} · gehört zu gestern`;
    case 'short':
      return `${base} · mindestens 15 Min`;
    case 'long':
      return `${base} · höchstens ${MAX_ACTIVITY_HOURS} Std`;
    default:
      return base;
  }
}

const WEEKDAY = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const two = (n: number) => String(n).padStart(2, '0');
/** „Mi 02.12.“ */
const dateText = (d: Date) => `${WEEKDAY[d.getDay()]} ${two(d.getDate())}.${two(d.getMonth() + 1)}.`;

/**
 * #76 §3-2: Zusatz im Fenster eines Entwurfs, wenn Kalenderdatum und Tagebuch-Tag (04:00–04:00) bzw. der
 * angezeigte Tag auseinanderfallen: „Mi 02.12. 01:15 · zählt zum Di 01.12.“, oben auf der Achse (Vorabend)
 * „Mo 30.11. 23:45 · zählt zum Vortag“. Sonst null.
 */
export function draftDayNote(start: number, day: string, pageDay: string): string | null {
  const d = new Date(start);
  const at = `${dateText(d)} ${clockText(start)}`;
  if (dayKey(d) !== day) return `${at} · zählt zum ${dateText(parseDayKey(day))}`;
  if (day !== pageDay) return `${at} · zählt zum ${day < pageDay ? 'Vortag' : dateText(parseDayKey(day))}`;
  return null;
}

const endOf = (e: Entry): number | undefined => (e.activity?.minutes ? startOf(e) + e.activity.minutes * MIN : undefined);

/**
 * Zeile der Rückgängig-Leiste: „Kopfschmerz: 13:30 → 14:00“ (verschoben), „Skifahren: bis 13:30 · 3½ Std“
 * (Ende gezogen), „Skifahren: ab 09:30 · 3½ Std“ (Beginn gezogen).
 */
export function changeText(before: Entry, after: Entry, title: string): string {
  const s0 = startOf(before);
  const s1 = startOf(after);
  const e0 = endOf(before);
  const e1 = endOf(after);
  const sameStart = Math.round(s0 / MIN) === Math.round(s1 / MIN);
  if (after.activity && e1 !== undefined) {
    const dur = durationText(after.activity.minutes ?? 0);
    if (sameStart) return `${title}: bis ${clockText(e1)} · ${dur}`;
    if (e0 !== undefined && Math.round(e0 / MIN) === Math.round(e1 / MIN)) return `${title}: ab ${clockText(s1)} · ${dur}`;
  }
  return `${title}: ${clockText(s0)} → ${clockText(s1)}`;
}

/**
 * Rückgängig: nur Uhrzeit und Dauer von vorher auf den AKTUELLEN Eintrag (inzwischen getippte Notizen
 * bleiben, wie R-5). Alles andere bleibt unverändert.
 */
export function undoFields(current: Entry, before: Entry): Entry {
  const out: Entry = { ...current, timestamp: before.timestamp };
  if (current.activity && before.activity) {
    const { minutes: _m, ongoing: _o, ...rest } = current.activity;
    out.activity = {
      ...rest,
      ...(before.activity.minutes !== undefined ? { minutes: before.activity.minutes } : {}),
      ...(before.activity.ongoing ? { ongoing: true } : {}),
    };
  }
  return out;
}

/** Hat die Änderung etwas verschoben bzw. die Dauer geändert? (für „gleich wie vorher“ beim Loslassen) */
export function sameTimes(a: Entry, b: Entry): boolean {
  return a.timestamp === b.timestamp && a.activity?.minutes === b.activity?.minutes && !!a.activity?.ongoing === !!b.activity?.ongoing;
}

/** #76 §2-4: Texte, wenn „Rückgängig“ nichts schreibt (statt „✓ Zurückgenommen“). */
export const UNDO_GONE = 'Eintrag gibt es nicht mehr – nichts zurückgenommen';
export const UNDO_CHANGED = 'Inzwischen geändert – nicht zurückgenommen';
export const UNDO_NOT_REMOVED = 'Inzwischen geändert – nicht entfernt';

/**
 * #76 §2-4: Rückgängig für Uhrzeit bzw. Dauer (Verschieben, Dauer, Beenden) – nur, solange der Eintrag
 * zeitlich noch so ist, wie die Änderung ihn gespeichert hat (`after`). Inzwischen im Fenster, auf einem
 * anderen Gerät oder per Abgleich anders gesetzt bzw. gelöscht: nichts überschreiben, sondern den Grund
 * liefern. Sonst der zu speichernde Eintrag (undoFields: inzwischen getippte Notizen bleiben).
 */
export function undoTimes(current: Entry | undefined, after: Entry, before: Entry): Entry | string {
  if (!current) return UNDO_GONE;
  if (!sameTimes(current, after)) return UNDO_CHANGED;
  return undoFields(current, before);
}

/** Gleicher Inhalt (Schlüssel-Reihenfolge egal) – für „seit dem Speichern unverändert“. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * #76 §2-2: ein neu angelegter Eintrag – „Rückgängig“ entfernt ihn nur, solange er seit dem Speichern
 * unverändert ist (`saved` = wie ihn der Speicher abgelegt hat: gleiches `updatedAt` und gleicher Inhalt).
 * null = entfernen, sonst der Grund.
 */
export function undoAddBlocked(current: Entry | undefined, saved: Entry | undefined): string | null {
  if (!current) return UNDO_GONE;
  if (!saved || current.updatedAt !== saved.updatedAt || !sameValue(current, saved)) return UNDO_NOT_REMOVED;
  return null;
}
