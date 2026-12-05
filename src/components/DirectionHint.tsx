import { useEffect, useState } from 'react';
import {
  DIRECTION_HINT_KEY,
  directionHintDone,
  directionHintSeen,
  directionHintVisible,
  parseDirectionHint,
  type DirectionHintState,
} from '../core/diary/directionHint';
import { LEVEL_COLORS } from '../core/fields/levelLook';

const read = (): DirectionHintState => {
  try {
    return parseDirectionHint(window.localStorage.getItem(DIRECTION_HINT_KEY));
  } catch {
    return { shown: 0 };
  }
};
const write = (s: DirectionHintState) => {
  try {
    window.localStorage.setItem(DIRECTION_HINT_KEY, JSON.stringify(s));
  } catch {
    // privater Modus o. Ä.: der Hinweis erscheint dann eben wieder – kein Fehler
  }
};
/** je Öffnen der App nur einmal zählen (auch wenn „Heute“ mehrmals aufgebaut wird) */
let countedThisLoad = false;

/** Gut → schlecht als Farbverlauf, wie die Tasten darunter (D-035). */
const GRADIENT = `linear-gradient(90deg, ${[...LEVEL_COLORS].reverse().join(', ')})`;

/**
 * D-035: „Neu: gut links, schlecht rechts“ auf Heute – bis 3× gezeigt oder [Verstanden].
 */
export function DirectionHint() {
  const [state, setState] = useState(read);
  const visible = directionHintVisible(state);
  useEffect(() => {
    if (!visible || countedThisLoad) return;
    countedThisLoad = true;
    write(directionHintSeen(read()));
  }, [visible]);
  if (!visible) return null;
  return (
    <section className="card direction-hint" role="note" aria-label="Neu: gut links, schlecht rechts">
      <p className="dh-text">
        Neu: <b>gut links, schlecht rechts</b>
      </p>
      <div className="dh-scale" aria-hidden>
        <span>gut</span>
        <i style={{ background: GRADIENT }} />
        <span>schlecht</span>
      </div>
      <button
        type="button"
        className="btn small dh-ok"
        onClick={() => {
          const next = directionHintDone(read());
          write(next);
          setState(next);
        }}
      >
        Verstanden
      </button>
    </section>
  );
}
