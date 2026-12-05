import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/**
 * R5-17 / D-035: Jede Bewertung läuft links gut (grün) → rechts schlecht (rot), DOM-Reihenfolge = Anzeige.
 * Dazu der Gewöhnungs-Hinweis, das Wort nach dem Speichern, Wirkungen (D-036) und der Tagessatz (D-037).
 * Nur synthetische Daten, Handy-Ansicht 390 und 375 px.
 */

const GREEN = '#4faf92';
const RED = '#e06a78';
const NEUTRAL = '#7a86a8';

/** Jede sichtbare Skala-Reihe: erste Taste grün, letzte rot, von links nach rechts in DOM-Reihenfolge. */
async function expectGoodLeft(scope: Locator | Page) {
  const rows = scope.locator('.lv-row');
  const n = await rows.count();
  let checked = 0;
  for (let i = 0; i < n; i++) {
    const row = rows.nth(i);
    if (!(await row.isVisible())) continue;
    const info = await row.evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>('.lv-btn')].map((b) => ({ c: b.style.getPropertyValue('--lv').trim().toLowerCase(), x: b.getBoundingClientRect().left, y: b.getBoundingClientRect().top })),
    );
    if (info.length < 2 || info.every((b) => b.c === NEUTRAL)) continue;
    const name = (await row.getAttribute('aria-label')) ?? `Reihe ${i}`;
    expect(info[0].c, `${name}: links`).toBe(GREEN);
    expect(info[info.length - 1].c, `${name}: rechts`).toBe(RED);
    // VoiceOver liest in derselben Reihenfolge wie angezeigt: jede Taste rechts von (oder unter) der vorigen
    for (let k = 1; k < info.length; k++) expect(info[k].x > info[k - 1].x || info[k].y > info[k - 1].y + 4, `${name}: Taste ${k}`).toBe(true);
    checked++;
  }
  return checked;
}

