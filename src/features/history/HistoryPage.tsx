import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { dayViewPath, navigate } from '../../app/router';
import { useKeepInView } from '../../app/keepInView';
import { moodColor } from '../../components/Curve';
import { healthWithManual } from '../../core/analysis/manualHealth';
import {
  VERLAUF_RANGES,
  calendarWeeks,
  complaintStrips,
  dayKeysBack,
  moodCounts,
  recentDays,
  verlaufIndex,
  type CalendarCell,
  type ComplaintStrip,
  type VerlaufIndex,
  type VerlaufRange,
} from '../../core/analysis/verlauf';
import { daySummary, MOODS } from '../../core/diary/feedback';
import { daySentence } from '../../core/diary/daySentence';
import { addDays, dayKey, diaryDay, parseDayKey } from '../../core/model/dates';
import { useStore } from '../../state/store';
import { BodyCard } from './BodyCard';
import { CHANGE_SHORT, CHANGE_TEXT, ComplaintSheet } from './ComplaintSheet';
import { DayRow, SymptomChips, sleepText } from './DayRow';
import { StripCells } from './StripCells';
import { readMemory, useScrollReturn, writeMemory } from './viewMemory';

const KEY = 'verlauf:ansicht';
/** So viele Beschwerden stehen gleich da, der Rest hinter „Alle … zeigen“. */
const STRIPS_SHOWN = 8;
const RANGE_LABEL: Record<VerlaufRange, string> = { '4w': '4 Wochen', '3m': '3 Monate' };
/** D-037: so viele Tage stehen unter „Letzte Tage“ (neuester oben, auch Tage ohne Einträge). */
const RECENT_DAYS = 7;

interface Memory {
  range: VerlaufRange;
  day?: string;
}
const validMemory = (s: Memory) => s.range in VERLAUF_RANGES;

/**
 * Verlauf (D-028 Schritt 3): Übersicht | Tag (D-032), Zeitraum 4 Wochen | 3 Monate im Kalender, Kalender nach Befinden
 * (Tag antippen → Tag darunter mit „Tag ansehen“ und „In Heute bearbeiten“), dann „Letzte Tage“: 7 Tage mit je einem
 * Satz (D-037), Beschwerden als Streifen (antippen → Einzelheiten), darunter „Am Körper“ mit 3D-Vorschau und
 * „3D-Ansicht öffnen“ (Schritt 4) und „Alle Tage“. Tabelle & Export: Mehr › Daten & Sicherung.
 */
