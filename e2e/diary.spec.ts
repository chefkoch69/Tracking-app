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
  await page.getByRole('button', { name: 'Erzählen', exact: true }).click();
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
  await page.getByRole('button', { name: 'Karten anpassen', exact: true }).click();
  await page.getByRole('button', { name: 'Beschwerden nach oben' }).click();
  await page.getByRole('checkbox', { name: 'Stimmung' }).uncheck();
  await page.reload();
  await expect(page.locator('.day-cards .dashboard-day-card').first()).toHaveAttribute('id', 'dc-sym');
  await expect(page.locator('#dc-mood')).toHaveCount(0);
});

test('Körperkarte zeigt vorhandene Beobachtungen auf der richtigen Seite', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const key = 'byot:data';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.entries.push({
      id: 'body-example',
      trackerId: data.trackers[0].id,
      timestamp: new Date().toISOString(),
      values: {},
      body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }],
    });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  // flache Figur (3D ist im Test-Browser ohne Grafik nicht zuverlässig)
  const flat = page.getByRole('tab', { name: 'Flach' });
  await flat.click({ timeout: 3000 }).catch(() => undefined);
  const figure = page.locator('.body-stage svg');
  const rightKnee = figure.getByRole('button', { name: 'Knie rechts' });
  const leftKnee = figure.getByRole('button', { name: 'Knie links' });
  await expect(rightKnee).toHaveClass(/\bhas\b/);
  await expect(leftKnee).not.toHaveClass(/\bhas\b/);
  await rightKnee.press('Enter');
  await expect(rightKnee).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('tab', { name: 'Hinten' }).click();
  await expect(figure).toHaveAttribute('aria-label', 'Körper von hinten');
  await page.getByRole('tab', { name: 'Links' }).click();
  await expect(figure).toHaveAttribute('aria-label', 'linke Körperseite');
  await expect(rightKnee).toHaveCount(0);
  await page.getByRole('tab', { name: 'Rechts' }).click();
  await expect(figure).toHaveAttribute('aria-label', 'rechte Körperseite');
  await expect(rightKnee).toHaveClass(/\bhas\b/);
});

test.describe('Tagebuchdatum', () => {
  test.use({ timezoneId: 'Europe/Vienna' });

  test('Heute wechselt ab 04:00 und eine bewusste Auswahl bleibt stehen', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-30T03:58:00+01:00') });
    await startDiary(page);
    const heading = page.locator('.today h1');
    await expect(heading).toHaveText(/Heute, 29\. November/);
    await page.clock.fastForward(150_000);
    await expect(heading).toHaveText(/Heute, 30\. November/);

    await page.getByRole('button', { name: 'Tag davor' }).click();
    await expect(heading).toHaveText(/29\. November/);
    await page.clock.setSystemTime(new Date('2026-12-01T04:01:00+01:00'));
    await page.clock.fastForward(31_000);
    await expect(heading).toHaveText(/29\. November/);
    await page.getByRole('button', { name: 'Zurück zu heute' }).click();
    await expect(heading).toHaveText(/Heute, 1\. Dezember/);
    await expect(page.getByRole('button', { name: 'Tag danach' })).toBeDisabled();
  });

  test('Nachtragen erhält das ausgewählte Datum und doppelte Einflüsse bleiben einmal sichtbar', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+01:00'));
    await startDiary(page);
    await page.getByRole('button', { name: 'Tag davor' }).click();
    await page.getByRole('button', { name: 'Für diesen Tag nachtragen', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Nachtrag für 29. November 2026' })).toBeVisible();
    await expect(page.locator('#when')).toHaveValue(/^2026-11-29T/);
    await page.getByRole('checkbox', { name: 'Stress erlebt' }).check();
    await page.getByRole('button', { name: 'Speichern & neu', exact: true }).click();
    await expect(page.locator('#when')).toHaveValue(/^2026-11-29T/);
    await page.getByRole('checkbox', { name: 'Stress erlebt' }).check();
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(page.locator('.today h1')).toHaveText(/29\. November/);
    const influences = page.locator('#dc-inf');
    await expect(influences.locator('.dc-summary')).toHaveText('Stress');
    await expect(influences.locator('.dc-count')).toHaveText('1');
  });
});
