import { healthWithManual } from '../../core/analysis/manualHealth';
import { useMemo, useState } from 'react';
import { factorsOf } from '../../core/analysis/impacts';
import { compare, dayRange, metricsOf, type Metric } from '../../core/analysis/trends';
import { diaryDay } from '../../core/model/dates';
import { navigate } from '../../app/router';
import { useStore } from '../../state/store';

const KEY = 'byot:trends';
const RANGES = [7, 30, 90];
const DEFAULT = ['mood', 'energy', 'h:sleepHours'];

function load(): { ids: string[]; range: number } {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (r && Array.isArray(r.ids)) return { ids: r.ids.filter((x: unknown) => typeof x === 'string'), range: RANGES.includes(r.range) ? r.range : 30 };
  } catch {
    /* egal */
  }
  return { ids: DEFAULT, range: 30 };
}
const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/**
 * Trends: eigene Grafiken zusammenstellen (Stimmung, Energie, Beschwerden, Schlaf, Puls, Wetter …),
 * Zeitraum wählen und Tage mit einem Einfluss (z. B. Alkohol) in allen Grafiken markieren.
 */
export function TrendsPage() {
  const { data } = useStore();
  const metrics = useMemo(() => metricsOf(data), [data]);
  const factors = useMemo(
    () => factorsOf(data.trackers, data.entries, healthWithManual(data.health, data.days), data.weather).filter((f) => f.days.size >= 2).sort((a, b) => b.days.size - a.days.size),
    [data],
  );
  const [cfg, setCfg] = useState(load);
  const [adding, setAdding] = useState(false);
  const [factorId, setFactorId] = useState('');
  const save = (next: typeof cfg) => {
    setCfg(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* egal */
    }
  };
  const range = dayRange(diaryDay(new Date()), cfg.range);
  const shown = cfg.ids.map((id) => metrics.find((m) => m.id === id)).filter((m): m is Metric => !!m);
  const factor = factors.find((f) => f.id === factorId);
  const available = metrics.filter((m) => !cfg.ids.includes(m.id));

  return (
    <div className="page trends-page">
      <header className="page-head">
        <h1>Trends</h1>
        <div className="seg small" role="tablist" aria-label="Zeitraum">
          {RANGES.map((r) => (
            <button key={r} role="tab" aria-selected={cfg.range === r} className={cfg.range === r ? 'active' : ''} onClick={() => save({ ...cfg, range: r })}>
              {r} Tage
            </button>
          ))}
        </div>
      </header>

      {!metrics.length ? (
        <section className="card">
          <p>Noch keine Werte. Sobald du Stimmung, Beschwerden oder Schlaf einträgst, erscheinen hier deine Verläufe.</p>
        </section>
      ) : (
        <>
          {factors.length > 0 && (
            <section className="card tr-factor">
              <label htmlFor="tr-f">Tage markieren mit</label>
              <select id="tr-f" value={factorId} onChange={(e) => setFactorId(e.target.value)}>
                <option value="">– kein Einfluss –</option>
                {factors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({f.days.size} Tage)
                  </option>
                ))}
              </select>
            </section>
          )}

          {shown.map((m, i) => (
            <TrendCard
              key={m.id}
              m={m}
              range={range}
              mark={factor?.days}
              onRemove={() => save({ ...cfg, ids: cfg.ids.filter((x) => x !== m.id) })}
              onUp={i > 0 ? () => {
                const ids = [...cfg.ids];
                const a = ids.indexOf(m.id);
                [ids[a - 1], ids[a]] = [ids[a], ids[a - 1]];
                save({ ...cfg, ids });
              } : undefined}
            />
          ))}

          {adding ? (
            <section className="card tr-add">
              <h2>Grafik hinzufügen</h2>
              <div className="chips">
                {available.map((m) => (
                  <button key={m.id} type="button" className="chip" onClick={() => {
                    save({ ...cfg, ids: [...cfg.ids, m.id] });
                    setAdding(false);
                  }}>
                    {m.label}
                  </button>
                ))}
                {!available.length && <p className="muted small">Alle vorhandenen Werte sind schon als Grafik da.</p>}
              </div>
              <button type="button" className="btn ghost small" onClick={() => setAdding(false)}>Schließen</button>
            </section>
          ) : (
            <button type="button" className="card tr-add-btn" onClick={() => setAdding(true)}>＋ Grafik hinzufügen</button>
          )}

          <button type="button" className="card imp-link" onClick={() => navigate('/wirkungen')}>
            <span className="imp-link-bars" aria-hidden>
              <i style={{ width: '70%' }} />
              <i className="bad" style={{ width: '40%' }} />
              <i style={{ width: '55%' }} />
            </span>
            <span>
              <b>Wirkungen</b>
              <small className="muted">Welche Einflüsse gehen mit besseren oder schlechteren Tagen einher?</small>
            </span>
            <span aria-hidden>›</span>
          </button>
          <button type="button" className="card imp-link" onClick={() => navigate('/try')}>
            <span className="tr-try" aria-hidden>🧪</span>
            <span>
              <b>Ausprobieren</b>
              <small className="muted">Eine Sache gezielt testen – z. B. laktosefrei – und vorher/nachher vergleichen.</small>
            </span>
            <span aria-hidden>›</span>
          </button>
        </>
      )}
    </div>
  );
}

