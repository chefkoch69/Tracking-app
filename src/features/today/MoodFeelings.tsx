import { FEELINGS } from '../../core/diary/mood';
import { useStore } from '../../state/store';

/**
 * Gefühle zur Stimmung antippen (FB-02, S-02 Schritt 3) – überall gleich:
 * in „Eintragen mit Uhrzeit“ (Mittag, Abend) und in der Karte „Stimmung“.
 */
export function MoodFeelings({ day, compact }: { day: string; compact?: boolean }) {
  const { data, dispatch } = useStore();
  const feelings = data.days?.[day]?.feelings ?? [];
  const set = (next: string[]) => dispatch({ type: 'day/update', date: day, patch: { feelings: next } });
  return (
    <div className={`mood-feelings ${compact ? 'compact' : ''}`}>
      <span className="mood-feelings-label">Wie fühlst du dich? <small className="muted">(mehrere möglich)</small></span>
      <div className="chips feelings" role="group" aria-label="Gefühle">
        {[...new Set([...FEELINGS, ...feelings])].map((f) => {
          const on = feelings.includes(f);
          return (
            <button key={f} type="button" className={`chip ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => set(on ? feelings.filter((x) => x !== f) : [...feelings, f])}>
              {f}
            </button>
          );
        })}
        <button
          type="button"
          className="chip"
          aria-label="Eigenes Gefühl hinzufügen"
          onClick={() => {
            const v = window.prompt('Eigenes Gefühl')?.trim();
            if (v) set([...new Set([...feelings, v])]);
          }}
        >
          ＋
        </button>
      </div>
    </div>
  );
}

/** Gesichter 1–5 speichern auch die 1–10-Stufe mit, damit alle Anzeigen denselben Wert zeigen. */
export const moodPatch = (current: number | undefined, value: number) =>
  current === value ? { mood: undefined, moodScore: undefined } : { mood: value, moodScore: value * 2 };
