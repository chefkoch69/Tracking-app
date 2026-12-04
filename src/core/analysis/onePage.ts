import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { AppData, FieldValue, HealthDay, HistoryEvent, LabValue, Tracker } from '../model/types';
import { diaryDayEnd, lastSymptomOnset, observationDetails, onsetText } from '../body/anamnesis';
import { fuzzyKey, historyStatusLabel, historyTypeLabel, periodText, sourceText } from '../body/history';
import { fmtLevel, itemName, listItems, polarityOf } from '../fields/fieldTypes';
import { isMedField } from '../diary/favorites';
import { MOODS } from '../diary/feedback';
import { observationsOf } from '../body/observations';
import { complaintLevel } from '../body/complaints';
import { featureLabel } from '../body/features';
import { regionName } from '../body/regions';
import { labKey, labResultText, labStatus, rangeText } from '../labs/labs';
import { curveAverage, dailyCurves, type Curves } from './curves';
import { checkInDays, inRange, reportDetailLines, reportHeadLines, symptomSummary } from './report';

/**
 * C1 – Arztbericht auf einer Seite: was ein Arzt in 10 Minuten braucht.
 * Zeitraum, Verlauf (Befinden, Beschwerden, Schlaf), häufigste Beschwerden, Körperstellen,
 * Medikamente, auffällige Laborwerte. Nur Zählungen aus den eigenen Einträgen – keine Deutung (D-009).
 */

export interface OnePageComplaint {
  label: string;
  daysWith: number;
  daysTracked: number;
  /** Ø Tageshöchstwert an Tagen mit Beschwerde (0,5–3) */
  typical: number;
  max: number;
  trend: 'better' | 'worse' | 'same' | null;
  /** erster Tag mit dieser Beschwerde (Rückblick bis 1 Jahr vor Ende des Zeitraums) */
  first?: string;
  /** letzter Tag mit dieser Beschwerde im Zeitraum */
  last?: string;
  /** B3: angegebener Beginn, z. B. „seit 27.11. (4 Tage), plötzlich“ */
  since?: string;
}

export interface OnePageSpot {
  region: string;
  feature: string;
  days: number;
  max?: number;
  /** „seit …“ aus der letzten Angabe mit Beginn (B2), sonst „zuerst am …“: erster Tag überhaupt (bis zum Ende des Zeitraums), wie im Verlauf */
  since?: string;
  /** Angaben der letzten Beobachtung (Charakter, Verlauf, schlimmer/besser, Ausstrahlung …) */
  details: string[];
  /** nur aus Tagebuch-Feldern abgeleitet (z. B. „Kopfschmerz“ → Kopf) – steht schon bei den Beschwerden */
  derived: boolean;
}

export interface OnePageMed {
  name: string;
  days: number;
}

export interface OnePage {
  days: number;
  /** Tage mit irgendeinem Eintrag */
  tracked: number;
  curves: Curves;
  moodAvg: number | null;
  symptomAvg: number | null;
  sleepAvg: number | null;
  complaints: OnePageComplaint[];
  spots: OnePageSpot[];
  meds: OnePageMed[];
  labs: LabValue[];
  /** Vorgeschichte (K1b), neueste zuerst */
  history: HistoryEvent[];
}

