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

/**
 * Steht `text` in der Karte ganz im Bild (nicht abgeschnitten, nicht unter „…“ oder einer Zeilen-Grenze)?
 * Misst die Zeichen selbst (Range) gegen alle abschneidenden Vorfahren bis zur Karte.
 */
const fullyShown = (page: Page, cardText: string, text: string) =>
  page.evaluate(
    ([cardText, text]) => {
      const card = [...document.querySelectorAll<HTMLElement>('.dv-item')].find((c) => c.textContent!.includes(cardText));
      if (!card) return `keine Karte mit ${cardText}`;
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const i = n.textContent!.indexOf(text);
        if (i < 0) continue;
        const range = document.createRange();
        range.setStart(n, i);
        range.setEnd(n, i + text.length);
        const c0 = card.getBoundingClientRect();
        const clip = { l: c0.left, t: c0.top, r: c0.right, b: c0.bottom };
        for (let a = n.parentElement; a && a !== card; a = a.parentElement) {
          const st = getComputedStyle(a);
          if (st.overflowX === 'visible' && st.overflowY === 'visible') continue;
          const r = a.getBoundingClientRect();
          clip.l = Math.max(clip.l, r.left);
          clip.t = Math.max(clip.t, r.top);
          clip.r = Math.min(clip.r, r.right);
          clip.b = Math.min(clip.b, r.bottom);
        }
        // Zeile ganz außerhalb des Kastens (unter einer Zeilen-Grenze) oder seitlich darüber hinaus
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        const out = rects.find((r) => r.left < clip.l - 1 || r.right > clip.r + 1 || (r.top + r.bottom) / 2 < clip.t || (r.top + r.bottom) / 2 > clip.b);
        // „…“ am Ende: der Browser kürzt sichtbar, auch wenn die Zeichen im Kasten liegen
        const ell = [...card.querySelectorAll('*')].some((el) => el.contains(n) && getComputedStyle(el).textOverflow === 'ellipsis' && (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1);
        return out ? `abgeschnitten: ${text}` : ell ? `gekürzt: ${text}` : rects.length ? true : `unsichtbar: ${text}`;
      }
      return `nicht gefunden: ${text}`;
    },
    [cardText, text],
  );

