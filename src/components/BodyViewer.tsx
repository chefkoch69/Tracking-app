import { lazy, Suspense, useState, type ReactNode } from 'react';
import { BodyFigure } from './BodyFigure';
import { ErrorBoundary } from './ErrorBoundary';
import type { BodyView } from '../core/body/regions';
import { Body3DFallback, type BodyFill } from './Body3DFallback';

const Body3D = lazy(() => import('./Body3D'));

/**
 * 3D-Teil und Körpermodell schon laden, bevor die Ansicht aufgeht (z. B. Verlauf › Am Körper).
 * Das Modell bleibt danach im Speicher: das nächste Öffnen braucht weder Laden noch Entpacken.
 */
export function preloadBody3D() {
  void import('./Body3D').then((m) => m.preloadBodyModel()).catch(() => undefined);
}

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

/** Flache Figur kennt nur einen Fleck je Stelle: der stärkste (erste) zählt. */
const flatFills = (fills?: Record<string, BodyFill | BodyFill[]>) =>
  fills && Object.fromEntries(Object.entries(fills).flatMap(([id, v]) => {
    const first = Array.isArray(v) ? v[0] : v;
    return first ? [[id, first]] : [];
  }));

/**
 * Körperansicht mit Umschalter „3D / Flach“ (Standard 3D, wenn das Gerät es kann).
 * Gleiche Eingaben wie BodyFigure – Seiten, Favoriten, Verlauf funktionieren mit beiden.
 * Der Umschalter sitzt in beiden Darstellungen an derselben Stelle: als letzter Knopf unter der Figur.
 */
export function BodyViewer(props: {
  view: BodyView;
  /** Leuchtflecken je Stelle – mehrere je Stelle (eine je Art) */
  fills?: Record<string, BodyFill | BodyFill[]>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  /** K3: Ansicht wählen (Knöpfe im 3D-Bild) */
  onViewChange?: (view: BodyView) => void;
  /** D-028: kleine Vorschau ohne Bedienung (Verlauf › Am Körper) */
  preview?: boolean;
  /** Rand der 3D-Figur tönen (Kälte: „ganzer Körper“) */
  rimTint?: string;
  /** Zeile direkt unter der Figur (Legende) */
  legend?: ReactNode;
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
  const flat = <BodyFigure view={props.view} fills={flatFills(props.fills)} selected={props.selected} onPick={props.onPick} />;
  return (
    <div className={`body-viewer ${props.preview ? 'is-preview' : ''}`} data-mode={mode}>
      {mode === '3d' ? (
        // Lässt sich das 3D-Bild nicht laden oder anzeigen, bleibt die flache Figur.
        <ErrorBoundary fallback={flat}>
          <Suspense fallback={<Body3DFallback preview={props.preview} legend={props.legend} />}>
            {props.preview ? (
              <Body3D preview view={props.view} fills={props.fills} selected={props.selected} />
            ) : (
              <Body3D view={props.view} fills={props.fills} selected={props.selected} onPick={props.onPick} onView={props.onViewChange} onFlat={() => pick('flat')} rimTint={props.rimTint} legend={props.legend} />
            )}
          </Suspense>
        </ErrorBoundary>
      ) : (
        <>
          {flat}
          {!props.preview && props.legend}
          {can3D && !props.preview && (
            <div className="body3d-controls body3d-areas" role="group" aria-label="Darstellung">
              <button type="button" className="body3d-control body3d-flat" onClick={() => pick('3d')}>3D-Figur</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
