/**
 * Sicherheit auf der Arztseite – reine Logik, ohne Browser-APIs:
 *  - Freigabe-Schalter: Wo ist die Arztansicht erreichbar? (HT-11 Demo-Modus)
 *  - Sperre nach Inaktivität (5 Minuten), auch nach Rückkehr in den Tab
 *  - Zugriffsprotokoll als Schnittstelle; die Speicherung folgt mit HT-24
 */

/** Wo die Arztansicht (nur Demo-Daten) erreichbar ist. Produktion erst mit Freigabe (HT-24, Tor G5). */
export function akteAvailable(env: { dev: boolean; worker: boolean; stage?: string }): boolean {
  if (env.dev) return true;
  // lokaler/CI-Test-Build: Daten nur im Browser, kein Server
  if (!env.worker) return true;
  return env.stage === 'staging';
}

export const IDLE_LOCK_MS = 5 * 60 * 1000;

/** Soll gesperrt werden? `lastActivity` und `now` in Millisekunden. */
export const idleExpired = (lastActivity: number, now: number, timeoutMs = IDLE_LOCK_MS) => now - lastActivity >= timeoutMs;

export type AccessAction = 'open' | 'switch-patient' | 'view' | 'search' | 'print' | 'copy-text' | 'lock' | 'unlock' | 'close';

export interface AccessEvent {
  /** ISO-Zeitpunkt */
  at: string;
  action: AccessAction;
  /** Kennung der Akte (in der Demo der Fall, nie Gesundheitsdaten) */
  patientRef: string;
  /** Rolle des Lesenden; bis HT-24 immer „demo“ */
  actor: 'demo' | 'doctor';
  /** z. B. Reiter oder Modus */
  detail?: string;
}

/** Schnittstelle: jedes Öffnen und jeder Export wird gemeldet. Speicherung folgt mit HT-24 (Server). */
export interface AccessLog {
  record(e: AccessEvent): void;
  list(): readonly AccessEvent[];
}

/** Protokoll nur im Arbeitsspeicher – verschwindet mit dem Tab, nichts im Browser-Speicher. */
export function memoryAccessLog(max = 200): AccessLog {
  const events: AccessEvent[] = [];
  return {
    record(e) {
      events.push(e);
      if (events.length > max) events.shift();
    },
    list: () => events,
  };
}
