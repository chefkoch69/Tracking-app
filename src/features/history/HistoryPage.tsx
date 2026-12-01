import { useMemo, useState, type CSSProperties } from 'react';
import { withHealth } from '../../core/diary/health';
import { computeInsights } from '../../core/analysis/insights';
import { CURVE_MIN_DAYS, curveAverage, dailyCurves } from '../../core/analysis/curves';
import { daySummary, insightReadiness, MOODS, type DaySummary } from '../../core/diary/feedback';
import { levelColor } from '../../core/fields/levelLook';
import { addDays, dayKey, formatDay, parseDayKey, startOfDay, entryDay, diaryDay } from '../../core/model/dates';
import { fmtLevel } from '../../core/fields/fieldTypes';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { DataTable } from './DataTable';
import { InsightList, InsightReadiness } from './Insights';
import { navigate } from '../../app/router';
import { Doodle } from '../../components/Doodle';
import { WeekReviewCard } from './WeekReviewCard';

const DAYS = 14;
const CURVE_DAYS = 30;

/** Farbe fürs Befinden 1–5 und für eine Beschwerde 0–3 – dieselbe Leiter wie überall (E1). */
const moodColor = (m: number) => levelColor((m - 1) / 4);
const symptomColor = (v: number) => levelColor(1 - Math.min(3, v) / 3);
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
 * Verlauf (E2): oben drei feste Kurven, darunter die Tage als Tagebuchseiten
 * (Farbe = Befinden, Punkte = Beschwerden), alternativ als Monat. Auswertungen gesammelt im dritten Reiter.
 */
