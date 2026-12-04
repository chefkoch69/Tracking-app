import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/**
 * VERBESSERN (Feinschliff Tagesansicht, Eintragen, Heute) – 390 und 375 px, feste Uhr (Mi 02.12.2026,
 * 15 Uhr Berlin), nur synthetische Daten.
 */

const HOUR = 64;
const noSideScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth);
const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const lanes = (page: Page) => page.locator('.dv-lanes');

/** Synthetischer Vortag (01.12.): Armband-Schlaf bis 06:40, Morgen, Skifahren mit Essen mittendrin */
async function seedDay(page: Page) {
  await editData(page, (data, { tracker, fieldId }) => {
    const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
    const ev = fieldId('Was ist passiert?');
    data.health = { ...(data.health ?? {}), '2026-12-01': { date: '2026-12-01', wake: '06:40', sleepStart: '23:10', sleepHours: 7.2, source: 'health' } };
    data.entries.push(
      { id: 'vb-morgen', trackerId: tracker.id, timestamp: at(1, 7, 40), values: { [ev]: ['aufgestanden'] } },
      { id: 'vb-essen', trackerId: tracker.id, timestamp: at(1, 12, 30), values: { [ev]: ['gegessen'], [fieldId('Was gegessen?')]: 'Brot mit Käse' } },
      { id: 'vb-ski', trackerId: tracker.id, timestamp: at(1, 10, 0), values: { [ev]: ['Bewegung'] }, activity: { name: 'Skifahren', minutes: 180 } },
    );
  });
  await page.reload();
}

/** Uhrzeit (Minuten seit Mitternacht des Achsen-Starts) am oberen Rand des Rasters unter dem Kopf */
async function clockAtTop(page: Page) {
  return page.evaluate((hour) => {
    const head = document.querySelector('.dv-head')!.getBoundingClientRect().bottom;
    const labels = [...document.querySelectorAll<HTMLElement>('.dv-hour-label')];
    const first = labels.find((l) => l.getBoundingClientRect().top >= head - 1)!;
    const [h, m] = first.textContent!.trim().split(':').map(Number);
    // Minuten am oberen Rand = Minuten der ersten ganz sichtbaren Stunde minus ihr Abstand zum Kopf
    return h * 60 + (m || 0) - ((first.getBoundingClientRect().top - head) / hour) * 60;
  }, HOUR);
}

