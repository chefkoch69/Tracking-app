import { expect, test, type Page } from '@playwright/test';
import { shot, startDiary, stored as storedData, storedEntries as stored } from './helpers';

// D-026 (Rückmeldung 04.12.): Morgen mit „Gleich aufgestanden?“, Aufstehzeit samt Liegedauer und
// „Was hast du als Erstes gemacht?“; Abend mit dem Block „Dein Tag“. Mobile Breite 390 px, nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const block = (page: Page, name: string) => log(page).getByRole('region', { name, exact: true });

test('Morgen: aufgewacht 06:00, nicht sofort, +30 Min → „30 Min liegen geblieben“, als Erstes …; „Mein Tag“ zeigt es', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();

  // direkt sichtbar – nicht mehr unter „Mehr Angaben“
  await expect(l.getByText('Bist du gleich aufgestanden?')).toBeVisible();
  await expect(l.getByRole('button', { name: /Mehr Angaben/ })).not.toContainText('Gleich aufgestanden');
  // Aufstehzeit erst, wenn nicht „ja, sofort“
  await expect(l.getByLabel('Wann bist du aufgestanden?')).toHaveCount(0);

  await l.getByLabel('Wann bist du aufgewacht?').fill('06:00');
  await l.getByRole('radio', { name: 'nach Schlummern' }).click();
  const upTime = l.getByLabel('Wann bist du aufgestanden?');
  await expect(upTime).toBeVisible();
  await l.getByRole('group', { name: 'Nach dem Aufwachen' }).getByRole('button', { name: '+30 Min' }).click();
  await expect(upTime).toHaveValue('06:30');
  await expect(l.locator('.getup-lie')).toContainText('30 Min liegen geblieben');
  // von Hand ändern → Dauer rechnet mit
  await upTime.fill('06:45');
  await expect(l.locator('.getup-lie')).toContainText('45 Min liegen geblieben');
  await l.getByRole('group', { name: 'Nach dem Aufwachen' }).getByRole('button', { name: '+30 Min' }).click();
  await expect(l.locator('.getup-lie')).toContainText('30 Min liegen geblieben');

  // Was als Erstes – mehrere, dazu eine eigene Angabe
  const first = l.locator('.getup-first');
  await expect(first.getByText('Was hast du als Erstes gemacht?')).toBeVisible();
  await first.getByRole('button', { name: 'Toilette', exact: true }).click();
  await first.getByRole('button', { name: 'Kaffee / Tee' }).click();
  await first.getByRole('button', { name: '＋ Eigenes' }).click();
  await first.getByLabel('Eigene Angabe').fill('Katze gefüttert');
  await first.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(first.getByRole('button', { name: 'Katze gefüttert' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'morgen-aufstehen');

  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert · 08:00');
  const [e] = await stored(page);
  expect(e.values).toEqual({
    'Was ist passiert?': ['aufgestanden'],
    'Gleich aufgestanden?': 'nach Schlummern',
    'Aufgestanden um': '06:30',
    'Als Erstes gemacht': ['Toilette', 'Kaffee / Tee', 'Katze gefüttert'],
  });
  // die eigene Angabe steht künftig als Auswahl da; die Aufwachzeit bleibt 06:00 (nicht die Speicherzeit)
  const d = await storedData(page);
  const t = d.trackers.find((x: { quick?: boolean }) => x.quick);
  expect(t.fields.find((f: { label: string }) => f.label === 'Als Erstes gemacht').config.options).toContain('Katze gefüttert');
  expect(d.health['2026-12-02'].wake).toBe('06:00');

  // „Mein Tag“ zeigt die Liegedauer
  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  const myDay = page.locator('section.my-day');
  await expect(myDay).toContainText('Aufgestanden um: 06:30 Uhr');
  await expect(myDay).toContainText('30 Min liegen geblieben');
  await expect(myDay).toContainText('Als Erstes: Toilette, Kaffee / Tee, Katze gefüttert');
  await shot(page, 'morgen-mein-tag');

  // Ändern: Werte wieder da; „ja, sofort“ nimmt die Aufstehzeit heraus
  await l.getByRole('button', { name: 'Ändern' }).click();
  await expect(l.getByLabel('Wann bist du aufgestanden?')).toHaveValue('06:30');
  await l.getByRole('radio', { name: 'ja, sofort' }).click();
  await expect(l.getByLabel('Wann bist du aufgestanden?')).toHaveCount(0);
  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  const [again] = await stored(page);
  expect(again.values['Gleich aufgestanden?']).toBe('ja, sofort');
  expect(again.values['Aufgestanden um']).toBeUndefined();
});

test('Morgen ohne Aufwachzeit: Uhrzeit geht, Hinweis statt Schnellwahl', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  await l.getByRole('radio', { name: 'blieb länger liegen' }).click();
  await expect(l.getByRole('group', { name: 'Nach dem Aufwachen' })).toHaveCount(0);
  await expect(l.locator('.getup-time')).toContainText('Mit der Aufwachzeit oben');
  await l.getByLabel('Wann bist du aufgestanden?').fill('07:40');
  await expect(l.locator('.getup-lie')).toHaveCount(0);
  await l.locator('.mc-save button[type=submit]').click();
  await expect(l.getByRole('status')).toContainText('Gespeichert');
  // keine geschätzte Aufwachzeit (Speicherzeit 08:00 läge nach dem Aufstehen)
  expect((await storedData(page)).health?.['2026-12-02']?.wake).toBeUndefined();
});

