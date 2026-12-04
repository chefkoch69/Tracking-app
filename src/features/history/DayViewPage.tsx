import { useEffect, useMemo, useRef, useState } from 'react';
import { cameBack, dayViewPath, goBack, navigate, replacePath } from '../../app/router';
import { Doodle } from '../../components/Doodle';
import { Sheet } from '../../components/Sheet';
import { useDaySwipe } from '../../components/useDaySwipe';
import { entriesByDay } from '../../core/analysis/verlauf';
import { clockText, timelineY, buildDayTimeline, type TimelineItem, type TimelineOverflow } from '../../core/diary/dayTimeline';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { mainTracker } from '../../core/diary/mainTracker';
import { addDays, dayKey, diaryDay, parseDayKey } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { useNow } from '../../platform/reminders';
import { useStore } from '../../state/store';
import { SleepPanel } from '../today/DayCards';
import { DayTimelineGrid } from './DayTimelineGrid';
import { QuickAddSheet } from './QuickAddSheet';
import { TimelineItemSheet } from './TimelineItemSheet';
import { readMemory, writeMemory } from './viewMemory';

/** Gemerkte Stelle beim Verlassen zum Bearbeiten (nur dieser Tab). */
const KEY = 'verlauf:tag';
const NONE: Entry[] = [];
const HIGHLIGHT_MS = 1500;

/**
 * D-032 Verlauf › Tag: der Tag wie in einem Kalender (Google Calendar) – 04:00 bis 04:00, oben bis
 * zum Einschlafen verlängert. Alles Eingetragene steht automatisch zu seiner Uhrzeit; eine freie
 * Stelle antippen trägt dort etwas ein (dieselben Eingaben wie auf „Heute“). ‹ › oder Wischen
 * wechseln den Tag; „Übersicht“ führt zurück an dieselbe Stelle im Verlauf.
 */