/** Skitag (01.12.): Fitness 25 Min neben „Morgen“, im Skifahren-Block Müdigkeit+Bauchschmerz und Kopfschmerz mit Notizen, daneben Essen */
async function seedSkiDay(page: Page) {
  await editData(page, (data, { tracker, fieldId }) => {
    const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m).toISOString();
    const ev = fieldId('Was ist passiert?');
    const meal = fieldId('Was gegessen?');
    data.entries.push(
      { id: 'nb-fit', trackerId: tracker.id, timestamp: at(8, 0), values: { [ev]: ['Bewegung'] }, activity: { name: 'Fitness', minutes: 25 } },
      { id: 'nb-morgen', trackerId: tracker.id, timestamp: at(8, 5), values: { [ev]: ['aufgestanden'] } },
      { id: 'nb-ski', trackerId: tracker.id, timestamp: at(10), values: { [ev]: ['Bewegung'] }, activity: { name: 'Skifahren', minutes: 180 } },
      { id: 'nb-mued', trackerId: tracker.id, timestamp: at(11), values: { [fieldId('Müdigkeit')]: 2, [fieldId('Bauchschmerz')]: 1 }, symptomDetails: { [fieldId('Müdigkeit')]: { note: 'Beine schwer' }, [fieldId('Bauchschmerz')]: { note: 'nach dem Tee' } } },
      { id: 'nb-apfel', trackerId: tracker.id, timestamp: at(11, 5), values: { [ev]: ['gegessen'], [meal]: 'Apfel' } },
      { id: 'nb-kopf', trackerId: tracker.id, timestamp: at(12, 15), values: { [fieldId('Kopfschmerz')]: 2 }, symptomDetails: { [fieldId('Kopfschmerz')]: { note: 'pochend' } } },
      { id: 'nb-tee', trackerId: tracker.id, timestamp: at(12, 20), values: { [ev]: ['gegessen'], [meal]: 'Tee' } },
      { id: 'nb-bauch', trackerId: tracker.id, timestamp: at(16), values: { [fieldId('Bauchschmerz')]: 1 }, symptomDetails: { [fieldId('Bauchschmerz')]: { note: 'drückt' } } },
      { id: 'nb-brot', trackerId: tracker.id, timestamp: at(16, 5), values: { [ev]: ['gegessen'], [meal]: 'Brot' } },
    );
  });
  await page.reload();
}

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

    test('R-3: schmale Karten – Namen ganz, „+N“ sichtbar, Notiz ohne Vorsatz', async ({ page }) => {
      await startDiary(page);
      await seedSkiDay(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await expect(page.locator('.dv-lanes')).toBeVisible();
      const mued = page.locator('.dv-item').filter({ hasText: 'Müdigkeit' });
      await expect(mued).toHaveClass(/narrow/);
      // Name einmal, „+1“ bleibt, keine Vorsilbe „Müdigkeit:“ vor der Notiz
      expect([await fullyShown(page, 'Müdigkeit', 'Müdigkeit'), await fullyShown(page, 'Müdigkeit', '+1'), await fullyShown(page, 'Fitness', 'Fitness'), await fullyShown(page, 'Kopfschmerz', 'Kopfschmerz')]).toEqual([true, true, true, true]);
      await expect(mued).not.toContainText('Müdigkeit:');
      await expect(mued).not.toContainText('nach dem Tee');
      // eine Beschwerde mit Notiz, halbe Breite (16:00 neben „Brot“): Name ganz, die Notiz ohne Vorsatz darunter
      expect(await fullyShown(page, 'drückt', 'Bauchschmerz')).toBe(true);
      expect(await fullyShown(page, 'drückt', '„drückt“')).toBe(true);
      // noch schmaler (neben Streifen und Essen): der Name geht vor – getrennt, nie „Kopfsch…“
      // 25 Min Fitness neben „Morgen“: Name ganz, ohne „Fitne…“
      await expect(page.locator('.dv-item').filter({ hasText: 'Fitness' })).toHaveClass(/narrow/);
      expect(await fullyShown(page, 'Fitness', 'Fitness')).toBe(true);
      // die Notiz bleibt im Fenster ganz lesbar
      await mued.getByRole('button').click();
      await expect(page.getByRole('dialog')).toContainText('Beine schwer');
    });

    test('R-4: „✓ beendet“ verschwindet nicht von selbst unter dem Finger – erst außer Sicht', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker, fieldId }) => {
        data.entries.push({ id: 'nb-run', trackerId: tracker.id, timestamp: new Date(2026, 11, 2, 14, 30).toISOString(), values: { [fieldId('Was ist passiert?')]: ['Bewegung'] }, activity: { name: 'Spazieren', ongoing: true } });
      });
      await page.reload();
      await page.evaluate(() => window.scrollTo(0, 0));
      const bar = page.getByRole('region', { name: 'Läuft gerade' });
      const composer = page.locator('section.composer');
      await bar.getByRole('button', { name: 'Beenden' }).click();
      await expect(bar.getByRole('status')).toContainText('Spazieren beendet');
      const y0 = (await composer.boundingBox())!.y;
      // länger als die frühere Anzeigezeit (6 s): nichts rückt von selbst nach oben
      await page.waitForTimeout(6800);
      await expect(bar.getByRole('status')).toBeVisible();
      expect(Math.abs((await composer.boundingBox())!.y - y0)).toBeLessThanOrEqual(1);
      // weggerollt: die Zeile geht, was man sieht, bleibt an seiner Stelle
      await page.evaluate(() => window.scrollTo(0, 700));
      const tile = page.locator('.cp-extra');
      await page.waitForTimeout(200);
      const t0 = (await tile.boundingBox())!.y;
      await expect(page.getByRole('status').filter({ hasText: 'Spazieren beendet' })).toHaveCount(0);
      await page.waitForTimeout(200);
      expect(Math.abs((await tile.boundingBox())!.y - t0)).toBeLessThanOrEqual(2);
    });

    test('R-5: „Beenden“ in der Tagesansicht zeigt „✓ beendet · Rückgängig“ und behält eine neue Notiz', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker, fieldId }) => {
        data.entries.push({
          id: 'nb-walk',
          trackerId: tracker.id,
          timestamp: new Date(2026, 11, 2, 14, 30).toISOString(),
          values: { [fieldId('Was ist passiert?')]: ['Bewegung'], [fieldId('Kopfschmerz')]: 1 },
          activity: { name: 'Spazieren', ongoing: true },
        });
      });
      await page.reload();
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      await page.locator('.dv-item').filter({ hasText: 'Spazieren' }).getByRole('button').first().click();
      const sheet = page.getByRole('dialog');
      await sheet.getByRole('button', { name: 'Notiz zu Kopfschmerz hinzufügen' }).click();
      await sheet.getByLabel('Notiz zu Kopfschmerz').fill('synthetisch: Stirn');
      await sheet.getByRole('button', { name: 'Beenden', exact: true }).click();
      // Rückmeldung an derselben Stelle, das Fenster bleibt offen
      await expect(sheet.getByRole('status')).toContainText('Spazieren beendet · 30 Min');
      const walk = async () => (await stored(page)).entries.find((e: { id: string }) => e.id === 'nb-walk');
      expect((await walk()).activity).toEqual({ name: 'Spazieren', minutes: 30 });
      expect(JSON.stringify((await walk()).symptomDetails)).toContain('synthetisch: Stirn');
      await sheet.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(sheet.getByRole('button', { name: 'Beenden', exact: true })).toBeVisible();
      expect((await walk()).activity).toEqual({ name: 'Spazieren', ongoing: true });
      expect(JSON.stringify((await walk()).symptomDetails)).toContain('synthetisch: Stirn');
      await sheet.getByRole('button', { name: 'Beenden', exact: true }).click();
      await sheet.getByRole('button', { name: 'Fertig' }).click();
      await expect(sheet).toHaveCount(0);
      expect((await walk()).activity).toEqual({ name: 'Spazieren', minutes: 30 });
    });
  });
}

