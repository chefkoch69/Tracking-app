import { diaryDayEnd, lastSymptomOnset, onsetText } from '../body/anamnesis';
import { featureLabel } from '../body/features';
import { observationLevel, observationsOf, ownTrackers, type Observation } from '../body/observations';
import { regionName } from '../body/regions';
import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { AppData, Onset, Tracker } from '../model/types';
import { isActivityOnly } from './activities';
import { moodScoreOf } from './mood';
import { symptomFields } from './moments';

/**
 * Tagesübersicht für den Kopf von „Heute“ (D-016): Stimmung, Schlaf, Energie, Beschwerden.
 * Nur Zahlen aus den eigenen Einträgen – keine Bewertung, keine Diagnose (D-009).
 */

export interface ComplaintLine {
  /** Feld-ID – bei Körperstellen `body:<Region>:<Merkmal>` */
  fieldId: string;
  label: string;
  /** Stärke des Tages 0.5–3 (höchster Wert des Tages) */
  level: number;
  /** Körperstelle ohne Stärke (nur „ja“): zählt wie „leicht“, wie in der Figur */
  noLevel?: boolean;
  /** wie viele Tage in Folge (bis einschließlich heute) eingetragen */
  streak: number;
  /** B3: „seit 27.11. (4 Tage), plötzlich“ – wenn ein Beginn angegeben wurde */
  since?: string;
}