export function HistoryPage() {
  const { data } = useStore();
  const [view, setView] = useState<'days' | 'month' | 'more'>('days');
  const [days, setDays] = useState(DAYS);
  const [table, setTable] = useState(false);
  const trackers = data.trackers.filter((t) => !t.archived);

  const keys = [...new Set([...data.entries.map((e) => entryDay(e.timestamp)), ...Object.keys(data.days ?? {})])].sort().reverse();
  const summaries = keys.slice(0, days).map((k) => daySummary(trackers, data.entries, k, data.health, data.days));

  return (
    <div className="page history">
      <section className="hero-band compact">
        <div className="hero-inner">
          <h1>Verlauf</h1>
          <p className="hero-lead">Wie es dir in den letzten Wochen ging – antippen öffnet den Tag.</p>
        </div>
      </section>

      <CurvesCard />

      <div className="seg view-switch" role="tablist" aria-label="Ansicht">
        <button role="tab" aria-selected={view === 'days'} className={view === 'days' ? 'active' : ''} onClick={() => setView('days')}>Tage</button>
        <button role="tab" aria-selected={view === 'month'} className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>Monat</button>
        <button role="tab" aria-selected={view === 'more'} className={view === 'more' ? 'active' : ''} onClick={() => setView('more')}>Auswertung</button>
      </div>

      {view === 'month' && <MonthView trackers={trackers} />}
      {view === 'more' && <MoreView />}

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

/** Drei feste Kurven der letzten 30 Tage – immer dieselben, kein Baukasten. */
function CurvesCard() {
  const { data } = useStore();
  const c = useMemo(() => dailyCurves(data, diaryDay(new Date()), CURVE_DAYS), [data]);
  const missing = Math.max(0, CURVE_MIN_DAYS - c.tracked);
  const mood = curveAverage(c.mood);
  const sym = curveAverage(c.symptoms);
  const sleep = curveAverage(c.sleep);
  const moodWord = mood === null ? null : MOODS[Math.max(0, Math.min(4, Math.round(mood) - 1))].label;
  const symWord = sym === null ? null : sym < 0.25 ? 'meist keine' : sym < 0.75 ? 'meist sehr leicht' : sym < 1.5 ? 'meist leicht' : sym < 2.5 ? 'meist mittel' : 'meist stark';
  return (
    <section className="card curves" aria-label="Die letzten 30 Tage">
      <div className="section-head">
        <h2>Letzte 30 Tage</h2>
        <small className="muted">{c.tracked} {c.tracked === 1 ? 'Tag' : 'Tage'} mit Einträgen</small>
      </div>
      {missing > 0 && (
        <p className="curve-hint">
          Noch {missing} {missing === 1 ? 'Tag' : 'Tage'} mit Einträgen, dann zeigen die Kurven deine Entwicklung.
        </p>
      )}
      <Curve label="Befinden" summary={moodWord ?? 'noch keine Werte'} values={c.mood} min={1} max={5} color={(v) => moodColor(v)} />
      <Curve label="Beschwerden" summary={symWord ?? 'noch keine Werte'} values={c.symptoms} min={0} max={3} color={(v) => symptomColor(v)} invert />
      <Curve label="Schlaf" summary={sleep === null ? 'noch keine Werte' : `Ø ${fmtLevel(Math.round(sleep * 10) / 10)} h`} values={c.sleep} min={0} max={10} color={() => '#6F86C9'} />
      <div className="curve-axis muted small" aria-hidden>
        <span>vor 30 Tagen</span>
        <span>heute</span>
      </div>
    </section>
  );
}

/** Eine Kurve: Punkte je Tag (Lücken bleiben Lücken), gefärbt mit derselben Leiter wie die Tasten. */
function Curve({ label, summary, values, min, max, color, invert }: { label: string; summary: string; values: (number | null)[]; min: number; max: number; color: (v: number) => string; invert?: boolean }) {
  const w = 300;
  const h = 46;
  const n = values.length;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * (w - 8) + 4 : w / 2);
  // „besser“ ist immer oben: bei Beschwerden wird die Achse umgedreht
  const y = (v: number) => {
    const t = (Math.min(max, Math.max(min, v)) - min) / (max - min || 1);
    return 4 + (invert ? t : 1 - t) * (h - 8);
  };
  const segments: string[] = [];
  let cur = '';
  values.forEach((v, i) => {
    if (v === null) {
      if (cur) segments.push(cur);
      cur = '';
    } else cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  if (cur) segments.push(cur);
  const present = values.filter((v) => v !== null).length;
  return (
    <div className="curve">
      <div className="curve-head">
        <b>{label}</b>
        <small>{summary}</small>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="curve-svg" role="img" aria-label={`${label}: ${summary}, ${present} von ${n} Tagen`} preserveAspectRatio="none">
        <line x1="0" x2={w} y1={h / 2} y2={h / 2} className="curve-mid" />
        {segments.map((d, i) => (
          <path key={i} d={d} className="curve-line" />
        ))}
        {values.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={3.2} fill={color(v)} />))}
      </svg>
    </div>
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

/** Auswertung: Wochenvergleich, was auffällt, Wirkungen – an einem Ort. */
function MoreView() {
  const { data } = useStore();
  const insights = useMemo(() => {
    const all = withHealth(data);
    return computeInsights(all.trackers, all.entries, new Date());
  }, [data]);
  return (
    <>
      <WeekReviewCard />
      <section className="card">
        <div className="section-head">
          <h2>Was auffällt</h2>
          <small className="muted">Beobachtungen, keine Ursachen</small>
        </div>
        {insights.length > 0 ? <InsightList insights={insights} showTracker grouped /> : <InsightReadiness readiness={insightReadiness(data.trackers, data.entries, new Date())} />}
      </section>
      <button type="button" className="card imp-link" onClick={() => navigate('/wirkungen')}>
        <span className="imp-link-bars" aria-hidden>
          <i style={{ width: '70%' }} />
          <i className="bad" style={{ width: '40%' }} />
          <i style={{ width: '55%' }} />
        </span>
        <span>
          <b>Wirkungen</b>
          <small className="muted">Was geht mit besseren oder schlechteren Tagen einher?</small>
        </span>
        <span aria-hidden>›</span>
      </button>
    </>
  );
}