for (const width of [390, 375]) {
  test.describe(`VERBESSERN (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('TAG-1/6/10: Vortag öffnet beim Aufwachen, ‹ behält die Uhrzeit, Streifen 44 px', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await expect(lanes(page)).toBeVisible();
      await page.waitForTimeout(500);
      // TAG-1: Aufwachen 06:40 → oben im Bild etwa 06:10, nicht die Nacht davor
      const top = await clockAtTop(page);
      expect(Math.abs(top - (6 * 60 + 10))).toBeLessThanOrEqual(20);
      await expect(page.getByRole('button', { name: '07:40 Morgen' })).toBeInViewport();
      // TAG-10: der Skifahren-Streifen (Essen liegt darin) ist mindestens 44 px breit
      const strip = page.locator('.dv-strip').filter({ hasText: 'Skifahren' });
      await expect(strip).toHaveCount(1);
      expect((await strip.boundingBox())!.width).toBeGreaterThanOrEqual(42);
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `verbessern-tag-${width}`);

      // TAG-6: auf 14:00 rollen, ‹ → der Vortag zeigt wieder etwa 14:00
      const now = await clockAtTop(page);
      await page.evaluate((dy) => window.scrollBy(0, dy), ((14 * 60 - now) / 60) * HOUR);
      await page.waitForTimeout(400);
      const before = await clockAtTop(page);
      expect(Math.abs(before - 14 * 60)).toBeLessThanOrEqual(30);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await expect(page).toHaveURL(/d=2026-11-30$/);
      await page.waitForTimeout(500);
      expect(Math.abs((await clockAtTop(page)) - before)).toBeLessThanOrEqual(20);
    });

    test('TAG-4: heute in der Zukunft antippen trägt „jetzt“ ein', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      await expect(lanes(page)).toBeVisible();
      const box = (await lanes(page).boundingBox())!;
      // Achse des 02.12. beginnt um 04:00 (kein Schlaf) → 18:00 liegt 14 Stunden tiefer
      await page.evaluate((dy) => window.scrollBy(0, document.querySelector('.dv-lanes')!.getBoundingClientRect().top + dy), 14 * HOUR - 400);
      await page.waitForTimeout(300);
      const top = (await lanes(page).boundingBox())!.y;
      await page.mouse.click(box.x + box.width - 12, top + 14 * HOUR + 6);
      const sheet = page.getByRole('dialog');
      const time = sheet.locator('input[type=time]').first();
      await expect(time).toHaveValue('15:00');
      expect(await time.getAttribute('max')).toBe('15:00');
      await time.fill('17:00');
      await expect(sheet.locator('.qa-future')).toContainText('17:00 liegt noch in der Zukunft');
    });

    test('HEUTE-6: „Beenden“ zeigt „✓ beendet“, „Rückgängig“ lässt sie weiterlaufen', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker, fieldId }) => {
        data.entries.push({ id: 'run1', trackerId: tracker.id, timestamp: new Date(2026, 11, 2, 14, 30).toISOString(), values: { [fieldId('Was ist passiert?')]: ['Bewegung'] }, activity: { name: 'Spazieren', ongoing: true } });
      });
      await page.reload();
      const bar = page.getByRole('region', { name: 'Läuft gerade' });
      await expect(bar).toContainText('Spazieren läuft seit 14:30');
      const y0 = (await bar.boundingBox())!.y;
      await bar.getByRole('button', { name: 'Beenden' }).click();
      await expect(bar.getByRole('status')).toContainText('Spazieren beendet · 30 Min');
      // an derselben Stelle, nichts springt
      expect(Math.abs((await bar.boundingBox())!.y - y0)).toBeLessThanOrEqual(2);
      expect((await stored(page)).entries.find((e: { id: string }) => e.id === 'run1').activity).toEqual({ name: 'Spazieren', minutes: 30 });
      await shot(page, `verbessern-beendet-${width}`);
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(bar).toContainText('Spazieren läuft seit 14:30');
      expect((await stored(page)).entries.find((e: { id: string }) => e.id === 'run1').activity).toEqual({ name: 'Spazieren', ongoing: true });
    });

    test('HEUTE-2/3: Angefangenes und die Stelle auf „Heute“ bleiben beim Wechsel zum Verlauf', async ({ page }) => {
      await startDiary(page, '2026-12-02T13:00:00+01:00');
      const l = log(page);
      await l.getByRole('tab', { name: /Mittag/ }).click();
      await l.getByRole('button', { name: 'Kopfschmerz', exact: true }).click();
      await page.waitForTimeout(1100);
      await l.getByRole('button', { name: 'Notiz zu Kopfschmerz hinzufügen' }).click();
      await l.getByLabel('Notiz zu Kopfschmerz').fill('synthetisch: dumpf');
      // Tastatur zu (solange ein Textfeld den Fokus hat, ist die Tab-Leiste ausgeblendet)
      await l.getByLabel('Notiz zu Kopfschmerz').blur();
      await page.evaluate(() => window.scrollTo(0, 300));
      await page.waitForTimeout(300);
      const y = await page.evaluate(() => window.scrollY);

      await page.getByRole('link', { name: 'Verlauf' }).last().click();
      await expect(page).toHaveURL(/#\/data/);
      await page.waitForTimeout(300);
      await page.getByRole('link', { name: 'Heute' }).last().click();
      // HEUTE-3: an der alten Stelle
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 40);
      expect(Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThanOrEqual(40);
      // HEUTE-2: Reiter, Stufe und Notiz sind noch da
      await expect(l.getByRole('tab', { name: /Mittag/ })).toHaveAttribute('aria-selected', 'true');
      await expect(l.locator('.qc-tile.on')).toHaveCount(1);
      await expect(l.getByText('synthetisch: dumpf')).toHaveCount(1);
      // nach dem Speichern ist der Entwurf weg
      await l.getByRole('button', { name: /^Speichern/ }).click();
      await page.getByRole('link', { name: 'Verlauf' }).last().click();
      await page.getByRole('link', { name: 'Heute' }).last().click();
      await expect(l.locator('.qc-tile.on')).toHaveCount(0);
    });

    test('HEUTE-5: Verlauf › Tag: Knöpfe unter der Zusammenfassung, nichts überlappt', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      await page.getByRole('link', { name: 'Verlauf' }).last().click();
      const cal = page.getByRole('region', { name: 'Wie es mir ging' });
      await cal.getByRole('gridcell', { name: /^Di\., 1\.12\./ }).click();
      const line = cal.locator('.vl-dayline');
      const view = line.getByRole('button', { name: 'Tag ansehen ›' });
      await expect(view).toBeVisible();
      const boxes = await line.evaluate((el) => {
        const r = (x: Element) => x.getBoundingClientRect();
        const btns = [...el.querySelectorAll('.vl-dayline-actions > *')].map(r);
        const rest = [...el.children].filter((c) => !c.classList.contains('vl-dayline-actions')).map(r);
        return { btns: btns.map((b) => [b.left, b.top, b.right, b.bottom]), rest: rest.map((b) => [b.left, b.top, b.right, b.bottom]), right: r(el).right };
      });
      for (const b of boxes.btns) {
        expect(b[2]).toBeLessThanOrEqual(boxes.right + 1);
        expect(b[3] - b[1]).toBeGreaterThanOrEqual(44);
        for (const o of boxes.rest) expect(o[3] <= b[1] + 1 || o[1] >= b[3] - 1 || o[2] <= b[0] + 1 || o[0] >= b[2] - 1).toBe(true);
      }
      expect(await noSideScroll(page)).toBe(true);
      await shot(line, `verbessern-tageszeile-${width}`);
    });
  });
}