for (const width of [390, 375]) {
  test.describe(`D-035 gut links (${width} px)`, () => {
    test.use({ viewport: { width, height: width === 375 ? 812 : 844 } });

    test('Morgen, Mittag, Abend: Beschwerden „keine … stark“, Befinden „sehr gut … sehr schlecht“, Wörter unter den Tasten', async ({ page }) => {
      await startDiary(page);
      const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });

      await log.getByRole('tab', { name: /Morgen/ }).click();
      const kopf = log.getByRole('radiogroup', { name: 'Kopfschmerz', exact: true });
      await expect(kopf.getByRole('radio').first()).toHaveAccessibleName('Kopfschmerz: keine');
      await expect(kopf.getByRole('radio').last()).toHaveAccessibleName('Kopfschmerz: stark');
      const names = async (g: Locator) => (await g.getByRole('radio').all()).map(async (r) => (await r.getAttribute('aria-label'))!.split(': ')[1]);
      expect(await Promise.all(await names(kopf))).toEqual(['keine', 'sehr leicht', 'leicht', 'mittel', 'stark']);
      // kleine Tasten: die Wörter an den Enden stehen darunter
      await expect(log.locator('.cs-row', { has: page.locator('[role=radiogroup][aria-label="Kopfschmerz"]') }).locator('.cs-ends span')).toHaveText(['keine', 'stark']);
      const wake = log.getByRole('radiogroup', { name: 'Befinden beim Aufstehen' });
      expect(await Promise.all(await names(wake))).toEqual(['sehr gut', 'gut', 'okay', 'schlecht', 'sehr schlecht']);
      expect(await expectGoodLeft(log)).toBeGreaterThanOrEqual(4);
      await shot(page, `richtung-morgen-${width}`);

      await log.getByRole('tab', { name: /Mittag/ }).click();
      const mood = log.getByRole('radiogroup', { name: 'Wie geht’s dir?' });
      await expect(mood.locator('.lv-btn small')).toHaveText(['sehr gut', 'gut', 'okay', 'schlecht', 'sehr schlecht']);
      expect(await expectGoodLeft(log)).toBeGreaterThanOrEqual(1);

      await log.getByRole('tab', { name: /Abend/ }).click();
      expect(await expectGoodLeft(log)).toBeGreaterThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test('Körper: Stärke 0 links, 10 rechts', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/body?r=knie-r');
      await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
      await page.getByRole('button', { name: 'Schmerz', exact: true }).first().click();
      const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
      const keys = flow.getByRole('group', { name: 'Stärke von 0 bis 10' }).getByRole('button');
      await expect(keys).toHaveText(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((n) => new RegExp(`^${n}`)));
      await expect(keys.first()).toHaveAccessibleName('0 – keine');
      await expect(keys.last()).toHaveAccessibleName('10 – sehr stark');
      const [first, last] = [(await keys.first().boundingBox())!, (await keys.last().boundingBox())!];
      // zwei Zeilen (6 + 5): 10 steht unten rechts von 0
      expect(last.y > first.y || last.x > first.x).toBe(true);
      await shot(page, `richtung-koerper-${width}`);
    });

    test('Hinweis „Neu: gut links, schlecht rechts“: sichtbar, [Verstanden], nach neu Laden weg', async ({ page }) => {
      await startDiary(page);
      const hint = page.getByRole('note', { name: 'Neu: gut links, schlecht rechts' });
      await expect(hint).toBeVisible();
      await expect(hint).toContainText('gut links, schlecht rechts');
      const ok = hint.getByRole('button', { name: 'Verstanden' });
      expect((await ok.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await shot(page, `richtung-hinweis-${width}`);
      await ok.click();
      await expect(hint).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('region', { name: 'Eintragen mit Uhrzeit' })).toBeVisible();
      await expect(hint).toHaveCount(0);
    });

    test('Hinweis verschwindet von selbst nach dem 3. Mal', async ({ page }) => {
      await startDiary(page); // 1.
      const hint = page.getByRole('note', { name: 'Neu: gut links, schlecht rechts' });
      await expect(hint).toBeVisible();
      for (let i = 2; i <= 3; i++) {
        await page.reload();
        await expect(hint, `${i}. Mal`).toBeVisible();
      }
      await page.reload();
      await expect(page.getByRole('region', { name: 'Eintragen mit Uhrzeit' })).toBeVisible();
      await expect(hint).toHaveCount(0);
      // nichts davon in den gespeicherten Daten
      expect(JSON.stringify(await stored(page))).not.toContain('hinweis');
    });

    test('„stark“ tippen und speichern: der Hinweis zeigt „stark“, gespeichert ist 3', async ({ page }) => {
      await startDiary(page);
      const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
      await log.getByRole('tab', { name: /Morgen/ }).click();
      await log.getByRole('radiogroup', { name: 'Kopfschmerz', exact: true }).getByRole('radio', { name: 'Kopfschmerz: stark' }).dispatchEvent('click');
      await expect(log.getByRole('radio', { name: 'Kopfschmerz: stark' })).toHaveAttribute('aria-checked', 'true');
      await log.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first().dispatchEvent('click');
      const saved = log.getByRole('status');
      await expect(saved).toContainText('Gespeichert');
      await expect(saved).toContainText('Kopfschmerz: stark ✓');
      await shot(page, `richtung-gespeichert-${width}`);
      const d = await stored(page);
      const kopfId = d.trackers[0].fields.find((f: { label: string }) => f.label === 'Kopfschmerz').id;
      expect(d.entries.at(-1).values[kopfId]).toBe(3);
    });

    test('Verlauf: 7 letzte Tage, je mit Satz, nichts abgeschnitten', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker: t, fieldId: id }) => {
        const at = (o: number, h: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(h, 0, 0, 0); return x.toISOString(); };
        const key = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
        data.entries = [];
        data.days = {};
        data.health = {};
        for (let o = 0; o < 9; o++) {
          if (o === 4) continue; // eine Lücke
          data.days[key(o)] = { date: key(o), mood: 1 + (o % 5), sleepHours: o % 2 ? 5 : 7.5 };
          data.entries.push({ id: `m${o}`, trackerId: t.id, timestamp: at(o, 8), values: { [id('Bauchschmerz')]: 0, [id('Müdigkeit')]: o % 2 } });
          data.entries.push({ id: `n${o}`, trackerId: t.id, timestamp: at(o, 13), values: { [id('Bauchschmerz')]: (o % 4) as number, [id('Müdigkeit')]: o % 2 } });
          if (o !== 6) data.entries.push({ id: `a${o}`, trackerId: t.id, timestamp: at(o, 19), values: { [id('Bauchschmerz')]: 0, [id('Müdigkeit')]: o % 2 } });
          if (o === 2) data.entries.push({ id: 'ski', trackerId: t.id, timestamp: at(o, 10), values: {}, activity: { name: 'Skifahren', minutes: 120 } });
        }
      });
      await page.goto('/#/data');
      await page.reload();
      const recent = page.getByRole('region', { name: 'Letzte Tage' });
      const rows = recent.locator('.vl-day');
      await expect(rows).toHaveCount(7);
      await expect(rows.first().locator('.vl-top b')).toHaveText('Heute');
      await expect(recent.locator('.vl-sentence')).toHaveCount(7);
      await expect(rows.nth(4).locator('.vl-sentence')).toHaveText('Keine Einträge.');
      // vorgestern: Bauch mittags mittel, abends wieder keine → „abends besser“
      await expect(rows.nth(2).locator('.vl-sentence')).toContainText('Bauchschmerz mittags mittel');
      await expect(rows.nth(2).locator('.vl-sentence')).toContainText('abends besser');
      // „Am Körper“ steht unter „Letzte Tage“
      const bodyTop = (await page.getByRole('region', { name: 'Am Körper' }).boundingBox())!.y;
      expect(bodyTop).toBeGreaterThan((await recent.boundingBox())!.y);
      // ungekürzt: kein Satz läuft über, keine waagerechte Rollbalken
      for (const s of await recent.locator('.vl-sentence').all()) expect(await s.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis')).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // Legende gut → schlecht
      await expect(page.locator('.vl-cal-legend span')).toHaveText([/gut$/, /okay$/, /schlecht$/, /ohne$/]);
      await recent.scrollIntoViewIfNeeded();
      await shot(page, `richtung-verlauf-${width}`);
    });

    test('Wirkungen: besser nach links grün, Mittel nie als Einfluss, Stempel', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker: t, fieldId: id }) => {
        data.entries = [];
        for (let o = 0; o < 20; o++) {
          const x = new Date();
          x.setDate(x.getDate() - o);
          x.setHours(12, 0, 0, 0);
          const bad = o % 2 === 0;
          data.entries.push({
            id: `w${o}`,
            trackerId: t.id,
            timestamp: x.toISOString(),
            values: bad ? { [id('Bauchschmerz')]: 3, [id('Medikamente')]: 'Mittel X', [id('Was gegessen?')]: 'Milchreis' } : { [id('Bauchschmerz')]: 0, [id('Was gegessen?')]: 'Haferbrei' },
          });
        }
      });
      await page.goto('/#/wirkungen');
      await page.reload();
      await page.locator('.imp-question select[aria-label="Worauf"]').selectOption({ label: 'Bauchschmerz' });
      await expect(page.locator('.imp-row', { hasText: 'Mittel X' })).toHaveCount(0);
      const good = page.locator('.imp-row', { hasText: 'Haferbrei' });
      const bad = page.locator('.imp-row', { hasText: 'Milchreis' });
      await expect(good).toContainText('besser');
      await expect(bad).toContainText('schlechter');
      for (const r of [good, bad]) await expect(r).toContainText('Hinweis, kein Beweis');
      const mid = async (r: Locator) => { const b = (await r.locator('.imp-bar').boundingBox())!; return b.x + b.width / 2; };
      const g = (await good.locator('.imp-bar i').boundingBox())!;
      const b = (await bad.locator('.imp-bar i').boundingBox())!;
      expect(g.x + g.width).toBeLessThanOrEqual((await mid(good)) + 2);
      expect(b.x).toBeGreaterThanOrEqual((await mid(bad)) - 2);
      await shot(page, `richtung-wirkungen-${width}`);
    });
  });
}
