import type { ClinicalOrigin, HistoryEvent } from '../model/types';

/**
 * Herkunft einer Angabe – in der Arztansicht an jedem Eintrag mit Symbol UND Text, nie nur Farbe.
 * Vier Arten: Patientenangabe · Dokument liegt vor · ärztlich bestätigt · Gerät gemessen.
 */

export type ProvenanceKind = 'patient' | 'document' | 'doctor' | 'device';

export interface ProvenanceTag {
  kind: ProvenanceKind;
  /** Kurztext, z. B. „Patientenangabe“, „Gerät gemessen: Fitnessuhr (nicht medizinisch validiert)“ */
  text: string;
}

/** Kürzel für reinen Text (KIS, Arztbrief). */
export const PROVENANCE_SHORT: Record<ProvenanceKind, string> = { patient: 'P', document: 'D', doctor: 'Ä', device: 'G' };
export const PROVENANCE_LABEL: Record<ProvenanceKind, string> = {
  patient: 'Patientenangabe',
  document: 'Dokument liegt vor',
  doctor: 'ärztlich bestätigt',
  device: 'Gerät gemessen',
};

/** Herkunft einer Angabe aus der Arztansicht (`ClinicalOrigin`). */
export function provenanceOf(o: ClinicalOrigin, docTitle?: (id: string) => string | undefined): ProvenanceTag[] {
  const out: ProvenanceTag[] = [];
  if (o.source === 'patient') out.push({ kind: 'patient', text: PROVENANCE_LABEL.patient });
  if (o.source === 'device') {
    const name = o.device?.trim() || 'Gerät nicht angegeben';
    out.push({ kind: 'device', text: `${PROVENANCE_LABEL.device}: ${name}${o.deviceValidated ? '' : ' (nicht medizinisch validiert)'}` });
  }
  if (o.source === 'document' || o.docId) {
    const title = o.docId ? docTitle?.(o.docId) : undefined;
    out.push({ kind: 'document', text: title ? `${PROVENANCE_LABEL.document}: ${title}` : PROVENANCE_LABEL.document });
  }
  if (o.source === 'doctor' || o.verified) out.push({ kind: 'doctor', text: PROVENANCE_LABEL.doctor });
  return out;
}

/** Herkunft eines Vorgeschichte-Ereignisses (K1b: Quelle + „ärztlich bestätigt“). */
export function provenanceOfHistory(e: Pick<HistoryEvent, 'source' | 'verified' | 'docIds'>, docTitle?: (id: string) => string | undefined): ProvenanceTag[] {
  return provenanceOf({ source: e.source, verified: e.verified, docId: e.docIds?.[0] }, docTitle);
}

/** „[P] Patientenangabe · [Ä] ärztlich bestätigt“ – für den reinen Text. */
export const provenanceText = (tags: ProvenanceTag[]) => (tags.length ? tags.map((t) => `[${PROVENANCE_SHORT[t.kind]}] ${t.text}`).join(' · ') : '[?] Herkunft nicht erfasst');
