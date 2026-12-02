import { expect, test, type Page } from '@playwright/test';

// Durchsicht „Heute · Eintragen“: mobile Breite 390 px, feste Uhrzeit, nur synthetische Daten.
test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin' });

async function startDiary(page: Page, at: string) {
  await page.clock.setFixedTime(new Date(at));
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

type Seed = { id: string; at: [number, number, number, number, number]; values: Record<string, unknown> };

/** Synthetische Einträge (Feld-Bezeichnung → Wert), Zeit als Ortszeit [Jahr, Monat-1, Tag, Std, Min]. */
async function seed(page: Page, items: Seed[]) {
  await page.evaluate((list) => {
    const key = 'byot:data';
    const d = JSON.parse(localStorage.getItem(key)!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick) ?? d.trackers[0];
    const id = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
    for (const it of list) {
      const [y, mo, da, h, mi] = it.at;
      d.entries.push({ id: it.id, trackerId: t.id, timestamp: new Date(y, mo, da, h, mi).toISOString(), values: Object.fromEntries(Object.entries(it.values).map(([l, v]) => [id(l), v])) });
    }
    localStorage.setItem(key, JSON.stringify(d));
  }, items);
  await page.reload();
}

/** Gespeicherte Einträge mit Bezeichnungen statt Feld-IDs. */
async function stored(page: Page) {
  return page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick) ?? d.trackers[0];
    const label = (id: string) => t.fields.find((f: { id: string }) => f.id === id)?.label ?? id;
    return d.entries.map((e: { id: string; timestamp: string; values: Record<string, unknown> }) => ({
      id: e.id,
      timestamp: e.timestamp,
      values: Object.fromEntries(Object.entries(e.values).map(([k, v]) => [label(k), v])),
    }));
  });
}

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });

