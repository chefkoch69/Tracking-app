/**
 * Smooth (GLOBAL-7): Tastatur am iPhone. Safari und die Home-Bildschirm-App verkleinern beim Öffnen
 * der Tastatur nur den sichtbaren Bereich (visualViewport), nicht das Layout. Feste Leisten am
 * unteren Rand („Speichern“) lägen sonst hinter der Tastatur.
 *
 * Setzt auf <html>:
 *  --kb-inset  Höhe, die die Tastatur unten verdeckt (0px ohne Tastatur)
 *  --vvh       Höhe des sichtbaren Bereichs, nur solange die Tastatur offen ist
 * Die Regeln dazu stehen in styles/30-smooth-global.css.
 */

/** Wie viel vom Layout unten verdeckt ist; kleine Unterschiede (Adressleiste) zählen nicht als Tastatur. */
export function keyboardInset(layoutHeight: number, vv: { height: number; offsetTop: number; scale?: number }, typing: boolean): number {
  if (!typing || (vv.scale ?? 1) > 1.05) return 0;
  const inset = Math.round(layoutHeight - vv.height - vv.offsetTop);
  return inset > 80 ? inset : 0;
}

let installed = false;

export function installViewportInsets() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  // iOS zeigt :active-Stile nur, wenn irgendwo auf Berührungen gehört wird (GLOBAL-10: Rückmeldung beim Antippen)
  document.addEventListener('touchstart', () => undefined, { passive: true });
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let raf = 0;
  let last = -1;
  const update = () => {
    raf = 0;
    const kb = keyboardInset(window.innerHeight, vv, document.body.classList.contains('typing'));
    if (kb === last) return;
    const opened = kb > 0 && last <= 0;
    last = kb;
    root.style.setProperty('--kb-inset', `${kb}px`);
    if (kb) root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    else root.style.removeProperty('--vvh');
    root.classList.toggle('kb-open', kb > 0);
    // Das Feld in einem Fenster (Blatt) im Blick halten, wenn die Tastatur aufgeht
    if (opened) {
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.closest('.sheet')) window.setTimeout(() => el.scrollIntoView({ block: 'center' }), 0);
    }
  };
  const schedule = () => {
    if (!raf) raf = window.requestAnimationFrame(update);
  };
  vv.addEventListener('resize', schedule);
  vv.addEventListener('scroll', schedule);
  // Fokus wechselt ohne Größenänderung (Feld zu Feld, Tastatur schließt verzögert)
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', () => window.setTimeout(schedule, 400));
  update();
}