export function HistoryPage() {
  const { data } = useStore();
  const [saved] = useState(() => readMemory<Memory>(KEY, validMemory));
  const [range, setRange] = useState<VerlaufRange>(saved?.range ?? '4w');
  const [day, setDay] = useState<string | undefined>(saved?.day);
  const [open, setOpen] = useState<string | null>(null);
  const today = diaryDay(new Date());
  const length = VERLAUF_RANGES[range];
  // ein Durchgang über alle Einträge für Zeitraum und Zeitraum davor
  const index = useMemo(() => verlaufIndex(data, dayKey(addDays(parseDayKey(today), -2 * length + 1)), today), [data, today, length]);
  const weeks = useMemo(() => calendarWeeks(index, today, length), [index, today, length]);
  const strips = useMemo(() => complaintStrips(index, today, length), [index, today, length]);
  const hasAny = useMemo(() => recentDays(data, today, 1).length > 0, [data, today]);
  const recent = useMemo(() => dayKeysBack(today, RECENT_DAYS).reverse(), [today]);

  useEffect(() => {
    // eine noch nicht angewendete Scrollposition bleibt erhalten (die Seite kann beim Zurück zweimal aufgebaut werden)
    const pending = readMemory<Memory>(KEY, () => true)?.scrollY;
    writeMemory(KEY, { range, ...(day ? { day } : {}), ...(pending !== undefined ? { scrollY: pending } : {}) });
  }, [range, day]);
  useScrollReturn(KEY, saved?.scrollY);

  /** Seite verlassen und die Scrollposition merken – „Zurück“ führt wieder genau hierher (auch aus der 3D-Ansicht). */
  const leave = (path: string) => {
    writeMemory(KEY, { range, ...(day ? { day } : {}), scrollY: window.scrollY });
    navigate(path);
  };
  /** Tag in „Heute“ öffnen (Mein Tag), dort auch nachtragen. */
  const editDay = (k: string) => leave(k === today ? '/' : `/?d=${k}`);
  /** D-032: Tag als 24-Stunden-Ansicht öffnen (optional mit einem Eintrag, der hervorgehoben wird). */
  const viewDay = (k: string, entryId?: string) => leave(dayViewPath(k, entryId));

  const empty = !hasAny;
  return (
    <div className="page history vl2">
      <header className="page-head vl-head">
        <h1>Verlauf</h1>
        {/* D-032: Übersicht | Tag (24-Stunden-Ansicht) */}
        <div className="seg vl-mode" role="tablist" aria-label="Verlauf-Ansicht">
          <button type="button" role="tab" aria-selected className="active">
            Übersicht
          </button>
          <button type="button" role="tab" aria-selected={false} onClick={() => viewDay(day && day <= today ? day : today)}>
            Tag
          </button>
        </div>
      </header>

      {empty ? (
        <div className="card empty">
          <div className="empty-icon">📓</div>
          <p>Noch keine Einträge. Was du auf „Heute“ einträgst, steht hier – Tag für Tag.</p>
          <button className="btn primary" onClick={() => navigate('/')}>Zu „Heute“</button>
        </div>
      ) : (
        <>
          <CalendarCard
            weeks={weeks}
            index={index}
            today={today}
            length={length}
            day={day}
            setDay={setDay}
            onView={viewDay}
            onEdit={editDay}
            rangeSwitch={
              <div className="seg small" role="tablist" aria-label="Zeitraum">
                {(Object.keys(VERLAUF_RANGES) as VerlaufRange[]).map((r) => (
                  <button key={r} role="tab" aria-selected={range === r} className={range === r ? 'active' : ''} onClick={() => setRange(r)}>
                    {RANGE_LABEL[r]}
                  </button>
                ))}
              </div>
            }
          />
          {/* D-037: die letzten 7 Tage mit je einem Satz – gleich unter dem Kalender */}
          <section className="card vl-recent" aria-label="Letzte Tage">
            <div className="section-head">
              <h2>Letzte Tage</h2>
            </div>
            <RecentDays keys={recent} today={today} onOpen={viewDay} />
            <button type="button" className="btn ghost vl-all-link" onClick={() => leave('/data/tage')}>
              Alle Tage ›
            </button>
          </section>
          <StripsCard key={range} strips={strips} length={length} onOpen={setOpen} />
          <BodyCard end={today} length={length} range={range} onOpen={leave} />
        </>
      )}
      <button type="button" className="card vl-link" onClick={() => leave('/wirkungen')}>
        <span>Was tritt zusammen auf? · Wirkungen</span>
        <span aria-hidden>›</span>
      </button>

      {open && (
        <ComplaintSheet
          complaintKey={open}
          end={today}
          length={length}
          index={index}
          cells={strips.find((s) => s.key === open)?.cells ?? []}
          onClose={() => setOpen(null)}
          onOpenDay={(k, entryId) => {
            setOpen(null);
            viewDay(k, entryId);
          }}
        />
      )}
    </div>
  );
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTH_SHORT = (k: string) => parseDayKey(k).toLocaleDateString('de-DE', { month: 'short' }).replace('.', '');

/** Kalender: Farbe = Befinden (grün gut … rot schlecht), gestreift = kein Befinden eingetragen. */
function CalendarCard({ weeks, index, today, length, day, setDay, onView, onEdit, rangeSwitch }: {
  weeks: CalendarCell[][];
  index: VerlaufIndex;
  today: string;
  length: number;
  day?: string;
  setDay: (d: string | undefined) => void;
  onView: (d: string) => void;
  onEdit: (d: string) => void;
  rangeSwitch: React.ReactNode;
}) {
  const counts = moodCounts(index, today, length);
  const sel = day && weeks.some((w) => w.some((c) => c.date === day && c.inRange)) ? day : undefined;
  // Smooth: Nach dem Tipp den Tag unter dem Kalender ins Bild holen (bei 3 Monaten liegt er sonst unter dem Rand)
  const lineRef = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  useEffect(() => {
    if (!tapped.current || !sel) return;
    tapped.current = false;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    lineRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [sel]);
  return (
    <section className="card vl-cal-card" aria-label="Wie es mir ging">
      <div className="section-head vl-cal-head">
        <h2>Wie es mir ging</h2>
        {rangeSwitch}
      </div>
      <small className="muted vl-cal-hint">Tag antippen</small>
      <div className={`vl-cal ${length > 40 ? 'long' : ''}`} role="grid" aria-label="Kalender">
        <div className="vl-cal-row vl-cal-wd" role="row">
          {WEEKDAYS.map((d) => (
            <b key={d} role="columnheader">{d}</b>
          ))}
        </div>
        {weeks.map((w) => (
          <div className="vl-cal-row" role="row" key={w[0].date}>
            {w.map((c) => {
              if (!c.inRange && !c.future) return <span key={c.date} className="vl-cal-cell out" role="gridcell" aria-hidden />;
              const n = Number(c.date.slice(8));
              const label = `${parseDayKey(c.date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })}: ${c.mood ? MOODS[c.mood - 1].label : c.tracked ? 'ohne Befinden' : 'nichts eingetragen'}`;
              return (
                <button
                  key={c.date}
                  type="button"
                  role="gridcell"
                  className={`vl-cal-cell ${c.future ? 'future' : c.mood ? 'mood' : 'none'} ${c.date === today ? 'today' : ''} ${sel === c.date ? 'sel' : ''}`}
                  style={c.mood ? ({ '--mood': moodColor(c.mood) } as CSSProperties) : undefined}
                  disabled={c.future}
                  aria-label={c.future ? undefined : label}
                  aria-selected={sel === c.date}
                  onClick={() => {
                    tapped.current = sel !== c.date;
                    setDay(sel === c.date ? undefined : c.date);
                  }}
                >
                  {c.monthStart && <small>{MONTH_SHORT(c.date)}</small>}
                  {n}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {/* D-035: Legende gut → schlecht (links gut). Farben der Legende = Farben der Tage (gut: sehr gut + gut, schlecht: mies + sehr schlecht) */}
      <p className="vl-cal-legend" aria-label="Tage im Zeitraum">
        <span><i style={swatch(5, 4)} />{counts.good} gut</span>
        <span><i style={swatch(3)} />{counts.okay} okay</span>
        <span><i style={swatch(2, 1)} />{counts.bad} schlecht</span>
        <span><i className="none" />{counts.none} ohne</span>
      </p>
      {sel && <SelectedDay ref={lineRef} day={sel} onView={onView} onEdit={onEdit} />}
    </section>
  );
}

/** Farbfeld der Legende: eine oder zwei Befinden-Farben nebeneinander, genau wie die Kalendertage. */
const swatch = (a: number, b = a): CSSProperties => ({ background: `linear-gradient(90deg, ${moodColor(a)} 50%, ${moodColor(b)} 50%)` });

/** Der angetippte Tag direkt unter dem Kalender – „Tag ansehen“ (24 Std, D-032) und „In Heute bearbeiten“. */
function SelectedDay({ day, onView, onEdit, ref }: { day: string; onView: (d: string) => void; onEdit: (d: string) => void; ref?: React.Ref<HTMLDivElement> }) {
  const { data } = useStore();
  const s = useMemo(() => {
    const trackers = data.trackers.filter((t) => !t.archived);
    return daySummary(trackers, data.entries, day, healthWithManual(data.health, data.days), data.days, data.bodyFeatures);
  }, [data, day]);
  const title = parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  // Smooth: Schlaf wie in „Letzte Tage“ (☾ 5,1 h), Beschwerden als Zeilen mit Punkten statt einer langen Zeile
  return (
    <div className="vl-dayline" aria-live="polite" ref={ref}>
      <span>
        <b>
          {title}
          {s.mood ? ` · ${MOODS[s.mood - 1].label}` : ''}
          {s.sleepHours !== undefined && <small className="muted vl-dayline-sleep"> · {sleepText(s.sleepHours)}</small>}
        </b>
        {s.symptoms.length > 0 && <SymptomChips symptoms={s.symptoms} max={4} stacked />}
        {s.activities && <small className="vl-act">🏃 {s.activities.join(' · ')}</small>}
        {s.note && <small className="muted">„{s.note}“</small>}
        {!s.entries && !s.mood && !s.note && <small className="muted">Nichts eingetragen</small>}
      </span>
      <span className="vl-dayline-actions">
        <button type="button" className="btn small primary" onClick={() => onView(day)}>
          Tag ansehen ›
        </button>
        <button type="button" className="btn small ghost" onClick={() => onEdit(day)}>
          In Heute bearbeiten
        </button>
      </span>
    </div>
  );
}

/** Beschwerden als Streifen: häufigste zuerst, ▲▼ erst ab 3 Tagen Unterschied zum Zeitraum davor. */
function StripsCard({ strips, length, onOpen }: { strips: ComplaintStrip[]; length: number; onOpen: (key: string) => void }) {
  const [all, setAll] = useState(false);
  // AUSKLAPPEN-3 (D-033): beim Zuklappen bleibt der Knopf unter dem Finger (sonst steht man in „Am Körper“)
  const keep = useKeepInView();
  const shown = all ? strips : strips.slice(0, STRIPS_SHOWN);
  const span = length === 28 ? '4 Wochen' : '3 Monaten';
  return (
    <section className="card vl-strips" aria-label="Beschwerden">
      <div className="section-head">
        <h2>Beschwerden</h2>
        {strips.length > 0 && <small className="muted">antippen für Einzelheiten</small>}
      </div>
      {strips.length === 0 ? (
        <p className="muted">Keine Beschwerden in den letzten {span}.</p>
      ) : (
        <>
          {shown.map((s) => (
            <button key={s.key} type="button" className="vl-strip" onClick={() => onOpen(s.key)} aria-label={`${s.label}${s.tag ? ` · ${s.tag}` : ''}: an ${s.days} ${s.days === 1 ? 'Tag' : 'Tagen'}${s.change ? `, ${CHANGE_TEXT[s.change].slice(2)}` : ''}`}>
              <span className="vl-strip-top">
                <span className="vl-strip-name">
                  <span className="vl-strip-label">{s.label}</span>
                  {s.tag && <span className="vl-tag">{s.tag}</span>}
                </span>
                <span className="vl-strip-count">
                  <em>{s.days} {s.days === 1 ? 'Tag' : 'Tage'}</em>
                  {s.change && <span className={`vl-pill ${s.change}`}>{CHANGE_SHORT[s.change]}</span>}
                </span>
              </span>
              <StripCells cells={s.cells} label={s.label} />
            </button>
          ))}
          {strips.length > STRIPS_SHOWN && (
            <button
              type="button"
              className="btn ghost small vl-strips-more"
              aria-expanded={all}
              onClick={(e) => {
                if (all) keep(e.currentTarget);
                setAll((a) => !a);
              }}
            >
              {all ? 'Weniger zeigen' : `Alle ${strips.length} Beschwerden zeigen`}
            </button>
          )}
          <p className="vl-note-small">Farbe = Stärke am Tag · ▲▼ gegenüber den {span} davor (erst ab 3 Tagen Unterschied)</p>
        </>
      )}
    </section>
  );
}

function RecentDays({ keys, today, onOpen }: { keys: string[]; today: string; onOpen: (d: string) => void }) {
  const { data } = useStore();
  const rows = useMemo(() => {
    const trackers = data.trackers.filter((t) => !t.archived);
    const health = healthWithManual(data.health, data.days);
    return keys.map((k) => ({
      s: daySummary(trackers, data.entries, k, health, data.days, data.bodyFeatures),
      sentence: daySentence({ trackers, entries: data.entries, health: data.health, days: data.days }, k, today),
    }));
  }, [data, keys, today]);
  return (
    <div className="vl-list" aria-label="Tage">
      {rows.map(({ s, sentence }) => (
        <DayRow key={s.date} s={s} sentence={sentence} onOpen={onOpen} />
      ))}
    </div>
  );
}