test('Nachfrage nach dem Essen nur heute, nicht beim Nachtragen eines Vortags', async ({ page }) => {
  await startDiary(page, '2026-12-02T15:00:00+01:00');
  await seed(page, [{ id: 'meal', at: [2026, 11, 2, 14, 0], values: { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Brot, Käse' } }]);
  await expect(page.locator('.followup-card')).toContainText('Brot, Käse');
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await expect(log(page).getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  await expect(page.locator('.followup-card')).toHaveCount(0);
});

test('Nachtragen behält den Tag: nach dem Bearbeiten, „Alle Felder“ und Zurück', async ({ page }) => {
  await startDiary(page, '2026-12-02T16:00:00+01:00');
  await seed(page, [{ id: 'gestern', at: [2026, 11, 1, 12, 0], values: { Kopfschmerz: 1 } }]);
  const title = page.locator('.today-head h1');
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await expect(title).toContainText('Dienstag');
  // Eintrag öffnen, speichern: zurück auf demselben Tag
  await page.locator('section.my-day .er-btn').first().click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(title).toContainText('Dienstag');
  await expect(log(page).getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  // Erzählen speichert immer „jetzt“ – beim Nachtragen nicht anbieten
  await expect(log(page).getByRole('button', { name: 'Erzählen' })).toHaveCount(0);
  // „Andere Uhrzeit oder alle Felder“ ist auf den gewählten Tag gestellt
  await log(page).getByRole('button', { name: /Andere Uhrzeit oder alle Felder/ }).click();
  await expect(page).toHaveURL(/at=2026-12-01/);
  await expect(page.locator('.quick-save button[type=submit]')).toContainText('1.12.');
  await page.goBack();
  await expect(title).toContainText('Dienstag');
  await page.getByRole('button', { name: 'Zurück zu heute' }).click();
  await expect(title).toContainText('Heute');
  await expect(log(page).getByRole('button', { name: 'Erzählen' })).toBeVisible();
});

test('Nachtragen: „zuletzt …“ zeigt nur Werte vor dem Zeitpunkt, nicht von später', async ({ page }) => {
  await startDiary(page, '2026-12-02T16:00:00+01:00');
  await seed(page, [
    { id: 'frueh', at: [2026, 11, 1, 7, 0], values: { 'Nase zu': 1 } },
    { id: 'heute-morgen', at: [2026, 11, 2, 9, 0], values: { 'Was ist passiert?': ['aufgestanden'], Schlafqualität: 4, 'Nase zu': 2 } },
    { id: 'heute-mittag', at: [2026, 11, 2, 13, 0], values: { Bauchschmerz: 0.5 } },
  ]);
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await log(page).getByRole('tab', { name: /Morgen/ }).click();
  const body = log(page).locator('.cp-body');
  await expect(body.locator('.cs-row', { hasText: 'Nase zu' })).toContainText('zuletzt 1 (07:00)');
  await expect(body).not.toContainText('09:00');
  await expect(body).not.toContainText('13:00');
});

test('Mittag nur mit Stimmung speichern; „Keine Beschwerden“ bleibt eine eigene Wahl', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await l.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  await expect(l.getByRole('button', { name: '✓ Keine Beschwerden' })).toBeVisible();
  await l.getByRole('button', { name: 'Nur Stimmung speichern' }).click();
  await expect(l.getByRole('tab', { name: /Mittag/ })).toContainText('✓ 13:00');
  const [e] = await stored(page);
  expect(e.values).toEqual({ 'Was ist passiert?': ['Mittags-Check'] });
});

test('Abend lässt sich mit „Wie war dein Tag insgesamt?“ allein speichern', async ({ page }) => {
  await startDiary(page, '2026-12-02T21:30:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const save = l.locator('.mc-save button[type=submit]');
  await expect(save).toBeDisabled();
  await l.getByRole('radio', { name: 'Wie war der Tag?: okay' }).click();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(l.getByRole('tab', { name: /Abend/ })).toContainText('✓ 21:30');
});

test('Mittag ändern zeigt dieselben Kacheln mit Stimmung, vorausgefüllt; „Bearbeiten“ bleibt in der Karte', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Mittag/ }).click();
  await l.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  const kopf = l.getByRole('button', { name: /^Kopfschmerz/ });
  for (let i = 0; i < 4; i++) await kopf.click();
  await l.getByRole('button', { name: /^Bauchschmerz/ }).click();
  await l.getByRole('button', { name: 'Speichern', exact: true }).click();
  // „Bearbeiten“ auf der Gespeichert-Karte: dieselben Kacheln, kein anderes Formular
  await l.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(page).not.toHaveURL(/\/entry\//);
  await expect(l.getByRole('button', { name: 'Kopfschmerz: stark' })).toBeVisible();
  await expect(l.getByRole('button', { name: 'Bauchschmerz: sehr leicht' })).toBeVisible();
  await expect(l.getByRole('radio', { name: 'Wie geht’s dir?: gut' })).toHaveAttribute('aria-checked', 'true');
  await expect(l.getByText('Seit wann – bis wann?')).toHaveCount(0);
  // Kopf abwählen (nach „stark“ wieder leer), speichern: derselbe Eintrag, Bauch bleibt
  await l.getByRole('button', { name: 'Kopfschmerz: stark' }).click();
  await l.getByRole('button', { name: 'Speichern', exact: true }).click();
  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  let list = await stored(page);
  expect(list).toHaveLength(1);
  expect(list[0].values).toEqual({ 'Was ist passiert?': ['Mittags-Check'], Bauchschmerz: 0.5 });
  // „Ändern“ beim erledigten Mittag: wieder dieselben Kacheln
  await l.getByRole('button', { name: 'Ändern' }).click();
  await expect(l.locator('.qc')).toBeVisible();
  await expect(l.getByRole('button', { name: 'Bauchschmerz: sehr leicht' })).toBeVisible();
  await expect(l.locator('.cs-row')).toHaveCount(0);
  await l.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(l.getByRole('button', { name: 'Ändern' })).toBeVisible();
  list = await stored(page);
  expect(list).toHaveLength(1);
});

test('Eine selbst gewählte Beschwerde bleibt als Kachel', async ({ page }) => {
  await startDiary(page, '2026-12-02T13:00:00+01:00');
  const l = log(page);
  await l.locator('.cp-chip', { hasText: 'Beschwerde' }).click();
  await l.getByRole('button', { name: '＋ Andere Beschwerde' }).click();
  await l.getByRole('searchbox', { name: 'Beschwerde suchen oder anlegen' }).fill('Schwind');
  await l.getByRole('button', { name: 'Schwindel', exact: true }).click();
  const tile = l.locator('.qc-tile', { hasText: 'Schwindel' });
  for (let i = 0; i < 3; i++) await tile.click();
  await expect(tile).toHaveAttribute('aria-label', 'Schwindel: mittel');
  await l.getByRole('button', { name: 'Speichern', exact: true }).click();
  await l.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.reload();
  await l.locator('.cp-chip', { hasText: 'Beschwerde' }).click();
  await expect(l.locator('.qc-tile', { hasText: 'Schwindel' })).toBeVisible();
});

test('Mein Tag: „1 früheren Eintrag zeigen“ in der Einzahl', async ({ page }) => {
  await startDiary(page, '2026-12-02T20:00:00+01:00');
  await seed(page, [8, 9, 10, 11, 12, 13, 14].map((h) => ({ id: `e${h}`, at: [2026, 11, 2, h, 0] as Seed['at'], values: { Müdigkeit: 1 } })));
  await expect(page.locator('section.my-day .show-more')).toHaveText('1 früheren Eintrag zeigen');
});

test('Morgen und Abend ohne vereinzelte Gruppen-Überschriften', async ({ page }) => {
  await startDiary(page, '2026-12-02T09:00:00+01:00');
  const l = log(page);
  await l.getByRole('tab', { name: /Morgen/ }).click();
  await expect(l.getByText('Wie fühlst du dich nach dem Aufstehen?')).toBeVisible();
  await expect(l.locator('.mc-group')).toHaveCount(0);
  await l.getByRole('tab', { name: /Abend/ }).click();
  await expect(l.getByText('Vor dem Schlafen noch etwas getrunken?')).toBeVisible();
  await expect(l.locator('.mc-group')).toHaveCount(0);
});

test('Nach Mitternacht: Gespeichert ohne fremdes Datum (zählt zum Tagebuch-Tag)', async ({ page }) => {
  await startDiary(page, '2026-12-03T01:00:00+01:00');
  await expect(page.locator('.today-head h1')).toContainText('2. Dezember');
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  await l.getByLabel('Wann hast du das Handy weggelegt?').fill('00:30');
  await l.locator('.mc-save button[type=submit]').click();
  const card = l.locator('.saved-card');
  await expect(card).toContainText('Gespeichert · 01:00');
  await expect(card).not.toContainText('3.12.2026');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/p3-nach-mitternacht.png`, fullPage: true });
});
