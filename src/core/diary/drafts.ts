/**
 * HEUTE-2/EINTRAG-8: Angefangenes beim Eintragen (Kacheln, Stufen, eigene Worte …) bleibt erhalten, wenn man
 * kurz woanders hintippt – anderer Moment-Reiter, „Aktivität“, Verlauf, ‹ › oder ein Eintrag in „Mein Tag“.
 * Ein Entwurf je Tag und Art („Abend“, „Beschwerde“ …), nur im Speicher dieser Sitzung (nicht gesichert,
 * nicht synchronisiert); nach dem Speichern oder Leeren ist er weg. Rein, ohne Browser-APIs.
 */
const drafts = new Map<string, { value: unknown; at: number }>();

/** Schlüssel eines Entwurfs: Formular, Tagebuch-Tag, Art und Tracker. */
export const draftKey = (form: string, day: string, kind: string, trackerId: string) => `${form}|${day}|${kind}|${trackerId}`;

export function readDraft<T>(key: string | null): T | undefined {
  return key ? (drafts.get(key)?.value as T | undefined) : undefined;
}

/** Wann ein Entwurf zuletzt geschrieben wurde (ms seit 1970) – `undefined`, wenn es keinen gibt. */
export function draftTime(key: string | null): number | undefined {
  return key ? drafts.get(key)?.at : undefined;
}

/**
 * Entwurf merken – oder vergessen, wenn nichts mehr darin steht (`undefined`). `at`: Zeitpunkt (Standard: jetzt).
 * R3-1: Ohne `at` bleibt der alte Zeitpunkt, solange sich am Inhalt nichts ändert – ein Formular, das beim
 * bloßen Öffnen von „Heute“ seinen Stand noch einmal schreibt, zählt nicht als Benutzung.
 */
export function writeDraft(key: string | null, value: unknown, at?: number) {
  if (!key) return;
  if (value === undefined) {
    drafts.delete(key);
    return;
  }
  const prev = drafts.get(key);
  const same = at === undefined && prev !== undefined && sameValue(prev.value, value);
  drafts.set(key, { value, at: same ? prev.at : (at ?? Date.now()) });
}

/** Gleicher Inhalt? Entwürfe sind schlichte Daten (Zahlen, Texte, Listen, Objekte). */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** Steht in einem Formular-Zustand etwas, das sich zu merken lohnt? (leere Texte, null, false, [] und {} nicht) */
export function hasContent(x: unknown): boolean {
  if (x === null || x === undefined || x === false) return false;
  if (typeof x === 'string') return x.trim().length > 0;
  if (typeof x === 'number') return true;
  if (Array.isArray(x)) return x.some(hasContent);
  if (typeof x === 'object') return Object.values(x as Record<string, unknown>).some(hasContent);
  return true;
}

/** Schlüssel des Entwurfs hinter einem Reiter von „Eintragen“ (Morgen/Abend: Moment-Karte, Mittag/Beschwerde: Kacheln). */
export function tabDraftKey(tab: string, day: string, trackerId: string): string | null {
  if (tab === 'morning' || tab === 'evening') return draftKey('mc', day, tab, trackerId);
  if (tab === 'midday' || tab === 'symptom') return draftKey('qc', day, tab, trackerId);
  return null;
}

/** Der zuletzt gewählte Reiter von „Eintragen“ und wann er gewählt wurde (ms seit 1970; 0 = nur von selbst geöffnet). */
export interface RememberedTab<T extends string = string> {
  tab: T;
  at: number;
}

/** R2-2: so lange nach der letzten Benutzung (Reiter gewählt, Entwurf geändert) kommt ein nicht fälliger Reiter wieder. */
export const RESUME_MS = 30 * 60_000;

/**
 * R-1 (HEUTE-2): Der gemerkte Reiter kommt nur zurück, solange in ihm etwas angefangen ist und sein Moment
 * noch offen ist. R2-2: und nur, solange er noch der fällige Reiter ist (`due`, nach der Tageszeit) oder
 * vor kurzem benutzt wurde (Reiter gewählt oder Entwurf geändert, höchstens {@link RESUME_MS}) – ein
 * Mittags-Entwurf hält „Heute“ um 20:30 nicht im Mittag fest (ein Tipp auf „Speichern“ legte sonst den alten
 * Stand als Mittag um 20:30 ab). Sonst `undefined` –
 * dann wählt „Heute“ wie immer den nächsten offenen Moment; der Entwurf bleibt und kommt beim Antippen wieder.
 */
export function resumeTab<T extends string>(
  remembered: RememberedTab<T> | undefined,
  day: string,
  trackerId: string,
  done: Partial<Record<string, unknown>>,
  nowMs: number,
  due: T,
): T | undefined {
  const r = remembered;
  if (!r || done[r.tab]) return undefined;
  const key = tabDraftKey(r.tab, day, trackerId);
  if (readDraft(key) === undefined) return undefined;
  const used = Math.max(r.at, draftTime(key) ?? -Infinity);
  return r.tab === due || nowMs - used <= RESUME_MS ? r.tab : undefined;
}
