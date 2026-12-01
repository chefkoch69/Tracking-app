import type { SeriesPoint } from '../../../core/clinical/complaints';

/**
 * Ruhige Kurven ohne Effekte. Tage ohne Eintrag sind Lücken (Linie unterbrochen), nicht 0.
 * Zusatzzeilen (Schmerzmittel, Therapie, Schlaf) stehen darunter – nebeneinander, ohne Zusammenhang zu berechnen.
 */

const W = 600;

export function Curve({ points, max, label, height = 70 }: { points: SeriesPoint[]; max: number; label: string; height?: number }) {
  const n = points.length;
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * (W - 8) + 4);
  const y = (v: number) => height - 6 - (Math.min(v, max) / max) * (height - 12);
  const segments: string[] = [];
  let cur = '';
  points.forEach((p, i) => {
    if (p.value === null) {
      if (cur) segments.push(cur);
      cur = '';
      return;
    }
    cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (cur) segments.push(cur);
  const gaps = points.filter((p) => p.value === null).length;
  return (
    <figure className="ak-curve">
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${label}${gaps ? `, ${gaps} Tage ohne Wert (Lücken)` : ''}`}>
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="ak-axis" />
        <line x1="0" x2={W} y1={y(max)} y2={y(max)} className="ak-gridline" />
        {points.map((p, i) => (p.value === null ? <rect key={i} x={x(i) - W / n / 2} y={0} width={W / n} height={height} className="ak-gap" /> : null))}
        {segments.map((d, i) => (
          <path key={i} d={d} className="ak-line" />
        ))}
        {points.map((p, i) => (p.value !== null && p.value > 0 ? <circle key={i} cx={x(i)} cy={y(p.value)} r={1.8} className="ak-pt" /> : null))}
      </svg>
      <figcaption>
        <span>Skala {max === 10 ? '0–10' : 'keine bis stark'} · {points[0]?.date.split('-').reverse().join('.')} – {points.at(-1)?.date.split('-').reverse().join('.')}</span>
        {gaps > 0 && <span className="ak-gap-legend">grau = kein Wert: kein Eintrag oder Stärke nicht erfasst ({gaps} Tage)</span>}
      </figcaption>
    </figure>
  );
}

export function TickRow({ days, dates, label }: { days: string[]; dates: string[]; label: string }) {
  const set = new Set(dates);
  const n = days.length;
  return (
    <div className="ak-ticks">
      <span className="ak-ticks-label">{label}</span>
      <svg viewBox={`0 0 ${W} 14`} preserveAspectRatio="none" role="img" aria-label={`${label}: an ${dates.length} Tagen`}>
        {days.map((d, i) => (set.has(d) ? <rect key={d} x={(i / n) * W} y={2} width={Math.max(2, W / n - 1)} height={10} className="ak-tick" /> : null))}
      </svg>
      <span className="ak-ticks-n">{dates.length} Tage</span>
    </div>
  );
}

export function BarRow({ points, label, unit }: { points: SeriesPoint[]; label: string; unit: string }) {
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null);
  const max = Math.max(1, ...vals);
  const n = points.length;
  return (
    <div className="ak-ticks">
      <span className="ak-ticks-label">{label}</span>
      <svg viewBox={`0 0 ${W} 24`} preserveAspectRatio="none" role="img" aria-label={`${label}: ${vals.length} Tage mit Wert`}>
        {points.map((p, i) => (p.value !== null ? <rect key={p.date} x={(i / n) * W} y={24 - (p.value / max) * 22} width={Math.max(2, W / n - 1)} height={(p.value / max) * 22} className="ak-bar" /> : null))}
      </svg>
      <span className="ak-ticks-n">{vals.length ? `Ø ${(vals.reduce((a, b) => a + b, 0) / vals.length).toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${unit}` : 'nicht erfasst'}</span>
    </div>
  );
}
