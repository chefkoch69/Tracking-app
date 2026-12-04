import { useEffect, useRef, type RefObject } from 'react';
import { LONG_PRESS_MS, SLOP_PX, edgeScroll, type EdgeArmed } from '../../core/diary/timelineDrag';

/** Was unter dem Finger liegt. */
export type GestureTarget =
  | { type: 'empty' }
  /** `edge`: am Rand eines Blocks bzw. am Griff – zieht Beginn oder Ende; `instant`: ohne Gedrückthalten (Griff, ausgewählter Eintrag) */
  | { type: 'item'; id: string; edge?: 'start' | 'end'; instant?: boolean }
  /** Entwurf: Körper (verschiebt nach Gedrückthalten, sonst rollt Wischen die Seite) oder Griff unten (Ende, sofort) */
  | { type: 'draft'; edge?: 'end' };

export interface GestureHandlers {
  /** Ziel unter dem Punkt bestimmen; null = keine Geste (Antippen läuft wie bisher über onClick). */
  classify(el: Element | null, clientX: number, clientY: number): GestureTarget | null;
  /** Abheben (nach Gedrückthalten bzw. beim ersten Ziehen am Griff); `y` in Pixeln ab dem oberen Rand des Rasters. false = abbrechen. */
  lift(t: GestureTarget, y: number, held: boolean): boolean;
  /** Finger bewegt (bzw. die Seite rollt mit) – nur y zählt. */
  move(y: number): void;
  /** Losgelassen; `moved` = nach dem Abheben bewegt. */
  drop(moved: boolean): void;
  /** Abgebrochen (zweiter Finger, Seite verlassen …): nichts speichern. */
  cancel(): void;
  /** Jede neue Berührung des Rasters (z. B. eine alte Rückgängig-Leiste darf jetzt gehen). */
  touched?(): void;
  /** Sichtbarer Bereich fürs Mitrollen (Bildschirm-Koordinaten): unter dem Kopf, über Tab-Leiste bzw. Fenster. */
  area(): { top: number; bottom: number };
}

/** Maus (nur Desktop): kürzer gedrückt halten. */
const MOUSE_PRESS_MS = 300;

/**
 * D-034: Gesten im Raster der Tagesansicht (wie Google Calendar auf dem iPhone).
 *
 * Touch-Ereignisse statt Pointer Events: Mit `touch-action: pan-y` übernimmt iOS senkrechte Bewegungen
 * zum Scrollen und schickt `pointercancel` – das lässt sich nicht verhindern. Darum (wie dnd-kit, SortableJS):
 * ein eigenes `touchmove` mit `{ passive: false }`, das erst NACH dem Abheben `preventDefault()` ruft. Abheben
 * erst nach ~0,5 s Gedrückthalten ohne Bewegung – dann hat iOS noch nicht zu scrollen begonnen. Bewegt sich
 * der Finger vorher mehr als 8 px, ist es Scrollen bzw. Wischen (Tag wechseln) wie bisher.
 * Griffe und ausgewählte Einträge (`touch-action: none`) ziehen sofort; der Körper des Entwurfs wie ein
 * Eintrag erst nach dem Gedrückthalten (KALENDER T1: Wischen über ihn rollt die Seite).
 * Mitrollen am Rand: erst, wenn der Finger in die Zone hinein bewegt wurde, und nur bei genug sichtbarem Raster.
 *
 * Rückgabe: `claimed()` – seit dem Abheben bis zur nächsten Berührung gehört die Geste dem Raster
 * (Tag-Wischen ignoriert sie dann).
 */
