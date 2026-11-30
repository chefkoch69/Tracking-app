import { expect, test, type Page } from '@playwright/test';

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  // Einrichtung: so oft „Weiter“, bis „Tagebuch starten“ erscheint (Zahl der Schritte kann sich ändern)
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

test('Stress erzählen, speichern und im Eintrag bearbeiten', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('button', { name: 'Eintrag erzählen' }).click();
  await page.getByRole('textbox', { name: 'Was du erzählst' }).fill('Ich hatte heute Stress.');
  await expect(page.getByRole('button', { name: 'Stress entfernen' })).toBeVisible();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();

  await page.getByRole('link', { name: 'Verlauf' }).click();
  await page.getByRole('button', { name: 'Stress', exact: true }).click();
  const history = page.getByRole('region', { name: 'Stresseinträge' });
  await history.getByRole('button', { name: /Stress – bearbeiten/ }).click();
  const stress = page.getByRole('checkbox', { name: 'Stress erlebt' });
  await expect(stress).toBeChecked();
  const events = page.getByRole('button', { name: /Ereignisse & Essen/ });
  await expect(events).toHaveAttribute('aria-expanded', 'false');
  await events.click();
  await expect(events).toHaveAttribute('aria-expanded', 'true');
  await events.click();
  await stress.uncheck();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(stress).toHaveCount(0);
  await page.getByRole('button', { name: 'Stress', exact: true }).click();
  await expect(history).toContainText('Du hast noch keinen Stress als Ereignis eingetragen.');
});

test('Tageskarten umsortieren und nach einem Neuladen beibehalten', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('button', { name: 'Anpassen', exact: true }).click();
  await page.getByRole('button', { name: 'Beschwerden nach oben' }).click();
  await page.getByRole('checkbox', { name: 'Stimmung' }).uncheck();
  await page.reload();
  await expect(page.locator('.day-cards .dashboard-day-card').first()).toHaveAttribute('id', 'dc-sym');
  await expect(page.locator('#dc-mood')).toHaveCount(0);
});
