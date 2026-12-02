import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { levelColor } from '../core/fields/levelLook';
import { parseDayKey } from '../core/model/dates';

/**
 * V2 – eine Verlaufskurve mit uPlot (MIT, https://github.com/leeoniya/uPlot).
 * Lücken bleiben Lücken; Farbe der Linie nach derselben Leiter wie die Skala-Tasten
 * (oben = besser). Mehrere Kurven mit gleichem `sync` zeigen beim Antippen denselben Tag.
 */
export type TrendTone = 'good-high' | 'good-low' | 'neutral';
/** neutrale Kurve (z. B. Schritte) – Blau des hellen Designs (D-022) */
const NEUTRAL = '#4a68b5';

export default function TrendChart({
  days,
  values,
  min,
  max,
  tone,
  label,
  sync = 'verlauf',
  height = 84,
  onIndex,
}: {
  days: string[];
  values: (number | null)[];
  min: number;
  max: number;
  /** good-high: hoher Wert = gut (Befinden, Energie); good-low: hoher Wert = schlecht (Beschwerden) */
  tone: TrendTone;
  label: string;
  sync?: string;
  height?: number;
  /** gewählter Tag (Index) – beim Antippen oder Darüberfahren */
  onIndex?: (i: number | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onIndex);
  cb.current = onIndex;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const xs = days.map((k) => parseDayKey(k).getTime() / 1000 + 43200);
    const many = days.length > 40;
    const paint = (u: uPlot) => {
      if (tone === 'neutral') return NEUTRAL;
      const { top, height: h } = u.bbox;
      if (!h) return NEUTRAL;
      const g = u.ctx.createLinearGradient(0, top + h, 0, top);
      // „oben = besser“: unten rot, oben grün (bei Beschwerden ist die Achse umgedreht)
      for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, levelColor(i / 4));
      return g;
    };
    const opts: uPlot.Options = {
      width: Math.max(120, el.clientWidth),
      height,
      // Platz links und rechts, damit das erste und letzte Datum nicht abgeschnitten wird
      padding: [6, 10, 0, 10],
      legend: { show: false },
      cursor: {
        sync: { key: sync },
        y: false,
        drag: { x: false, y: false, setScale: false },
        points: { size: 9, width: 2, stroke: '#ffffff' },
      },
      scales: {
        x: { time: true },
        y: { range: [min - (max - min) * 0.1, max + (max - min) * 0.1], dir: tone === 'good-low' ? -1 : 1 },
      },
      axes: [
        {
          stroke: '#5f6680',
          font: '600 11px Nunito, system-ui, sans-serif',
          size: 22,
          gap: 2,
          space: 54,
          grid: { show: false },
          ticks: { show: false },
          values: (_u, vals) => vals.map((v) => new Date(v * 1000).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })),
        },
        {
          show: true,
          size: 0,
          values: () => [],
          ticks: { show: false },
          splits: () => [min, (min + max) / 2, max],
          grid: { stroke: 'rgba(31, 43, 77, 0.08)', width: 1 },
        },
      ],
      series: [
        {},
        {
          label,
          stroke: (u) => paint(u),
          width: 2.2,
          spanGaps: false,
          points: { show: true, size: many ? 3 : 6, width: 0, fill: (u) => paint(u) },
        },
      ],
      hooks: {
        setCursor: [(u) => cb.current?.(u.cursor.idx ?? null)],
      },
    };
    const u = new uPlot(opts, [xs, values.map((v) => (v === null ? null : v))] as uPlot.AlignedData, el);
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(120, el.clientWidth), height }));
    ro.observe(el);
    return () => {
      ro.disconnect();
      u.destroy();
    };
  }, [days, values, min, max, tone, label, sync, height]);

  const present = values.filter((v) => v !== null).length;
  return <div ref={box} className="trend-chart" role="img" aria-label={`${label}: ${present} von ${days.length} Tagen mit Wert`} />;
}

/** Farbe eines Werts in derselben Leiter (für Text neben der Kurve). */
export const toneColor = (v: number, min: number, max: number, tone: TrendTone) =>
  tone === 'neutral' ? NEUTRAL : levelColor(tone === 'good-high' ? (v - min) / (max - min || 1) : 1 - (v - min) / (max - min || 1));
