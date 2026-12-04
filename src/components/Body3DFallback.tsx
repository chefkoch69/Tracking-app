import type { ReactNode } from 'react';

/** Leuchtfleck einer Stelle: Farbe (Art) und Stärke 0 … 1 (Deckkraft und Größe). */
export interface BodyFill {
  color: string;
  opacity: number;
}

/**
 * Platzhalter in derselben Größe wie die fertige 3D-Ansicht, solange der 3D-Teil lädt:
 * dunkle Bühne mit „3D-Figur wird geladen …“ – nichts darunter verschiebt sich, wenn die Figur kommt.
 */
export function Body3DFallback({ legend, preview = false }: { legend?: ReactNode; preview?: boolean }) {
  return (
    <div className={`body3d-panel is-fallback ${preview ? 'is-preview' : ''}`} aria-busy="true">
      <div className="body3d-stage">
        <div className="body3d" />
        <p className="body3d-wait" role="status"><i aria-hidden className="body3d-spinner" /> 3D-Figur wird geladen …</p>
      </div>
      {!preview && legend}
      {!preview && <div className="body3d-controls body3d-areas" aria-hidden />}
    </div>
  );
}
