import { expect, test } from '@playwright/test';

/** Arztansicht auf alten Klinik-PCs ohne Grafikkarte: WebGL abgeschaltet, alles bleibt nutzbar (Tor G4, D-023). */

test.use({
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
  launchOptions: { executablePath: process.env.TRACKING_CHROMIUM_PATH, args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis', '--disable-gpu'] },
});

test('ohne WebGL: Kopf, Körper (2D), Stelle, Zeitachse und Reiter funktionieren', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#/arzt/akte');
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  expect(gl).toBe(false);
  await expect(page.locator('.ak-name')).toHaveText('Markus Muster');
  await expect(page.locator('canvas')).toHaveCount(0);
  // Körper per Klick in der Figur (SVG) und per Liste
  await page.locator('.ak-figure').getByRole('button', { name: 'Knie links' }).click();
  await expect(page.getByRole('region', { name: 'Körperstelle: Knie links' })).toContainText('Kreuzbandplastik');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Körperstelle: Knie links' })).toHaveCount(0);
  await page.getByRole('region', { name: 'Körper', exact: true }).getByRole('tab', { name: 'Vorgeschichte' }).click();
  await page.getByRole('region', { name: 'Körper', exact: true }).getByRole('button', { name: 'von hinten' }).click();
  await expect(page.getByRole('region', { name: 'Körper', exact: true })).toContainText('Knöchel rechts');
  await page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name: 'Monate' }).click();
  await expect(page.getByRole('region', { name: 'Zeitachse' })).toContainText('März 2007');
  for (const t of ['Verlauf', 'Befunde & Labor', 'Therapien', 'Dokumente', 'Bericht', 'Anamnese']) {
    await page.getByRole('tab', { name: new RegExp(`^${t}`) }).click();
    await expect(page.getByRole('tabpanel')).not.toBeEmpty();
  }
  expect(errors).toEqual([]);
});
