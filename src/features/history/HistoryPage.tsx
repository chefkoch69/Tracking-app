import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { withHealth } from '../../core/diary/health';
import { healthWithManual } from '../../core/analysis/manualHealth';
import { complaintSummary, complaintWord, moodSummary, moodWord } from '../../core/analysis/curveSummary';
import { computeInsights } from '../../core/analysis/insights';
import { CURVE_MIN_DAYS, curveAverage, dailyCurves } from '../../core/analysis/curves';
import { minutesText } from '../../core/diary/getUp';
import { daySummary, insightReadiness, MOODS, type DaySummary } from '../../core/diary/feedback';
import { moodColor, symptomColor } from '../../components/Curve';
import { addDays, dayKey, formatDay, parseDayKey, entryDay, diaryDay } from '../../core/model/dates';
import { fmtLevel } from '../../core/fields/fieldTypes';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { DataTable } from './DataTable';
import { InsightList, InsightReadiness } from './Insights';
import { navigate } from '../../app/router';
import { Doodle } from '../../components/Doodle';
import { WeekReviewCard } from './WeekReviewCard';
import type { TrendTone } from '../../components/TrendChart';

const TrendChart = lazy(() => import('../../components/TrendChart'));

const DAYS = 14;
const RANGES = [7, 30, 90] as const;

/** Farbe fürs Befinden 1–5 und für eine Beschwerde 0–3 – dieselbe Leiter wie überall (E1). */
/** Punkte wie auf den Skala-Tasten: ½ = ●, 1 = ●●, 2 = ●●●, 3 = ●●●● */
const dotsOf = (v: number) => (v <= 0 ? 0 : v < 1 ? 1 : Math.min(4, Math.round(v) + 1));

function dayTitle(key: string): string {
  const today = diaryDay(new Date());
  // „Gestern“ ist der Tagebuch-Tag davor (der Tag beginnt um 4 Uhr) – nicht der Kalendertag
  const y = dayKey(addDays(parseDayKey(today), -1));
  if (key === today) return 'Heute';
  if (key === y) return 'Gestern';
  // kurz, damit die Zeile auf dem Handy nicht umbricht
  return parseDayKey(key).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

/** Was der Verlauf sich merkt, damit „Zurück“ von einem Tag wieder genau hierher führt (nur in diesem Tab). */
interface ViewState {
  view: 'days' | 'month';
  range: (typeof RANGES)[number];
  month: number;
  days: number;
  /** nur nach „Tag öffnen“: Scrollposition für die Rückkehr */
  scrollY?: number;
}
const STATE_KEY = 'verlauf:ansicht';
function readState(): ViewState | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? 'null') as ViewState | null;
    return s && (s.view === 'days' || s.view === 'month') && RANGES.includes(s.range) ? s : null;
  } catch {
    return null;
  }
}
function writeState(s: ViewState) {
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(s));
  } catch {
    /* privater Modus: dann eben ohne Merken */
  }
}
/** zuletzt gezeigte Ansicht – wird beim Öffnen eines Tages mit der Scrollposition gespeichert */
let current: ViewState | null = null;

/** Tag antippen → „Heute“ an diesem Tag (Mein Tag), dort auch nachtragen. */
const openDay = (k: string) => {
  if (current) writeState({ ...current, scrollY: window.scrollY });
  navigate(k === diaryDay(new Date()) ? '/' : `/?d=${k}`);
};

/**
 * Verlauf (V2, Bauplan 2.2): Kopf mit Zeitraum 7/30/90 Tage, Kurven (uPlot), „Was auffällt“ (höchstens 3),
 * montags der Wochenrückblick, darunter Tage oder Monat; ganz unten Tabelle & Export.
 */