/**
 * Wird ein Titel gekürzt, dann ehrlich: die Karte selbst kappt ihn mit „…“ (Zeilen-Grenze am Titel), nicht ein
 * Kasten darüber, der Zeilen ohne Zeichen abschneidet („Kaiser-schmarrn mit“ ohne „Apfelmus“).
 */
const honestTitle = (page: Page, cardText: string) =>
  page.evaluate((cardText) => {
    const card = [...document.querySelectorAll<HTMLElement>('.dv-item')].find((c) => c.textContent!.includes(cardText));
    const title = card?.querySelector<HTMLElement>('.dv-title');
    if (!card || !title) return `keine Karte mit ${cardText}`;
    const tr = title.getBoundingClientRect();
    for (let a = title.parentElement; a && a !== card.parentElement; a = a.parentElement) {
      const st = getComputedStyle(a);
      if (st.overflowX === 'visible' && st.overflowY === 'visible') continue;
      const r = a.getBoundingClientRect();
      if (tr.bottom > r.bottom + 1 || tr.right > r.right + 1) return `ohne Zeichen abgeschnitten: ${title.textContent}`;
    }
    const cut = title.scrollHeight > title.clientHeight + 1;
    const st = getComputedStyle(title) as CSSStyleDeclaration & { webkitLineClamp: string };
    return !cut || (st.webkitLineClamp !== 'none' && st.webkitLineClamp !== '') ? true : `ohne „…“ gekürzt: ${title.textContent}`;
  }, cardText);

/** Steht `text` in der Karte auf einer einzigen Zeile? */
const oneLine = (page: Page, cardText: string, text: string) =>
  page.evaluate(
    ([cardText, text]) => {
      const card = [...document.querySelectorAll<HTMLElement>('.dv-item')].find((c) => c.textContent!.includes(cardText));
      if (!card) return `keine Karte mit ${cardText}`;
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const s = n.textContent!.replace(/ /g, ' ');
        const i = s.indexOf(text);
        if (i < 0) continue;
        const range = document.createRange();
        range.setStart(n, i);
        range.setEnd(n, i + text.length);
        const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
        return tops.size === 1 ? true : `umbrochen: ${text}`;
      }
      return `nicht gefunden: ${text}`;
    },
    [cardText, text],
  );

