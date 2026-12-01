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
  await page.getByRole('button', { name: 'Erzählen', exact: true }).first().click();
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

test('Stimmung 1–10 mit Gefühl eintragen (FB-02)', async ({ page }) => {
  await startDiary(page);
  await page.locator('#dc-mood .dc-head').click();
  await page.getByRole('radio', { name: 'Stimmung 7 von 10' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'müde', exact: true }).click();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('#dc-mood')).toContainText('gut · müde');
  await expect(page.locator('#dc-mood .dc-count')).toHaveText('7');
});

test('Beschwerde mit Körperstelle öffnet den Körper (FB-03, S-03)', async ({ page }) => {
  await startDiary(page);
  await page.locator('#dc-sym .dc-head').click();
  await page.getByRole('button', { name: /Andere Beschwerde suchen/ }).click();
  await page.getByRole('searchbox', { name: 'Beschwerde suchen oder anlegen' }).fill('knie');
  await page.getByRole('button', { name: 'Knieschmerz', exact: true }).click();
  // Körper ist offen: flache Ansicht wählen (3D braucht WebGL) und das Knie antippen
  await expect(page.getByRole('heading', { name: 'Wo genau?' })).toBeVisible();
  await page.getByRole('tab', { name: 'Flach' }).click({ timeout: 3000 }).catch(() => undefined);
  await page.locator('.sheet').getByRole('button', { name: 'Knie rechts' }).press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  const sheet = page.locator('.sheet');
  await sheet.locator('.bfl-score-nums .sr-btn').nth(6).click();
  await sheet.getByRole('button', { name: 'Speichern' }).first().click();
  await expect(page.locator('.sym-body-list')).toContainText('Schmerz 6/10');
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('#dc-sym')).toContainText('Schmerz 6/10');
});

test('Gefühle auch bei der schnellen Stimmung (Mittag) wählen', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Mittag/ }).click();
  await log.getByRole('radio', { name: /^gut$/ }).click();
  await log.getByRole('button', { name: 'ruhig', exact: true }).click();
  await expect(log.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // Karte „Stimmung“ zeigt denselben Wert (gut = 8) und das Gefühl
  await expect(page.locator('#dc-mood')).toContainText('ruhig');
  await expect(page.locator('#dc-mood .dc-count')).toHaveText('8');
});

test('Check-ins auf einem früheren Tag sind kompakt und verwenden dieselbe Stimmungszeile', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 12));
  await startDiary(page);
  await page.evaluate(() => {
    const key = 'byot:data';
    const data = JSON.parse(localStorage.getItem(key)!);
    const tracker = data.trackers[0];
    const event = tracker.fields.find((field: { label: string }) => field.label === 'Was ist passiert?');
    data.entries.push({
      id: 'legacy-morning',
      trackerId: tracker.id,
      timestamp: new Date(2026, 10, 29, 10, 35).toISOString(),
      values: { [event.id]: ['aufgestanden'] },
    });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await expect(page.locator('.today h1')).toHaveText(/29\. November/);

  const checkins = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await expect(checkins.locator('.cp-body')).toHaveCount(0);
  await checkins.getByRole('tab', { name: /Morgen.*10:35/ }).click();
  await expect(checkins.getByText(/Morgen um 10:35 eingetragen/)).toBeVisible();

  await checkins.getByRole('tab', { name: /Mittag.*offen/ }).click();
  const mood = checkins.getByRole('radiogroup', { name: 'Wie geht’s dir?' });
  await expect(mood.getByRole('radio')).toHaveCount(5);
  await mood.getByRole('radio').nth(3).click();
  await checkins.getByRole('tab', { name: /Abend.*offen/ }).click();
  await expect(mood.getByRole('radio').nth(3)).toBeChecked();
  await expect(checkins.getByLabel('Uhrzeit', { exact: true })).toHaveValue('21:00');

  await checkins.getByRole('tab', { name: /Mittag.*offen/ }).click();
  await checkins.getByLabel('Uhrzeit', { exact: true }).fill('13:20');
  await checkins.getByRole('button', { name: /Keine Beschwerden/ }).click();
  await expect(checkins.getByRole('tab', { name: /Mittag.*13:20/ })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!));
  expect(stored.entries.some((entry: { timestamp: string }) => entry.timestamp === new Date(2026, 10, 29, 13, 20).toISOString())).toBe(true);
  expect(stored.days['2026-11-29']?.mood).toBe(4);
  expect(stored.days['2026-11-30']?.mood).toBeUndefined();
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
