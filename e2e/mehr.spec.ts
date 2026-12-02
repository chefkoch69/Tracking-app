import { expect, test, type Page } from '@playwright/test';

/** Durchsicht „Mehr“: Felder anpassen, Zurück-Leisten, Alles löschen, Ausprobieren – nur synthetische Daten. */
test.use({ viewport: { width: 390, height: 844 }, permissions: ['notifications'] });

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

test('Felder anpassen: Schritt-Leiste in einer Zeile, Speichern führt zurück zu „Mehr“', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/mehr');
  await page.getByRole('link', { name: /Felder anpassen/ }).click();
  await expect(page).toHaveURL(/#\/t\/[^/]+\/edit$/);

  // alle fünf Schritte in einer Reihe (früher brach die Leiste in zwei Zeilen um)
  const tops = await page.locator('ol.stepper li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops).toHaveLength(5);
  expect(new Set(tops).size).toBe(1);

  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  // zurück auf „Mehr“ – nicht auf die alte Tracker-Seite, und „Zurück“ führt nicht wieder in den Baukasten
  await expect(page).toHaveURL(/#\/mehr$/);
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});
