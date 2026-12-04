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
  });
}
