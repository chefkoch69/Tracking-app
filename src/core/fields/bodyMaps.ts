import type { BodyMapKind } from '../model/types';

/**
 * Lokalisationsschemata. Ansicht immer von vorne: die rechte Körperseite
 * erscheint links im Bild (wie im ärztlichen Lokalisationsschema).
 */
export interface BodyRegion {
  id: string;
  label: string;
  /** Kurzbezeichnung für Tabellen/Berichte. */
  short: string;
  /** Ältere, gröbere Region – bleibt für alte Einträge lesbar, wird aber nicht mehr angeboten. */
  legacy?: boolean;
  /** Nicht in der Zeichnung, sondern als Knopf darunter (z. B. „ganzer Kopf“). */
  chip?: boolean;
}

export const BODY_MAPS = {
  abdomen: {
    label: 'Bauch (6 Regionen)',
    regions: [
      { id: '1', short: '1', label: 'Oberbauch Mitte' },
      { id: '2', short: '2', label: 'Oberbauch rechts' },
      { id: '3', short: '3', label: 'Oberbauch links' },
      { id: '4', short: '4', label: 'Unterbauch rechts' },
      { id: '5', short: '5', label: 'Unterbauch links' },
      { id: '6', short: '6', label: 'Nabelregion' },
    ],
  },
  body: {
    label: 'Ganzer Körper',
    regions: [
      { id: 'head', short: 'Kopf', label: 'Kopf' },
      { id: 'neck', short: 'Hals', label: 'Hals/Nacken' },
      { id: 'shoulder-r', short: 'Sch. re', label: 'Schulter rechts' },
      { id: 'shoulder-l', short: 'Sch. li', label: 'Schulter links' },
      { id: 'chest', short: 'Brust', label: 'Brust' },
      { id: 'belly', short: 'Bauch', label: 'Bauch' },
      { id: 'pelvis', short: 'Becken', label: 'Becken/Leiste' },
      { id: 'arm-r', short: 'Arm re', label: 'Arm rechts' },
      { id: 'arm-l', short: 'Arm li', label: 'Arm links' },
      { id: 'hand-r', short: 'Hand re', label: 'Hand rechts' },
      { id: 'hand-l', short: 'Hand li', label: 'Hand links' },
      { id: 'thigh-r', short: 'OS re', label: 'Oberschenkel rechts' },
      { id: 'thigh-l', short: 'OS li', label: 'Oberschenkel links' },
      { id: 'knee-r', short: 'Knie re', label: 'Knie rechts' },
      { id: 'knee-l', short: 'Knie li', label: 'Knie links' },
      { id: 'leg-r', short: 'US re', label: 'Unterschenkel rechts' },
      { id: 'leg-l', short: 'US li', label: 'Unterschenkel links' },
      { id: 'foot-r', short: 'Fuß re', label: 'Fuß rechts' },
      { id: 'foot-l', short: 'Fuß li', label: 'Fuß links' },
    ],
  },
} as Record<BodyMapKind, { label: string; regions: BodyRegion[] }>;

export const HEAD_MAP = {
  label: 'Kopf',
  regions: [
    // vorne (Ansicht von vorne: links im Bild = deine rechte Seite)
    { id: 'stirn-r', short: 'Stirn re', label: 'Stirn rechts' },
    { id: 'stirn-m', short: 'Stirn Mitte', label: 'Stirn Mitte' },
    { id: 'stirn-l', short: 'Stirn li', label: 'Stirn links' },
    { id: 'schlaefe-r', short: 'Schl. re', label: 'Schläfe rechts' },
    { id: 'schlaefe-l', short: 'Schl. li', label: 'Schläfe links' },
    { id: 'auge-r', short: 'Auge re', label: 'Auge rechts' },
    { id: 'nasenwurzel', short: 'Nasenwurzel', label: 'Nasenwurzel' },
    { id: 'auge-l', short: 'Auge li', label: 'Auge links' },
    { id: 'wange-r', short: 'Wange re', label: 'Wange / Nebenhöhle rechts' },
    { id: 'wange-l', short: 'Wange li', label: 'Wange / Nebenhöhle links' },
    { id: 'kiefer-r', short: 'Kiefer re', label: 'Kiefer rechts' },
    { id: 'kiefer-l', short: 'Kiefer li', label: 'Kiefer links' },
    { id: 'ohr-r', short: 'Ohr re', label: 'am/hinter dem Ohr rechts' },
    { id: 'ohr-l', short: 'Ohr li', label: 'am/hinter dem Ohr links' },
    // von oben (Gesicht zeigt nach oben im Bild)
    { id: 'top-vr', short: 'oben vorne re', label: 'oben vorne rechts' },
    { id: 'top-vm', short: 'oben vorne', label: 'oben vorne Mitte' },
    { id: 'top-vl', short: 'oben vorne li', label: 'oben vorne links' },
    { id: 'top-r', short: 'oben seitl. re', label: 'oben seitlich rechts' },
    { id: 'scheitel', short: 'Scheitel', label: 'Scheitel (Mitte oben)' },
    { id: 'top-l', short: 'oben seitl. li', label: 'oben seitlich links' },
    { id: 'top-hr', short: 'oben hinten re', label: 'oben hinten rechts' },
    { id: 'top-hm', short: 'oben hinten', label: 'oben hinten Mitte' },
    { id: 'top-hl', short: 'oben hinten li', label: 'oben hinten links' },
    // hinten (Ansicht von hinten: links im Bild = deine linke Seite)
    { id: 'hinterkopf-ol', short: 'Hinterk. oben li', label: 'oberer Hinterkopf links' },
    { id: 'hinterkopf-or', short: 'Hinterk. oben re', label: 'oberer Hinterkopf rechts' },
    { id: 'hinterkopf-l', short: 'Hinterk. li', label: 'unterer Hinterkopf links' },
    { id: 'hinterkopf-r', short: 'Hinterk. re', label: 'unterer Hinterkopf rechts' },
    { id: 'nacken-l', short: 'Nacken li', label: 'Nacken links' },
    { id: 'nacken-r', short: 'Nacken re', label: 'Nacken rechts' },
    // als Knöpfe
    { id: 'seite-r', short: 'einseitig re', label: 'ganze rechte Seite', chip: true },
    { id: 'seite-l', short: 'einseitig li', label: 'ganze linke Seite', chip: true },
    { id: 'ganz', short: 'ganz', label: 'ganzer Kopf', chip: true },
    // frühere, gröbere Regionen (für alte Einträge)
    { id: 'stirn', short: 'Stirn', label: 'Stirn', legacy: true },
    { id: 'augen', short: 'Augen', label: 'Augen / Nasenwurzel', legacy: true },
    { id: 'kiefer', short: 'Kiefer', label: 'Kiefer / Gesicht', legacy: true },
    { id: 'hinterkopf', short: 'Hinterkopf', label: 'Hinterkopf', legacy: true },
    { id: 'nacken', short: 'Nacken', label: 'Nacken', legacy: true },
  ] as BodyRegion[],
};
BODY_MAPS.head = HEAD_MAP;

export function regionLabel(kind: BodyMapKind, id: string): string {
  return BODY_MAPS[kind].regions.find((r) => r.id === id)?.label ?? id;
}