/** „14.10.“ – mit Jahr („14.10.2025“), wenn es nicht das Jahr des Zeitraum-Endes ist (wie im Verlauf). */
export function firstDayText(day: string, end: string): string {
  const short = parseDayKey(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
  return day.slice(0, 4) !== end.slice(0, 4) ? `${short}${day.slice(0, 4)}` : short;
}

/** Kurven höchstens über 90 Tage, damit sie auf eine Seite passen. */
export const ONE_PAGE_MAX_DAYS = 90;

export function onePage(data: AppData, trackers: Tracker[], from: string, to: string): OnePage {
  const days = Math.round((parseDayKey(to).getTime() - parseDayKey(from).getTime()) / 86400000) + 1;
  const curveDays = Math.min(ONE_PAGE_MAX_DAYS, Math.max(7, days));
  const curves = dailyCurves({ ...data, trackers }, to, curveDays);
  const ids = new Set(trackers.map((t) => t.id));
  const entries = inRange(data.entries.filter((e) => ids.has(e.trackerId)), from, to);

  const checkedDays = checkInDays(data.days);
  const trackedDays = new Set(entries.map((e) => entryDay(e.timestamp)));
  for (const k of checkedDays) if (k >= from && k <= to) trackedDays.add(k);

  // Häufigste Beschwerden: nur Skalen „höher = schlechter“, nach Tagen mit Beschwerde
  const complaints = symptomSummary(trackers, data.entries, from, to, checkedDays)
    .filter((r) => r.field.type === 'scale' && polarityOf(r.field) === 'higher-worse' && r.daysWith > 0)
    .map((r) => {
      const base = r.field.config.min ?? 0;
      const byDay = new Map<string, number>();
      for (const e of entries) {
        const v = e.trackerId === r.tracker.id ? e.values[r.field.id] : undefined;
        if (typeof v === 'number' && v > base) byDay.set(entryDay(e.timestamp), Math.max(byDay.get(entryDay(e.timestamp)) ?? 0, v));
      }
      const vals = [...byDay.values()];
      const daysWith = [...byDay.keys()].sort();
      const since = dayKey(addDays(parseDayKey(to), -365));
      let first = daysWith[0];
      for (const x of data.entries) {
        if (x.trackerId !== r.tracker.id) continue;
        const v = x.values[r.field.id];
        const d = entryDay(x.timestamp);
        if (typeof v === 'number' && v > base && d >= since && d <= to && (!first || d < first)) first = d;
      }
      const endRef = diaryDayEnd(to);
      const onset = lastSymptomOnset(data.entries, r.field.id, endRef);
      return {
        first,
        last: daysWith[daysWith.length - 1],
        ...(onset ? { since: onsetText(onset, endRef) } : {}),
        label: r.label,
        daysWith: r.daysWith,
        daysTracked: r.daysTracked,
        typical: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0,
        max: r.max ?? 0,
        trend: r.trend,
      };
    })
    .sort((a, b) => b.daysWith - a.daysWith || b.typical - a.typical)
    .slice(0, 6);

  // Körperstellen: Tage je Stelle und Merkmal
  const refEnd = diaryDayEnd(to);
  const spotMap = new Map<string, { region: string; feature: string; days: Set<string>; max?: number; derived: boolean; latest?: ReturnType<typeof observationsOf>[number]; onsetObs?: ReturnType<typeof observationsOf>[number] }>();
  // observationsOf liefert neueste zuerst
  for (const o of observationsOf(trackers, entries)) {
    const k = `${o.region}|${o.feature}`;
    const s = spotMap.get(k) ?? { region: o.region, feature: o.feature, days: new Set<string>(), latest: o, derived: true };
    if (!o.derived) s.derived = false;
    if (!s.onsetObs && o.onset) s.onsetObs = o;
    s.days.add(entryDay(o.timestamp));
    if (o.level !== undefined) s.max = Math.max(s.max ?? 0, o.level);
    spotMap.set(k, s);
  }
  // Erster Tag je Stelle über alle Einträge bis zum Ende des Zeitraums – wie „zuerst am“ im Verlauf
  // (complaintDetail): nur eigene Angaben mit Beschwerde, nicht nur der erste Tag im Zeitraum.
  const firstEver = new Map<string, string>();
  for (const o of observationsOf(trackers, data.entries.filter((e) => ids.has(e.trackerId) && e.body?.length))) {
    if (o.derived || complaintLevel(o) === undefined) continue;
    const d = entryDay(o.timestamp);
    const k = `${o.region}|${o.feature}`;
    if (d <= to && d < (firstEver.get(k) ?? '9999')) firstEver.set(k, d);
  }
  const spots = [...spotMap.values()]
    .map((s) => {
      const inRangeFirst = [...s.days].sort()[0];
      const ever = firstEver.get(`${s.region}|${s.feature}`);
      const firstDay = ever && (!inRangeFirst || ever < inRangeFirst) ? ever : inRangeFirst;
      const since = s.onsetObs?.onset ? onsetText(s.onsetObs.onset, refEnd) : firstDay ? `zuerst am ${firstDayText(firstDay, to)}` : undefined;
      const latest = s.latest ? { ...s.latest, onset: undefined, note: undefined } : undefined;
      return { region: s.region, feature: s.feature, days: s.days.size, max: s.max, since, details: latest ? observationDetails(latest, refEnd) : [], derived: s.derived };
    })
    // abgeleitete Stellen stehen schon bei den Beschwerden und werden nicht gezeigt – eigene Angaben zuerst
    .sort((a, b) => Number(a.derived) - Number(b.derived) || b.days - a.days || (b.max ?? 0) - (a.max ?? 0))
    .slice(0, 5);

  // Medikamente: Freitext-Felder „Medikament …“, Tage je Mittel
  const medDays = new Map<string, { name: string; days: Set<string> }>();
  for (const t of trackers) {
    const medFields = t.fields.filter(isMedField);
    for (const e of entries) {
      if (e.trackerId !== t.id) continue;
      for (const f of medFields) {
        const v: FieldValue | undefined = e.values[f.id];
        if (typeof v !== 'string') continue;
        for (const item of listItems(v)) {
          const name = itemName(item);
          const key = name.toLocaleLowerCase('de-DE');
          const m = medDays.get(key) ?? { name, days: new Set<string>() };
          m.days.add(entryDay(e.timestamp));
          medDays.set(key, m);
        }
      }
    }
  }
  const meds = [...medDays.values()].map((m) => ({ name: m.name, days: m.days.size })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, 'de')).slice(0, 8);

  const labs = flaggedLabs(data.labs ?? [], from, to);

  return {
    days,
    tracked: trackedDays.size,
    curves,
    moodAvg: curveAverage(curves.mood),
    symptomAvg: curveAverage(curves.symptoms),
    sleepAvg: curveAverage(curves.sleep),
    complaints,
    spots,
    meds,
    labs,
    history: [...(data.history ?? [])].sort((a, b) => fuzzyKey(b.start).localeCompare(fuzzyKey(a.start))).slice(0, 8),
  };
}