for (const width of [390, 375]) {
  test.describe(`NACHBESSERN Runde 2 (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('R2-1: schmale Karte – die Notiz steht nie unter der falschen Beschwerde', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker, fieldId }) => {
        const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m).toISOString();
        const ev = fieldId('Was ist passiert?');
        const meal = fieldId('Was gegessen?');
        data.entries.push(
          { id: 'r2-mittag', trackerId: tracker.id, timestamp: at(13), values: { [ev]: ['Mittags-Check'], [fieldId('Müdigkeit')]: 2, [fieldId('Kopfschmerz')]: 1 }, symptomDetails: { [fieldId('Kopfschmerz')]: { note: 'Stirn synthetisch' } } },
          { id: 'r2-suppe', trackerId: tracker.id, timestamp: at(13, 5), values: { [ev]: ['gegessen'], [meal]: 'Suppe' } },
          { id: 'r2-drei', trackerId: tracker.id, timestamp: at(20), values: { [fieldId('Müdigkeit')]: 3, [fieldId('Bauchschmerz')]: 2, [fieldId('Kopfschmerz')]: 1 }, symptomDetails: { [fieldId('Kopfschmerz')]: { note: 'leicht hinter den Augen' } } },
          { id: 'r2-brot', trackerId: tracker.id, timestamp: at(20, 5), values: { [ev]: ['gegessen'], [meal]: 'Brot' } },
        );
      });
      await page.reload();
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await expect(page.locator('.dv-lanes')).toBeVisible();
      const drei = page.locator('[data-entry="r2-drei"]');
      await expect(drei).toHaveClass(/narrow/);
      await expect(drei.locator('.dv-title')).toHaveText('Müdigkeit');
      // die Notiz gehört zu Kopfschmerz – unter „Müdigkeit“ steht sie nicht
      await expect(drei).not.toContainText('hinter den Augen');
      // Moment-Karte „Mittag“: eine Notiz nur mit dem Namen der Beschwerde davor
      const mittag = page.locator('[data-entry="r2-mittag"]');
      await expect(mittag).toHaveClass(/narrow/);
      const nn = mittag.locator('.dv-nnote');
      await expect(nn).toHaveText(/^Kopfschmerz: „Stirn synthetisch“$/);
      // ganz lesbar im Fenster
      await drei.getByRole('button').click();
      await expect(page.getByRole('dialog')).toContainText('leicht hinter den Augen');
    });

    test('R2-2: ein alter Entwurf vom Mittag hält „Heute“ abends nicht im Mittag fest', async ({ page }) => {
      await startDiary(page, '2026-12-02T07:30:00+01:00');
      const l = log(page);
      await l.getByRole('radiogroup', { name: 'Befinden beim Aufstehen' }).getByRole('radio', { name: /gut$/ }).first().dispatchEvent('click');
      await l.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first().dispatchEvent('click');
      await expect(tab(page, /Morgen/)).toContainText('✓ 07:30');

      // 12:30 Mittag, Kopf zweimal angetippt, ohne Speichern weg
      await page.clock.setFixedTime(new Date('2026-12-02T12:30:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      const kopf = l.getByRole('button', { name: /^Kopfschmerz/ });
      await kopf.click();
      await kopf.click();
      await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();
      // kurz weg und gleich zurück: der Entwurf und der Reiter bleiben (HEUTE-2)
      await page.clock.setFixedTime(new Date('2026-12-02T12:40:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();

      // 20:30: Verlauf und zurück → Abend, nicht der alte Mittag
      await page.clock.setFixedTime(new Date('2026-12-02T20:30:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Abend/)).toHaveAttribute('aria-selected', 'true');
      // von Hand Mittag gewählt: das Angefangene ist noch da
      await tab(page, /Mittag/).click();
      await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();
    });

    test('R3-1: bloßes Öffnen von „Heute“ hält einen alten Entwurf nicht am Leben', async ({ page }) => {
      await startDiary(page, '2026-12-02T07:30:00+01:00');
      const l = log(page);
      await l.getByRole('radiogroup', { name: 'Befinden beim Aufstehen' }).getByRole('radio', { name: /gut$/ }).first().dispatchEvent('click');
      await l.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first().dispatchEvent('click');
      await expect(tab(page, /Morgen/)).toContainText('✓ 07:30');

      // 17:20 öffnet „Heute“ von selbst Mittag; Kopf zweimal angetippt, nicht gespeichert
      await page.clock.setFixedTime(new Date('2026-12-02T17:20:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      const kopf = l.getByRole('button', { name: /^Kopfschmerz/ });
      await kopf.click();
      await kopf.click();
      await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();

      // 17:45 nur nachgesehen (Mittag ist noch dran), nichts angetippt
      await page.clock.setFixedTime(new Date('2026-12-02T17:45:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      // 18:10: die Benutzung war um 17:20 – Abend ist dran, nicht der alte Mittag
      await page.clock.setFixedTime(new Date('2026-12-02T18:10:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Abend/)).toHaveAttribute('aria-selected', 'true');
      // weitere Besuche ohne Antippen ändern daran nichts
      for (const hm of ['18:15', '18:40', '19:05']) {
        await page.clock.setFixedTime(new Date(`2026-12-02T${hm}:00+01:00`));
        await toHistoryAndBack(page);
        await expect(tab(page, /Abend/)).toHaveAttribute('aria-selected', 'true');
      }
      // der Entwurf ist nicht verloren: Mittag angetippt, er ist wieder da
      await tab(page, /Mittag/).click();
      await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();
    });

    test('R3-1: ein von selbst geöffneter Reiter mit frischem Entwurf kommt kurz danach wieder', async ({ page }) => {
      await startDiary(page, '2026-12-02T07:30:00+01:00');
      const l = log(page);
      await l.getByRole('radiogroup', { name: 'Befinden beim Aufstehen' }).getByRole('radio', { name: /gut$/ }).first().dispatchEvent('click');
      await l.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first().dispatchEvent('click');
      await expect(tab(page, /Morgen/)).toContainText('✓ 07:30');
      // 17:50 Mittag von selbst, Kopf angetippt; 18:05 kurz weg und zurück → Mittag mit dem Entwurf
      await page.clock.setFixedTime(new Date('2026-12-02T17:50:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      const kopf = l.getByRole('button', { name: /^Kopfschmerz/ });
      await kopf.click();
      await kopf.click();
      await page.clock.setFixedTime(new Date('2026-12-02T18:05:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Mittag/)).toHaveAttribute('aria-selected', 'true');
      await expect(l.getByRole('button', { name: 'Speichern (1)' })).toBeVisible();
      // 18:25: dieser Besuch eben zählt nicht als Benutzung → Abend
      await page.clock.setFixedTime(new Date('2026-12-02T18:25:00+01:00'));
      await toHistoryAndBack(page);
      await expect(tab(page, /Abend/)).toHaveAttribute('aria-selected', 'true');
    });

    test('R2-3: schmale Titel kürzen mit „…“, Dauer bricht nicht um', async ({ page }) => {
      await startDiary(page);
      await editData(page, (data, { tracker, fieldId }) => {
        const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m).toISOString();
        const ev = fieldId('Was ist passiert?');
        const meal = fieldId('Was gegessen?');
        data.entries.push(
          { id: 'r2-fit', trackerId: tracker.id, timestamp: at(18), values: { [ev]: ['Bewegung'] }, activity: { name: 'Fitness', minutes: 20 } },
          { id: 'r2-kaiser', trackerId: tracker.id, timestamp: at(18, 5), values: { [ev]: ['gegessen'], [meal]: 'Kaiserschmarrn mit Apfelmus' } },
          { id: 'r2-walk', trackerId: tracker.id, timestamp: at(15), values: { [ev]: ['Bewegung'] }, activity: { name: 'Spazieren', minutes: 30 } },
          { id: 'r2-tee', trackerId: tracker.id, timestamp: at(15, 5), values: { [ev]: ['gegessen'], [meal]: 'Tee' } },
          { id: 'r2-kopf', trackerId: tracker.id, timestamp: at(15, 10), values: { [fieldId('Kopfschmerz')]: 1 } },
        );
      });
      await page.reload();
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await expect(page.locator('.dv-lanes')).toBeVisible();
      await expect(page.locator('[data-entry="r2-kaiser"]')).toHaveClass(/narrow/);
      expect(await honestTitle(page, 'Kaiserschmarrn')).toBe(true);
      // drei nebeneinander (Spazieren 30 Min, Tee, Kopfschmerz): früher „Spazieren · 30“ / „Min“
      await expect(page.locator('[data-entry="r2-walk"]')).toHaveClass(/narrow/);
      expect(await oneLine(page, 'Spazieren', '30 Min')).toBe(true);
      expect(await honestTitle(page, 'Spazieren')).toBe(true);
    });
  });
}