function TrendCard({ m, range, mark, onRemove, onUp }: { m: Metric; range: string[]; mark?: Set<string>; onRemove: () => void; onUp?: () => void }) {
  const c = compare(m, range);
  const W = 320;
  const H = 110;
  const lo = m.min;
  const hi = m.max === lo ? lo + 1 : m.max;
  const x = (i: number) => 6 + (range.length === 1 ? 0.5 : i / (range.length - 1)) * (W - 12);
  const y = (v: number) => H - 8 - ((v - lo) / (hi - lo)) * (H - 16);
  let d = '';
  let pen = false;
  range.forEach((k, i) => {
    const v = m.byDay.get(k);
    if (v === undefined) return;
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
    pen = true;
  });
  const diff = c.avg !== null && c.prev !== null ? c.avg - c.prev : null;
  const better = diff === null || Math.abs(diff) < (hi - lo) * 0.05 ? null : (diff > 0) === m.higherBetter;
  const bw = (W - 12) / Math.max(1, range.length - 1);
  return (
    <section className="card tr-card">
      <div className="tr-head">
        <b>{m.label}</b>
        <span className="tr-val">
          {c.avg !== null ? `Ø ${fmt(c.avg)}${m.unit ? ` ${m.unit}` : ''}` : 'keine Werte'}
          {better !== null && <small className={better ? 'imp-good' : 'imp-bad'}>{better ? ' ▲ besser' : ' ▼ schlechter'}</small>}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="tr-chart" role="img" aria-label={`${m.label} im Verlauf`}>
        {mark && range.map((k, i) => (mark.has(k) ? <rect key={k} x={x(i) - bw / 2} y={0} width={bw} height={H} className="tr-mark" /> : null))}
        <line x1={6} x2={W - 6} y1={H - 8} y2={H - 8} className="tr-axis" />
        {d && <path d={d} className="tr-line" />}
        {range.map((k, i) => {
          const v = m.byDay.get(k);
          return v === undefined ? null : <circle key={k} cx={x(i)} cy={y(v)} r={range.length > 40 ? 1.8 : 3} className="tr-dot"><title>{`${new Date(`${k}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}: ${fmt(v)}`}</title></circle>;
        })}
      </svg>
      <div className="tr-foot muted small">
        <span>{c.n} von {range.length} Tagen eingetragen</span>
        <span className="inline">
          {onUp && <button type="button" className="linkish" onClick={onUp} aria-label={`${m.label} nach oben`}>↑</button>}
          <button type="button" className="linkish" onClick={onRemove} aria-label={`${m.label} entfernen`}>Entfernen</button>
        </span>
      </div>
    </section>
  );
}