export function useTimelineGestures(ref: RefObject<HTMLElement | null>, handlers: GestureHandlers) {
  const h = useRef(handlers);
  h.current = handlers;
  const claimed = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    type Phase = 'idle' | 'pending' | 'drag';
    let phase: Phase = 'idle';
    let target: GestureTarget | null = null;
    let x0 = 0;
    let y0 = 0;
    let lastY = 0;
    let moved = false;
    let armed: EdgeArmed = { top: false, bottom: false };
    let timer = 0;
    let raf = 0;
    /** nach dem Ziehen den nächsten Klick schlucken (bis zur nächsten Berührung, höchstens 0,7 s) */
    let suppress = false;
    let suppressTimer = 0;
    let mouse = false;

    const yIn = (clientY: number) => clientY - el.getBoundingClientRect().top;
    const html = document.documentElement;
    const reset = () => {
      window.clearTimeout(timer);
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      phase = 'idle';
      target = null;
      moved = false;
      html.classList.remove('dv-dragging');
    };
    const lift = (held: boolean): boolean => {
      if (!target || phase !== 'pending') return false;
      window.clearTimeout(timer);
      if (!h.current.lift(target, yIn(y0), held)) {
        reset();
        return false;
      }
      phase = 'drag';
      // in einer Mitroll-Zone abgehoben: sie rollt erst, nachdem der Finger sie einmal verlassen hat
      armed = edgeScroll(lastY, h.current.area(), { top: false, bottom: false }).armed;
      claimed.current = true;
      html.classList.add('dv-dragging');
      return true;
    };
    const autoscroll = () => {
      raf = 0;
      if (phase !== 'drag') return;
      const r = edgeScroll(lastY, h.current.area(), armed);
      armed = r.armed;
      const v = r.v;
      if (!v) return;
      const before = window.scrollY;
      window.scrollBy(0, v);
      if (window.scrollY === before) return;
      h.current.move(yIn(lastY));
      raf = window.requestAnimationFrame(autoscroll);
    };

    const begin = (clientX: number, clientY: number, hit: Element | null, isMouse: boolean) => {
      reset();
      suppress = false;
      claimed.current = false;
      h.current.touched?.();
      const t = h.current.classify(hit, clientX, clientY);
      if (!t) return;
      target = t;
      mouse = isMouse;
      x0 = clientX;
      y0 = clientY;
      lastY = clientY;
      phase = 'pending';
      // der Griff am Entwurf zieht sofort; alles andere (auch der Körper des Entwurfs) erst nach dem Gedrückthalten
      if (t.type === 'draft' && t.edge === 'end') return;
      timer = window.setTimeout(() => lift(true), isMouse ? MOUSE_PRESS_MS : LONG_PRESS_MS);
    };
    const instant = () => (target?.type === 'draft' && target.edge === 'end') || (target?.type === 'item' && !!target.instant);
    /** true = die Bewegung gehört dem Raster (dann kein Scrollen) */
    const moveTo = (clientX: number, clientY: number): boolean => {
      if (phase === 'pending') {
        if (Math.hypot(clientX - x0, clientY - y0) <= SLOP_PX) return false;
        if (!instant() || !lift(false)) {
          // Scrollen oder Wischen – wie bisher
          reset();
          return false;
        }
      }
      if (phase !== 'drag') return false;
      lastY = clientY;
      armed = edgeScroll(clientY, h.current.area(), armed).armed;
      if (Math.abs(clientY - y0) > 2) moved = true;
      h.current.move(yIn(clientY));
      if (!raf) raf = window.requestAnimationFrame(autoscroll);
      return true;
    };
    const finish = (): boolean => {
      if (phase === 'drag') {
        const m = moved;
        reset();
        suppress = true;
        window.clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(() => {
          suppress = false;
        }, 700);
        h.current.drop(m);
        return true;
      }
      // kurz angetippt: der Klick läuft wie bisher
      reset();
      return false;
    };
    const abort = () => {
      const was = phase === 'drag';
      reset();
      if (was) h.current.cancel();
    };

    // --- Touch (iPhone)
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        abort();
        return;
      }
      const t = e.touches[0];
      begin(t.clientX, t.clientY, document.elementFromPoint(t.clientX, t.clientY) ?? (e.target as Element), false);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (phase === 'idle' || mouse) return;
      if (e.touches.length !== 1) {
        abort();
        return;
      }
      const t = e.touches[0];
      if (moveTo(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (phase === 'idle' || mouse) return;
      if (finish() && e.cancelable) e.preventDefault();
    };
    const onTouchCancel = () => abort();

    // --- Maus (Desktop, Bequemlichkeit): gedrückt halten oder am Griff ziehen
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      begin(e.clientX, e.clientY, e.target as Element, true);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !mouse || phase === 'idle') return;
      if (moveTo(e.clientX, e.clientY)) e.preventDefault();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !mouse || phase === 'idle') return;
      finish();
    };

    // nach dem Ziehen kein Klick hinterher (würde ein Fenster öffnen bzw. den Entwurf versetzen)
    const onClick = (e: MouseEvent) => {
      if (suppress) {
        e.stopPropagation();
        e.preventDefault();
        suppress = false;
      }
    };
    // Android/Chrome: langes Drücken öffnet sonst ein Menü
    const onContextMenu = (e: Event) => e.preventDefault();
    const onHide = () => abort();

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: false });
    el.addEventListener('touchcancel', onTouchCancel);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('click', onClick, true);
    el.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('hashchange', onHide);
    return () => {
      abort();
      window.clearTimeout(suppressTimer);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('click', onClick, true);
      el.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('hashchange', onHide);
    };
  }, [ref]);

  return { claimed: () => claimed.current };
}
