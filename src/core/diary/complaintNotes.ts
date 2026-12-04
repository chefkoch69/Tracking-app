import { complaintWord } from '../analysis/curveSummary';
import { cleanDetail, cleanNote } from '../body/anamnesis';
import { complaintLevel, observationLabel } from '../body/complaints';
import { polarityOf, severity } from '../fields/fieldTypes';
import { entryDay } from '../model/dates';
import type { Entry, SymptomDetail, Tracker } from '../model/types';
import { symptomWord } from './feedback';

/**
 * D-031: eigene Worte je Beschwerde. Eine Notiz je Beschwerde und Eintrag – bei Tagebuch-Beschwerden
 * in `symptomDetails[Feld-ID].note`, bei Stellen am Körper in der vorhandenen `body[i].note`.
 * Wörtlich gespeichert und gezeigt, nie zusammengefasst oder gedeutet (D-009).
 */

export type NoteTarget = { entryId: string } & ({ kind: 'field'; fieldId: string } | { kind: 'body'; index: number });

export interface EntryComplaint {
  target: NoteTarget;
  label: string;
  /** Stufe wie gespeichert (Skala 0,5–3, Körper 0,5–3) */
  level: number;
  /** 0 … 1 für die Farbe (D-035) */
  strength: number;
  note?: string;
  /** Schlüssel wie in der Tagesübersicht (`ComplaintLine.fieldId`): Feld-ID bzw. `body:<Region>:<Merkmal>` */
  key: string;
}

type CustomFeatures = { id: string; label: string }[];

/** Bewertete Beschwerden eines Eintrags (Stärke über „keine“): Tagebuch-Felder und Stellen am Körper. */
export function complaintsInEntry(trackers: Tracker[], entry: Entry, custom: CustomFeatures = []): EntryComplaint[] {
  const out: EntryComplaint[] = [];
  const t = trackers.find((x) => x.id === entry.trackerId);
  if (t) {
    for (const f of t.fields) {
      if (f.type !== 'scale' || polarityOf(f) !== 'higher-worse') continue;
      const v = entry.values[f.id];
      if (typeof v !== 'number' || v <= (f.config.min ?? 0)) continue;
      const note = entry.symptomDetails?.[f.id]?.note?.trim();
      out.push({ target: { entryId: entry.id, kind: 'field', fieldId: f.id }, label: f.label, level: v, strength: severity(f, v) ?? 0, key: f.id, ...(note ? { note } : {}) });
    }
  }
  // Nur direkt am Körper Eingetragenes – aus Feldern abgeleitete Stellen (Kopf, Bauch, Kälte) gehören zu ihrem Feld
  (entry.body ?? []).forEach((o, index) => {
    const level = complaintLevel(o);
    if (level === undefined) return;
    const note = o.note?.trim();
    out.push({
      target: { entryId: entry.id, kind: 'body', index },
      label: observationLabel(o, custom),
      level,
      strength: Math.min(1, level / 3),
      key: `body:${o.region}:${o.feature}`,
      ...(note ? { note } : {}),
    });
  });
  return out;
}

/** Notiz einer Beschwerde setzen oder (leer) entfernen – alle anderen Angaben des Eintrags bleiben. */
export function withComplaintNote(entry: Entry, target: NoteTarget, text: string | undefined): Entry {
  const note = cleanNote(text);
  if (target.kind === 'field') {
    const all: Record<string, SymptomDetail> = { ...(entry.symptomDetails ?? {}) };
    const next = cleanDetail({ ...(all[target.fieldId] ?? {}), note });
    if (next) all[target.fieldId] = next;
    else delete all[target.fieldId];
    const { symptomDetails: _old, ...rest } = entry;
    return Object.keys(all).length ? { ...rest, symptomDetails: all } : rest;
  }
  const body = entry.body;
  if (!body || !body[target.index]) return entry;
  const copy = body.map((o, i) => {
    if (i !== target.index) return o;
    const { note: _n, ...rest } = o;
    return note ? { ...rest, note } : rest;
  });
  return { ...entry, body: copy };
}

export interface DayComplaintMoment {
  target: NoteTarget;
  timestamp: string;
  level: number;
  strength: number;
  note?: string;
}

/**
 * Alle Momente je Beschwerde an einem Tagebuch-Tag, neueste zuerst – Schlüssel wie in der
 * Tagesübersicht (`ComplaintLine.fieldId`), damit die Zeile „Beschwerden“ ihre Notizen findet.
 */
export function dayComplaintNotes(entries: Entry[], trackers: Tracker[], day: string): Map<string, DayComplaintMoment[]> {
  const out = new Map<string, DayComplaintMoment[]>();
  for (const e of entries) {
    if (entryDay(e.timestamp) !== day) continue;
    for (const c of complaintsInEntry(trackers, e)) {
      const list = out.get(c.key) ?? [];
      list.push({ target: c.target, timestamp: e.timestamp, level: c.level, strength: c.strength, ...(c.note ? { note: c.note } : {}) });
      out.set(c.key, list);
    }
  }
  for (const list of out.values()) list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return out;
}

/** Neueste Notiz eines Tages zu einer Beschwerde (für die Zeile „Beschwerden“ auf Heute). */
export function latestNote(moments: DayComplaintMoment[] | undefined): string | undefined {
  return moments?.find((m) => m.note)?.note;
}

/** Notiz für eine kurze Zeile: höchstens `max` Zeichen, an einer Wortgrenze mit „…“ gekürzt. */
export function shortNote(note: string, max = 40): string {
  const t = note.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.5 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '')}…`;
}

/**
 * EINTRAG-6: Was nach dem Speichern in der Bestätigung steht – die Beschwerden des Eintrags (stärkste zuerst)
 * mit ihren eigenen Worten, gekürzt: „Kopfschmerz: sehr leicht ✓ · „pochend, rechts hinter …“ · Bauchschmerz: leicht ✓“.
 * Beschwerden, die die Rückmeldung schon mit früher vergleicht (`compared`, Feld-IDs), stehen nur mit ihrer Notiz da
 * („Kopfschmerz: „…““).
 * Wörtlich, ohne Deutung (D-009).
 */
export function savedSummary(trackers: Tracker[], entry: Entry, compared: Iterable<string> = [], custom: CustomFeatures = []): string[] {
  const skip = new Set(compared);
  const tracker = trackers.find((t) => t.id === entry.trackerId);
  const out: string[] = [];
  for (const c of [...complaintsInEntry(trackers, entry, custom)].sort((a, b) => b.strength - a.strength)) {
    const id = c.target.kind === 'field' ? c.target.fieldId : undefined;
    const f = id ? tracker?.fields.find((x) => x.id === id) : undefined;
    const shown = !id || !skip.has(id);
    // D-035: das Wort der Stufe gut sichtbar mit Haken („Bauchschmerz: stark ✓“) – Gewöhnung an die umgedrehte Reihe
    if (shown) out.push(`${c.label}: ${f ? symptomWord(f, c.level) : complaintWord(c.level)} ✓`);
    // ohne eigene Zeile davor steht der Name an der Notiz – sonst läse sie sich wie die der Beschwerde davor
    if (c.note) out.push(shown ? `„${shortNote(c.note)}“` : `${c.label}: „${shortNote(c.note)}“`);
  }
  return out;
}
