import { dayKey } from '../model/dates';
import type { HealthDay } from '../model/types';

/**
 * Zepp-Export (Amazfit) einlesen. Die Zepp-App liefert eine Zip-Datei mit CSV-Tabellen, u. a.
 *   SLEEP/SLEEP_….csv      date, deepSleepTime, shallowSleepTime, wakeTime, start, stop, REMTime, naps
 *   ACTIVITY/ACTIVITY_….csv date, steps, distance, runDistance, calories
 *   HEARTRATE_AUTO/….csv   date, time, heartRate
 * Die Spaltennamen werden ohne Rücksicht auf Groß-/Kleinschreibung gesucht, fehlende Spalten
 * einfach übersprungen. Ergebnis: ein Gesundheits-Tag je Datum (wie vom Kurzbefehl).
 */

export interface CsvFile {
  name: string;
  text: string;
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const split = (l: string) => {
    const out: string[] = [];
    let cur = '';
    let q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out.map((x) => x.trim());
  };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((l) => {
    const cells = split(l);
    return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
  });
}

/** „2026-11-30 10:24:00+0000“ oder ISO → Date (lokal ausgewertet). */
function toDate(s: string | undefined): Date | null {
  if (!s) return null;
  const iso = s.trim().replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
const num = (s: string | undefined) => {
  const n = Number(String(s ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export interface ZeppResult {
  days: HealthDay[];
  sleepNights: number;
  stepDays: number;
}

export function parseZeppExport(files: CsvFile[]): ZeppResult {
  const byDate = new Map<string, HealthDay>();
  const day = (k: string) => {
    let d = byDate.get(k);
    if (!d) {
      d = { date: k, source: 'health' };
      byDate.set(k, d);
    }
    return d;
  };
  let sleepNights = 0;
  let stepDays = 0;
  const restHr = new Map<string, number[]>();

  for (const f of files) {
    const name = f.name.toUpperCase();
    const rows = parseCsv(f.text);
    if (/SLEEP/.test(name) && !/NAP/.test(name)) {
      for (const r of rows) {
        const stop = toDate(r['stop']);
        const start = toDate(r['start']);
        const deep = num(r['deepsleeptime']) ?? 0;
        const light = num(r['shallowsleeptime']) ?? 0;
        const rem = num(r['remtime']) ?? 0;
        const asleep = deep + light + rem;
        if (!stop || asleep <= 0) continue;
        const d = day(dayKey(stop));
        d.wake = hhmm(stop);
        d.sleepHours = Math.round((asleep / 60) * 100) / 100;
        if (start) d.sleepStart = hhmm(start);
        sleepNights++;
      }
    } else if (/ACTIVITY/.test(name) && !/MINUTE|STAGE/.test(name)) {
      for (const r of rows) {
        const steps = num(r['steps']);
        if (!r['date'] || steps === null || steps <= 0) continue;
        const d = day(r['date'].slice(0, 10));
        d.steps = Math.round(steps);
        const kcal = num(r['calories']);
        if (kcal !== null && kcal > 0) d.activeKcal = Math.round(kcal);
        stepDays++;
      }
    } else if (/HEARTRATE/.test(name)) {
      // Ruhepuls näherungsweise: niedrigster Wert der Nacht (0–6 Uhr)
      for (const r of rows) {
        const hr = num(r['heartrate']);
        const t = r['time'] ?? '';
        if (!r['date'] || hr === null || hr < 30 || hr > 200) continue;
        const h = Number(t.slice(0, 2));
        if (!(h >= 0 && h < 6)) continue;
        const k = r['date'].slice(0, 10);
        restHr.set(k, [...(restHr.get(k) ?? []), hr]);
      }
    }
  }
  for (const [k, list] of restHr) {
    const sorted = [...list].sort((a, b) => a - b);
    day(k).restingHr = sorted[Math.floor(sorted.length * 0.1)];
  }
  const days = [...byDate.values()].filter((d) => d.wake || d.steps !== undefined || d.restingHr !== undefined).sort((a, b) => a.date.localeCompare(b.date));
  return { days, sleepNights, stepDays };
}
