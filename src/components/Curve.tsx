import { levelColor } from '../core/fields/levelLook';
import { complaintGoodness } from '../core/analysis/curveSummary';

/** Farben der Kurven: dieselbe Leiter wie die Skala-Tasten (E1). */
export const moodColor = (m: number) => levelColor((m - 1) / 4);
/** Beschwerde 0–3 wie auf den Tasten: keine grün, sehr leicht hellgrün, leicht gelb, mittel orange, stark rot. */
export const symptomColor = (v: number) => levelColor(complaintGoodness(v));

/** Eine Kurve: Punkte je Tag (Lücken bleiben Lücken), gefärbt mit derselben Leiter wie die Tasten. */
export function Curve({ label, summary, values, min, max, color, invert }: { label: string; summary: string; values: (number | null)[]; min: number; max: number; color: (v: number) => string; invert?: boolean }) {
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

