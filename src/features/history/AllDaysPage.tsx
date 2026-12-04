import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { healthWithManual } from '../../core/analysis/manualHealth';
import { recentDays } from '../../core/analysis/verlauf';
import { daySummary, type DaySummary } from '../../core/diary/feedback';
import { diaryDay, entryDay } from '../../core/model/dates';
import type { Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { DayRow, monthTitle } from './DayRow';
import { readMemory, useScrollReturn, writeMemory } from './viewMemory';

/** Smooth: 30 Tage je Schritt (früher 14) – ein Jahr in wenigen Schritten, die meist von selbst laden. */
const STEP = 30;
const KEY = 'verlauf:tage';

/** Einträge je Tagebuch-Tag – einmal für alle Tage statt je Tag über alle Einträge. */
function entriesByDay(entries: Entry[]): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  for (const e of entries) {
    const k = entryDay(e.timestamp);
    const list = out.get(k);
    if (list) list.push(e);
    else out.set(k, [e]);
  }
  return out;
}

const NONE: Entry[] = [];

/**
 * Verlauf › Alle Tage: Tag für Tag, neueste zuerst, mit Monatsüberschriften; ein Tag öffnet „Heute“
 * an diesem Tag. Ältere Tage laden von selbst, wenn das Ende der Liste ins Bild kommt.
 */
export function AllDaysPage() {
  const { data } = useStore();
  const [saved] = useState(() => readMemory<{ days: number }>(KEY, (s) => typeof s.days === 'number'));
  // ältere Tage nur bei der Rückkehr von einem Tag (dann ist scrollY gesetzt)
  const [count, setCount] = useState(saved?.scrollY !== undefined ? Math.max(STEP, saved.days) : STEP);
  const today = diaryDay(new Date());
  const trackers = useMemo(() => data.trackers.filter((t) => !t.archived), [data.trackers]);
  const health = useMemo(() => healthWithManual(data.health, data.days), [data.health, data.days]);
  const keys = useMemo(() => recentDays(data, today), [data, today]);
  const byDay = useMemo(() => entriesByDay(data.entries), [data.entries]);
  // Zusammenfassungen je Tag merken: „Ältere laden“ rechnet nur die neuen Tage, die alten Zeilen bleiben stehen
  // neuer, leerer Speicher, sobald sich die Daten ändern
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cache = useMemo(() => new Map<string, DaySummary>(), [trackers, byDay, health, data.days, data.bodyFeatures]);
  const summaries = useMemo(
    () =>
      keys.slice(0, count).map((k) => {
        let s = cache.get(k);
        if (!s) cache.set(k, (s = daySummary(trackers, byDay.get(k) ?? NONE, k, health, data.days, data.bodyFeatures)));
        return s;
      }),
    [keys, count, cache, trackers, byDay, health, data.days, data.bodyFeatures],
  );
  const more = keys.length > summaries.length;
  const loadMore = useCallback(() => setCount((d) => d + STEP), []);

  // Ende der Liste in Sicht → die nächsten Tage laden (der Knopf bleibt für alle Fälle)
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((list) => list.some((e) => e.isIntersecting) && loadMore(), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loadMore, summaries.length]);

  useEffect(() => {
    // eine noch nicht angewendete Scrollposition bleibt erhalten (die Seite kann beim Zurück zweimal aufgebaut werden)
    const pending = readMemory<{ days: number }>(KEY, () => true)?.scrollY;
    writeMemory(KEY, { days: count, ...(pending !== undefined ? { scrollY: pending } : {}) });
  }, [count]);
  useScrollReturn(KEY, saved?.scrollY);

  const countRef = useRef(count);
  countRef.current = count;
  const open = useCallback(
    (k: string) => {
      writeMemory(KEY, { days: countRef.current, scrollY: window.scrollY });
      navigate(k === today ? '/' : `/?d=${k}`);
    },
    [today],
  );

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
        {summaries.map((s, i) => (
          <Fragment key={s.date}>
            {(i === 0 || summaries[i - 1].date.slice(0, 7) !== s.date.slice(0, 7)) && <h2 className="vl-month vl-month-sticky">{monthTitle(s.date)}</h2>}
            <DayRow s={s} onOpen={open} />
          </Fragment>
        ))}
        {more && (
          <>
            <div ref={sentinel} className="vl-sentinel" aria-hidden />
            <button className="btn ghost show-more" onClick={loadMore}>
              Ältere Tage anzeigen
            </button>
          </>
        )}
      </section>
    </div>
  );
}