export function HistoryPage() {
  const { data } = useStore();
  const [saved] = useState(readState);
  const [view, setView] = useState<'days' | 'month'>(saved?.view ?? 'days');
  // ältere Tage und Scrollposition nur bei der Rückkehr von einem Tag (dann ist scrollY gesetzt)
  const [days, setDays] = useState(saved?.scrollY !== undefined ? Math.max(DAYS, saved.days) : DAYS);
  const [month, setMonth] = useState(saved?.month ?? 0);
  const [table, setTable] = useState(false);
  const trackers = data.trackers.filter((t) => !t.archived);
  // Schlaf von Hand zählt wie in den Kurven (FB-06)
  const health = useMemo(() => healthWithManual(data.health, data.days), [data.health, data.days]);

  const keys = [...new Set([...data.entries.map((e) => entryDay(e.timestamp)), ...Object.keys(data.days ?? {})])].sort().reverse();
  const summaries = keys.slice(0, days).map((k) => daySummary(trackers, data.entries, k, health, data.days));

  const [range, setRange] = useState<(typeof RANGES)[number]>(saved?.range ?? 30);
  current = { view, range, month, days };
  useEffect(() => {
    // eine noch nicht angewendete Scrollposition bleibt erhalten (die Seite kann beim Zurück zweimal aufgebaut werden)
    const pending = readState()?.scrollY;
    writeState({ view, range, month, days, ...(pending !== undefined ? { scrollY: pending } : {}) });
  }, [view, range, month, days]);
  useEffect(() => {
    const y = saved?.scrollY;
    if (y === undefined) return;
    // nach dem Zeichnen der Kurven und Tage an dieselbe Stelle zurück: so lange versuchen, bis die Seite
    // hoch genug ist (höchstens 3,5 s) – und sofort aufhören, wenn man selbst scrollt
    let stop = false;
    // angewendet oder aufgegeben: Position vergessen, damit sie nicht später noch einmal greift
    const done = () => {
      const cur = readState();
      if (cur && cur.scrollY !== undefined) writeState({ view: cur.view, range: cur.range, month: cur.month, days: cur.days });
    };
    const quit = () => { stop = true; done(); };
    const until = Date.now() + 3500;
    const tick = () => {
      if (stop) return;
      window.scrollTo(0, y);
      if (Math.abs(window.scrollY - y) > 2 && Date.now() < until) timer = window.setTimeout(tick, 60);
      else done();
    };
    let timer = window.setTimeout(tick, 0);
    window.addEventListener('touchstart', quit, { passive: true });
    window.addEventListener('wheel', quit, { passive: true });
    return () => {
      stop = true;
      window.clearTimeout(timer);
      window.removeEventListener('touchstart', quit);
      window.removeEventListener('wheel', quit);
    };
  }, [saved]);
  // Montags: Rückblick auf die ganze letzte Woche (Mo–So) statt auf den einen Montag
  const todayKey = diaryDay(new Date());
  const monday = parseDayKey(todayKey).getDay() === 1;
  const lastSunday = useMemo(() => addDays(parseDayKey(todayKey), -1), [todayKey]);

  return (
    <div className="page history">
      <header className="page-head vl-head">
        <h1>Verlauf</h1>
        <div className="seg small" role="tablist" aria-label="Zeitraum">
          {RANGES.map((r) => (
            <button key={r} role="tab" aria-selected={range === r} className={range === r ? 'active' : ''} onClick={() => setRange(r)}>
              {r} T
            </button>
          ))}
        </div>
      </header>

      {monday && <WeekReviewCard now={lastSunday} title="Letzte Woche" />}
      <CurvesCard key={range} range={range} allTracked={keys.length} />
      <NoticeCard />

      <div className="seg view-switch" role="tablist" aria-label="Ansicht">
        <button role="tab" aria-selected={view === 'days'} className={view === 'days' ? 'active' : ''} onClick={() => setView('days')}>Tage</button>
        <button role="tab" aria-selected={view === 'month'} className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>Monat</button>
      </div>

      {view === 'month' && <MonthView trackers={trackers} health={health} offset={month} setOffset={setMonth} />}

      {view === 'days' &&
        (!summaries.length ? (
          <div className="card empty">
            <div className="empty-icon">📓</div>
            <p>Noch keine Einträge. Was du auf „Heute“ einträgst, steht hier – Tag für Tag.</p>
            <button className="btn primary" onClick={() => navigate('/')}>Zu „Heute“</button>
          </div>
        ) : (
          <section className="card vl-list" aria-label="Tage">
            {summaries.map((s) => (
              <DayRow key={s.date} s={s} />
            ))}
            {keys.length > summaries.length && (
              <button className="btn ghost show-more" onClick={() => setDays((d) => d + DAYS)}>Ältere Tage anzeigen</button>
            )}
            <button className="btn ghost show-more" onClick={() => setTable((v) => !v)}>{table ? 'Tabelle ausblenden' : 'Alle Einträge als Tabelle & Export'}</button>
            {table && <DataTable />}
          </section>
        ))}
    </div>
  );
}

