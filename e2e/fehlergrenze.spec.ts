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
  await expect(page.getByRole('navigation').last()).toBeVisible();
  await expect(page.getByText('Hier ist etwas schiefgelaufen')).toHaveCount(0);
});
