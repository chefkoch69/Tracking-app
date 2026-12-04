import type { DayRhythm, EventKind, RhythmEvent } from '../core/diary/feedback';
import { formatTime } from '../core/model/dates';
import { severityColor } from './fieldInputs';

const EVENT_ICON: Record<EventKind, string> = { meal: '🍽', drink: '☕', med: '💊', rest: '🛏', wake: '☀', move: '🚶', toilet: '🚻', other: '•' };
/** Kurze Namen, damit die Zeilen-Beschriftung nicht abgeschnitten wird (voller Name im Tooltip). */
const SHORT_LABEL: Record<string, string> = {
  'Befinden beim Aufstehen': 'Morgens',
  Kälteempfinden: 'Kälte',
  Schlafqualität: 'Schlaf',
  Bauchschmerz: 'Bauch',
  Kopfschmerz: 'Kopf',
  'Blut im Rachen / Nasenbluten': 'Nasenbluten',
};
const shortLabel = (l: string) => SHORT_LABEL[l] ?? l;
/** Breite eines Symbols und Abstand nebeneinander (px) */
const ICON = 24;
const STEP = 18;

/** Ereignisse, die auf der Achse fast an derselben Stelle lägen, nebeneinander zeigen statt übereinander. */
function clusters(events: RhythmEvent[], pos: (m: number) => number): { at: number; items: RhythmEvent[] }[] {
  const out: { at: number; items: RhythmEvent[]; last: number }[] = [];
  for (const e of [...events].sort((a, b) => a.minutes - b.minutes)) {
    const p = pos(e.minutes);
    const c = out[out.length - 1];
    if (c && p - c.last < 8) {
      c.items.push(e);
      c.last = p;
      c.at = (c.at * (c.items.length - 1) + p) / c.items.length;
    } else out.push({ at: p, items: [e], last: p });
  }
  return out;
}

/**
 * Der Tag auf einen Blick: oben Ereignisse (Essen, Medikamente, Schlaf …),
 * darunter je Beschwerde der Verlauf über den Tag. Höher und röter = stärker.
 */
export function DayRhythmChart({ rhythm, onPick }: { rhythm: DayRhythm; onPick?: (entryId: string) => void }) {
  const { rows, events, from, to } = rhythm;
  if (!rows.length && !events.length) return null;
  const pos = (m: number) => ((m - from) / (to - from)) * 100;
  const ticks: number[] = [];
  for (let h = Math.ceil(from / 180) * 3; h * 60 <= to; h += 3) ticks.push(h);
  return (
    <div className="rhythm" role="group" aria-label="Tagesverlauf">
      {events.length > 0 && (
        <div className="rh-row">
          <span className="rh-label">Ereignisse</span>
          <div className="rh-track rh-events">
            {clusters(events, pos).map((c, ci) => {
              const w = ICON + (c.items.length - 1) * STEP;
              return (
                <span
                  key={ci}
                  className="rh-cluster"
                  style={{ left: `clamp(0px, calc(${c.at}% - ${w / 2}px), calc(100% - ${w}px))`, width: `${w}px` }}
                >
                  {c.items.map((e, i) => (
                    <button
                      key={`${e.entryId}-${i}`}
                      type="button"
                      className="rh-event"
                      style={{ left: `${i * STEP}px` }}
                      title={`${formatTime(e.minutes)} ${e.label}`}
                      aria-label={`${formatTime(e.minutes)} ${e.label}`}
                      onClick={() => onPick?.(e.entryId)}
                    >
                      {EVENT_ICON[e.kind]}
                    </button>
                  ))}
                </span>
              );
            })}
          </div>
        </div>
      )}
      {rows.map((r) => {
        // Senkrecht: 0 (unten) … stärkste Stufe (oben); der Punkt (14 px) bleibt ganz in seiner Spur.
        const y = (level: number) => `calc(7px + ${1 - Math.max(0, Math.min(1, level))} * (100% - 14px))`;
        const yPct = (level: number) => (7 + (1 - Math.max(0, Math.min(1, level))) * 16) / 30 * 100;
        return (
          <div key={r.field.id} className="rh-row">
            <span className="rh-label" title={r.field.label}>{shortLabel(r.field.label)}</span>
            <div className="rh-track">
              {r.points.length > 1 && (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                  <polyline points={r.points.map((p) => `${pos(p.minutes)},${yPct(p.level)}`).join(' ')} />
                </svg>
              )}
              {r.points.map((p, i) => (
                <button
                  key={`${p.entryId}-${i}`}
                  type="button"
                  className="rh-dot"
                  style={{ left: `${pos(p.minutes)}%`, top: y(p.level), background: severityColor(p.level) }}
                  title={`${formatTime(p.minutes)} ${r.field.label} ${p.text}`}
                  aria-label={`${formatTime(p.minutes)} ${r.field.label} ${p.text}`}
                  onClick={() => onPick?.(p.entryId)}
                />
              ))}
            </div>
          </div>
        );
      })}
      <div className="rh-row rh-axis" aria-hidden>
        <span className="rh-label" />
        <div className="rh-track">
          {ticks.map((h) => (
            <span key={h} style={{ left: `${pos(h * 60)}%` }}>{h}:00</span>
          ))}
        </div>
      </div>
    </div>
  );
}