/**
 * V2 – Kurven über 7/30/90 Tage (uPlot): Befinden, Beschwerden (stärkste oder einzeln), Schlaf,
 * Energie und Schritte (wenn vorhanden). Antippen zeigt den Tag in allen Kurven; „Tag öffnen“ springt hin.
 */
function CurvesCard({ range, allTracked }: { range: number; allTracked: number }) {
  const { data } = useStore();
  const end = diaryDay(new Date());
  const c = useMemo(() => dailyCurves(data, end, range), [data, end, range]);
  const [complaint, setComplaint] = useState<string | null>(null);
  const [idx, setIdx] = useState<number | null>(null);
  // Hinweis nur, solange es insgesamt noch zu wenige Tage gibt – nicht wegen einer Lücke in 7 Tagen
  const missing = Math.max(0, CURVE_MIN_DAYS - Math.max(c.tracked, allTracked));
  const sym = complaint ? c.complaints.find((x) => x.label === complaint)?.values ?? c.symptoms : c.symptoms;
  const avg = (v: (number | null)[]) => curveAverage(v);
  const h = (n: number | null) => (n === null ? '–' : `${fmtLevel(Math.round(n * 10) / 10)} h`);
  type Row = { key: string; label: string; values: (number | null)[]; min: number; max: number; tone: TrendTone; summary: string; at: (v: number) => string; extra?: React.ReactNode };
  const rows: Row[] = [
    { key: 'mood', label: 'Befinden', values: c.mood, min: 1, max: 5, tone: 'good-high', summary: moodSummary(c.mood), at: moodWord },
    {
      key: 'sym',
      label: complaint ?? 'Beschwerden',
      values: sym,
      min: 0,
      max: 3,
      tone: 'good-low',
      summary: complaintSummary(sym),
      at: complaintWord,
      extra:
        c.complaints.length > 0 ? (
          <div className="chips vl-complaints" role="group" aria-label="Beschwerde wählen">
            <button type="button" className={`chip small ${complaint === null ? 'active' : ''}`} aria-pressed={complaint === null} onClick={() => setComplaint(null)}>
              stärkste
            </button>
            {c.complaints.map((x) => (
              <button key={x.label} type="button" className={`chip small ${complaint === x.label ? 'active' : ''}`} aria-pressed={complaint === x.label} onClick={() => setComplaint(x.label)}>
                {x.label}
              </button>
            ))}
          </div>
        ) : null,
    },
    { key: 'sleep', label: 'Schlaf', values: c.sleep, min: 0, max: 10, tone: 'neutral', summary: avg(c.sleep) === null ? 'noch keine Werte' : `Ø ${h(avg(c.sleep))}`, at: (v) => h(v) },
  ];
  if (c.energy.some((v) => v !== null)) rows.push({ key: 'energy', label: 'Energie', values: c.energy, min: 1, max: 5, tone: 'good-high', summary: `Ø ${fmtLevel(Math.round((avg(c.energy) ?? 0) * 10) / 10)} von 5`, at: (v) => `${fmtLevel(v)}/5` });
  if (c.steps.some((v) => v !== null)) {
    const top = Math.max(10000, ...c.steps.filter((v): v is number => v !== null));
    rows.push({ key: 'steps', label: 'Schritte', values: c.steps, min: 0, max: top, tone: 'neutral', summary: `Ø ${Math.round(avg(c.steps) ?? 0).toLocaleString('de-DE')}`, at: (v) => Math.round(v).toLocaleString('de-DE') });
  }
  // D-026: wie lange nach dem Aufwachen liegen geblieben (nur, wenn es Werte gibt)
  if (c.lie.some((v) => v !== null)) {
    const top = Math.max(60, ...c.lie.filter((v): v is number => v !== null));
    rows.push({ key: 'lie', label: 'Liegen geblieben', values: c.lie, min: 0, max: top, tone: 'neutral', summary: `Ø ${minutesText(Math.round(avg(c.lie) ?? 0))}`, at: (v) => minutesText(Math.round(v)) });
  }
  const day = idx !== null ? c.days[idx] : null;
  return (
    <section className="card curves vl-curves" aria-label={`Die letzten ${range} Tage`}>
      <div className="section-head">
        <h2>Letzte {range} Tage</h2>
        <small className="muted">
          {c.tracked} {c.tracked === 1 ? 'Tag' : 'Tage'} mit Einträgen
        </small>
      </div>
      {missing > 0 && (
        <p className="curve-hint">
          Noch {missing} {missing === 1 ? 'Tag' : 'Tage'} mit Einträgen, dann zeigen die Kurven deine Entwicklung.
        </p>
      )}
      <div className="vl-readout" aria-live="polite">
        {day ? (
          <>
            <b>{parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })}</b>
            <span>
              {rows
                .map((r) => (r.values[idx!] === null ? null : `${r.label} ${r.at(r.values[idx!]!)}`))
                .filter(Boolean)
                .join(' · ') || 'kein Eintrag'}
            </span>
            <button type="button" className="btn small" onClick={() => openDay(day)}>
              Tag öffnen ›
            </button>
          </>
        ) : (
          <span className="muted small">Tippe in eine Kurve, um einen Tag zu sehen.</span>
        )}
      </div>
      {rows.map((r) => (
        <div key={r.key} className="vl-curve">
          <div className="curve-head">
            <b>{r.label}</b>
            <small>{r.summary}</small>
          </div>
          {r.extra}
          <Suspense fallback={<div className="trend-chart loading" style={{ height: 84 }} />}>
            <TrendChart days={c.days} values={r.values} min={r.min} max={r.max} tone={r.tone} label={r.label} onIndex={(i) => i !== null && setIdx(i)} />
          </Suspense>
        </div>
      ))}
    </section>
  );
}