test('Abend: „Dein Tag“ ist zu, öffnet sich, speichert Art des Tages, draußen und Wasser', async ({ page }) => {
  await startDiary(page, '2026-12-02T21:30:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const row = l.getByRole('group', { name: 'Dazu eintragen' });
  const chip = row.getByRole('button', { name: /Dein Tag/ });
  await expect(chip).toHaveAttribute('aria-expanded', 'false');
  await expect(block(page, 'Dein Tag')).toHaveCount(0);
  await chip.click();
  const b = block(page, 'Dein Tag');
  await expect(b.getByText('Was für ein Tag war heute?')).toBeVisible();
  await b.getByRole('radio', { name: 'Homeoffice' }).click();
  await b.getByRole('radio', { name: 'unter 30 Min' }).click();
  // Bewegung fragt „Was ist passiert?“ und die Einflüsse schon – hier nicht noch einmal
  await expect(b.getByText(/bewegt/)).toHaveCount(0);
  for (let i = 0; i < 6; i++) await b.getByRole('button', { name: 'mehr' }).click();
  await expect(b.getByLabel('Wie viele Gläser Wasser hast du getrunken?')).toHaveValue('6');
  await expect(chip).toContainText('✓');
  await shot(page, 'abend-dein-tag');

  const save = l.locator('.mc-save button[type=submit]');
  await expect(save).toHaveText('Speichern (3)');
  await save.click();
  await expect(l.getByRole('status')).toContainText('Gespeichert · 21:30');
  const [e] = await stored(page);
  expect(e.values).toEqual({
    'Was ist passiert?': ['schlafen gegangen'],
    'Art des Tages': 'Homeoffice',
    'Draußen / Tageslicht': 'unter 30 Min',
    'Wasser (Gläser)': 6,
  });

  // Ändern: der Block ist gleich offen, weil er Angaben hat
  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('section.my-day')).toContainText('Tag: Homeoffice');
  await l.getByRole('button', { name: 'Ändern' }).click();
  await expect(block(page, 'Dein Tag').getByRole('radio', { name: 'Homeoffice' })).toHaveAttribute('aria-checked', 'true');
});

test('Eintragen-Seite (alle Felder): mit Aufstehzeit keine Aufwachzeit aus der Speicherzeit', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:30:00+01:00');
  await page.goto('/#/now?m=morning');
  await page.getByRole('radio', { name: 'blieb länger liegen' }).click();
  await page.getByLabel('Wann bist du aufgestanden?').fill('07:40');
  await page.getByRole('button', { name: /^Speichern · 08:30/ }).click();
  const d = await storedData(page);
  const t = d.trackers.find((x: { quick?: boolean }) => x.quick);
  const up = t.fields.find((f: { label: string }) => f.label === 'Aufgestanden um').id;
  expect(d.entries.some((e: { values: Record<string, unknown> }) => e.values[up] === '07:40')).toBe(true);
  // 08:30 läge nach dem Aufstehen – die Liegedauer wäre ungültig
  expect(d.health?.['2026-12-02']?.wake).toBeUndefined();
});

test('Schnellwahl +10 … +1 Std steht bei 390 px in einer Reihe', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  await l.getByLabel('Wann bist du aufgewacht?').fill('05:50');
  await l.getByRole('radio', { name: 'nach Schlummern' }).click();
  const group = l.getByRole('group', { name: 'Nach dem Aufwachen' });
  const steps = group.getByRole('button');
  await expect(steps).toHaveCount(4);
  // feste vier Spalten – auch mit größerer Schrift oder breiterem Zeitfeld bricht „+1 Std“ nicht allein um
  expect(await group.evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(' ').length)).toBe(4);
  const tops = await steps.evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await steps.last().click();
  await expect(l.locator('.getup-lie')).toContainText('1 Std liegen geblieben');
  await shot(page, 'morgen-schnellwahl');
});
