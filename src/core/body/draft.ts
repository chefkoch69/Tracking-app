import type { BodyObservation, Onset } from '../model/types';
import { isBelly, levelFromScore } from './regions';

/**
 * D-028 Schritt 4: Eine Beschwerde am Körper in 3 Schritten – Wo · Was · Wie stark. Alles
 * Weitere steht unter „＋ Mehr Angaben“ auf demselben Blatt. Gespeichert werden genau dieselben
 * Felder wie im früheren Ablauf mit 8–9 Schritten (BodyObservation), kein neues Format.
 */

export type MainStep = 'where' | 'what' | 'strength';

/** Hauptschritte: ohne Stärke, wenn das Merkmal keine Stufen hat (z. B. „Knacken“). */
export function mainSteps(graded: boolean | undefined): MainStep[] {
  return graded === false ? ['where', 'what'] : ['where', 'what', 'strength'];
}

/** Wo der Ablauf beginnt: Stelle und Art können schon gewählt sein (Tipp in der 3D-Ansicht, Favorit). */
export function firstStep(hasRegion: boolean, hasFeature: boolean, graded: boolean | undefined): MainStep {
  if (!hasRegion) return 'where';
  if (!hasFeature) return 'what';
  return graded === false ? 'what' : 'strength';
}

/** Alles, was man im Ablauf angeben kann. Leere Angaben werden nicht gespeichert. */
export interface BodyDraft {
  score?: number;
  quality?: string[];
  context?: string[];
  onset?: Onset;
  pattern?: BodyObservation['pattern'];
  episode?: BodyObservation['episode'];
  daytime?: string[];
  worse?: string[];
  better?: string[];
  radiates?: string[];
  with?: string[];
  note?: string;
  /** Bauch: Felder 1–6 des Lokalisationsschemas */
  zones?: string[];
}

/** Je gewählter Stelle eine Beobachtung – wie bisher; die eigene Stelle strahlt nicht in sich selbst aus. */
export function draftObservations(regions: string[], feature: string, graded: boolean | undefined, d: BodyDraft): BodyObservation[] {
  const has = (l?: string[]): l is string[] => !!l && l.length > 0;
  return regions.map((region) => {
    const o: BodyObservation = { region, feature };
    if (d.score !== undefined && graded !== false) {
      o.score = d.score;
      const l = levelFromScore(d.score);
      if (l !== undefined) o.level = l;
    }
    if (has(d.quality)) o.quality = d.quality;
    if (has(d.context)) o.context = d.context;
    if (d.onset) o.onset = d.onset;
    if (d.pattern) o.pattern = d.pattern;
    if (d.pattern === 'episodes' && d.episode) o.episode = d.episode;
    if (has(d.daytime)) o.daytime = d.daytime;
    if (has(d.worse)) o.worse = d.worse;
    if (has(d.better)) o.better = d.better;
    const rad = (d.radiates ?? []).filter((r) => r !== region);
    if (rad.length) o.radiates = rad;
    if (has(d.with)) o.with = d.with;
    if (d.note?.trim()) o.note = d.note.trim();
    if (isBelly(region) && has(d.zones)) o.zones = [...d.zones].sort();
    return o;
  });
}

/** Wie viele Angaben unter „Mehr Angaben“ schon gemacht sind – für die Zahl am Knopf. */
export function extraCount(d: BodyDraft, flare = false): number {
  const lists = [d.quality, d.context, d.daytime, d.worse, d.better, d.radiates, d.with, d.zones];
  return (
    lists.filter((l) => l && l.length > 0).length +
    (d.onset ? 1 : 0) +
    (d.pattern ? 1 : 0) +
    (d.note?.trim() ? 1 : 0) +
    (flare ? 1 : 0)
  );
}
