import { expect, test, type Page } from '@playwright/test';
import { shot, startDiary, storedEntries as stored } from './helpers';

// D-025 „Dazu eintragen“: in Morgen, Mittag und Abend gleich Beschwerden, Essen, Medizin, Toilette
// und Messwerte mit eintragen – ein Eintrag, ein „Speichern“. Mobile Breite 390 px, nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const block = (page: Page, name: string) => log(page).getByRole('region', { name, exact: true });

test('Mittag + Kopfschmerz + Essen „Brot“ + Medizin: ein Eintrag mit allen Werten und Ereignissen; „Ändern“ zeigt sie', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  // ruhig: Blöcke zu, nur die Reihe „Dazu eintragen“
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await expect(row).toBeVisible();
  for (const name of ['Essen & Trinken', 'Medizin & was hilft', 'Toilette', 'Messen']) await expect(row.getByRole('button', { name })).toHaveAttribute('aria-expanded', 'false');
  // Mittag hat die Beschwerden schon als Kacheln – kein eigener Knopf dafür
  await expect(row.getByRole('button', { name: 'Beschwerde' })).toHaveCount(0);

  await l.getByRole('button', { name: 'Kopfschmerz', exact: true }).click();
  await row.getByRole('button', { name: 'Essen & Trinken' }).click();
  await block(page, 'Essen & Trinken').getByLabel('Was hast du gegessen?').fill('Brot');
  await row.getByRole('button', { name: 'Medizin & was hilft' }).click();
  await block(page, 'Medizin & was hilft').getByLabel('Welches Medikament?').fill('Testmittel 1');
  await expect(row.getByRole('button', { name: /Essen & Trinken/ })).toContainText('✓');
  await shot(page, 'dazu-mittag-offen');

  await l.locator('.qc-actions').getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(l.getByRole('status')).toContainText('Gespeichert · 13:00');
  const all = await stored(page);
  expect(all).toHaveLength(1);
  expect(all[0].values).toEqual({
    'Was ist passiert?': ['Mittags-Check', 'gegessen', 'Medikament genommen'],
    Kopfschmerz: 0.5,
    'Was gegessen?': 'Brot',
    Medikamente: 'Testmittel 1',
  });

  // „Mein Tag“ zeigt wie bisher „Gegessen“ und „Medikament“
  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('section.my-day')).toContainText('Gegessen: Brot');
  await expect(page.locator('section.my-day')).toContainText('Medikament: Testmittel 1');

  // Ändern: dieselben Blöcke offen, mit ihren Werten
  await expect(l.getByRole('tab', { name: /Mittag/ })).toContainText('✓ 13:00');
  await l.getByRole('button', { name: 'Ändern' }).click();
  await expect(block(page, 'Essen & Trinken').getByLabel('Was hast du gegessen?')).toHaveValue('Brot');
  await expect(block(page, 'Medizin & was hilft').getByLabel('Welches Medikament?')).toHaveValue('Testmittel 1');
  await expect(block(page, 'Toilette')).toHaveCount(0);
  await expect(l.getByRole('button', { name: /^Kopfschmerz/ })).toHaveAttribute('aria-label', 'Kopfschmerz: sehr leicht');
  await shot(page, 'dazu-mittag-aendern');

  // Essen entfernen → „gegessen“ fällt weg, Medikament bleibt; weiterhin ein Eintrag
  await block(page, 'Essen & Trinken').getByRole('button', { name: 'Entfernen' }).click();
  await l.locator('.qc-actions').getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  const after = await stored(page);
  expect(after).toHaveLength(1);
  expect(after[0].values).toEqual({ 'Was ist passiert?': ['Mittags-Check', 'Medikament genommen'], Kopfschmerz: 0.5, Medikamente: 'Testmittel 1' });
});

test('Abend: Beschwerden direkt wie am Morgen, dazu Toilette; „Ändern“ zeigt beides', async ({ page }) => {
  await startDiary(page, '2026-12-02T21:30:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  await expect(l.getByRole('heading', { name: 'Beschwerden am Abend' })).toBeVisible();
  await expect(l.getByRole('button', { name: /Wie geht’s dir gerade\?/ })).toHaveCount(0);
  await l.getByRole('radio', { name: 'Kopfschmerz: mittel' }).click();

  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  // Weitere Beschwerden und „＋ Andere Beschwerde“ im Block „Beschwerde“
  await row.getByRole('button', { name: 'Beschwerde' }).click();
  await expect(block(page, 'Beschwerde').getByRole('radiogroup', { name: 'Sodbrennen' })).toBeVisible();
  await expect(block(page, 'Beschwerde').getByRole('button', { name: '＋ Andere Beschwerde' })).toBeVisible();
  await block(page, 'Beschwerde').getByRole('radio', { name: 'Sodbrennen: leicht' }).click();
  await row.getByRole('button', { name: 'Toilette' }).click();
  await block(page, 'Toilette').getByRole('radio', { name: '4 – glatt, weich' }).click();
  await shot(page, 'dazu-abend-offen');

  // Speichern-Leiste bleibt unten und verdeckt den zuletzt geöffneten Block nicht dauerhaft
  const save = l.locator('.mc-save button[type=submit]');
  await expect(save).toHaveText('Speichern (4)');
  await save.click();
  await expect(l.getByRole('status')).toContainText('Gespeichert · 21:30');
  const [e] = await stored(page);
  expect(e.values).toEqual({
    'Was ist passiert?': ['schlafen gegangen', 'Toilette'],
    Kopfschmerz: 2,
    Sodbrennen: 1,
    'Stuhl – Form (Bristol)': '4 – glatt, weich',
  });

  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  await l.getByRole('button', { name: 'Ändern' }).click();
  await expect(l.getByRole('radio', { name: 'Kopfschmerz: mittel' })).toHaveAttribute('aria-checked', 'true');
  await expect(block(page, 'Beschwerde').getByRole('radio', { name: 'Sodbrennen: leicht' })).toHaveAttribute('aria-checked', 'true');
  await expect(block(page, 'Toilette').getByRole('radio', { name: '4 – glatt, weich' })).toHaveAttribute('aria-checked', 'true');
  await expect(block(page, 'Essen & Trinken')).toHaveCount(0);
  await shot(page, 'dazu-abend-aendern');
});

test('Morgen: „Dazu eintragen“ mit Toilette allein speichert „Toilette“ im Morgen-Eintrag', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  for (const name of ['Beschwerde', 'Essen & Trinken', 'Medizin & was hilft', 'Toilette', 'Messen']) await expect(row.getByRole('button', { name })).toBeVisible();
  await row.getByRole('button', { name: 'Toilette' }).click();
  await row.getByRole('button', { name: 'Messen' }).click();
  await block(page, 'Messen').getByLabel('Puls').fill('64');
  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  const [e] = await stored(page);
  expect(e.values).toMatchObject({ 'Was ist passiert?': ['aufgestanden', 'Toilette'], Puls: 64 });
});