/** „Was auffällt“: höchstens drei Beobachtungen – alle weiteren unter Mehr › Wirkungen. */
function NoticeCard() {
  const { data } = useStore();
  const insights = useMemo(() => {
    const all = withHealth(data);
    return computeInsights(all.trackers, all.entries, new Date()).slice(0, 3);
  }, [data]);
  return (
    <section className="card vl-notice" aria-label="Was auffällt">
      <div className="section-head">
        <h2>Was auffällt</h2>
        <small className="muted">Beobachtungen, keine Ursachen</small>
      </div>
      {insights.length > 0 ? <InsightList insights={insights} showTracker grouped /> : <InsightReadiness readiness={insightReadiness(data.trackers, data.entries, new Date())} />}
      <div className="vl-notice-links">
        <button type="button" className="btn ghost small" onClick={() => navigate('/wirkungen')}>
          Alle Wirkungen ›
        </button>
      </div>
    </section>
  );
}

/** Ein Tag als Zeile: Farbe und Gesicht = Befinden, Punkte = Beschwerden (wie auf den Tasten). */
function DayRow({ s }: { s: DaySummary }) {
  const shown = s.symptoms.slice(0, 3);
  const style = (s.mood ? { '--mood': moodColor(s.mood) } : {}) as CSSProperties;
  return (
    <button className={`vl-day ${s.mood ? 'has-mood' : ''}`} style={style} onClick={() => openDay(s.date)}>
      <span className="vl-face" aria-hidden>
        {s.mood ? <Doodle name={`face${s.mood}`} size={28} /> : <i className="vl-face-empty" />}
      </span>
      <span className="vl-main">
        <span className="vl-top">
          <b>{dayTitle(s.date)}</b>
          <small className="muted">
            {[s.mood && MOODS[s.mood - 1]?.label, s.sleepHours !== undefined && `☾ ${fmtLevel(Math.round(s.sleepHours * 10) / 10)} h`].filter(Boolean).join(' · ')}
          </small>
        </span>
        {shown.length > 0 ? (
          <span className="vl-syms">
            {shown.map((x, i) => {
              const sym = (
                <span key={x.label} className="vl-sym" style={{ '--lv': symptomColor(x.value) } as CSSProperties}>
                  <span className="lv-dots" aria-hidden>
                    {Array.from({ length: dotsOf(x.value) }, (_, k) => (
                      <i key={k} className="lv-dot" />
                    ))}
                  </span>
                  {x.label}
                </span>
              );
              // „+N“ bricht nicht allein in eine eigene Zeile um, sondern bleibt bei der letzten Beschwerde
              if (i < shown.length - 1 || s.symptoms.length <= 3) return sym;
              return (
                <span key={x.label} className="vl-sym-tail">
                  {sym}
                  <span className="vl-sym more">+{s.symptoms.length - 3}</span>
                </span>
              );
            })}
          </span>
        ) : (
          s.entries > 0 && <span className="vl-ok">✓ ohne Beschwerden</span>
        )}
        {s.note && <small className="vl-note">„{s.note}“</small>}
      </span>
      <span className="vl-chev" aria-hidden>›</span>
    </button>
  );
}

