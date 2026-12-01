import { FOOT_DETAILS } from './regions';

export type V3 = [number, number, number];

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

// Landmarks in the source mesh coordinates, converted to the GLB scale and origin.
export const meshAnchors: Record<string, V3> = (() => {
  const scale = 1.73 / (8.4912 + 8.1683);
  const position = (x: number, y: number, z: number): V3 => [x * scale, (y + 8.1683) * scale, z * scale];
  const anchors: Record<string, V3> = {
    kopf: position(0, 7.5, 1.42),
    hals: position(0, 5.95, 0.72),
    nacken: position(0, 5.95, -0.5),
    oberbauch: position(0, 3.0, 1.22),
    unterbauch: position(0, 1.35, 1.2),
    kreuzbein: position(0, 1.0, -0.78),
  };
  const pair = (key: string, x: number, y: number, z: number) => {
    anchors[`${key}-l`] = position(x, y, z);
    anchors[`${key}-r`] = position(-x, y, z);
  };
  pair('schulter', 1.96, 5.23, 0.32);
  pair('brust', 0.79, 4.63, 1.26);
  pair('bauchseite', 1.4, 2.48, 0.22);
  pair('ruecken-oben', 0.79, 4.75, -0.55);
  pair('ruecken-mitte', 0.7, 3.43, -0.49);
  pair('ruecken-unten', 0.67, 2.31, -0.45);
  pair('gesaess', 0.97, 0.08, -0.92);
  pair('huefte', 1.7, 0.82, 0.21);
  pair('leiste', 0.72, 0.1, 1.07);
  pair('oberarm', 2.56, 4.4, 0.43);
  pair('ellenbogen', 3.13, 3.49, -0.28);
  pair('unterarm', 3.72, 2.93, 0.9);
  pair('handgelenk', 4.19, 2.49, 1.65);
  pair('hand', 4.49, 2.12, 1.98);
  pair('finger', 4.6, 1.65, 2.37);
  pair('oberschenkel', 1.38, -1.68, 1.12);
  pair('knie', 1.59, -3.69, 0.88);
  pair('kniekehle', 1.59, -3.69, -0.34);
  pair('schienbein', 1.89, -5.7, 0.53);
  pair('wade', 1.89, -5.5, -0.66);
  pair('knoechel', 2.27, -7.45, 0.17);
  pair('fuss', 2.16, -7.92, 1.55);
  pair('zehen', 2.14, -8.00, 1.91);
  pair('ferse', 2.24, -8.02, -0.25);
  pair('fusssohle', 2.24, -8.16, 1.1);
  // Positionen in GLB-Einheiten, an der Oberfläche des linken Fußes kalibriert.
  const feet: Record<string, V3> = {
    achillessehne: [0.231, 0.097, -0.035],
    innenknoechel: [0.203, 0.090, 0.020],
    aussenknoechel: [0.261, 0.087, 0.009],
    fussballen: [0.222, 0.007, 0.151],
    'zeh-1': [0.1997, 0.0145, 0.1985],
    'zeh-2': [0.2240, 0.0155, 0.1982],
    'zeh-3': [0.2403, 0.0174, 0.1891],
    'zeh-4': [0.2519, 0.0149, 0.1734],
    'zeh-5': [0.2698, 0.0129, 0.1622],
  };
  for (const [id, [x, y, z]] of Object.entries(feet)) {
    anchors[`${id}-l`] = [x, y, z];
    anchors[`${id}-r`] = [-x, y, z];
  }
  return anchors;
})();
