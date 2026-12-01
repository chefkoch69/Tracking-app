/** Eigene Cloudflare-Version: mit Passwort und Online-Speicher über den Worker. */
export const IS_WORKER = import.meta.env.VITE_TARGET === 'worker';
