import { addDays, dayKey, diaryDay, parseDayKey } from '../model/dates';
import type { Entry, FieldDef, FieldValue } from '../model/types';
import { fmtLevel, isEmptyValue } from './fieldTypes';
import { normLabel } from './labels';

/**
 * D-039 – Vorbelegungen und Startwerte. Ein Startwert bestimmt nur, wo ein Uhrzeit-Rad oder das
 * erste „+“/„−“ beginnt. Gespeichert wird er erst, wenn man das Feld antippt (beim Uhrzeitfeld setzt
 * das Antippen den Startwert sichtbar ein, ✕ entfernt ihn). Nichts wird beim Laden oder Speichern
 * still gesetzt.
 *
 * Die Tabelle hängt am normalisierten Feldnamen (wie `fieldByLabel`), nicht an der Feld-Config:
 * So gilt sie sofort auch für bestehende Tagebücher – ohne Migration, ohne neues Datenfeld, die
 * gespeicherten IDs bleiben (D-003).
 */

/** Woher ein Startwert kommt – in dieser Reihenfolge, danach der feste Wert `start`. */
export type StartSource = 'now' | 'recent' | 'wake+10' | 'alarm';

export interface InputPreset {
  /** Fester Startwert, wenn keine Quelle etwas liefert ('08:00', 120). Unsichtbar, nie ein Chip. */
  start?: string | number;
  /** Quellen vor `start`, in dieser Reihenfolge. 'now' gilt nur, wenn „jetzt“ erlaubt ist ({@link nowAllowed}). */
  startFrom?: StartSource[];
  /** Wann der Knopf „jetzt“ erscheint: nie · heute · heute 20–04 Uhr · heute 04–10 Uhr. Ohne Angabe: heute. */
  now?: 'never' | 'today' | 'evening' | 'morning';
  /** Wie viele eigene letzte Werte als Chips „06:30 wie zuletzt“ (#76: Vorschläge nur aus echten Eingaben). */
  recent?: number;
  /** Geplante Uhrzeit (Wecker): kein Ereignis, keine Zukunftssperre. */
  planned?: boolean;
  /** Startwert aus eigenen Uhrzeiten auf so viele Minuten runden (Handy 23:12 → Rad bei 23:10). Chips bleiben genau. */
  round?: number;
  /**
   * Das Feld beschreibt die Nacht (Handy weggelegt, Wecker). In der Schlaf-Karte („letzte Nacht“) gehört es
   * zum Abend davor – dann zählt für „jetzt“ dieser Abend, nicht der angezeigte Tag ({@link isLiveEntry}).
   */
  night?: boolean;
}

const measure = (start: number): InputPreset => ({ startFrom: ['recent'], start });

/** Startwerte je Feldname (normalisiert). Typische Messwerte nur als unsichtbarer Startpunkt des „+“. */
export const PRESETS: Record<string, InputPreset> = {
  // Wunsch des Eigentümers (04.12.): der Wecker startet immer bei 08:00, nie „jetzt“
  'wecker gestellt auf': { start: '08:00', now: 'never', recent: 2, planned: true, night: true },
  // abends heute: jetzt (man trägt kurz vor dem Schlafen ein); sonst der eigene letzte Wert, sonst 23:00
  'handy weggelegt um': { startFrom: ['now', 'recent'], start: '23:00', now: 'evening', recent: 2, round: 5, night: true },
  // N4 (eigene Aufstehzeit-Steuerung) folgt später; hier nur „jetzt“ vor 10 Uhr und der Startwert im Formular „Alles“
  'aufgestanden um': { startFrom: ['wake+10', 'now', 'recent'], start: '07:30', now: 'morning', round: 5 },
  'blutdruck oben': measure(120),
  'blutdruck unten': measure(80),
  puls: measure(70),
  'körpertemperatur': measure(36.8),
  sauerstoff: measure(97),
  raumtemperatur: measure(21),
  gewicht: measure(70),
  'körpergewicht': measure(70),
};

/**
 * Startwerte eines Felds über seinen Namen. Groß/Klein und Leerzeichen am Rand sind egal (`normLabel`, wie
 * `fieldByLabel` und die Momente). Bewusst nicht: doppelte Leerzeichen oder Satzzeichen im Namen
 * („Puls?“) – ein so umbenanntes Feld hat dann keinen Startwert und verhält sich wie bisher.
 */
