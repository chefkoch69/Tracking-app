import { expect, test, type Page } from '@playwright/test';
import { seed, shot, startDiary, storedEntries } from './helpers';

// D-039 – Vorbelegungen und Startwerte. Mobile Breite 390 px, feste Uhr, nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
/** Abend heute, 21:45 (Freitag, 04.12.2026) */
const EVENING = '2026-12-04T21:45:00+01:00';

/** Das Uhrzeitfeld und seine Knöpfe (jetzt, „… wie zuletzt“, ✕). */
const timeField = (page: Page, label: string) => {
  const input = log(page).getByLabel(label);
  return { input, box: input.locator('xpath=ancestor::div[contains(@class,"time-input")][1]') };
};

test('Wecker: Antippen setzt 08:00, kein „jetzt“, ✕ leert, ohne Antippen bleibt es leer (N1)', async ({ page }) => {
  await startDiary(page, EVENING);
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const save = l.locator('.mc-save button[type=submit]');
  // abends direkt sichtbar, nicht unter „Mehr Angaben“
  const alarm = timeField(page, 'Worauf stellst du den Wecker?');
  await expect(alarm.input).toBeVisible();
  await expect(alarm.input).toHaveValue('');
  await expect(alarm.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await expect(save).toHaveText('Speichern');
  // Handy weggelegt: heute abends gibt es „jetzt“
  await expect(timeField(page, 'Wann hast du das Handy weggelegt?').box.getByRole('button', { name: 'jetzt' })).toBeVisible();

  await alarm.input.click();
  await expect(alarm.input).toHaveValue('08:00');
  await expect(save).toHaveText('Speichern (1)');
  await shot(page, 'vorbelegung-wecker');
  await alarm.box.getByRole('button', { name: 'Uhrzeit entfernen' }).click();
  await expect(alarm.input).toHaveValue('');
  await expect(save).toHaveText('Speichern');
});

test('Wecker: eigene letzte Werte als Chips „wie zuletzt“, 08:00 nicht doppelt (N1)', async ({ page }) => {
  await startDiary(page, EVENING);
  await seed(page, [
    { id: 'w1', at: [2026, 11, 2, 22, 0], values: { 'Wecker gestellt auf': '07:00' } },
    { id: 'w2', at: [2026, 11, 3, 22, 0], values: { 'Wecker gestellt auf': '06:30' } },
    { id: 'w3', at: [2026, 11, 1, 22, 0], values: { 'Wecker gestellt auf': '08:00' } },
  ]);
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const alarm = timeField(page, 'Worauf stellst du den Wecker?');
  const chips = alarm.box.getByRole('button', { name: /wie zuletzt/ });
  await expect(chips).toHaveText(['06:30 wie zuletzt', '07:00 wie zuletzt']);
  // das Rad startet trotzdem bei 08:00
  await alarm.input.click();
  await expect(alarm.input).toHaveValue('08:00');
  await chips.first().click();
  await expect(alarm.input).toHaveValue('06:30');
});

test('Nachtragen: kein „jetzt“ bei „Handy weggelegt“, Start beim eigenen letzten Wert (F1, N3)', async ({ page }) => {
  await startDiary(page, EVENING);
  await seed(page, [{ id: 'h1', at: [2026, 11, 1, 23, 20], values: { 'Handy weggelegt um': '23:12' } }]);
  await page.getByRole('button', { name: 'Tag davor' }).click();
  const l = log(page);
  await expect(l.getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  await l.getByRole('tab', { name: /Abend/ }).click();
  const phone = timeField(page, 'Wann hast du das Handy weggelegt?');
  await expect(phone.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await expect(phone.box.getByRole('button', { name: '23:10 wie zuletzt' })).toBeVisible();
  // auch beim Wecker nie „jetzt“
  await expect(timeField(page, 'Worauf stellst du den Wecker?').box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await phone.input.click();
  await expect(phone.input).toHaveValue('23:10');
  await shot(page, 'vorbelegung-nachtragen');
});

test('Nachtragen ohne eigene Werte: „Handy weggelegt“ startet bei 23:00', async ({ page }) => {
  await startDiary(page, EVENING);
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await log(page).getByRole('tab', { name: /Abend/ }).click();
  const phone = timeField(page, 'Wann hast du das Handy weggelegt?');
  await expect(phone.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await phone.input.click();
  await expect(phone.input).toHaveValue('23:00');
});

test('Messen: erstes + beginnt beim typischen Wert, mit Verlauf beim letzten eigenen Wert (N5)', async ({ page }) => {
  await startDiary(page, '2026-12-04T09:00:00+01:00');
  await seed(page, [{ id: 'p1', at: [2026, 11, 3, 8, 0], values: { Puls: 64 } }]);
  const l = log(page);
  await l.locator('.cp-chip', { hasText: 'Messen' }).first().click();
  const row = (label: string) => l.locator('.cp-body .field', { hasText: label });
  const top = row('Blutdruck oben');
  await expect(top.locator('input')).toHaveValue('');
  // ohne Verlauf kein Hinweis „zuletzt …“
  await expect(top.locator('.number-last')).toHaveCount(0);
  await top.getByRole('button', { name: 'mehr' }).click();
  await expect(top.locator('input')).toHaveValue('121');
  // − beim leeren Feld: typischer Wert minus 1
  const bottom = row('Blutdruck unten');
  await bottom.getByRole('button', { name: 'weniger' }).click();
  await expect(bottom.locator('input')).toHaveValue('79');
  // Puls: grauer Hinweis, nicht als Wert; + beginnt beim letzten Wert
  const pulse = row('Puls');
  await expect(pulse.locator('.number-last')).toHaveText('zuletzt 64 bpm · gestern');
  await expect(pulse.locator('input')).toHaveValue('');
  await shot(page, 'vorbelegung-messen');
  await pulse.getByRole('button', { name: 'mehr' }).click();
  await expect(pulse.locator('input')).toHaveValue('65');
  await expect(pulse.locator('.number-last')).toHaveCount(0);
  // nichts getippt = nichts gespeichert: Temperatur und Gewicht bleiben leer
  await l.locator('.cp-body .mc-save').getByRole('button', { name: /^Speichern/ }).click();
  const saved = (await storedEntries(page)).find((x) => x.id !== 'p1')!;
  expect(saved.values).toEqual({ 'Blutdruck oben': 121, 'Blutdruck unten': 79, Puls: 65 });
});
