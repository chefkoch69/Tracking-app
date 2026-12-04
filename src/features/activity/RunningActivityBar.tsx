import { useEffect, useRef, useState } from 'react';
import { keepOnNextFrame, visibleArea } from '../../app/keepInView';
import { Doodle } from '../../components/Doodle';
import { ACTIVITY_COLOR, activityEnd, activityIcon, durationText, finishActivity, runningActivities } from '../../core/diary/activities';
import { formatClock } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { ActivitySheet } from './ActivitySheet';

/** So lange steht „✓ … beendet · Rückgängig“ mindestens an der Stelle der Leiste (HEUTE-6). */
const ENDED_MS = 6000;

/**
 * D-030: Was gerade läuft („Skifahren läuft seit 10:00 · 2 Std“) – nur heute, über dem Eintragen.
 * „Beenden“ setzt die Dauer bis jetzt; an derselben Stelle steht dann kurz „✓ beendet · Rückgängig“
 * (HEUTE-6). Antippen des Textes öffnet die Aktivität im Fenster (EINTRAG-3, wie in „Mein Tag“).
 */
export function RunningActivityBar({ tracker, now }: { tracker: Tracker; now: Date }) {
  const { data, dispatch } = useStore();
  const running = runningActivities(data.entries.filter((e) => e.trackerId === tracker.id), now);
  const [ended, setEnded] = useState<{ before: Entry; name: string; dur: string; until: number }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!ended.length) return;
    /**
     * R-4: Nach der Anzeigezeit geht die Zeile erst, wenn sie außer Sicht ist (weggerollt) – oder mit dem
     * Verlassen der Seite. Nie, während man hinschaut: sonst rückt „Eintragen“ von selbst unter dem Finger hoch.
     */
    const sweep = () => {
      const now = performance.now();
      const root = rootRef.current;
      const area = visibleArea();
      const gone = ended.filter((x) => {
        if (x.until > now) return false;
        const row = root ? [...root.querySelectorAll('[data-ended]')].find((el) => el.getAttribute('data-ended') === x.before.id) : undefined;
        if (!row) return true;
        const r = row.getBoundingClientRect();
        return r.bottom <= area.top || r.top >= area.bottom;
      });
      if (!gone.length) return;
      // liegt die Zeile oben außer Sicht, bleibt das, was man sieht, trotzdem stehen (D-033)
      keepOnNextFrame(root?.nextElementSibling);
      setEnded((xs) => xs.filter((x) => !gone.some((g) => g.before.id === x.before.id)));
    };
    const wait = Math.max(0, Math.min(...ended.map((x) => x.until)) - performance.now());
    const t = window.setTimeout(sweep, wait);
    window.addEventListener('scroll', sweep, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('scroll', sweep);
    };
  }, [ended]);

  const end = (e: Entry) => {
    const next = finishActivity(e, new Date());
    dispatch({ type: 'entry/save', entry: next });
    const name = e.activity?.name ?? 'Aktivität';
    const dur = durationText(next.activity?.minutes ?? 0);
    setEnded((xs) => [...xs.filter((x) => x.before.id !== e.id), { before: e, name, dur, until: performance.now() + ENDED_MS }]);
  };
  const undo = (before: Entry) => {
    dispatch({ type: 'entry/save', entry: before });
    setEnded((xs) => xs.filter((x) => x.before.id !== before.id));
  };

  // Laufende und gerade beendete an ihrer Stelle (neueste zuerst), damit nichts springt
  const rows = [
    ...running.map((e) => ({ e, done: undefined as (typeof ended)[number] | undefined })),
    ...ended.filter((x) => !running.some((r) => r.id === x.before.id)).map((x) => ({ e: x.before, done: x })),
  ].sort((a, b) => b.e.timestamp.localeCompare(a.e.timestamp));
  const sheetEntry = open ? data.entries.find((e) => e.id === open) : undefined;
  if (!rows.length && !sheetEntry) return null;
  return (
    <section ref={rootRef} className="act-running" aria-label="Läuft gerade" style={{ '--cat': ACTIVITY_COLOR } as React.CSSProperties}>
      {rows.map(({ e, done }) => {
        if (done)
          return (
            <div key={e.id} className="act-run done" role="status" data-ended={e.id}>
              <span className="act-run-icon" aria-hidden>
                <Doodle name="check" size={22} />
              </span>
              <span className="act-run-text">
                {done.name} beendet · <span className="act-run-dur">{done.dur}</span>
              </span>
              <button type="button" className="btn small act-run-end" onClick={() => undo(done.before)}>
                Rückgängig
              </button>
            </div>
          );
        const start = new Date(e.timestamp);
        const { end: until, capped } = activityEnd(e, now);
        const min = (until.getTime() - start.getTime()) / 60000;
        // EINTRAG-9: unter 1 Min „gerade gestartet“ statt „0 Min“; die Dauer bricht nie mitten durch
        const dur = min < 1 ? 'gerade gestartet' : capped ? `über ${durationText(min)}` : durationText(min);
        return (
          <div key={e.id} className="act-run">
            <button type="button" className="act-run-main" onClick={() => setOpen(e.id)}>
              <span className="act-run-icon" aria-hidden>
                <Doodle name={activityIcon(e.activity?.name)} size={22} />
              </span>
              <span className="act-run-text">
                <b>{e.activity?.name}</b> läuft seit {formatClock(start)}
                <small>
                  {' · '}
                  <span className="act-run-dur">{dur}</span>
                </small>
              </span>
            </button>
            <button type="button" className="btn small act-run-end" onClick={() => end(e)}>
              Beenden
            </button>
          </div>
        );
      })}
      {sheetEntry && <ActivitySheet tracker={tracker} entry={sheetEntry} onClose={() => setOpen(null)} />}
    </section>
  );
}