export interface DayOverview {
  moodScore?: number;
  sleepHours?: number;
  /** Unterschied zum Vortag (h) */
  sleepDelta?: number;
  energy?: number;
  energyDelta?: number;
  complaints: ComplaintLine[];
  /** stärkste Beschwerde des Tages (0 = an einem eingetragenen Tag keine) */
  worst?: number;
  worstDelta?: number;
  /** Stimmung 1–10 der letzten 7 Tage (ältester zuerst, fehlende Tage undefined) */
  week: (number | undefined)[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Höchster Wert je Beschwerde für alle Tage auf einmal; jeder Tag mit einem Eintrag des Trackers hat einen (ggf. leeren) Datensatz. */
export function complaintLevelsByDay(tracker: Tracker, entries: AppData['entries']): Map<string, Record<string, number>> {
  const { main, more } = symptomFields(tracker);
  const ids = new Set([...main, ...more].map((f) => f.id));
  const out = new Map<string, Record<string, number>>();
  for (const e of entries) {
    // D-030: ein Tag nur mit einer Aktivität ist kein „eingetragen, keine Beschwerden“
    if (e.trackerId !== tracker.id || isActivityOnly(e)) continue;
    const k = entryDay(e.timestamp);
    let rec = out.get(k);
    if (!rec) out.set(k, (rec = {}));
    for (const [id, v] of Object.entries(e.values)) if (ids.has(id) && typeof v === 'number') rec[id] = Math.max(rec[id] ?? 0, v);
  }
  return out;
}

const sleepOf = (data: Pick<AppData, 'health' | 'days'>, day: string) => data.health?.[day]?.sleepHours ?? data.days?.[day]?.sleepHours;

interface BodyLevel {
  region: string;
  feature: string;
  level: number;
  noLevel: boolean;
  onset?: Onset;
}

/** Direkt am Körper eingetragene Beschwerden eines Tages, je Stelle und Art die stärkste (Stärke 0 zählt nicht). */
function bodyLevels(obs: Observation[]): Map<string, BodyLevel> {
  const out = new Map<string, BodyLevel>();
  // neueste zuerst: der erste angegebene Beginn ist der aktuelle
  for (const o of obs) {
    const level = observationLevel(o);
    if (level === undefined) continue;
    const key = `body:${o.region}:${o.feature}`;
    const noLevel = o.level === undefined && o.score === undefined;
    const s = out.get(key);
    if (!s) out.set(key, { region: o.region, feature: o.feature, level, noLevel, onset: o.onset });
    else {
      if (s.noLevel && !noLevel) Object.assign(s, { level, noLevel });
      else if (!noLevel) s.level = Math.max(s.level, level);
      s.onset ??= o.onset;
    }
  }
  return out;
}

export function dayOverview(
  data: Pick<AppData, 'entries' | 'health' | 'days'> & Partial<Pick<AppData, 'trackers' | 'bodyFeatures'>>,
  tracker: Tracker | undefined,
  day: string,
): DayOverview {
  const prev = dayKey(addDays(parseDayKey(day), -1));
  const note = data.days?.[day];
  const sleep = sleepOf(data, day);
  const sleepPrev = sleepOf(data, prev);
  const energy = note?.energy;
  const energyPrev = data.days?.[prev]?.energy;
  const week = Array.from({ length: 7 }, (_, i) => moodScoreOf(data.days?.[dayKey(addDays(parseDayKey(day), i - 6))]));

  // Beschwerden am Körper (Körper-Seite, „＋ Beschwerde am Körper“) – dieselben wie in der Figur.
  // Aus Tagebuch-Feldern abgeleitete Stellen (Kopf, Bauch, Kälte) zählen schon über ihr Feld.
  const bodyTrackers = data.trackers ? ownTrackers(data.trackers) : tracker ? [tracker] : [];
  const bodyByDay = new Map<string, Observation[]>();
  for (const o of observationsOf(bodyTrackers, data.entries)) {
    if (o.derived) continue;
    const k = entryDay(o.timestamp);
    const list = bodyByDay.get(k);
    if (list) list.push(o);
    else bodyByDay.set(k, [o]);
  }
  const bodyCache = new Map<string, Map<string, BodyLevel>>();
  const bodyOn = (k: string) => {
    let b = bodyCache.get(k);
    if (!b) bodyCache.set(k, (b = bodyLevels(bodyByDay.get(k) ?? [])));
    return b;
  };
  const endOfDay = diaryDayEnd(day);

  const fields = tracker ? [...symptomFields(tracker).main, ...symptomFields(tracker).more] : [];
  // Einmal je Tag die Höchstwerte je Beschwerde (statt für jede Beschwerde und jeden Serientag neu).
  const levelsByDay = tracker ? complaintLevelsByDay(tracker, data.entries) : new Map<string, Record<string, number>>();
  const levelsOn = (k: string) => levelsByDay.get(k) ?? {};
  const today = levelsOn(day);
  const yesterday = levelsOn(prev);
  const bodyToday = bodyOn(day);
  const bodyYesterday = bodyOn(prev);
  const pastDays = Array.from({ length: 59 }, (_, i) => dayKey(addDays(parseDayKey(day), -(i + 1))));
  const streakOf = (has: (k: string) => boolean) => {
    let streak = 1;
    for (const k of pastDays) {
      if (has(k)) streak++;
      else break;
    }
    return streak;
  };

  const fieldLines: ComplaintLine[] = fields
    .filter((f) => (today[f.id] ?? 0) > 0)
    .map((f) => {
      const streak = tracker ? streakOf((k) => (levelsOn(k)[f.id] ?? 0) > 0) : 1;
      // B3: angegebener Beginn („seit 27.11.“) hat Vorrang vor der gezählten Serie
      // Ende des Tagebuch-Tags (nächster Tag 4 Uhr) – Einträge kurz nach Mitternacht zählen noch dazu
      const onset = lastSymptomOnset(data.entries, f.id, endOfDay);
      return { fieldId: f.id, label: f.label, level: today[f.id], streak, ...(onset ? { since: onsetText(onset, endOfDay) } : {}) };
    });
  const bodyLines: ComplaintLine[] = [...bodyToday].map(([key, b]) => ({
    fieldId: key,
    label: `${regionName(b.region)} · ${featureLabel(b.feature, data.bodyFeatures)}`,
    level: b.level,
    ...(b.noLevel ? { noLevel: true } : {}),
    streak: streakOf((k) => bodyOn(k).has(key)),
    ...(b.onset ? { since: onsetText(b.onset, endOfDay) } : {}),
  }));
  const complaints = [...fieldLines, ...bodyLines].sort((a, b) => b.level - a.level || b.streak - a.streak);

  // Ein eingetragener Tag ohne Beschwerde zählt als 0 (Wunsch des Eigentümers)
  const tracked = (k: string) => levelsByDay.has(k) || bodyByDay.has(k);
  const worstOf = (fieldLevels: Record<string, number>, body: Map<string, BodyLevel>) => Math.max(0, ...Object.values(fieldLevels), ...[...body.values()].map((b) => b.level));
  const worst = tracked(day) ? worstOf(today, bodyToday) : undefined;
  const worstDelta = worst !== undefined && tracked(prev) ? worst - worstOf(yesterday, bodyYesterday) : undefined;

  return {
    moodScore: moodScoreOf(note),
    sleepHours: sleep,
    sleepDelta: sleep !== undefined && sleepPrev !== undefined ? round1(sleep - sleepPrev) : undefined,
    energy,
    energyDelta: energy !== undefined && energyPrev !== undefined ? energy - energyPrev : undefined,
    complaints,
    worst,
    worstDelta,
    week,
  };
}

/** „seit 3 Tagen“ / „heute“ */
export const streakText = (n: number) => (n <= 1 ? 'heute' : `seit ${n} Tagen`);
