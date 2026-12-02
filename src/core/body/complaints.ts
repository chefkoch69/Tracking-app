import { fmtLevel } from '../fields/fieldTypes';
import type { BodyObservation, Entry, Tracker } from '../model/types';
import { featureLabel, levelName } from './features';
import { observationsOf } from './observations';
import { levelFromScore, regionName } from './regions';

/**
 * Beschwerden von der Körperkarte für Verlauf, Tabelle und Export – aus derselben Quelle wie
 * „Heute“ und die Figur (observationsOf). Aus Tagebuch-Feldern abgeleitete Beobachtungen
 * (Kopfschmerz, Bauchschmerz, Kälte) stehen dort schon als Feldwert und zählen nicht doppelt.
 */

type CustomFeatures = { id: string; label: string }[];

/**
 * Stärke 0,5–3 einer Beobachtung als Beschwerde. Schieber 0 („keine“) und Stufe 0 sind keine
 * Beschwerde (undefined); ohne Stärke („ja“) zählt sie wie auf der Figur als „leicht“ (1).
 */
export function complaintLevel(o: BodyObservation): number | undefined {
  const level = typeof o.level === 'number' && o.level > 0 ? o.level : undefined;
  if (typeof o.score === 'number') return o.score > 0 ? (level ?? levelFromScore(o.score)) : undefined;
  if (typeof o.level === 'number') return level;
  return 1;
}

/** Eigene Merkmale ohne Liste: „eigen-knacken“ → „Knacken“. */
function featureName(id: string, custom: CustomFeatures): string {
  const label = featureLabel(id, custom);
  if (label !== id || !id.startsWith('eigen-')) return label;
  const words = id.slice('eigen-'.length).replace(/-+/g, ' ').trim();
  return words ? words[0].toLocaleUpperCase('de-DE') + words.slice(1) : id;
}

/** „Knie links · Schmerz“ – wie auf „Heute“. */
export function observationLabel(o: BodyObservation, custom: CustomFeatures = []): string {
  return `${regionName(o.region)} · ${featureName(o.feature, custom)}`;
}

/** Kurz, was angegeben wurde: „stark · 7/10 · stechend“; ohne Stärke „ja“, Schieber auf 0 „keine“. */
export function observationText(o: BodyObservation): string {
  const lv = complaintLevel(o);
  const graded = typeof o.score === 'number' || typeof o.level === 'number';
  const strength = !graded ? 'ja' : lv !== undefined ? (levelName(lv) ?? fmtLevel(lv)) : 'keine';
  return [strength, typeof o.score === 'number' && `${o.score}/10`, o.quality?.length && o.quality.join(', '), o.note?.trim()]
    .filter(Boolean)
    .join(' · ');
}

export interface BodyComplaint {
  label: string;
  /** 0,5 sehr leicht … 3 stark */
  level: number;
  /** „3 · stark“ – wie bei den Tagebuch-Skalen */
  text: string;
  timestamp: string;
}

/** Beschwerden auf der Körperkarte in diesen Einträgen (nur mit Stärke über 0, ohne abgeleitete). */
export function bodyComplaintsOf(trackers: Tracker[], entries: Entry[], custom: CustomFeatures = []): BodyComplaint[] {
  const out: BodyComplaint[] = [];
  for (const o of observationsOf(trackers, entries)) {
    if (o.derived) continue;
    const level = complaintLevel(o);
    if (level === undefined) continue;
    const word = levelName(level);
    out.push({ label: observationLabel(o, custom), level, text: word ? `${fmtLevel(level)} · ${word}` : fmtLevel(level), timestamp: o.timestamp });
  }
  return out;
}
