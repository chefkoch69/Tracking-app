import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

// D-039 K1–K5 – kleine Vorbelegungen. 390 und 375 px, feste Uhr, nur synthetische Daten.
// Fingertipps über tap() (Pixel 7: hasTouch), damit Chips wie auf dem Handy getroffen werden.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const actForm = (page: Page) => page.getByRole('form', { name: /^Aktivität (eintragen|ändern)$/ });
const noSideScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth);
const fieldIdOf = (page: Page, label: string) =>
  page.evaluate((l) => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick);
    return t.fields.find((f: { label: string }) => f.label === l).id as string;
  }, label);
/** Alle sichtbaren Knöpfe in `scope` sind mindestens 44 px hoch (große Tippflächen). */
const bigTargets = async (scope: Locator) => {
  for (const b of await scope.locator('button:visible').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
};
/** Fertige Aktivität direkt in den Speicher (wie gespeichert) */
const seedActivity = (page: Page, id: string, at: [number, number, number, number, number], activity: Record<string, unknown>) =>
  editData(
    page,
    (data, { tracker }, a) => {
      const [y, mo, da, h, mi] = a.at;
      data.entries.push({ id: a.id, trackerId: tracker.id, timestamp: new Date(y, mo, da, h, mi).toISOString(), values: {}, activity: a.activity });
    },
    { id, at, activity },
  );

/** Mittwoch, 02.12.2026, 15:02 Berlin */
const NOW = '2026-12-02T15:02:00+01:00';

for (const width of [390, 375]) {
  test.describe(`Vorbelegung K (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    // ---------- K1: Aktivität „bis …“ ----------

    test('K1: „bis …“ heute ohne Beginn – Ende jetzt, Beginn jetzt − letzte Dauer derselben Aktivität', async ({ page }) => {
      await startDiary(page, NOW);
      await seedActivity(page, 'walk1', [2026, 11, 1, 10, 0], { name: 'Spazieren', minutes: 45 });
      await page.reload();
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'Spazieren' }).tap();
      // Beginn unberührt (jetzt, abgerundet)
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('15:00');
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('15:02');
      // 15:02 − 45 Min = 14:17 → abgerundet 14:15 (wie die Dauer-Knöpfe)
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:15');
      await expect(f.locator('.act-until')).toContainText('= 47 Min');
      await bigTargets(f.locator('.act-until'));
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `vorbelegung-k1-bis-${width}`);
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Spazieren', minutes: 47 });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-02T14:15:00+01:00').toISOString());
    });

    test('K1: „bis …“ ohne frühere Dauer – Beginn jetzt − 30 Min', async ({ page }) => {
      await startDiary(page, NOW);
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'Radfahren' }).tap();
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:30');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('15:02');
    });

    test('K1: gewählter Beginn – „bis“ bleibt leer, bis man tippt; dann Beginn + 30 Min, ✕ leert; ohne Tipp keine Dauer', async ({ page }) => {
      await startDiary(page, NOW);
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'Radfahren' }).tap();
      await f.getByLabel('Wann ging es los?').fill('10:00');
      await f.getByRole('button', { name: 'bis …' }).tap();
      const until = f.getByLabel('bis', { exact: true });
      // nichts still gesetzt
      await expect(until).toHaveValue('');
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('10:00');
      await until.tap();
      await expect(until).toHaveValue('10:30');
      await f.getByRole('button', { name: 'Ende entfernen' }).tap();
      await expect(until).toHaveValue('');
      // ohne Tipp aufs Rad: gespeichert wird keine Dauer
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Radfahren' });
    });

    test('K1: früherer Tag – Rad „bis“ startet bei Beginn + letzter Dauer, nie bei jetzt', async ({ page }) => {
      await startDiary(page, NOW);
      await seedActivity(page, 'yoga1', [2026, 10, 28, 18, 0], { name: 'Yoga', minutes: 60 });
      await page.goto('/#/?d=2026-12-01');
      await page.reload();
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'Yoga' }).tap();
      await f.getByLabel('Wann ging es los?').fill('19:00');
      await f.getByRole('button', { name: 'bis …' }).tap();
      const until = f.getByLabel('bis', { exact: true });
      await expect(until).toHaveValue('');
      await until.tap();
      await expect(until).toHaveValue('20:00');
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Yoga', minutes: 60 });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-01T19:00:00+01:00').toISOString());
    });
  });
}
