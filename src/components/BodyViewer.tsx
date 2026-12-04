import { lazy, Suspense, useState } from 'react';
import { BodyFigure } from './BodyFigure';
import { ErrorBoundary } from './ErrorBoundary';
import type { BodyView } from '../core/body/regions';

const Body3D = lazy(() => import('./Body3D'));

// v2: einmalig wieder mit 3D starten (früher gewähltes „Flach“ zeigte die alte Figur)
const KEY = 'byot:body-mode-v2';
const supports3D = () => {
  try {
    const c = document.createElement('canvas');
    const context = c.getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
};

/**
 * Körperansicht mit Umschalter „3D / Flach“ (Standard 3D, wenn das Gerät es kann).
 * Gleiche Eingaben wie BodyFigure – Seiten, Favoriten, Verlauf funktionieren mit beiden.
 */
export function BodyViewer(props: {
  view: BodyView;
  fills?: Record<string, { color: string; opacity: number }>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  /** K3: Ansicht wählen (Knöpfe im 3D-Bild) */
  onViewChange?: (view: BodyView) => void;
  /** D-028: kleine Vorschau ohne Bedienung (Verlauf › Am Körper) */
  preview?: boolean;
}) {
  const [can3D] = useState(() => typeof document !== 'undefined' && supports3D());
  const [mode, setMode] = useState<'3d' | 'flat'>(() => {
    try {
      const m = localStorage.getItem(KEY);
      if (m === 'flat' || m === '3d') return can3D ? m : 'flat';
    } catch {
      /* egal */
    }
    return can3D ? '3d' : 'flat';
  });
  const pick = (m: '3d' | 'flat') => {
    setMode(m);
    try {
      localStorage.setItem(KEY, m);
    } catch {
      /* egal */
    }
  };
  return (
    <div className={`body-viewer ${props.preview ? 'is-preview' : ''}`} data-mode={mode}>
      {can3D && mode === 'flat' && !props.preview && (
        <div className="seg small bv-mode" role="tablist" aria-label="Darstellung">
          <button role="tab" aria-selected={false} onClick={() => pick('3d')}>3D</button>
          <button role="tab" aria-selected className="active">Flach</button>
        </div>
      )}
      {mode === '3d' ? (
        // Lässt sich das 3D-Bild nicht laden oder anzeigen, bleibt die flache Figur.
        <ErrorBoundary fallback={<BodyFigure view={props.view} fills={props.fills} selected={props.selected} onPick={props.onPick} />}>
          <Suspense fallback={<div className="body3d loading" aria-busy="true" />}>
            {props.preview ? (
              <Body3D preview view={props.view} fills={props.fills} selected={props.selected} />
            ) : (
              <Body3D view={props.view} fills={props.fills} selected={props.selected} onPick={props.onPick} onView={props.onViewChange} onFlat={() => pick('flat')} />
            )}
          </Suspense>
        </ErrorBoundary>
      ) : (
        <BodyFigure view={props.view} fills={props.fills} selected={props.selected} onPick={props.onPick} />
      )}
    </div>
  );
}
