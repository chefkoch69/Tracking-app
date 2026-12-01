import { isFootDetail } from './regions';

type Point = readonly [number, number, number];

const frontOnly = /^(hals|brust|oberbauch|unterbauch|leiste|knie|schienbein|zehen|zeh)(-|$)/;
const backOnly = /^(nacken|ruecken|kreuzbein|gesaess|kniekehle|wade|ferse|fusssohle|achillessehne)(-|$)/;

/** Blendet die abgewandte Seite bei eindeutiger Blickrichtung aus. */
function facesViewer(id: string, eye: Point): boolean {
  const [, , z] = eye;
  if (z > 0.60 && backOnly.test(id)) return false;
  if (z < -0.60 && frontOnly.test(id)) return false;
  return true;
}

export function isBodyRegionVisible(id: string, eye: Point): boolean {
  const [x] = eye;
  if (!facesViewer(id, eye)) return false;
  if (x > 0.82 && id.endsWith('-r')) return false;
  if (x < -0.82 && id.endsWith('-l')) return false;
  return true;
}

/** Der Treffer liegt auf der Figur. Für paarige Regionen entscheidet ihre Körperhälfte. */
export function pickBodyRegion(anchors: Record<string, Point>, point: Point, eye: Point, detail = false): string | undefined {
  const [x, y, z] = point;
  let closest: string | undefined;
  let distance = Infinity;
  for (const [id, [ax, ay, az]] of Object.entries(anchors)) {
    if (isFootDetail(id) && !detail) continue;
    if (detail && /^(zehen|knoechel)-/.test(id)) continue;
    if (!facesViewer(id, eye)) continue;
    if (x > 0.015 && id.endsWith('-r')) continue;
    if (x < -0.015 && id.endsWith('-l')) continue;
    const squared = (x - ax) ** 2 + (y - ay) ** 2 + (z - az) ** 2;
    if (squared >= distance) continue;
    closest = id;
    distance = squared;
  }
  return closest;
}