/**
 * Auffällige Laborwerte für das Blatt und „Das sage ich“: nur außerhalb des Referenzbereichs des Labors (D-012),
 * und nur, wenn es die **neueste** Messung dieses Werts bis zum Ende des Zeitraums ist – ein später wieder
 * normaler Wert verdrängt den alten auffälligen. Gibt es im Zeitraum einen Befund, zählen nur Werte aus dem
 * Zeitraum; sonst die letzten Messungen davor (bis 1 Jahr zurück).
 */
export function flaggedLabs(all: LabValue[], from: string, to: string, max = 8): LabValue[] {
  const since = dayKey(addDays(parseDayKey(from), -365));
  const latest = new Map<string, LabValue>();
  for (const l of all) {
    if (l.date > to || l.date < since) continue;
    const k = labKey(l.name);
    const cur = latest.get(k);
    if (!cur || l.date > cur.date) latest.set(k, l);
  }
  const anyInPeriod = all.some((l) => l.date >= from && l.date <= to);
  return [...latest.values()]
    .filter((l) => labStatus(l) === 'hoch' || labStatus(l) === 'niedrig')
    .filter((l) => !anyInPeriod || l.date >= from)
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'de'))
    .slice(0, max);
}

/** Stärke einer Beschwerde (0–3) in Worten. */
export const levelWord = (v: number) => (v < 0.75 ? 'sehr leicht' : v < 1.5 ? 'leicht' : v < 2.5 ? 'mittel' : 'stark');