export function presetFor(field: Pick<FieldDef, 'label'>): InputPreset | undefined {
  return PRESETS[normLabel(field.label)];
}

/** Wie lange ein ausdrücklich gewählter Eintragszeitpunkt noch als „jetzt“ gilt (Formular „Alles“). */
export const LIVE_WINDOW_MIN = 30;

export interface LiveContext {
  /** Tagebuch-Tag, in den eingetragen wird. */
  day: string;
  now: Date;
  /** Feste Uhrzeit aus der Tagesansicht (D-032) – dann ist es nie „jetzt“. */
  clock?: string;
  /** Ausdrücklicher Zeitpunkt des Eintrags (Formular mit „Wann?“, Bearbeiten). */
  at?: Date;
  /** Schlaf-Karte: Tagebuch-Tag des Abends, zu dem Nachtfelder gehören (letzte Nacht = Vortag). */
  nightOf?: string;
}

/**
 * Wird gerade für „jetzt“ eingetragen? Nur dann darf es „jetzt“ geben und nur dann zählt der Startwert „jetzt“.
 * - feste Uhrzeit (Tagesansicht): nie
 * - Nachtfeld in der Schlaf-Karte: nur, wenn der Abend dieser Nacht heute ist (letzte Nacht: nie)
 * - ausdrücklicher Zeitpunkt: nur heute und höchstens {@link LIVE_WINDOW_MIN} Minuten von jetzt entfernt
 * - sonst: wenn der Tag der heutige Tagebuch-Tag ist
 */
export function isLiveEntry(p: InputPreset | undefined, ctx: LiveContext): boolean {
  const today = diaryDay(ctx.now);
  if (ctx.clock) return false;
  if (p?.night && ctx.nightOf) return ctx.nightOf === today;
  if (ctx.at && Number.isFinite(ctx.at.getTime())) {
    return diaryDay(ctx.at) === today && Math.abs(ctx.at.getTime() - ctx.now.getTime()) <= LIVE_WINDOW_MIN * 60000;
  }
  return ctx.day === today;
}

