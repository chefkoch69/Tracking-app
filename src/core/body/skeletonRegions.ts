const toeNumbers: Record<string, number> = { big: 1, second: 2, third: 3, fourth: 4, little: 5 };
const wrist = /^(scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$/;

/** Ordnet Atlasstrukturen denselben Beobachtungs-IDs wie die Oberfläche zu. */
export function skeletonRegion(bone: string, right: boolean, back: boolean): string | undefined {
  bone = bone.toLowerCase();
  // Écorché keeps the anatomical structure names from the original atlas.
  const atlasSide = /\b(left|right)\b/.exec(bone)?.[1];
  right = atlasSide ? atlasSide === 'right' : right;
  const atlasName = bone.replace(/^(?:left|right) /, '');
  const thoracicName = /^([a-z]+) thoracic vertebra$/.exec(atlasName.replace(/^intervertebral disk of /, ''));
  if (thoracicName) {
    const number = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'].indexOf(thoracicName[1]) + 1;
    return `ruecken-${number <= 4 ? 'oben' : number <= 9 ? 'mitte' : 'unten'}-${right ? 'r' : 'l'}`;
  }
  const atlasToe = /\b(big|second|third|fourth|little) toe\b/.exec(atlasName);
  if (atlasToe) return `zeh-${toeNumbers[atlasToe[1]]}-${right ? 'r' : 'l'}`;
  if (/^(atlas|axis|intervertebral disk of axis)$/.test(atlasName)) return back ? 'nacken' : 'hals';
  if (/lumbar vertebra/.test(atlasName)) return `ruecken-unten-${right ? 'r' : 'l'}`;
  bone = bone.replaceAll(' ', '-');
  const name = bone.replace(/^(left|right)-/, '');
  const side = bone.startsWith('right-') ? 'r' : bone.startsWith('left-') ? 'l' : right ? 'r' : 'l';
  const region = (key: string) => `${key}-${side}`;
  if (/sacrum|lumbar-vertebra|disc-l/.test(name)) return name === 'sacrum' ? 'kreuzbein' : region('ruecken-unten');
  const thoracic = /(?:vertebra-|disc-)t(\d+)/.exec(name);
  if (thoracic) return region(Number(thoracic[1]) <= 4 ? 'ruecken-oben' : Number(thoracic[1]) <= 9 ? 'ruecken-mitte' : 'ruecken-unten');
  if (/cervical|^atlas-|^axis-|disc-c|hyoid/.test(name)) return back ? 'nacken' : 'hals';
  if (/rib|costal-cartilage/.test(name)) return region(back ? 'ruecken-mitte' : 'brust');
  if (/sternum|xiphoid/.test(name)) return region('brust');
  if (/clavicle|scapula/.test(name)) return region('schulter');
  if (name === 'humerus') return region('oberarm');
  if (/^(radius|ulna)$/.test(name)) return region('unterarm');
  if (wrist.test(name)) return region('handgelenk');
  if (name.includes('metacarpal')) return region('hand');
  if (name.includes('finger') || name.startsWith('thumb')) return region('finger');
  if (name === 'hip-bone') return region('huefte');
  if (name === 'femur') return region('oberschenkel');
  if (name === 'patella') return region('knie');
  if (/^(tibia|fibula)$/.test(name)) return region('schienbein');
  if (name === 'talus') return region('knoechel');
  if (name === 'calcaneus') return region('ferse');
  const toe = /^(big|second|third|fourth|little)-toe-/.exec(name);
  if (toe) return region(`zeh-${toeNumbers[toe[1]]}`);
  if (/metatarsal|cuneiform|navicular|cuboid|sesamoid/.test(name)) return region('fuss');
  if (/bone|mandible|maxilla|ethmoid|sphenoid|concha|vomer/.test(name)) return 'kopf';
  return undefined;
}