/** „meist leicht, bis mittel“ – ohne „bis“, wenn die stärkste gleich der typischen ist. */
export function strengthText(typical: number, max: number): string {
  const a = levelWord(typical);
  const b = levelWord(max);
  return a === b ? `meist ${a}` : `meist ${a}, bis ${b}`;
}

/** Eine Zeile unter „Das sage ich“ (Seite Arzttermin): fett gesetzter Name, dann die Zählung. */
export interface TalkPoint {
  label: string;
  text: string;
}

/**
 * D-028 – „Das sage ich“: höchstens 4 kurze, vorlesbare Zeilen aus dem Bericht auf einer Seite.
 * Reihenfolge: die zwei häufigsten Beschwerden, die häufigste Körperstelle, dann weitere;
 * das häufigste Medikament als letzte Zeile. Nur Zählungen, keine Deutung (D-009).
 */
export function talkPoints(p: Pick<OnePage, 'complaints' | 'spots' | 'meds'>, custom: { id: string; label: string }[] = [], max = 4): TalkPoint[] {
  const complaints: TalkPoint[] = p.complaints.map((c) => ({
    label: c.label,
    text: `an ${c.daysWith} von ${c.daysTracked} Tagen, ${strengthText(c.typical, c.max)}${c.trend === 'worse' ? ' – mehr als davor' : c.trend === 'better' ? ' – weniger als davor' : ''}`,
  }));
  const spots: TalkPoint[] = p.spots
    .filter((s) => !s.derived)
    .map((s) => ({
      label: `${regionName(s.region)} · ${featureLabel(s.feature, custom)}`,
      text: [`an ${s.days} ${s.days === 1 ? 'Tag' : 'Tagen'}`, s.since, ...s.details.slice(0, 2)].filter(Boolean).join(' · '),
    }));
  const order: TalkPoint[] = [];
  for (let i = 0; i < Math.max(complaints.length, spots.length); i++) {
    // je Runde zwei Beschwerden, dann eine Stelle – die häufigsten zuerst
    if (complaints[2 * i]) order.push(complaints[2 * i]);
    if (complaints[2 * i + 1]) order.push(complaints[2 * i + 1]);
    if (spots[i]) order.push(spots[i]);
  }
  const med = p.meds[0];
  const room = med ? max - 1 : max;
  const out = order.slice(0, Math.max(0, room));
  if (med && max > 0) out.push({ label: med.name, text: `an ${med.days} ${med.days === 1 ? 'Tag' : 'Tagen'} genommen` });
  return out;
}

/** Datum im Bericht: „3.11.26“ (überall gleich, ohne führende Nullen). */
export const reportDate = (k: string) => parseDayKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: '2-digit' });

/** Kurzfassung der drei Kurven in Worten, wie über den Kurven im Bericht. */
export function curveWords(p: Pick<OnePage, 'moodAvg' | 'symptomAvg' | 'sleepAvg'>): { mood: string; symptoms: string; sleep: string } {
  return {
    mood: p.moodAvg === null ? 'keine Angaben' : `meist ${MOODS[Math.max(0, Math.min(4, Math.round(p.moodAvg) - 1))].label}`,
    symptoms: p.symptomAvg === null ? 'keine Angaben' : p.symptomAvg < 0.25 ? 'meist keine' : `meist ${levelWord(p.symptomAvg)}`,
    sleep: p.sleepAvg === null ? 'keine Angaben' : `Ø ${fmtLevel(Math.round(p.sleepAvg * 10) / 10)} h`,
  };
}

export interface OnePageTextOptions {
  /** Vorgeschichte mitnehmen. Standard aus: die Vorgeschichte ist in der App ausgeblendet (D-028), die Daten bleiben gespeichert. */
  history?: boolean;
  /** Anhang: Übersicht aller Messgrößen, alle Laborwerte, jeder Tag mit seinen Einträgen */
  appendix?: boolean;
  /** Gesundheitsdaten im Anhang */
  health?: boolean;
}

