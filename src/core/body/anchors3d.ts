/**
 * Ankerpunkte der 3D-Figur je Körperregion (Meter, y nach oben, Figur schaut nach +z,
 * ihre rechte Seite liegt bei x < 0). Tippen wählt den nächstgelegenen Anker.
 * Reine Daten – unabhängig von React und three.js.
 */
export type V3 = [number, number, number];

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
  return a;
})();