/** Monatskalender: Farbe = Befinden (sonst stärkste Beschwerde), gleiche Farben wie überall. */
function MonthView({ trackers, health, offset, setOffset }: { trackers: Tracker[]; health: ReturnType<typeof healthWithManual>; offset: number; setOffset: (f: (o: number) => number) => void }) {
  const { data } = useStore();
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const today = diaryDay(now);
  const cells = Array.from({ length: count }, (_, i) => dayKey(new Date(first.getFullYear(), first.getMonth(), i + 1)));
  return (
    <section className="card month-card">
      <div className="month-head">
        <button className="btn ghost small icon-btn" onClick={() => setOffset((o) => o - 1)} aria-label="Vorheriger Monat">‹</button>
        <strong>{first.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</strong>
        <button className="btn ghost small icon-btn" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)} aria-label="Nächster Monat">›</button>
      </div>
      <div className="month-grid">
        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => (
          <small key={d} className="mg-wd">{d}</small>
        ))}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {cells.map((k) => {
          const s = daySummary(trackers, data.entries, k, health, data.days);
          const has = s.entries > 0 || s.mood !== undefined;
          const bg = s.mood ? moodColor(s.mood) : s.worst ? symptomColor(s.worst.value) : undefined;
          return (
            <button
              key={k}
              className={`mg-day ${k === today ? 'today' : ''} ${has ? 'has' : ''} ${bg ? 'tinted' : ''}`}
              disabled={k > today}
              style={bg ? { background: bg } : undefined}
              onClick={() => openDay(k)}
              aria-label={`${formatDay(parseDayKey(k))}${s.mood ? `, ${MOODS[s.mood - 1].label}` : ''}${s.worst ? `, ${s.worst.label} ${s.worst.text}` : ''}`}
            >
              <span>{Number(k.slice(8))}</span>
              {s.mood && <i aria-hidden><Doodle name={`face${s.mood}`} size={14} /></i>}
            </button>
          );
        })}
      </div>
      <p className="muted small">Farbe: wie der Tag war (rot schlecht → grün gut). Ohne Stimmung: stärkste Beschwerde.</p>
    </section>
  );
}
