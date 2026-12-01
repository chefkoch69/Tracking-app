/** Eigene Cloudflare-Version: mit Passwort und Online-Speicher über den Worker. */
export const IS_WORKER = import.meta.env.VITE_TARGET === 'worker';

declare const __APP_VERSION__: { sha: string; built: string } | undefined;
/** Stand dieser App-Fassung (Git-Stand und Build-Zeit) – sichtbar unter „Mehr“. */
export const APP_VERSION: { sha: string; built: string } = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : { sha: 'test', built: new Date(0).toISOString() };
