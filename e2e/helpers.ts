import type { Download, Locator, Page } from '@playwright/test';

/**
 * Gemeinsame Helfer für die Browser-Abläufe. Nur synthetische Daten.
 *
 * Feste Uhr: `startDiary` stellt die Uhr im Browser standardmäßig auf {@link TEST_NOW}
 * (Mittwoch, 02.12.2026, 15 Uhr Berliner Zeit). So liegen Einträge „heute um 7, 13 und 14 Uhr“
 * immer in der Vergangenheit und nie im Tagebuch-Tag vor 4 Uhr. Die Zeitzone (Europe/Berlin)
 * und die Sprache (de-DE) stehen in `playwright.config.ts`.
 */
export const TEST_NOW = '2026-12-02T15:00:00+01:00';

/** Speicher-Schlüssel der App im Browser (siehe src/platform/storage). */
export const DATA_KEY = 'byot:data';

/**
 * App öffnen und die Einrichtung durchklicken, bis „Tagebuch starten“ erscheint.
 * `at`: feste Uhrzeit im Browser (Standard {@link TEST_NOW}); `false`, wenn der Test die Uhr
 * selbst stellt (z. B. `page.clock.install`) oder echte Zeit braucht.
 */
export async function startDiary(page: Page, at: string | Date | false = TEST_NOW) {
  if (at !== false) await page.clock.setFixedTime(new Date(at));
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  // Einrichtung: so oft „Weiter“, bis „Tagebuch starten“ erscheint (Zahl der Schritte kann sich ändern)
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

/** Gespeicherte Daten (`byot:data`) so, wie die App sie in den Browser-Speicher geschrieben hat. */
export async function stored(page: Page): Promise<any> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DATA_KEY);
}

/** Werkzeuge, die {@link editData} der Änderungsfunktion im Browser mitgibt. */
export interface SeedTools {
  /** Das Schnell-Formular (sonst das erste), an dem die Tagesfelder hängen. */
  tracker: any;
  /** Feld-ID zu einer Bezeichnung im Schnell-Formular, z. B. `fieldId('Kopfschmerz')`. */
  fieldId(label: string): string;
}

/**
 * Gespeicherte Daten im Browser ändern (lesen → `mutate` → schreiben), ohne neu zu laden.
 * `mutate` läuft im Browser: Sie darf nur ihre Parameter benutzen, keine Variablen aus dem Test.
 * Datumsangaben darin folgen der festen Uhr des Browsers.
 */
export async function editData<A>(
  page: Page,
  mutate: (data: any, tools: SeedTools, arg: A) => void,
  arg?: A,
) {
  await page.evaluate(`(() => {
    const key = ${JSON.stringify(DATA_KEY)};
    const data = JSON.parse(localStorage.getItem(key));
    const tracker = data.trackers.find((x) => x.quick) ?? data.trackers[0];
    const fieldId = (label) => {
      const field = tracker.fields.find((f) => f.label === label);
      if (!field) throw new Error('Feld nicht gefunden: ' + label);
      return field.id;
    };
    (${mutate.toString()})(data, { tracker, fieldId }, ${JSON.stringify(arg ?? null)});
    localStorage.setItem(key, JSON.stringify(data));
  })()`);
}

/** Synthetischer Eintrag: Feld-Bezeichnung → Wert, Zeit als Ortszeit [Jahr, Monat-1, Tag, Std, Min]. */
export type SeedEntry = { id: string; at: [number, number, number, number, number]; values: Record<string, unknown> };

/** Synthetische Einträge im Schnell-Formular anlegen und die Seite neu laden. */
export async function seed(page: Page, items: SeedEntry[]) {
  await editData(page, (data, { tracker, fieldId }, list) => {
    for (const it of list) {
      const [y, mo, da, h, mi] = it.at;
      data.entries.push({
        id: it.id,
        trackerId: tracker.id,
        timestamp: new Date(y, mo, da, h, mi).toISOString(),
        values: Object.fromEntries(Object.entries(it.values).map(([l, v]) => [fieldId(l), v])),
      });
    }
  }, items);
  await page.reload();
}

/** Gespeicherte Einträge mit Bezeichnungen statt Feld-IDs. */
export async function storedEntries(page: Page): Promise<{ id: string; timestamp: string; values: Record<string, unknown> }[]> {
  const d = await stored(page);
  const t = d.trackers.find((x: { quick?: boolean }) => x.quick) ?? d.trackers[0];
  const label = (id: string) => t.fields.find((f: { id: string }) => f.id === id)?.label ?? id;
  return d.entries.map((e: { id: string; timestamp: string; values: Record<string, unknown> }) => ({
    id: e.id,
    timestamp: e.timestamp,
    values: Object.fromEntries(Object.entries(e.values).map(([k, v]) => [label(k), v])),
  }));
}

/** Bildschirmfoto für die Durchsicht, nur wenn `SHOT_DIR` gesetzt ist (synthetische Daten). */
export async function shot(target: Page | Locator, name: string) {
  if (!process.env.SHOT_DIR) return;
  const path = `${process.env.SHOT_DIR}/${name}.png`;
  if ('goto' in target) await target.screenshot({ path, fullPage: true });
  else await target.screenshot({ path });
}

/** Nach dem nächsten gezeichneten Bild weitermachen (statt fester Wartezeit). */
export async function nextFrames(page: Page, frames = 2) {
  await page.evaluate((n) => new Promise<void>((resolve) => {
    const step = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
    step(n);
  }), frames);
}

/** Mittlerer Unterschied zweier PNG-Bilder in einem Ausschnitt (Anteile 0–1 von Breite/Höhe). */
export async function pixelDifference(page: Page, first: Buffer, second: Buffer, area = { x: 0, y: 0, w: 1, h: 1 }) {
  return page.evaluate(async ({ images, area }) => {
    const pixels = await Promise.all(images.map(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const sx = Math.round(area.x * bitmap.width);
      const sy = Math.round(area.y * bitmap.height);
      const sw = Math.max(1, Math.round(area.w * bitmap.width));
      const sh = Math.max(1, Math.round(area.h * bitmap.height));
      const context = new OffscreenCanvas(sw, sh).getContext('2d')!;
      context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
      return context.getImageData(0, 0, sw, sh).data;
    }));
    return pixels[0].reduce((sum, value, index) => sum + Math.abs(value - pixels[1][index]), 0) / pixels[0].length;
  }, { images: [first.toString('base64'), second.toString('base64')], area });
}

/** Inhalt einer heruntergeladenen JSON-Datei (z. B. einer Sicherung). */
export async function downloadJson(download: Download): Promise<any> {
  const chunks = await (await download.createReadStream()).toArray();
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
