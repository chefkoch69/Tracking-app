/**
 * D-035: Gewöhnung an die umgedrehte Reihenfolge („gut links, schlecht rechts“).
 * Der Hinweis auf „Heute“ erscheint, bis er 3× gezeigt oder mit [Verstanden] weggeklickt wurde.
 * Nur ein Zähler im Browser (localStorage) – nichts davon steht in den gespeicherten Daten.
 */
export const DIRECTION_HINT_KEY = 'hinweis:richtung';
export const DIRECTION_HINT_MAX = 3;

export interface DirectionHintState {
  /** wie oft schon gezeigt (je Öffnen der App höchstens einmal gezählt) */
  shown: number;
  /** mit [Verstanden] weggeklickt */
  done?: boolean;
}

/** Gespeicherten Text lesen; Unlesbares zählt wie „noch nie gezeigt“. */
export function parseDirectionHint(raw: string | null | undefined): DirectionHintState {
  if (!raw) return { shown: 0 };
  try {
    const v = JSON.parse(raw) as Partial<DirectionHintState>;
    const shown = typeof v.shown === 'number' && Number.isFinite(v.shown) ? Math.max(0, Math.floor(v.shown)) : 0;
    return v.done === true ? { shown, done: true } : { shown };
  } catch {
    return { shown: 0 };
  }
}

export const directionHintVisible = (s: DirectionHintState) => !s.done && s.shown < DIRECTION_HINT_MAX;
export const directionHintSeen = (s: DirectionHintState): DirectionHintState => ({ ...s, shown: s.shown + 1 });
export const directionHintDone = (s: DirectionHintState): DirectionHintState => ({ ...s, done: true });