/** Darf „jetzt“ angeboten werden? Nur am heutigen Tag und nur, wenn die Tageszeit zur Frage passt. */
export function nowAllowed(p: InputPreset | undefined, ctx: { isToday: boolean; hour: number }): boolean {
  if (!ctx.isToday) return false;
  switch (p?.now ?? 'today') {
    case 'never':
      return false;
    case 'evening':
      return ctx.hour >= 20 || ctx.hour < 4;
    case 'morning':
      return ctx.hour >= 4 && ctx.hour < 10;
    default:
      return true;
  }
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const pad = (n: number) => String(n).padStart(2, '0');

/** „HH:MM“ aus einer Uhrzeit. */
export const clockOf = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Uhrzeit „HH:MM“ auf `step` Minuten runden (über Mitternacht: 23:58 → 00:00). */
export function roundClock(clock: string, step = 5): string {
  const m = CLOCK.exec(clock);
  if (!m || step <= 1) return clock;
  const total = Math.round((Number(m[1]) * 60 + Number(m[2])) / step) * step;
  const t = ((total % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

function plusMinutes(clock: string, min: number): string | undefined {
  const m = CLOCK.exec(clock);
  if (!m) return undefined;
  const t = (((Number(m[1]) * 60 + Number(m[2]) + min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

const clamp = (n: number, min?: number, max?: number) => {
  let x = n;
  if (min !== undefined) x = Math.max(min, x);
  if (max !== undefined) x = Math.min(max, x);
  return x;
};

/** Ein eigener Wert als Startwert (`rounded`: Uhrzeiten auf `p.round` Minuten) bzw. als Chip (genau). */
function asOwn(p: InputPreset, v: FieldValue, rounded = false): string | number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && CLOCK.test(v)) return rounded && p.round ? roundClock(v, p.round) : v;
  return undefined;
}

export interface StartContext {
  /** Wird für den heutigen Tagebuch-Tag eingetragen (ohne feste Uhrzeit)? */
  isToday: boolean;
  now: Date;
  /** Eigene letzte Werte, neueste zuerst ({@link recentValues}). */
  recent: FieldValue[];
  /** Aufwachzeit „HH:MM“, falls bekannt. */
  wake?: string;
  /** Wecker „HH:MM“ vom Vorabend, falls bekannt. */
  alarm?: string;
  /** Grenzen des Felds – ein Startwert liegt nie darunter bzw. darüber. */
  min?: number;
  max?: number;
}

/**
 * Wo das Rad bzw. das erste „+“/„−“ beginnt: die Quellen aus `startFrom` der Reihe nach, sonst `start`.
 * Ohne Startwert: undefined (dann gilt das bisherige Verhalten des Felds).
 */
export function startFor(p: InputPreset, ctx: StartContext): string | number | undefined {
  let out: string | number | undefined;
  for (const src of p.startFrom ?? []) {
    if (src === 'now' && nowAllowed(p, { isToday: ctx.isToday, hour: ctx.now.getHours() })) out = clockOf(ctx.now);
    else if (src === 'recent') out = ctx.recent.map((v) => asOwn(p, v, true)).find((v) => v !== undefined);
    else if (src === 'wake+10' && ctx.wake) out = plusMinutes(ctx.wake, 10);
    else if (src === 'alarm' && ctx.alarm && CLOCK.test(ctx.alarm)) out = ctx.alarm;
    if (out !== undefined) break;
  }
  out ??= p.start;
  return typeof out === 'number' ? clamp(out, ctx.min, ctx.max) : out;
}

/**
 * Chips „06:30 wie zuletzt“: höchstens `p.recent` verschiedene eigene Werte, neueste zuerst – genau so,
 * wie sie eingetragen wurden (nicht gerundet: „wie zuletzt“ muss zum Hinweis „zuletzt 23:12 Uhr“ passen).
 * Ein fester Startwert (Wecker 08:00) wird nicht noch einmal als Chip angeboten.
 */
export function recentChips(p: InputPreset, recent: FieldValue[]): (string | number)[] {
  if (!p.recent) return [];
  const fixed = p.startFrom?.includes('recent') ? undefined : p.start;
  const out: (string | number)[] = [];
  for (const v of recent) {
    const own = asOwn(p, v);
    if (own === undefined || own === fixed || out.includes(own)) continue;
    out.push(own);
    if (out.length >= p.recent) break;
  }
  return out;
}

/**
 * Eigene Werte eines Felds vor dem Zeitpunkt, für den eingetragen wird (beim Nachtragen zählen
 * spätere Einträge nicht), neueste zuerst, höchstens `days` Tage zurück. Reihenfolge von `entries` egal.
 */
export function recentValues(entries: Entry[], fieldId: string, ref: Date, days = 90, max = 20): { v: FieldValue; t: Date }[] {
  const end = ref.getTime();
  const since = end - days * 86400000;
  const hits: { v: FieldValue; t: Date }[] = [];
  for (const e of entries) {
    const v = e.values[fieldId];
    if (isEmptyValue(v)) continue;
    const t = new Date(e.timestamp);
    const ms = t.getTime();
    if (ms >= end || ms < since) continue;
    hits.push({ v: v as FieldValue, t });
  }
  return hits.sort((a, b) => b.t.getTime() - a.t.getTime()).slice(0, max);
}

/**
 * Grauer Hinweis am leeren Messfeld: „zuletzt 72,4 kg · gestern“. Heute relativ (heute/gestern),
 * beim Nachtragen eines früheren Tags immer mit Datum („am 01.12.“) – nie „heute“ für einen anderen Tag.
 */
export function lastHint(v: number, t: Date, unit: string | undefined, ctx: { day: string; isToday: boolean }): string {
  const d = diaryDay(t);
  let when: string;
  if (ctx.isToday && d === ctx.day) when = 'heute';
  else if (ctx.isToday && d === dayKey(addDays(parseDayKey(ctx.day), -1))) when = 'gestern';
  else {
    const p = parseDayKey(d);
    when = `am ${pad(p.getDate())}.${pad(p.getMonth() + 1)}.`;
  }
  return `zuletzt ${fmtLevel(v)}${unit ? ` ${unit}` : ''} · ${when}`;
}
