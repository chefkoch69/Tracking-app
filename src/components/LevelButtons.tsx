import type { CSSProperties } from 'react';
import { levelLooks } from '../core/fields/levelLook';
import type { Polarity, ScaleLevel } from '../core/model/types';
import { Doodle } from './Doodle';

/**
 * Die eine Skala-Taste der App (E1): gleiche Größe, gleiche Farben, Gesichter fürs Befinden,
 * Punkte für Beschwerden. Nochmal tippen = leeren.
 */
export function LevelButtons({
  levels,
  polarity,
  value,
  onChange,
  label,
  id,
  size = 'normal',
}: {
  levels: ScaleLevel[];
  polarity: Polarity;
  value: number | undefined | null;
  onChange: (v: number | undefined) => void;
  label: string;
  id?: string;
  size?: 'normal' | 'big' | 'compact';
}) {
  const looks = levelLooks(levels, polarity);
  return (
    <div className={`lv-row ${size}`} id={id} role="radiogroup" aria-label={label} style={{ '--n': looks.length } as CSSProperties}>
      {looks.map((l) => {
        const on = value === l.value;
        return (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${label}: ${l.label}`}
            className={`lv-btn ${on ? 'on' : ''}`}
            style={{ '--lv': l.color } as CSSProperties}
            onClick={() => onChange(on ? undefined : l.value)}
          >
            <span className="lv-sign" aria-hidden>
              {l.face ? (
                <Doodle name={`face${l.face}`} size={size === 'big' ? 30 : 24} />
              ) : l.dots !== undefined ? (
                <span className="lv-dots">{l.dots === 0 ? <i className="lv-dot empty" /> : Array.from({ length: l.dots }, (_, k) => <i key={k} className="lv-dot" />)}</span>
              ) : (
                <b>{l.value}</b>
              )}
            </span>
            {size !== 'compact' && <small>{l.label}</small>}
          </button>
        );
      })}
    </div>
  );
}