export function DayViewPage({ day: wanted, entryId }: { day?: string; entryId?: string }) {
  const { data } = useStore();
  const now = useNow(60000);
  const today = diaryDay(now);
  const [day] = useState(() => (wanted && wanted <= diaryDay(new Date()) ? wanted : diaryDay(new Date())));
  const isToday = day === today;
  const prev = dayKey(addDays(parseDayKey(day), -1));
  const next = dayKey(addDays(parseDayKey(day), 1));

  // ein Durchgang über alle Einträge (Index je Tag), danach kostet ein Tag nur seine Einträge
  const trackers = useMemo(() => data.trackers.filter((t) => !t.archived), [data.trackers]);
  const byDay = useMemo(() => entriesByDay(data.entries), [data.entries]);
  const own = byDay.get(day) ?? NONE;
  const before = byDay.get(prev) ?? NONE;
  const hp = data.health?.[prev];
  const dp = data.days?.[prev];
  const h0 = data.health?.[day];
  const h1 = data.health?.[next];
  const d0 = data.days?.[day];
  const d1 = data.days?.[next];
  const w0 = data.weather?.[day];
  const profile = data.profile;
  const features = data.bodyFeatures;
  const minute = isToday ? Math.floor(now.getTime() / 60000) : 0;
  const tl = useMemo(
    () =>
      buildDayTimeline(
        {
          trackers,
          entries: before.length ? [...before, ...own] : own,
          // der Vortag für Einträge vom Abend davor (oberer Teil der Achse): ihr Befinden, ihre Aufwachzeit
          health: { [prev]: hp, [day]: h0, [next]: h1 },
          days: { [prev]: dp, [day]: d0, [next]: d1 },
          weather: { [day]: w0 },
          profile,
          bodyFeatures: features,
        },
        day,
        minute ? new Date(minute * 60000) : new Date(),
      ),
    [trackers, own, before, hp, dp, h0, h1, d0, d1, w0, profile, features, day, prev, next, minute],
  );
  const main = useMemo(() => mainTracker(trackers) ?? trackers[0], [trackers]);

  const [open, setOpen] = useState<TimelineItem | null>(null);
  const [more, setMore] = useState<TimelineOverflow | null>(null);
  /** Tagebuch-Tag der geöffneten Nacht (letzte Nacht = `day`, nächste Nacht = Folgetag) */
  const [sleep, setSleep] = useState<string | null>(null);
  const [add, setAdd] = useState<{ day: string; clock: string; top: number; atNow?: boolean } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(entryId ?? null);
  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(null), entryId === highlight ? 2500 : HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlight, entryId]);

  /** Tag wechseln: Adresse ersetzen (Zurück führt weiter zum Verlauf), keine Zukunft. */
  const goDay = (k: string) => {
    if (k > today || k === day) return;
    replacePath(dayViewPath(k));
  };
  const shift = (n: number) => goDay(dayKey(addDays(parseDayKey(day), n)));
  const swipe = useDaySwipe(shift);

  // Beim Öffnen einmal an die passende Stelle (sofort, ohne Flug): gemerkte Stelle, angetippter Eintrag,
  // heute jetzt − 2 Std, sonst der erste Eintrag oder Schlaf − 30 Min, sonst 07:00.
  const gridRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const tlRef = useRef(tl);
  tlRef.current = tl;
  useEffect(() => {
    // per „Zurück“ hierher: der Router stellt die alte Stelle wieder her (AUSKLAPPEN-1)
    if (cameBack()) return;
    const saved = readMemory<{ day: string }>(KEY, (m) => m.day === day);
    const target = (): number | null => {
      const grid = gridRef.current;
      if (!grid) return null;
      if (saved?.scrollY !== undefined) return saved.scrollY;
      const t = tlRef.current;
      const top = grid.getBoundingClientRect().top + window.scrollY;
      const offset = (headRef.current?.getBoundingClientRect().height ?? 0) + (document.querySelector('.backbar')?.getBoundingClientRect().height ?? 0) + 8;
      if (entryId) {
        const it = t.items.find((x) => x.id === entryId) ?? t.overflow.find((o) => o.items.some((x) => x.id === entryId));
        if (it) return Math.max(0, top + it.top + it.height / 2 - (window.innerHeight + offset) / 2);
      }
      const at = t.nowAt !== undefined ? t.nowAt - 2 * 3600e3 : t.firstAt !== undefined ? t.firstAt - 30 * 60e3 : clockOnDiaryDay(day, '07:00').getTime();
      return Math.max(0, top + Math.max(0, timelineY(t, at)) - offset);
    };
    let stop = false;
    const quit = () => {
      stop = true;
    };
    const until = Date.now() + 1500;
    let timer = 0;
    const tick = () => {
      const y = target();
      if (stop || y === null) return;
      window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
      if (Math.abs(window.scrollY - y) > 2 && Date.now() < until) timer = window.setTimeout(tick, 50);
      else if (saved?.scrollY !== undefined) writeMemory(KEY, { day });
    };
    timer = window.setTimeout(tick, 0);
    window.addEventListener('touchstart', quit, { passive: true });
    window.addEventListener('wheel', quit, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('touchstart', quit);
      window.removeEventListener('wheel', quit);
    };
    // nur beim Öffnen des Tages
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Seite zum Bearbeiten verlassen – „Zurück“ führt an dieselbe Stelle dieses Tages. */
  const leave = (path: string) => {
    writeMemory(KEY, { day, scrollY: window.scrollY });
    navigate(path);
  };
  const edit = (t: Tracker, e: Entry) => leave(`/t/${t.id}/entry/${e.id}`);
  const nowClock = () => {
    const d = new Date();
    d.setMinutes(Math.floor(d.getMinutes() / 5) * 5, 0, 0);
    return clockText(d);
  };
  const openAdd = () => {
    const clock = isToday ? nowClock() : '12:00';
    setAdd({ day, clock, top: timelineY(tl, clockOnDiaryDay(day, clock).getTime()), atNow: isToday });
  };

  const title = isToday ? 'Heute' : day === dayKey(addDays(parseDayKey(today), -1)) ? 'Gestern' : parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'long' });

  return (
    <div className="page dv-page">
      <div className="seg dv-mode" role="tablist" aria-label="Verlauf-Ansicht">
        <button type="button" role="tab" aria-selected={false} onClick={() => goBack('/data')}>
          Übersicht
        </button>
        <button type="button" role="tab" aria-selected className="active">
          Tag
        </button>
      </div>
      <header className="dv-head" ref={headRef} {...swipe}>
        <div className="day-nav dv-nav">
          <button type="button" className="dn-btn" aria-label="Tag davor" onClick={() => shift(-1)}>
            ‹
          </button>
          <h1>
            {title}
            <small>{parseDayKey(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</small>
          </h1>
          {!isToday && (
            <button type="button" className="dv-today" onClick={() => goDay(today)}>
              Heute
            </button>
          )}
          <button type="button" className="dn-btn" aria-label="Tag danach" disabled={isToday} onClick={() => shift(1)}>
            ›
          </button>
        </div>
        {tl.allDay.length > 0 && (
          <div className="dv-allday" role="list" aria-label="Den ganzen Tag">
            {tl.allDay.map((c) =>
              c.action ? (
                <button
                  key={c.key}
                  type="button"
                  role="listitem"
                  className={`dv-chip ${c.key} tap`}
                  onClick={() => (c.action === 'sleep' ? setSleep(day) : leave(day === today ? '/' : `/?d=${day}`))}
                >
                  {c.key !== 'sleep' && <Doodle name={c.icon} size={16} />}
                  {c.text}
                  <span aria-hidden> ›</span>
                </button>
              ) : (
                <span key={c.key} role="listitem" className={`dv-chip ${c.key}`}>
                  <Doodle name={c.icon} size={16} />
                  {c.text}
                </span>
              ),
            )}
          </div>
        )}
      </header>

      {/* T4: auch auf dem Raster selbst wischen wechselt den Tag (nur deutlich waagerecht, Scrollen bleibt) */}
      <div ref={gridRef} className="dv-swipe" {...swipe}>
        <DayTimelineGrid
          tl={tl}
          highlight={highlight}
          ghost={add ? { top: add.top, clock: add.clock } : null}
          onOpen={setOpen}
          onOverflow={setMore}
          onSlot={(s) => main && setAdd(s)}
          onSleep={setSleep}
        />
      </div>

      {main && (
        <button type="button" className="dv-fab" aria-label="Eintragen" onClick={openAdd}>
          ＋
        </button>
      )}

      {open && <TimelineItemSheet item={open} onClose={() => setOpen(null)} onEdit={edit} />}
      {more && (
        <Sheet title={`Um ${clockText(more.start)} · ${more.items.length} weitere`} icon="calendar" onClose={() => setMore(null)}>
          <ul className="dv-more-list">
            {more.items.map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  className="dv-more-row"
                  style={{ '--cat': it.color } as React.CSSProperties}
                  onClick={() => {
                    setMore(null);
                    setOpen(it);
                  }}
                >
                  <b>{clockText(it.at)}</b>
                  <Doodle name={it.mood ? `face${it.mood}` : it.icon} size={18} />
                  <span>{it.headline}</span>
                  <span aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {sleep && (
        <Sheet title={sleep === day ? 'Schlaf (letzte Nacht)' : 'Schlaf (nächste Nacht)'} icon="moon" color="#8C9BE0" onClose={() => setSleep(null)}>
          <SleepPanel tracker={main} day={sleep} />
        </Sheet>
      )}
      {add && main && (
        <QuickAddSheet
          tracker={main}
          day={add.day}
          clock={add.clock}
          atNow={add.atNow}
          onClose={() => setAdd(null)}
          onSaved={(id) => {
            setAdd(null);
            setHighlight(id);
          }}
        />
      )}
    </div>
  );
}
