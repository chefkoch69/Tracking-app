import type { CSSProperties } from 'react';
import { symptomColor } from '../../components/Curve';

/**
 * Ein Streifen: ein Kästchen je Tag, Farbe = stärkste Stufe an diesem Tag (wie auf den Tasten).
 * Grau = eingetragen, aber ohne diese Beschwerde; gestreift = an dem Tag nichts eingetragen.
 */
export function StripCells({ cells, label }: { cells: (number | null)[]; label: string }) {
  const days = cells.filter((v) => v !== null && v > 0).length;
  return (
    <div
      className={`vl-cells ${cells.length > 40 ? 'dense' : ''}`}
      style={{ '--n': cells.length } as CSSProperties}
      role="img"
      aria-label={`${label}: an ${days} von ${cells.length} Tagen`}
    >
      {cells.map((v, i) => (
        <i key={i} className={v === null ? 'gap' : v > 0 ? 'on' : 'zero'} style={v !== null && v > 0 ? ({ '--lv': symptomColor(v) } as CSSProperties) : undefined} />
      ))}
    </div>
  );
}
