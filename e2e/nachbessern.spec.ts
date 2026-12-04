import { expect, test, type Page } from '@playwright/test';
import { editData, startDiary, stored } from './helpers';

/**
 * NACHBESSERN (Prüfrunde 1 zu PR #74) – 390 und 375 px, feste Uhr, nur synthetische Daten.
 */

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const tab = (page: Page, name: RegExp) => log(page).getByRole('tab', { name });
const toHistoryAndBack = async (page: Page) => {
  await page.getByRole('link', { name: 'Verlauf' }).last().click();
  await expect(page).toHaveURL(/#\/data/);
  await page.getByRole('link', { name: 'Heute' }).last().click();
  await expect(log(page)).toBeVisible();
};

for (const width of [390, 375]) {
  test.describe(`NACHBESSERN (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('R-1: nach dem Morgen wählt „Heute“ mittags wieder Mittag, abends Abend', async ({ page }) => {
      await startDiary(page, '2026-12-02T07:30:00+01:00');
      const l = log(page);
      await expect(tab(page, /Morgen/)).toHaveAttribute('aria-selected', 'true');
      await l.getByRole('radiogroup', { name: 'Befinden beim Aufstehen' }).getByRole('radio', { name: /gut$/ }).first().dispatchEvent('click');
      await l.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first().dispatchEvent('click');
      await expect(tab(page, /Morgen/)).toContainText('✓ 07:30');

      // 12:30: Verlauf und zurück → der nächste offene Moment, nicht der erledigte Morgen
      await page.clock.setFixedTime(new Date('2026-12-02T12:30:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      await expect(l).not.toContainText('Morgen heute um 07:30 eingetragen');

      // nur „Aktivität“ angetippt, nichts angefangen → bleibt nicht hängen
      await l.locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      await page.clock.setFixedTime(new Date('2026-12-02T20:30:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Abend/)).toHaveAttribute('aria-selected', 'true');
    });

    test('R-2: Chip nach „＋ Eigenes“ gewinnt – beim Eintragen und beim Ändern', async ({ page }) => {
      await startDiary(page);
      const l = log(page);
      await l.locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await f.getByRole('button', { name: '＋ Eigenes' }).click();
      await f.getByLabel('Eigene Aktivität').fill('Langl');
      await f.getByRole('button', { name: 'Skifahren' }).click();
      await expect(f.getByRole('button', { name: 'Skifahren' })).toHaveAttribute('aria-pressed', 'true');
      await expect(f.getByLabel('Eigene Aktivität')).toHaveCount(0);
      await f.getByRole('button', { name: '1 Std', exact: true }).click();
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Skifahren', minutes: 60 });

      // Ändern: wieder „＋ Eigenes“ angefangen, dann doch „Spazieren“
      await editData(page, (data) => {
        data.entries.at(-1).activity = { name: 'Skifahren', minutes: 60 };
      });
      await page.reload();
      await page.locator('section.my-day').getByText('Skifahren · 1 Std').first().click();
      const g = page.getByRole('form', { name: 'Aktivität ändern' });
      await g.getByRole('button', { name: '＋ Eigenes' }).click();
      await g.getByLabel('Eigene Aktivität').fill('Rodeln');
      // während getippt wird, ist kein Chip mehr gewählt (das Getippte zählt)
      await expect(g.locator('.act-name.on')).toHaveCount(0);
      await g.getByRole('button', { name: 'Spazieren' }).click();
      await g.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect.poll(async () => (await stored(page)).entries.at(-1).activity.name).toBe('Spazieren');
    });
  });
}
