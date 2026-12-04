/**
 * Automatisch auf dem neuesten Stand: Am iPhone bleibt eine Home-Bildschirm-App oft tagelang
 * im Speicher und lädt nie neu. Darum prüft die App beim Zurückkehren (und alle 30 Minuten),
 * ob es eine neue Version gibt, und lädt dann selbst neu – aber nie, während du tippst.
 */

const CHECK_EVERY = 30 * 60 * 1000;

/** Name der Haupt-Skriptdatei, z. B. „index-AbC123.js“ – ändert sich mit jeder Version. */
function scriptName(html: string): string | null {
  return html.match(/assets\/(index-[\w-]+\.js)/)?.[1] ?? null;
}

function current(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="assets/index-"]');
  return s ? scriptName(s.src) : null;
}

/**
 * Wird gerade getippt oder ist ein Formular halb ausgefüllt? Dann weder neu laden noch zur
 * Anmeldung springen (die Eingabe ginge verloren).
 */
export function busy(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable)) return true;
  return !!document.querySelector('[data-dirty="true"]');
}

/** Gibt es auf dem Server eine neuere Fassung? null = nicht prüfbar (offline, ohne Anmeldung, Test). */
export async function serverHasNewer(): Promise<boolean | null> {
  const mine = current();
  if (!mine) return null;
  try {
    const res = await fetch('./', { cache: 'no-store', credentials: 'same-origin', redirect: 'manual' });
    if (!res.ok) return null;
    const latest = scriptName(await res.text());
    return latest ? latest !== mine : null;
  } catch {
    return null;
  }
}

/**
 * Neueste Fassung holen und neu laden. Smooth (GLOBAL-4): erst prüfen, ob der Server erreichbar ist –
 * ohne Netz wird nichts gelöscht und nicht neu geladen (sonst bliebe eine leere Fehlerseite).
 * Der Zwischenspeicher bleibt: Die Startseite holt der Service Worker zuerst vom Netz, gebaute Dateien
 * haben neue Namen; Altes räumt der Service Worker selbst auf.
 * Ergebnis „offline“: nicht neu geladen.
 */
export async function hardReload(): Promise<'offline' | 'reloading'> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try {
    // geht durch den Service Worker – der legt dabei die frische Startseite ab
    const res = await fetch('./', { cache: 'no-store', credentials: 'same-origin', redirect: 'manual' });
    // Weiterleitung zur Anmeldung zählt als erreichbar
    if (!res.ok && res.type !== 'opaqueredirect') return 'offline';
  } catch {
    return 'offline';
  }
  await updateWorker();
  window.location.reload();
  return 'reloading';
}

/** Service Worker auf den neuesten Stand bringen; kommt ein neuer, kurz auf die Übernahme warten. */
async function updateWorker(): Promise<void> {
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  if (!sw) return;
  try {
    const reg = await sw.getRegistration();
    if (!reg) return;
    await reg.update().catch(() => undefined);
    if (!reg.installing && !reg.waiting) return;
    await new Promise<void>((resolve) => {
      const t = window.setTimeout(resolve, 3000);
      sw.addEventListener(
        'controllerchange',
        () => {
          window.clearTimeout(t);
          resolve();
        },
        { once: true },
      );
    });
  } catch {
    /* ohne Service Worker */
  }
}

let last = 0;
async function check() {
  if (Date.now() - last < 60 * 1000) return;
  last = Date.now();
  // offline oder nicht prüfbar (null): später nochmal
  if ((await serverHasNewer()) && !busy()) window.location.reload();
}

export function startAutoUpdate() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
  window.addEventListener('focus', () => void check());
  window.setInterval(() => document.visibilityState === 'visible' && void check(), CHECK_EVERY);
}
