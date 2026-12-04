import { expect, test, type Page } from '@playwright/test';
import { editData, seed, shot, startDiary, stored } from './helpers';

// D-031 Notiz je Beschwerde – 390 und 375 px, feste Uhr (02.12.2026, 15 Uhr), nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
const noSideScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth);
/** Feld-ID im Schnell-Formular */
const fieldIdOf = (page: Page, label: string) =>
  page.evaluate((l) => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick);
    return t.fields.find((f: { label: string }) => f.label === l).id as string;
  }, label);

for (const width of [390, 375]) {
  test.describe(`Notiz je Beschwerde (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Mittag › Kopf › ＋ Notiz › Speichern: gespeichert und in „Mein Tag“ sichtbar', async ({ page }) => {
      await startDiary(page, '2026-12-02T13:00:00+01:00');
      const l = log(page);
      await l.getByRole('tab', { name: /Mittag/ }).click();
      await l.getByRole('button', { name: 'Kopfschmerz', exact: true }).click();
      const add = l.getByRole('button', { name: 'Notiz zu Kopfschmerz hinzufügen' });
      await expect(add).toBeVisible();
      // T1: die Seite rollt nicht von selbst; liegt die Zeile unter der Speichern-Leiste, führt nach einer
      // Pause „↓ Kopf genauer · ＋ Notiz“ dorthin. Die Zeile bleibt beim Öffnen an ihrem Platz (D-033).
      const peek = l.locator('.qc-peek');
      await page.waitForTimeout(1100);
      if (await peek.isVisible()) {
        await peek.click();
        await page.waitForTimeout(700);
      }
      let before = Number.NaN;
      await expect
        .poll(async () => {
          const y = (await add.boundingBox())!.y;
          const still = Math.abs(y - before) < 1;
          before = y;
          return still;
        }, { intervals: [1200, 300, 300] })
        .toBe(true);
      await add.click();
      const area = l.getByLabel('Notiz zu Kopfschmerz');
      await expect(area).toBeFocused();
      // Das Textfeld öffnet an der Stelle der Zeile; liegt sein „Fertig“ sonst unter der Speichern-Leiste,
      // rollt die Seite nur so weit, dass es darüber steht (EINTRAG-4, D-033 Regel 2) – nie nach unten.
      await page.waitForTimeout(500);
      expect((await area.boundingBox())!.y - before).toBeLessThanOrEqual(8);
      expect((await area.boundingBox())!.y).toBeGreaterThanOrEqual(0);
      const doneBox = (await l.locator('.note-line .nl-done').boundingBox())!;
      expect(doneBox.y + doneBox.height).toBeLessThanOrEqual((await l.locator('.mc-save').boundingBox())!.y + 1);
      await area.fill('beim Bücken schlimmer');
      await shot(page, `notiz-mittag-${width}`);
      await l.locator('.note-line').getByRole('button', { name: 'Fertig' }).click();
      await expect(l.locator('.note-line .nl-text')).toHaveText('„beim Bücken schlimmer“');
      expect(await noSideScroll(page)).toBe(true);
      await l.getByRole('button', { name: /^Speichern/ }).click();
      const kopf = await fieldIdOf(page, 'Kopfschmerz');
      const e = (await stored(page)).entries.at(-1);
      expect(e.values[kopf]).toBe(0.5);
      expect(e.symptomDetails[kopf]).toEqual({ note: 'beim Bücken schlimmer' });
      await expect(page.locator('section.my-day')).toContainText('„beim Bücken schlimmer“');
    });

    test('Morgen › Kälteempfinden leicht › ＋ Notiz: auch ohne „Fertig“ gespeichert; genauere Angaben behalten die Notiz', async ({ page }) => {
      await startDiary(page, '2026-12-02T08:00:00+01:00');
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      await l.getByRole('radio', { name: 'Kälteempfinden: leicht' }).click();
      await l.getByRole('button', { name: 'Notiz zu Kälteempfinden hinzufügen' }).click();
      await l.getByLabel('Notiz zu Kälteempfinden').fill('vor allem die Zehen');
      // genauer: Verlauf wählen – die Notiz bleibt (AnamnesisEditor reicht sie durch)
      await l.getByRole('button', { name: /Kälteempfinden genauer/ }).click();
      await l.getByRole('group', { name: 'Verlauf' }).getByRole('button', { name: 'kommt und geht' }).click();
      await l.locator('.mc-save button[type=submit]').click();
      const kalt = await fieldIdOf(page, 'Kälteempfinden');
      const e = (await stored(page)).entries.at(-1);
      expect(e.symptomDetails[kalt]).toEqual({ pattern: 'episodes', note: 'vor allem die Zehen' });
    });

    test('Körper › Knie › Schmerz › Stärke › ＋ Notiz ohne „Mehr Angaben“', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/body?r=knie-l&f=schmerz');
      const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
      await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
      await flow.getByRole('button', { name: '5', exact: true }).click();
      await expect(flow.locator('.bfl-more')).toHaveCount(0);
      await flow.getByRole('button', { name: /^Notiz zu Knie links · Schmerz hinzufügen/ }).click();
      await flow.getByLabel(/^Notiz zu Knie links/).fill('beim Treppensteigen');
      await shot(page, `notiz-koerper-${width}`);
      // unter „Mehr Angaben“ steht nur noch „Schub“ (kein zweites Notizfeld)
      await flow.locator('.bfl-more-toggle').click();
      await expect(flow.locator('.bfl-sec summary', { hasText: 'Schub' })).toHaveCount(1);
      await expect(flow.locator('.bfl-sec summary', { hasText: 'Notiz' })).toHaveCount(0);
      await expect(flow.locator('.bfl-more-count')).toHaveCount(0);
      await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
      const o = (await stored(page)).entries.at(-1).body[0];
      expect(o).toMatchObject({ region: 'knie-l', feature: 'schmerz', score: 5, note: 'beim Treppensteigen' });
    });

    test('Heute › Beschwerden: Zeile antippen → Notiz ergänzen; Verlauf › Streifen › Notiz ändern', async ({ page }) => {
      await startDiary(page);
      await seed(page, [
        { id: 'k1', at: [2026, 11, 2, 9, 30], values: { Kopfschmerz: 1 } },
        { id: 'k2', at: [2026, 11, 2, 14, 5], values: { Kopfschmerz: 2 } },
      ]);
      const row = page.locator('.tw-symptoms .tw-row', { hasText: 'Kopfschmerz' });
      await expect(row).toContainText('＋ Notiz');
      expect((await row.locator('button').boundingBox())!.height).toBeGreaterThanOrEqual(48);
      await row.locator('button').click();
      const sheet = page.getByRole('dialog', { name: /^Kopfschmerz · / });
      await expect(sheet.locator('.cn-item')).toHaveCount(2);
      await expect(sheet.locator('.cn-item').first()).toContainText('09:30');
      await sheet.getByRole('button', { name: 'Notiz um 14:05 hinzufügen' }).click();
      await sheet.getByLabel('Notiz um 14:05').fill('hinter den Augen');
      await shot(page, `notiz-fenster-${width}`);
      // EINTRAG-11/HEUTE-10: außerhalb eines Formulars heißt die Taste „Notiz speichern“ und bestätigt kurz
      await expect(sheet.locator('.nl-foot')).toContainText('Wird auch beim Schließen gespeichert');
      await sheet.locator('.note-line').getByRole('button', { name: 'Notiz speichern' }).click();
      await expect(sheet.getByRole('status').filter({ hasText: '✓ gespeichert' })).toBeVisible();
      const kopf = await fieldIdOf(page, 'Kopfschmerz');
      const k2 = (await stored(page)).entries.find((e: { id: string }) => e.id === 'k2');
      expect(k2.symptomDetails[kopf].note).toBe('hinter den Augen');
      await sheet.locator('.sheet-foot').getByRole('button', { name: 'Fertig' }).click();
      await expect(row).toContainText('„hinter den Augen“');
      expect(await noSideScroll(page)).toBe(true);

      // Verlauf › Streifen › Einträge › Notiz
      await page.getByRole('link', { name: 'Verlauf' }).click();
      await page.getByRole('region', { name: 'Beschwerden' }).locator('.vl-strip', { hasText: 'Kopfschmerz' }).click();
      const vs = page.getByRole('dialog', { name: 'Kopfschmerz' });
      await expect(vs.locator('.vl-moments li').first()).toContainText('„hinter den Augen“');
      await vs.locator('.vl-moments li').first().getByRole('button', { name: /^Notiz ändern/ }).click();
      const area = vs.getByLabel(/^Notiz zu Heute/);
      await expect(area).toHaveValue('hinter den Augen');
      await area.fill('hinter den Augen, pochend');
      await vs.locator('.note-line').getByRole('button', { name: 'Notiz speichern' }).click();
      await expect(vs.locator('.vl-moments li').first()).toContainText('„hinter den Augen, pochend“');
      const k2b = (await stored(page)).entries.find((e: { id: string }) => e.id === 'k2');
      expect(k2b.symptomDetails[kopf].note).toBe('hinter den Augen, pochend');
      expect(await noSideScroll(page)).toBe(true);

      // B2: ohne „Fertig“ – andere Zeile öffnen, dann das Blatt schließen: beide Texte bleiben
      await vs.locator('.vl-moments li').first().getByRole('button', { name: /^Notiz ändern/ }).click();
      await vs.getByLabel(/^Notiz zu Heute/).fill('pochend, links');
      await vs.locator('.vl-moments li').nth(1).getByRole('button', { name: /^Notiz hinzufügen/ }).click();
      await vs.getByLabel(/^Notiz zu Heute/).fill('morgens dumpf');
      await vs.getByRole('button', { name: 'Schließen' }).click();
      await expect(vs).toHaveCount(0);
      const after = (await stored(page)).entries;
      expect(after.find((e: { id: string }) => e.id === 'k2').symptomDetails[kopf].note).toBe('pochend, links');
      expect(after.find((e: { id: string }) => e.id === 'k1').symptomDetails[kopf].note).toBe('morgens dumpf');
      await page.getByRole('region', { name: 'Beschwerden' }).locator('.vl-strip', { hasText: 'Kopfschmerz' }).click();
      await expect(vs.locator('.vl-moments li').first()).toContainText('„pochend, links“');
      await expect(vs.locator('.vl-moments li').nth(1)).toContainText('„morgens dumpf“');
    });

    test('Beschwerde beim Ändern auf „keine“: ihre Notiz fällt weg', async ({ page }) => {
      await startDiary(page, '2026-12-02T13:30:00+01:00');
      await editData(page, (data, { tracker, fieldId }) => {
        data.entries.push({
          id: 'mid', trackerId: tracker.id, timestamp: new Date(2026, 11, 2, 13, 0).toISOString(),
          values: { [fieldId('Was ist passiert?')]: ['Mittags-Check'], [fieldId('Kopfschmerz')]: 1, [fieldId('Übelkeit')]: 1 },
          symptomDetails: { [fieldId('Kopfschmerz')]: { note: 'drückend' }, [fieldId('Übelkeit')]: { note: 'nach dem Essen' } },
        });
      });
      await page.reload();
      const l = log(page);
      await l.getByRole('tab', { name: /Mittag/ }).click();
      await l.getByRole('button', { name: 'Ändern' }).click();
      await expect(l.locator('.note-line .nl-text', { hasText: 'drückend' })).toBeVisible();
      // Kopf: bis „stark“ und darüber hinaus tippen = abgewählt
      const tile = l.getByRole('button', { name: /^Kopfschmerz/ });
      for (let i = 0; i < 3; i++) await tile.click();
      await expect(tile).toHaveAttribute('aria-label', 'Kopfschmerz');
      await l.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.find((x: { id: string }) => x.id === 'mid');
      const [kopf, uebel] = [await fieldIdOf(page, 'Kopfschmerz'), await fieldIdOf(page, 'Übelkeit')];
      expect(e.values[kopf]).toBeUndefined();
      expect(e.symptomDetails[kopf]).toBeUndefined();
      expect(e.symptomDetails[uebel]).toEqual({ note: 'nach dem Essen' });
    });
  });
}

test('Notiz-Zeile im dunklen Design lesbar (Kontrast der Schrift)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await startDiary(page);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await seed(page, [{ id: 'k1', at: [2026, 11, 2, 9, 30], values: { Kopfschmerz: 1 } }]);
  await editData(page, (data, { fieldId }) => {
    data.entries[0].symptomDetails = { [fieldId('Kopfschmerz')]: { note: 'drückend' } };
  });
  await page.reload();
  const note = page.locator('.tw-row-note').first();
  await expect(note).toHaveText('„drückend“');
  const [fg, bg] = await note.evaluate((el) => {
    const c = getComputedStyle(el).color;
    let n: Element | null = el;
    let b = 'rgba(0, 0, 0, 0)';
    while (n && (b === 'rgba(0, 0, 0, 0)' || b === 'transparent')) {
      b = getComputedStyle(n).backgroundColor;
      n = n.parentElement;
    }
    return [c, b];
  });
  expect(fg).not.toBe(bg);
  await shot(page, 'notiz-dunkel');
});
