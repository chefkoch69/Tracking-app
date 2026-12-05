import { expect, test, type Page } from '@playwright/test';
import { editData, startDiary, stored } from './helpers';

/**
 * D-038 – Gefühle je Moment (Rückmeldung 04.12.: „Wenn ich jetzt am Abend einen Eintrag mache, dann sind
 * noch die Gefühle ausgewählt vom Mittag.“). Der Abend beginnt leer, Mittag behält seine Gefühle, der Verlauf
 * zeigt beide an ihrer Stelle. Ältere Tage mit einer Liste für den ganzen Tag bleiben sichtbar (beim Mittag).
 * Nur synthetische Daten; feste Uhr 02.12.2026 (Berliner Zeit).
 */

const DAY = '2026-12-02';
const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });

async function middayThenEvening(page: Page) {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await l.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  const midday = l.getByRole('group', { name: 'Gefühle am Mittag' });
  await midday.getByRole('button', { name: 'ruhig', exact: true }).click();
  await expect(midday.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await l.getByRole('button', { name: 'Nur Stimmung speichern' }).click();
  await expect(page.getByText(/Gespeichert/).first()).toBeVisible();

  // Abends: dieselbe App, später am Tag
  await page.clock.setFixedTime(new Date('2026-12-02T20:00:00+01:00'));
  await page.reload();
  await l.getByRole('tab', { name: /Abend/ }).click();
  // vor der Abend-Stimmung keine Gefühle-Auswahl – und nichts vom Mittag vorausgewählt
  await expect(l.getByRole('group', { name: 'Gefühle am Abend' })).toHaveCount(0);
  // die Mittag-Stimmung zählt am Abend nicht als ausgefüllt
  await expect(l.getByRole('button', { name: /^Speichern \(\d+\)$/ })).toHaveCount(0);
  await l.getByRole('radio', { name: 'Wie war der Tag?: okay' }).click();
  await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();
  const evening = l.getByRole('group', { name: 'Gefühle am Abend' });
  await expect(evening.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(evening.locator('[aria-pressed="true"]')).toHaveCount(0);
  await evening.getByRole('button', { name: 'gereizt', exact: true }).click();
  await expect(evening.getByRole('button', { name: 'gereizt', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await l.getByRole('button', { name: /^Speichern/ }).click();
  await expect(page.getByText(/Gespeichert/).first()).toBeVisible();
}

test('Abend zeigt nicht die Gefühle vom Mittag, Mittag behält seine (D-038)', async ({ page }) => {
  await middayThenEvening(page);

  // gespeichert je Moment, die alte Tagesliste wird nicht mehr geschrieben
  const day = (await stored(page)).days[DAY];
  expect(day.feelingsMidday).toEqual(['ruhig']);
  expect(day.feelingsEvening).toEqual(['gereizt']);
  expect(day.feelings).toBeUndefined();

  // Karte „Stimmung“: jeder Moment mit seinen Gefühlen
  await expect(page.locator('#dc-mood .dc-summary')).toContainText('Mittag gut (ruhig) · Abend okay (gereizt)');

  // Fenster „Stimmung“: beide Momente getrennt, jeder mit seinen Gefühlen
  await page.locator('#dc-mood .dc-head').click();
  const sheet = page.getByRole('dialog', { name: 'Stimmung' });
  const sheetMidday = sheet.getByRole('group', { name: 'Gefühle am Mittag' });
  const sheetEvening = sheet.getByRole('group', { name: 'Gefühle am Abend' });
  await expect(sheetMidday.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheetMidday.getByRole('button', { name: 'gereizt', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(sheetEvening.getByRole('button', { name: 'gereizt', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheetEvening.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await sheet.getByRole('button', { name: 'Fertig', exact: true }).click();

  // Mittag-Eintrag bearbeiten zeigt weiter „ruhig“, nicht „gereizt“
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await l.getByRole('button', { name: 'Ändern', exact: true }).click();
  const midday = page.getByRole('group', { name: 'Gefühle am Mittag' });
  await expect(midday.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(midday.getByRole('button', { name: 'gereizt', exact: true })).toHaveAttribute('aria-pressed', 'false');

  // Verlauf › Tag: Mittag mit „ruhig“, Abend mit „gereizt“
  await page.goto(`/#/verlauf/tag?d=${DAY}`);
  const middayCard = page.locator('.dv-item.k-midday').getByRole('button');
  const eveningCard = page.locator('.dv-item.k-evening').getByRole('button');
  await expect(middayCard).toHaveAccessibleName(/Gefühle ruhig/);
  await expect(middayCard).not.toHaveAccessibleName(/gereizt/);
  await expect(eveningCard).toHaveAccessibleName(/Gefühle gereizt/);
  await expect(eveningCard).not.toHaveAccessibleName(/ruhig/);

  // Abend-Eintrag ändern (Heute › Abend) zeigt die Abend-Gefühle
  await page.goto('/');
  await l.getByRole('tab', { name: /Abend/ }).click();
  await l.getByRole('button', { name: 'Ändern', exact: true }).click();
  const edit = l.getByRole('group', { name: 'Gefühle am Abend' });
  await expect(edit.getByRole('button', { name: 'gereizt', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(edit.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test.describe('schmales Handy (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Abend beginnt ohne Gefühle vom Mittag, die Seite scrollt nicht quer', async ({ page }) => {
    await middayThenEvening(page);
    const day = (await stored(page)).days[DAY];
    expect(day.feelingsMidday).toEqual(['ruhig']);
    expect(day.feelingsEvening).toEqual(['gereizt']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});

test('ältere Tage: die Gefühle für den ganzen Tag stehen beim Mittag, der Abend ist leer (D-038)', async ({ page }) => {
  await startDiary(page, '2026-12-02T20:00:00+01:00');
  await editData(page, (data) => {
    data.days = { ...(data.days ?? {}), '2026-12-01': { mood: 4, moodScore: 8, feelings: ['müde'] } };
  });
  await page.reload();
  await page.getByRole('button', { name: 'Tag davor' }).click();
  const l = log(page);
  await expect(page.locator('#dc-mood')).toContainText('gut · müde');
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await expect(l.getByRole('group', { name: 'Gefühle am Mittag' }).getByRole('button', { name: 'müde', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await l.getByRole('tab', { name: /Abend/ }).click();
  await l.getByRole('radio', { name: 'Wie war der Tag?: okay' }).click();
  const evening = l.getByRole('group', { name: 'Gefühle am Abend' });
  await expect(evening.locator('[aria-pressed="true"]')).toHaveCount(0);
  // die alte Liste ist jetzt dem Mittag zugeordnet – nichts verloren, nichts doppelt
  const day = (await stored(page)).days['2026-12-01'];
  expect(day.feelingsMidday).toEqual(['müde']);
  expect(day.feelingsEvening).toBeUndefined();
  expect(day.feelings).toBeUndefined();
});

test('Beschwerde am Abend: „Stimmung dazu“ zeigt nicht Stimmung und Gefühle vom Mittag und ändert sie nicht (T1)', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await l.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  const midday = l.getByRole('group', { name: 'Gefühle am Mittag' });
  await midday.getByRole('button', { name: 'ruhig', exact: true }).click();
  await midday.getByRole('button', { name: 'müde', exact: true }).click();
  await l.getByRole('button', { name: 'Nur Stimmung speichern' }).click();
  await expect(page.getByText(/Gespeichert/).first()).toBeVisible();

  // 21:15, ohne Abend-Eintrag: Zwischendurch › Beschwerde
  await page.clock.setFixedTime(new Date('2026-12-02T21:15:00+01:00'));
  await page.reload();
  await l.getByLabel('Zwischendurch (freiwillig)').getByRole('button', { name: 'Beschwerde', exact: true }).click();
  const fold = l.getByRole('button', { name: /^Stimmung am Abend/ });
  await expect(fold).toContainText('freiwillig');
  await expect(fold).not.toContainText('gut');
  await fold.click();
  // nichts vom Mittag vorausgewählt (#76 §1): keine Stimmung, keine Gefühle-Auswahl
  await expect(l.getByRole('radio', { name: 'Wie geht’s dir?: gut' })).not.toBeChecked();
  await expect(l.getByRole('group', { name: 'Gefühle am Mittag' })).toHaveCount(0);
  await expect(l.locator('.qc-mood-fold [aria-pressed="true"]')).toHaveCount(0);

  // ein Tipp hier gehört zum Abend – Mittag bleibt, wie er war
  await l.getByRole('radio', { name: 'Wie geht’s dir?: okay' }).click();
  const evening = l.getByRole('group', { name: 'Gefühle am Abend' });
  await expect(evening.locator('[aria-pressed="true"]')).toHaveCount(0);
  await evening.getByRole('button', { name: 'gereizt', exact: true }).click();
  await expect(evening.getByRole('button', { name: 'gereizt', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const day = (await stored(page)).days[DAY];
  expect(day.moodMidday).toBe(4);
  expect(day.feelingsMidday).toEqual(['ruhig', 'müde']);
  expect(day.moodEvening).toBe(3);
  expect(day.feelingsEvening).toEqual(['gereizt']);
});

test('Beschwerde am Nachmittag: „Stimmung am Mittag“ wie bisher (T1)', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await l.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  await l.getByRole('group', { name: 'Gefühle am Mittag' }).getByRole('button', { name: 'ruhig', exact: true }).click();
  await l.getByRole('button', { name: 'Nur Stimmung speichern' }).click();
  await expect(page.getByText(/Gespeichert/).first()).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-02T15:30:00+01:00'));
  await page.reload();
  await l.getByLabel('Zwischendurch (freiwillig)').getByRole('button', { name: 'Beschwerde', exact: true }).click();
  const fold = l.getByRole('button', { name: /^Stimmung am Mittag/ });
  await expect(fold).toContainText('gut');
  await fold.click();
  await expect(l.getByRole('group', { name: 'Gefühle am Mittag' }).getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
