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

// Review D-025: Fehler in einem zugeklappten Block, verwaistes „Hat es geholfen?“, nur angetippte Toilette,
// Nachfrage-Hinweis beim Nachtragen

test('Ungültiger Wert: Block bleibt offen, „Speichern“ zeigt den Hinweis statt still nichts zu tun (Morgen)', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await row.getByRole('button', { name: 'Messen' }).click();
  await block(page, 'Messen').getByLabel('Puls').fill('500');
  await expect(block(page, 'Messen')).toContainText('Höchstens 220.');
  // Zuklappen geht nicht, solange der Wert ungültig ist – der Knopf zeigt „!“ statt „✓“
  await row.getByRole('button', { name: /Messen/ }).click();
  await expect(block(page, 'Messen')).toBeVisible();
  await expect(row.getByRole('button', { name: /Messen/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(row.getByRole('button', { name: /Messen/ })).toContainText('!');
  await expect(row.getByRole('button', { name: /Messen/ })).not.toContainText('✓');
  await page.evaluate(() => window.scrollTo(0, 0));
  await l.locator('.mc-save button[type=submit]').click();
  await expect(block(page, 'Messen').locator('.error')).toBeInViewport();
  await expect(block(page, 'Messen').getByLabel('Puls')).toBeFocused();
  expect(await stored(page)).toEqual([]);
  // Korrigiert: Block lässt sich wieder zuklappen, Speichern klappt
  await block(page, 'Messen').getByLabel('Puls').fill('64');
  await row.getByRole('button', { name: /Messen/ }).click();
  await expect(block(page, 'Messen')).toHaveCount(0);
  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  expect((await stored(page))[0].values).toMatchObject({ Puls: 64 });
});

test('Mittag: ungültiger Messwert verhindert das Speichern sichtbar', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await row.getByRole('button', { name: 'Messen' }).click();
  await block(page, 'Messen').getByLabel('Puls').fill('500');
  await row.getByRole('button', { name: /Messen/ }).click();
  await expect(block(page, 'Messen')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await l.locator('.qc-actions').getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(block(page, 'Messen').locator('.error')).toBeInViewport();
  expect(await stored(page)).toEqual([]);
});

test('„Hat es geholfen?“ ohne Maßnahme wird nicht gespeichert', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await row.getByRole('button', { name: 'Medizin & was hilft' }).click();
  const med = block(page, 'Medizin & was hilft');
  await med.getByLabel('Was hast du gemacht?').fill('Wärm');
  await med.getByRole('button', { name: /^Wärmflasche/ }).click();
  await med.getByRole('button', { name: 'etwas', exact: true }).click();
  // Maßnahme wieder abwählen: die Antwort fällt mit weg, der Block hat keine Angaben mehr
  await med.getByLabel('Was hast du gemacht?').fill('Wärm');
  await med.getByRole('button', { name: /^Wärmflasche/ }).click();
  await expect(med.getByRole('button', { name: 'etwas', exact: true })).toHaveCount(0);
  await expect(row.getByRole('button', { name: /Medizin & was hilft/ })).not.toContainText('✓');
  await row.getByRole('button', { name: 'Essen & Trinken' }).click();
  await block(page, 'Essen & Trinken').getByLabel('Was hast du gegessen?').fill('Brot');
  await l.locator('.qc-actions').getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  const [e] = await stored(page);
  expect(e.values).toEqual({ 'Was ist passiert?': ['Mittags-Check', 'gegessen'], 'Was gegessen?': 'Brot' });
});

test('„Toilette“ nur angetippt und wieder zugeklappt zählt nicht als Toilettengang', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await row.getByRole('button', { name: 'Toilette' }).click();
  await expect(row.getByRole('button', { name: /Toilette/ })).toContainText('✓');
  await row.getByRole('button', { name: /Toilette/ }).click();
  await expect(block(page, 'Toilette')).toHaveCount(0);
  await expect(row.getByRole('button', { name: /Toilette/ })).not.toContainText('✓');
  await row.getByRole('button', { name: 'Messen' }).click();
  await block(page, 'Messen').getByLabel('Puls').fill('64');
  const save = l.locator('.mc-save button[type=submit]');
  await expect(save).toHaveText('Speichern (1)');
  await save.click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  const [e] = await stored(page);
  expect(e.values).toEqual({ 'Was ist passiert?': ['aufgestanden'], Puls: 64 });
});

test('Ändern: ein gespeicherter Toilettengang bleibt, wenn der Block nur zugeklappt wird; „Leeren“ klappt Blöcke zu', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  // „Leeren“ setzt auch die offenen Blöcke zurück
  await row.getByRole('button', { name: 'Messen' }).click();
  await block(page, 'Messen').getByLabel('Puls').fill('64');
  await l.locator('.mc-save').getByRole('button', { name: 'Leeren' }).click();
  await expect(block(page, 'Messen')).toHaveCount(0);

  await row.getByRole('button', { name: 'Toilette' }).click();
  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  await l.getByRole('button', { name: 'Ändern' }).click();
  await expect(block(page, 'Toilette')).toBeVisible();
  await row.getByRole('button', { name: /Toilette/ }).click();
  await expect(block(page, 'Toilette')).toHaveCount(0);
  await expect(row.getByRole('button', { name: /Toilette/ })).toContainText('✓');
  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  const [e] = await stored(page);
  expect(e.values).toEqual({ 'Was ist passiert?': ['aufgestanden', 'Toilette'] });
});

test('Nachtragen: Mittag mit Essen verspricht keine Nachfrage (die gibt es nur heute)', async ({ page }) => {
  await startDiary(page, '2026-12-02T16:00:00+01:00');
  await page.getByRole('button', { name: 'Tag davor' }).click();
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await row.getByRole('button', { name: 'Essen & Trinken' }).click();
  await block(page, 'Essen & Trinken').getByLabel('Was hast du gegessen?').fill('Brot');
  await l.locator('.qc-actions').getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  await expect(l).not.toContainText('frage ich nach');
  const [e] = await stored(page);
  expect(e.timestamp.startsWith('2026-12-01')).toBe(true);
});

test('Heute: Mittag mit Essen kündigt die Nachfrage weiterhin an', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  await row.getByRole('button', { name: 'Essen & Trinken' }).click();
  await block(page, 'Essen & Trinken').getByLabel('Was hast du gegessen?').fill('Brot');
  await l.locator('.qc-actions').getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(l.getByRole('status')).toContainText('frage ich nach');
});
