/** Eigene Cloudflare-Version: mit Passwort und Online-Speicher über den Worker. */
export const IS_WORKER = import.meta.env.VITE_TARGET === 'worker';

/**
 * Arztansicht (D-019): lokal, im Test-Build und auf Staging – im Produktions-Build nicht.
 * Bewusst als Ausdruck aus Build-Konstanten, damit der Baustein im Produktions-Build gar nicht entsteht.
 * Gleiche Regel wie `akteAvailable()` in core/clinical/security.ts (dort getestet).
 */
export const AKTE_ENABLED = import.meta.env.DEV || import.meta.env.VITE_TARGET !== 'worker' || import.meta.env.VITE_STAGE === 'staging';
