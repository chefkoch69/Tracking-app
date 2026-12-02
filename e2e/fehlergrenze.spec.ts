import { expect, test } from '@playwright/test';

/** V-39: Ein fehlender Programmteil (z. B. nach einer Veröffentlichung) leert nicht die ganze App. */
test.use({
  viewport: { width: 390, height: 844 },
  colorScheme: 'light',
  launchOptions: {
    executablePath: process.env.TRACKING_CHROMIUM_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

test('Körper: lässt sich das 3D-Bild nicht laden, bleibt die flache Figur', async ({ page }) => {
  await page.route(/\/assets\/Body3D-[^/]+\.js$/, (route) => route.abort());
  await page.goto('/#/body');
  await expect(page.locator('.body-viewer[data-mode="3d"] .bf-side').first()).toBeVisible();
  await expect(page.locator('nav.tabbar')).toBeVisible();
  await expect(page.getByText('Hier ist etwas schiefgelaufen')).toHaveCount(0);
});

test('Seite: fehlt ein nachgeladener Teil, bleiben Tab-Leiste und Zurück – mit „Neu laden“', async ({ page }) => {
  await page.route(/\/assets\/LabsPage-[^/]+\.js$/, (route) => route.abort());
  await page.goto('/#/befunde');
  const alert = page.getByRole('alert');
  await expect(alert.getByRole('heading', { name: 'Die App wurde aktualisiert' })).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Neu laden' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zurück' })).toBeVisible();
  await expect(page.locator('nav.tabbar')).toBeVisible();
  // Eine andere Seite funktioniert weiter (nachgeladen, ohne Fehler).
  await page.goto('/#/mehr');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Daten & Sicherung').first()).toBeVisible();
  await page.goto('/#/befunde');
  await alert.getByRole('button', { name: 'Zur Übersicht' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