/**
 * Textfassung des Berichts auf einer Seite („Als Text kopieren“): derselbe Inhalt wie die Vorschau –
 * offene Fragen, Verlauf, Beschwerden, Körperstellen, Medikamente, auffällige Laborwerte (Vorgeschichte nur auf ausdrücklichen Wunsch).
 * Die Tagesliste kommt nur mit dem Anhang dazu. Nur Zählungen, keine Deutung (D-009).
 */
export function onePageText(data: AppData, trackers: Tracker[], from: string, to: string, opts: OnePageTextOptions = {}): string {
  const p = onePage(data, trackers, from, to);
  // D-028: Name und Geburtsdatum stehen nicht mehr im Blatt für den Arzt (bleiben gespeichert)
  const lines = reportHeadLines(from, to, data.profile ? { ...data.profile, name: undefined, birthdate: undefined } : undefined);
  const section = (title: string, rows: string[]) => {
    if (!rows.length) return;
    lines.push(title, ...rows.map((r) => `- ${r}`), '');
  };
  lines.push(`${p.days} Tage, davon an ${p.tracked} etwas eingetragen.`, '');
  const w = curveWords(p);
  section('VERLAUF', [`Befinden: ${w.mood}`, `Beschwerden (stärkste des Tages): ${w.symptoms}`, `Schlaf: ${w.sleep}`]);
  section(
    'HÄUFIGSTE BESCHWERDEN',
    p.complaints.map((c) => {
      const trend = c.trend === 'better' ? ', weniger als davor' : c.trend === 'worse' ? ', mehr als davor' : c.trend === 'same' ? ', gleich wie davor' : '';
      return `${c.label}: an ${c.daysWith} von ${c.daysTracked} Tagen, ${strengthText(c.typical, c.max)}${c.first ? `, zuerst ${reportDate(c.first)}` : ''}${trend}`;
    }),
  );
  section(
    'KÖRPERSTELLEN',
    p.spots
      .filter((s) => !s.derived)
      .map((s) =>
        [`${regionName(s.region)} – ${featureLabel(s.feature, data.bodyFeatures)}: ${s.days} ${s.days === 1 ? 'Tag' : 'Tage'}${s.max !== undefined ? `, bis ${levelWord(s.max)}` : ''}`, s.since, ...s.details]
          .filter(Boolean)
          .join(' · '),
      ),
  );
  section('MEDIKAMENTE', p.meds.map((m) => `${m.name}: ${m.days} ${m.days === 1 ? 'Tag' : 'Tage'}`));
  section(
    'AUFFÄLLIGE LABORWERTE',
    p.labs.map((l) => `${reportDate(l.date)}: ${l.name} ${labResultText(l)} – ${labStatus(l)}${rangeText(l.low, l.high) ? ` (Referenz des Labors ${rangeText(l.low, l.high)})` : ''}`),
  );
  if (opts.history) {
    section(
      'VORGESCHICHTE',
      p.history.map((h) => `${periodText(h)}: ${h.title}${h.regions?.length ? ` (${h.regions.map(regionName).join(', ')})` : ''} · ${historyTypeLabel(h.type)}, ${historyStatusLabel(h.status)} · ${sourceText(h)}`),
    );
  }
  lines.push('Die App zählt nur – sie deutet nichts und stellt keine Diagnose.');
  if (opts.appendix) {
    // Beispiel-Gesundheitsdaten nur, wenn auch Beispiel-Tracker im Bericht sind (wie in der Vorschau)
    const demoIncluded = trackers.some((t) => t.demo);
    const health = opts.health
      ? Object.fromEntries(Object.entries(data.health ?? {}).filter(([, h]) => demoIncluded || h.source !== 'demo'))
      : undefined;
    lines.push('', 'ANHANG', '', ...reportDetailLines(trackers, data.entries, health as Record<string, HealthDay> | undefined, from, to, data.labs ?? [], checkInDays(data.days)));
  }
  return lines.join('\n').trimEnd();
}
