import { regionName } from '../body/regions';
import { fieldByLabel, normLabel } from '../fields/labels';
import { entryDay } from '../model/dates';
import type { Entry, Tracker } from '../model/types';
import { dayFieldValue } from './feedback';

/**
 * Beschwerden nach Art getrennt (HEUTE-14, Wunsch des Eigentümers): Schmerzen, Kälte,
 * weitere Körperstellen und Allgemeines – wie die Ebenen der 3D-Ansicht.
 * Kälte aus dem Tagebuch („Kälteempfinden“, „Wo kalt?“) und von der Körperkarte („Hand rechts · Kälte“)
 * ist dasselbe Gefühl und steht deshalb in einer Zeile.
 */

export type ComplaintKind = 'pain' | 'cold' | 'body' | 'general';

export const COMPLAINT_KIND_TITLE: Record<ComplaintKind, string> = {
  pain: 'Schmerzen',
  cold: 'Kälte',
  body: 'Am Körper',
  general: 'Allgemein',
};
const ORDER: ComplaintKind[] = ['pain', 'cold', 'body', 'general'];

/** Was eine Zeile mindestens hat: Feld-ID (Körperstellen `body:<Region>:<Merkmal>`), Name, Stärke. */
export interface GroupableComplaint {
  fieldId: string;
  label: string;
  level: number;
}

export interface ComplaintGroup<T extends GroupableComplaint> {
  kind: ComplaintKind;
  title: string;
  items: T[];
}

/** Körperstelle aus der Feld-ID `body:<Region>:<Merkmal>`. */
export function bodyPart(fieldId: string): { region: string; feature: string } | null {
  if (!fieldId.startsWith('body:')) return null;
  const [, region, ...rest] = fieldId.split(':');
  return region && rest.length ? { region, feature: rest.join(':') } : null;
}

/** Art einer Beschwerde – über das Merkmal der Körperstelle oder den Namen des Tagebuch-Felds. */
export function complaintKind(c: Pick<GroupableComplaint, 'fieldId' | 'label'>): ComplaintKind {
  const part = bodyPart(c.fieldId);
  if (part) return part.feature === 'schmerz' ? 'pain' : part.feature === 'kaelte' ? 'cold' : 'body';
  const l = normLabel(c.label);
  if (/schmerz/.test(l)) return 'pain';
  if (/kälte|kalt|frier/.test(l)) return 'cold';
  return 'general';
}

/** „Wo kalt?“ des Tages (alle genannten Stellen), z. B. ['Hände', 'Füße']. */
export function coldPlaces(tracker: Tracker | undefined, entries: Entry[], day: string): string[] {
  const f = tracker && fieldByLabel(tracker, 'Wo kalt?', { includeHidden: true });
  if (!f) return [];
  const v = dayFieldValue(f, entries.filter((e) => e.trackerId === tracker!.id && entryDay(e.timestamp) === day));
  return Array.isArray(v) ? v : [];
}

/**
 * Zeilen nach Art gruppieren. Kälte wird zu einer Zeile „Kälte · Hände, Füße · Hand rechts“
 * (stärkste Stufe zählt).
 * Gruppen: stärkste zuerst, bei gleicher Stärke in fester Reihenfolge.
 */
export function groupComplaints<T extends GroupableComplaint>(lines: T[], opts: { coldPlaces?: string[] } = {}): ComplaintGroup<T>[] {
  const by = new Map<ComplaintKind, T[]>();
  for (const l of lines) {
    const k = complaintKind(l);
    by.set(k, [...(by.get(k) ?? []), l]);
  }
  const cold = by.get('cold');
  if (cold?.length) {
    const strongest = cold.reduce((a, b) => (b.level > a.level ? b : a));
    const regions = cold.flatMap((c) => {
      const p = bodyPart(c.fieldId);
      return p ? [regionName(p.region)] : [];
    });
    const places = [...new Set([...(opts.coldPlaces ?? []), ...regions])];
    by.set('cold', [{ ...strongest, fieldId: cold.length > 1 ? 'kind:cold' : strongest.fieldId, label: ['Kälte', places.join(', ')].filter(Boolean).join(' · ') }]);
  }
  const max = (k: ComplaintKind) => Math.max(...(by.get(k) ?? []).map((x) => x.level));
  return ORDER.filter((k) => by.get(k)?.length)
    .sort((a, b) => max(b) - max(a) || ORDER.indexOf(a) - ORDER.indexOf(b))
    .map((k) => ({ kind: k, title: COMPLAINT_KIND_TITLE[k], items: [...by.get(k)!].sort((a, b) => b.level - a.level) }));
}
