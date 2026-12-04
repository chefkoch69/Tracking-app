import { useEffect, useMemo, useState } from 'react';
import { navigate } from '../../app/router';
import { healthWithManual } from '../../core/analysis/manualHealth';
import { recentDays } from '../../core/analysis/verlauf';
import { daySummary } from '../../core/diary/feedback';
import { diaryDay } from '../../core/model/dates';
import { useStore } from '../../state/store';
import { DayRow } from './DayRow';
import { readMemory, useScrollReturn, writeMemory } from './viewMemory';

const STEP = 14;
const KEY = 'verlauf:tage';

/** Verlauf › Alle Tage: Tag für Tag, neueste zuerst; ein Tag öffnet „Heute“ an diesem Tag. */
export function AllDaysPage() {
  const { data } = useStore();
  const [saved] = useState(() => readMemory<{ days: number }>(KEY, (s) => typeof s.days === 'number'));
  // ältere Tage nur bei der Rückkehr von einem Tag (dann ist scrollY gesetzt)
  const [count, setCount] = useState(saved?.scrollY !== undefined ? Math.max(STEP, saved.days) : STEP);
  const today = diaryDay(new Date());
  const trackers = useMemo(() => data.trackers.filter((t) => !t.archived), [data.trackers]);
  const health = useMemo(() => healthWithManual(data.health, data.days), [data.health, data.days]);
  const keys = useMemo(() => recentDays(data, today), [data, today]);
  const summaries = useMemo(() => keys.slice(0, count).map((k) => daySummary(trackers, data.entries, k, health, data.days, data.bodyFeatures)), [keys, count, trackers, data.entries, health, data.days, data.bodyFeatures]);

  useEffect(() => {
    // eine noch nicht angewendete Scrollposition bleibt erhalten (die Seite kann beim Zurück zweimal aufgebaut werden)
    const pending = readMemory<{ days: number }>(KEY, () => true)?.scrollY;
    writeMemory(KEY, { days: count, ...(pending !== undefined ? { scrollY: pending } : {}) });
  }, [count]);
  useScrollReturn(KEY, saved?.scrollY);

  const open = (k: string) => {
    writeMemory(KEY, { days: count, scrollY: window.scrollY });
    navigate(k === today ? '/' : `/?d=${k}`);
  };

  if (!summaries.length)
    return (
      <div className="page history vl-all">
        <div className="card empty">
          <div className="empty-icon">📓</div>
          <p>Noch keine Einträge. Was du auf „Heute“ einträgst, steht hier – Tag für Tag.</p>
          <button className="btn primary" onClick={() => navigate('/')}>Zu „Heute“</button>
        </div>
      </div>
    );
  return (
    <div className="page history vl-all">
      <section className="card vl-list" aria-label="Tage">
        {summaries.map((s) => (
          <DayRow key={s.date} s={s} onOpen={open} />
        ))}
        {keys.length > summaries.length && (
          <button className="btn ghost show-more" onClick={() => setCount((d) => d + STEP)}>
            Ältere Tage anzeigen
          </button>
        )}
      </section>
    </div>
  );
}
