import { lastSymptomOnset, onsetText } from '../body/anamnesis';
import { addDays, DAY_START_HOUR, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { AppData, Tracker } from '../model/types';
import { moodScoreOf } from './mood';
import { symptomFields } from './moments';

/**
 * Tagesübersicht für den Kopf von „Heute“ (D-016): Stimmung, Schlaf, Energie, Beschwerden.
 * Nur Zahlen aus den eigenen Einträgen – keine Bewertung, keine Diagnose (D-009).
 */

export interface ComplaintLine {
  fieldId: string;
  label: string;
  /** Stärke des Tages 0.5–3 (höchster Wert des Tages) */
  level: number;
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

/** Höchster Wert je Beschwerde an einem Tag. */
export function complaintLevels(tracker: Tracker, entries: AppData['entries'], day: string): Record<string, number> {
  const { main, more } = symptomFields(tracker);
  const ids = new Set([...main, ...more].map((f) => f.id));
  const out: Record<string, number> = {};
  for (const e of entries) {
    if (e.trackerId !== tracker.id || entryDay(e.timestamp) !== day) continue;
    for (const [k, v] of Object.entries(e.values)) if (ids.has(k) && typeof v === 'number') out[k] = Math.max(out[k] ?? 0, v);
  }
  return out;
}

const sleepOf = (data: Pick<AppData, 'health' | 'days'>, day: string) => data.health?.[day]?.sleepHours ?? data.days?.[day]?.sleepHours;

export function dayOverview(data: Pick<AppData, 'entries' | 'health' | 'days'>, tracker: Tracker | undefined, day: string): DayOverview {
  const prev = dayKey(addDays(parseDayKey(day), -1));
  const note = data.days?.[day];
  const sleep = sleepOf(data, day);
  const sleepPrev = sleepOf(data, prev);
  const energy = note?.energy;
  const energyPrev = data.days?.[prev]?.energy;
  const week = Array.from({ length: 7 }, (_, i) => moodScoreOf(data.days?.[dayKey(addDays(parseDayKey(day), i - 6))]));

  let complaints: ComplaintLine[] = [];
  let worst: number | undefined;
  let worstDelta: number | undefined;
  if (tracker) {
    const fields = [...symptomFields(tracker).main, ...symptomFields(tracker).more];
    const today = complaintLevels(tracker, data.entries, day);
    const yesterday = complaintLevels(tracker, data.entries, prev);
    const tracked = (k: string) => data.entries.some((e) => e.trackerId === tracker.id && entryDay(e.timestamp) === k);
    complaints = fields
      .filter((f) => (today[f.id] ?? 0) > 0)
      .map((f) => {
        let streak = 1;
        for (let i = 1; i < 60; i++) {
          const k = dayKey(addDays(parseDayKey(day), -i));
          if ((complaintLevels(tracker, data.entries, k)[f.id] ?? 0) > 0) streak++;
          else break;
        }
        // B3: angegebener Beginn („seit 27.11.“) hat Vorrang vor der gezählten Serie
        // Ende des Tagebuch-Tags (nächster Tag 4 Uhr) – Einträge kurz nach Mitternacht zählen noch dazu
        const endOfDay = new Date(parseDayKey(day).getTime() + 86400000 + DAY_START_HOUR * 3600000 - 1);
        const onset = lastSymptomOnset(data.entries, f.id, endOfDay);
        return { fieldId: f.id, label: f.label, level: today[f.id], streak, ...(onset ? { since: onsetText(onset, endOfDay) } : {}) };
      })
      .sort((a, b) => b.level - a.level || b.streak - a.streak);
    // Ein eingetragener Tag ohne Beschwerde zählt als 0 (Wunsch des Eigentümers)
    if (tracked(day)) worst = Math.max(0, ...Object.values(today));
    if (worst !== undefined && tracked(prev)) worstDelta = worst - Math.max(0, ...Object.values(yesterday));
  }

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
