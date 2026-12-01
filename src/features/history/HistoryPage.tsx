import { lazy, Suspense, useMemo, useState, type CSSProperties } from 'react';
import { withHealth } from '../../core/diary/health';
import { computeInsights } from '../../core/analysis/insights';
import { CURVE_MIN_DAYS, curveAverage, dailyCurves } from '../../core/analysis/curves';
import { daySummary, insightReadiness, MOODS, type DaySummary } from '../../core/diary/feedback';
import { moodColor, symptomColor } from '../../components/Curve';
import { addDays, dayKey, formatDay, parseDayKey, startOfDay, entryDay, diaryDay } from '../../core/model/dates';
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
  const y = dayKey(addDays(startOfDay(new Date()), -1));
  if (key === today) return 'Heute';
  if (key === y) return 'Gestern';
  // kurz, damit die Zeile auf dem Handy nicht umbricht
  return parseDayKey(key).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

/** Tag antippen → „Heute“ an diesem Tag (Mein Tag), dort auch nachtragen. */
const openDay = (k: string) => navigate(k === diaryDay(new Date()) ? '/' : `/?d=${k}`);

/**
 * Verlauf (V2, Bauplan 2.2): Kopf mit Zeitraum 7/30/90 Tage, Kurven (uPlot), „Was auffällt“ (höchstens 3),
 * montags der Wochenrückblick, darunter Tage oder Monat; ganz unten Tabelle & Export.
 */
export function HistoryPage() {
  const { data } = useStore();
  const [view, setView] = useState<'days' | 'month'>('days');
  const [days, setDays] = useState(DAYS);
  const [table, setTable] = useState(false);
  const trackers = data.trackers.filter((t) => !t.archived);

  const keys = [...new Set([...data.entries.map((e) => entryDay(e.timestamp)), ...Object.keys(data.days ?? {})])].sort().reverse();
  const summaries = keys.slice(0, days).map((k) => daySummary(trackers, data.entries, k, data.health, data.days));

  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const monday = new Date().getDay() === 1;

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

      {monday && <WeekReviewCard />}
      <CurvesCard key={range} range={range} />
      <NoticeCard />

      <div className="seg view-switch" role="tablist" aria-label="Ansicht">
        <button role="tab" aria-selected={view === 'days'} className={view === 'days' ? 'active' : ''} onClick={() => setView('days')}>Tage</button>
        <button role="tab" aria-selected={view === 'month'} className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>Monat</button>
      </div>

      {view === 'month' && <MonthView trackers={trackers} />}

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
function CurvesCard({ range }: { range: number }) {
  const { data } = useStore();
  const end = diaryDay(new Date());
  const c = useMemo(() => dailyCurves(data, end, range), [data, end, range]);
  const [complaint, setComplaint] = useState<string | null>(null);
  const [idx, setIdx] = useState<number | null>(null);
  const missing = Math.max(0, CURVE_MIN_DAYS - c.tracked);
  const sym = complaint ? c.complaints.find((x) => x.label === complaint)?.values ?? c.symptoms : c.symptoms;
  const avg = (v: (number | null)[]) => curveAverage(v);
  const moodAvg = avg(c.mood);
  const symAvg = avg(sym);
  const symWord = (v: number) => (v < 0.25 ? 'keine' : v < 0.75 ? 'sehr leicht' : v < 1.5 ? 'leicht' : v < 2.5 ? 'mittel' : 'stark');
  const moodWord = (v: number) => MOODS[Math.max(0, Math.min(4, Math.round(v) - 1))].label;
  const h = (n: number | null) => (n === null ? '–' : `${fmtLevel(Math.round(n * 10) / 10)} h`);
  type Row = { key: string; label: string; values: (number | null)[]; min: number; max: number; tone: TrendTone; summary: string; at: (v: number) => string; extra?: React.ReactNode };
  const rows: Row[] = [
    { key: 'mood', label: 'Befinden', values: c.mood, min: 1, max: 5, tone: 'good-high', summary: moodAvg === null ? 'noch keine Werte' : `meist ${moodWord(moodAvg)}`, at: moodWord },
    {
      key: 'sym',
      label: complaint ?? 'Beschwerden',
      values: sym,
      min: 0,
      max: 3,
      tone: 'good-low',
      summary: symAvg === null ? 'noch keine Werte' : `meist ${symWord(symAvg)}`,
      at: symWord,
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
            {[s.mood && MOODS[s.mood - 1]?.label, s.sleepHours !== undefined && `☾ ${fmtLevel(s.sleepHours)} h`].filter(Boolean).join(' · ')}
          </small>
        </span>
        {shown.length > 0 ? (
          <span className="vl-syms">
            {shown.map((x) => (
              <span key={x.label} className="vl-sym" style={{ '--lv': symptomColor(x.value) } as CSSProperties}>
                <span className="lv-dots" aria-hidden>
                  {Array.from({ length: dotsOf(x.value) }, (_, k) => (
                    <i key={k} className="lv-dot" />
                  ))}
                </span>
                {x.label}
              </span>
            ))}
            {s.symptoms.length > 3 && <span className="vl-sym more">+{s.symptoms.length - 3}</span>}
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
function MonthView({ trackers }: { trackers: Tracker[] }) {
  const { data } = useStore();
  const [offset, setOffset] = useState(0);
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
          const s = daySummary(trackers, data.entries, k, data.health, data.days);
          const has = s.entries > 0 || s.mood !== undefined;
          const bg = s.mood ? moodColor(s.mood) : s.worst ? symptomColor(s.worst.value) : undefined;
          return (
            <button
              key={k}
              className={`mg-day ${k === today ? 'today' : ''} ${has ? 'has' : ''}`}
              disabled={k > today}
              style={bg ? { background: bg, color: '#fff' } : undefined}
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
