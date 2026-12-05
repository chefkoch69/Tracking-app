import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

// D-030 Aktivität eintragen – 390 und 375 px, feste Uhr (02.12.2026, 15 Uhr Berlin), nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const form = (page: Page) => page.getByRole('form', { name: /^Aktivität (eintragen|ändern)$/ });
const noSideScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth);
const fieldIdOf = (page: Page, label: string) =>
  page.evaluate((l) => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick);
    return t.fields.find((f: { label: string }) => f.label === l).id as string;
  }, label);
const openActivity = async (page: Page) => {
  await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
  await expect(form(page)).toBeVisible();
};
/** Eine fertige Aktivität direkt in den Speicher (wie gespeichert) */
const seedActivity = (page: Page, id: string, at: [number, number, number, number, number], activity: Record<string, unknown>) =>
  editData(
    page,
    (data, { tracker, fieldId }, a) => {
      const [y, mo, da, h, mi] = a.at;
      data.entries.push({ id: a.id, trackerId: tracker.id, timestamp: new Date(y, mo, da, h, mi).toISOString(), values: { [fieldId('Was ist passiert?')]: ['Bewegung'] }, activity: a.activity });
    },
    { id, at, activity },
  );

for (const width of [390, 375]) {
  test.describe(`Aktivität (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Skifahren 10:00, 3 Std, anstrengend, draußen, mit Notiz', async ({ page }) => {
      await startDiary(page);
      // „Aktivität“ ist das erste Zwischendurch-Feld
      await expect(log(page).locator('.cp-extra button').first()).toHaveText(/Aktivität/);
      await openActivity(page);
      const f = form(page);
      await f.getByRole('button', { name: 'Skifahren' }).click();
      await f.getByLabel('Wann ging es los?').fill('10:00');
      await f.getByRole('button', { name: '3 Std', exact: true }).click();
      await f.getByRole('radio', { name: 'Wie anstrengend?: anstrengend' }).click();
      await f.getByRole('button', { name: 'draußen' }).click();
      await f.getByRole('button', { name: 'Notiz zur Aktivität hinzufügen' }).click();
      await f.getByLabel('Notiz zur Aktivität').fill('Neuschnee, viel Sonne');
      // große Tippflächen, nichts ragt seitlich heraus
      for (const b of await f.locator('.act-name, .act-chip').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `aktivitaet-form-${width}`);
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();

      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor', note: 'Neuschnee, viel Sonne' });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-02T10:00:00+01:00').toISOString());
      expect(e.values[await fieldIdOf(page, 'Was ist passiert?')]).toEqual(['Bewegung']);
      await expect(log(page).locator('.saved-hint')).toContainText('Skifahren · 3 Std · anstrengend · draußen');
      await expect(page.locator('section.my-day')).toContainText('Skifahren · 3 Std');
    });

    test('Eigene Aktivität „Langlauf“ steht beim nächsten Mal vorne', async ({ page }) => {
      await startDiary(page);
      await openActivity(page);
      const f = form(page);
      await f.getByRole('button', { name: '＋ Eigenes' }).click();
      await f.getByLabel('Eigene Aktivität').fill('langlauf');
      await f.getByRole('button', { name: 'Übernehmen' }).click();
      await expect(f.getByRole('button', { name: 'Langlauf', pressed: true })).toBeVisible();
      await f.getByLabel('Wann ging es los?').fill('09:00');
      await f.getByRole('button', { name: '1 Std', exact: true }).click();
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Langlauf', minutes: 60 });
      // keine Bewegung aus der Liste bekannt: „Was ist passiert?“ bleibt leer
      expect(e.values).toEqual({});
      await log(page).locator('.cp-done').getByRole('button', { name: 'Fertig' }).click();
      await openActivity(page);
      await expect(form(page).locator('.act-name').first()).toHaveText(/Langlauf/);
    });

    test('Nach dem Skifahren eintragen: 3 Std ohne Uhrzeit = von 12:00 bis jetzt (T6)', async ({ page }) => {
      await startDiary(page);
      await openActivity(page);
      const f = form(page);
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('15:00');
      await f.getByRole('button', { name: 'Skifahren' }).click();
      await f.getByRole('button', { name: '3 Std', exact: true }).click();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('12:00');
      await expect(f.locator('.act-span')).toHaveText('von 12:00 bis 15:00');
      await shot(page, `aktivitaet-bis-jetzt-${width}`);
      // Beginn von Hand später: Hinweis, dass das Ende in der Zukunft liegt (speichern geht trotzdem)
      await f.getByLabel('Wann ging es los?').fill('14:00');
      await expect(f.locator('.act-span.warn')).toContainText('von 14:00 bis 17:00 – das liegt noch in der Zukunft');
      await f.getByLabel('Wann ging es los?').fill('12:00');
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Skifahren', minutes: 180 });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-02T12:00:00+01:00').toISOString());
    });

    test('„läuft noch“: Leiste über dem Eintragen, „Beenden“ setzt die Dauer', async ({ page }) => {
      await startDiary(page);
      await openActivity(page);
      const f = form(page);
      await f.getByRole('button', { name: 'Spazieren' }).click();
      await f.getByLabel('Wann ging es los?').fill('13:30');
      await f.getByRole('button', { name: 'läuft noch' }).click();
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      expect((await stored(page)).entries.at(-1).activity).toEqual({ name: 'Spazieren', ongoing: true });
      const bar = page.getByRole('region', { name: 'Läuft gerade' });
      await expect(bar).toContainText('Spazieren läuft seit 13:30');
      await expect(bar).toContainText('1½ Std');
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `aktivitaet-laeuft-${width}`);
      const end = bar.getByRole('button', { name: 'Beenden' });
      expect((await end.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await end.click();
      // HEUTE-6: an derselben Stelle „✓ Spazieren beendet · 1½ Std · Rückgängig“; R-4: weg erst beim Verlassen der Seite (oder weggerollt)
      await expect(bar.getByRole('status')).toContainText('Spazieren beendet · 1½ Std');
      await expect(bar.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
      expect((await stored(page)).entries.at(-1).activity).toEqual({ name: 'Spazieren', minutes: 90 });
      await page.getByRole('link', { name: 'Verlauf' }).last().click();
      await page.getByRole('link', { name: 'Heute' }).last().click();
      await expect(page.locator('section.composer')).toBeVisible();
      await expect(bar).toHaveCount(0);
    });

    test('„Beenden“ im Formular behält Notiz und Anstrengung (B1)', async ({ page }) => {
      await startDiary(page);
      await seedActivity(page, 'run1', [2026, 11, 2, 10, 0], { name: 'Skifahren', ongoing: true });
      await page.reload();
      const bar = page.getByRole('region', { name: 'Läuft gerade' });
      await bar.getByRole('button', { name: /Skifahren läuft seit 10:00/ }).click();
      const f = form(page);
      await expect(f).toHaveAccessibleName('Aktivität ändern');
      await f.getByRole('radio', { name: 'Wie anstrengend?: anstrengend' }).click();
      await f.getByRole('button', { name: 'Notiz zur Aktivität hinzufügen' }).click();
      await f.getByLabel('Notiz zur Aktivität').fill('Neuschnee');
      await f.getByRole('button', { name: 'Beenden' }).click();
      const e = (await stored(page)).entries.find((x: { id: string }) => x.id === 'run1');
      expect(e.activity).toEqual({ name: 'Skifahren', minutes: 300, effort: 'hard', note: 'Neuschnee' });
      await expect(bar).toHaveCount(0);
      await expect(page.locator('section.my-day')).toContainText('Neuschnee');
    });

    test('Nachtragen gestern: Tag bleibt, „läuft noch“ gibt es nicht; „bis 01:00“ ab 22:00 = 3 Std', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/?d=2026-12-01');
      await openActivity(page);
      const f = form(page);
      // früherer Tag: Beginn leer (D-039 (4), kein erfundenes 12:00), kein „läuft noch“
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('');
      await expect(f.getByRole('button', { name: 'läuft noch' })).toHaveCount(0);
      await f.getByRole('button', { name: 'Radfahren' }).click();
      await f.getByLabel('Wann ging es los?').fill('22:00');
      await f.getByRole('button', { name: 'bis …' }).click();
      // Ende vor dem Beginn am selben Tag: Hinweis statt Speichern
      await f.getByLabel('bis', { exact: true }).fill('21:00');
      await expect(f.locator('.act-err')).toHaveText('Ende liegt vor dem Beginn');
      await f.getByLabel('bis', { exact: true }).fill('01:00');
      await expect(f.locator('.act-until')).toContainText('= 3 Std');
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Radfahren', minutes: 180 });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-01T22:00:00+01:00').toISOString());
    });

    test('Ohne Namen: freundlicher Hinweis, nichts gespeichert', async ({ page }) => {
      await startDiary(page);
      const before = (await stored(page)).entries.length;
      await openActivity(page);
      await form(page).getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(form(page).locator('.act-err')).toHaveText('Bitte wähle, was du gemacht hast');
      expect((await stored(page)).entries.length).toBe(before);
    });

    test('Zeile in „Mein Tag“ öffnet das Fenster: ändern und löschen; Verlauf zeigt die Aktivität', async ({ page }) => {
      await startDiary(page);
      await seedActivity(page, 'ski', [2026, 11, 2, 10, 0], { name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor' });
      await page.reload();
      const row = page.locator('section.my-day .entry-row', { hasText: 'Skifahren' });
      await row.getByRole('button').click();
      const sheet = page.getByRole('dialog', { name: 'Skifahren' });
      await expect(sheet.getByLabel('Wann ging es los?')).toHaveValue('10:00');
      await expect(sheet.getByRole('button', { name: '3 Std', pressed: true })).toBeVisible();
      for (const b of await sheet.locator('.mc-save .btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await shot(page, `aktivitaet-fenster-${width}`);
      await sheet.getByRole('button', { name: '2 Std', exact: true }).click();
      await sheet.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(sheet).toHaveCount(0);
      const e = (await stored(page)).entries.find((x: { id: string }) => x.id === 'ski');
      expect(e.activity).toEqual({ name: 'Skifahren', minutes: 120, effort: 'hard', place: 'outdoor' });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-02T10:00:00+01:00').toISOString());

      // Verlauf: Tagessatz mit Aktivität (D-037), nicht „ohne Beschwerden“
      await page.getByRole('link', { name: 'Verlauf' }).click();
      const act = page.getByRole('region', { name: 'Letzte Tage' }).locator('.vl-sentence').first();
      await expect(act).toContainText('2 Std Skifahren');
      await expect(act).not.toContainText('ohne Beschwerden');
      await page.getByRole('link', { name: 'Heute' }).click();

      // Löschen mit Rückfrage
      await page.locator('section.my-day .entry-row', { hasText: 'Skifahren' }).getByRole('button').click();
      await page.getByRole('dialog', { name: 'Skifahren' }).getByRole('button', { name: 'Löschen' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
      await expect(page.getByRole('dialog', { name: 'Skifahren' })).toHaveCount(0);
      expect((await stored(page)).entries.find((x: { id: string }) => x.id === 'ski')).toBeUndefined();
    });
  });
}
