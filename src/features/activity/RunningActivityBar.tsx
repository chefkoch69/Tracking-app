import { Doodle } from '../../components/Doodle';
import { ACTIVITY_COLOR, activityEnd, activityIcon, durationText, endActivity, runningActivities } from '../../core/diary/activities';
import { formatClock } from '../../core/model/dates';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';

/**
 * D-030: Was gerade läuft („Skifahren läuft seit 10:00 · 2 Std“) – nur heute, über dem Eintragen.
 * „Beenden“ setzt die Dauer bis jetzt; antippen des Textes öffnet die Aktivität zum Ändern.
 */
export function RunningActivityBar({ tracker, now, onOpen }: { tracker: Tracker; now: Date; onOpen: (entryId: string) => void }) {
  const { data, dispatch } = useStore();
  const running = runningActivities(data.entries.filter((e) => e.trackerId === tracker.id), now);
  if (!running.length) return null;
  return (
    <section className="act-running" aria-label="Läuft gerade" style={{ '--cat': ACTIVITY_COLOR } as React.CSSProperties}>
      {running.map((e) => {
        const start = new Date(e.timestamp);
        const { end, capped } = activityEnd(e, now);
        const dur = durationText((end.getTime() - start.getTime()) / 60000);
        return (
          <div key={e.id} className="act-run">
            <button type="button" className="act-run-main" onClick={() => onOpen(e.id)}>
              <span className="act-run-icon" aria-hidden>
                <Doodle name={activityIcon(e.activity?.name)} size={22} />
              </span>
              <span className="act-run-text">
                <b>{e.activity?.name}</b> läuft seit {formatClock(start)}
                <small> · {capped ? `über ${dur}` : dur}</small>
              </span>
            </button>
            <button type="button" className="btn small act-run-end" onClick={() => dispatch({ type: 'entry/save', entry: endActivity(e, capped ? end : now) })}>
              Beenden
            </button>
          </div>
        );
      })}
    </section>
  );
}
