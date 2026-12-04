import { FOOT_DETAILS } from './regions';

export type V3 = [number, number, number];

/**
 * Kamera der 3D-Figur in der Ausgangslage (Blick von vorne, ganze Figur). `far` ist der kleinste
 * Abstand; liegen Knöpfe im Bild (oben „Vorne · Hinten …“, unten die Ebenen), rückt die Kamera so weit
 * weg, dass die ganze Figur zwischen die Knöpfe passt (siehe {@link fitCamera}).
 */
export const CAMERA_3D = { fov: 30, far: 4.45, near: 0.39, lift: 0.05, figBottom: -0.03, figTop: 1.8 } as const;

/**
 * Smooth: Kopf und Füße nie unter den Knöpfen im Bild. Aus der Höhe der Bühne und den freien
 * Rändern oben/unten (Pixel) ergibt sich der Abstand der Kamera und die Höhe, auf die sie blickt.
 * Reine Rechnung – die Browser-Tests lesen das Ergebnis aus `data-camera`.
 */
export function fitCamera(stageHeight: number, top = 0, bottom = 0): { far: number; centerY: number } {
  const h = Math.max(1, stageHeight);
  const free = Math.max(h * 0.5, h - top - bottom);
  const tan = Math.tan(((CAMERA_3D.fov / 2) * Math.PI) / 180);
  const figure = CAMERA_3D.figTop - CAMERA_3D.figBottom;
  const far = Math.max(CAMERA_3D.far, (figure * h) / free / (2 * tan));
  const perPixel = (2 * far * tan) / h;
  // Mitte des freien Bereichs liegt um (top − bottom)/2 Pixel unter der Bildmitte
  const centerY = (CAMERA_3D.figTop + CAMERA_3D.figBottom) / 2 + ((top - bottom) / 2) * perPixel;
  return { far, centerY };
}

/** Ankerpunkte je Körperstelle – Tippen wählt den nächstgelegenen. */
export const ANCHORS: Record<string, V3> = (() => {
  const a: Record<string, V3> = {
    kopf: [0, 1.63, 0.02],
    hals: [0, 1.47, 0.045],
    nacken: [0, 1.47, -0.045],
    oberbauch: [0, 1.1, 0.12],
    unterbauch: [0, 0.95, 0.12],
    kreuzbein: [0, 0.9, -0.11],
  };
  const pair = (base: string, x: number, y: number, z: number) => {
    a[`${base}-r`] = [-x, y, z];
    a[`${base}-l`] = [x, y, z];
  };
  pair('schulter', 0.2, 1.38, 0);
  pair('brust', 0.085, 1.27, 0.12);
  pair('bauchseite', 0.15, 1.03, 0.03);
  pair('ruecken-oben', 0.085, 1.3, -0.11);
  pair('ruecken-mitte', 0.08, 1.12, -0.11);
  pair('ruecken-unten', 0.08, 0.99, -0.1);
  pair('gesaess', 0.08, 0.82, -0.11);
  pair('huefte', 0.155, 0.88, 0);
  pair('leiste', 0.07, 0.8, 0.09);
  pair('oberarm', 0.25, 1.24, 0);
  pair('ellenbogen', 0.272, 1.1, -0.03);
  pair('unterarm', 0.288, 0.97, 0.01);
  pair('handgelenk', 0.3, 0.85, 0);
  pair('hand', 0.3, 0.81, 0.02);
  pair('finger', 0.302, 0.76, 0.02);
  pair('oberschenkel', 0.095, 0.65, 0.04);
  pair('knie', 0.1, 0.47, 0.065);
  pair('kniekehle', 0.1, 0.47, -0.06);
  pair('schienbein', 0.1, 0.28, 0.05);
  pair('wade', 0.1, 0.3, -0.055);
  pair('knoechel', 0.1, 0.1, 0);
  pair('fuss', 0.1, 0.045, 0.085);
  pair('zehen', 0.1, 0.035, 0.16);
  pair('ferse', 0.1, 0.035, -0.045);
  pair('fusssohle', 0.1, 0.005, 0.05);
  for (const [id, , parent] of FOOT_DETAILS) {
    for (const side of ['r', 'l']) a[`${id}-${side}`] = a[`${parent}-${side}`];
  }
  return a;
})();

// Calibrated to the shared BodyParts3D pose, in metres.
export const meshAnchors: Record<string, V3> = (() => {
  const anchors = { ...ANCHORS };
  const pair = (key: string, x: number, y: number, z: number) => {
    anchors[`${key}-l`] = [x, y, z];
    anchors[`${key}-r`] = [-x, y, z];
  };
  pair('oberarm', 0.195, 1.24, 0.03);
  pair('ellenbogen', 0.225, 1.115, -0.02);
  pair('unterarm', 0.24, 0.99, 0.04);
  pair('handgelenk', 0.245, 0.88, 0.065);
  pair('hand', 0.263, 0.84, 0.06);
  pair('finger', 0.28, 0.78, 0.06);
  pair('knie', 0.081, 0.459, 0.061);
  pair('kniekehle', 0.081, 0.454, -0.055);
  pair('schienbein', 0.077, 0.28, 0.034);
  pair('wade', 0.082, 0.27, -0.069);
  pair('knoechel', 0.073, 0.07, 0.016);
  pair('fuss', 0.099, 0.031, 0.104);
  pair('zehen', 0.134, 0.017, 0.158);
  pair('ferse', 0.073, 0.032, -0.055);
  pair('fusssohle', 0.098, 0.002, 0.077);
  pair('achillessehne', 0.071, 0.083, -0.045);
  pair('innenknoechel', 0.047, 0.071, 0.016);
  pair('aussenknoechel', 0.102, 0.069, 0.011);
  pair('fussballen', 0.112, 0.005, 0.111);
  pair('zeh-1', 0.114, 0.017, 0.162);
  pair('zeh-2', 0.138, 0.017, 0.159);
  pair('zeh-3', 0.150, 0.015, 0.148);
  pair('zeh-4', 0.160, 0.014, 0.133);
  pair('zeh-5', 0.165, 0.014, 0.115);
  return anchors;
})();
