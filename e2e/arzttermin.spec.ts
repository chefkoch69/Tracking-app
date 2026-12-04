import { expect, test } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/**
 * D-028 Schritt 2: „Arzttermin“ unter „Mehr“ statt eigenem Reiter „Arzt“.
 * Eine kurze Seite (Termin, „Das sage ich“, „Meine Fragen“, ein Knopf) und das Blatt für den Arzt
 * eine Ebene tiefer. Nur synthetische Daten; feste Uhr 02.12.2026 (e2e/helpers.ts).
 */

test('Mehr › Arzttermin: erste Zeile, kein eigener Reiter, alte Links führen hin', async ({ page }) => {
  await startDiary(page);
  const bar = page.locator('nav.tabbar');
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Mehr']);

  await bar.getByRole('link', { name: 'Mehr' }).click();
  const rows = page.locator('.set-row');
  await expect(rows.first()).toContainText('Arzttermin');
  await expect(rows.first()).toContainText('Termin eintragen, Fragen sammeln');
  await rows.first().click();
  await expect(page).toHaveURL(/#\/mehr\/arzt$/);
  await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  // Zurück führt zu „Mehr“
  await page.locator('.backbar').getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();

  for (const old of ['/#/arzt', '/#/doctor']) {
    await page.goto(old);
    await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 }), old).toBeVisible();
  }
});

test('Arzttermin: Termin mit Countdown, „Das sage ich“ in wenigen Zeilen, Fragen, „Termin war ✓“', async ({ page }) => {
  await startDiary(page);
  await editData(page, (d, { tracker: t, fieldId: id }) => {
    const day = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(12, 0, 0, 0); return x; };
    const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    for (let o = 0; o < 12; o++) {
      const values: Record<string, unknown> = { [id('Bauchschmerz')]: 2 };
      if (o % 2 === 0) values[id('Kopfschmerz')] = 1;
      if (o % 3 === 0) values[id('Medikamente')] = 'Ibuprofen 400';
      d.entries.push({ id: `at-${o}`, trackerId: t.id, timestamp: day(o).toISOString(), values, body: o < 5 ? [{ region: 'knie-r', feature: 'schmerz', level: 2, quality: ['stechend'] }] : undefined });
    }
    d.labs = [{ id: 'l1', date: k(day(20)), name: 'Ferritin', value: 12, low: 30, high: 400, unit: 'µg/l' }];
    d.profile = { ...(d.profile ?? {}), name: 'Test Person', birthdate: '1980-01-01', questions: 'Soll ich Eisen nehmen?\nWoher kommt das Knie?' };
  });
  await page.goto('/#/mehr/arzt');
  await page.reload();

  // Termin eintragen → Countdown; „bei wem“
  const appt = page.getByRole('region', { name: 'Termin' });
  await appt.getByLabel('Termin').fill('2026-12-10');
  await expect(appt).toContainText('in 8 Tagen');
  await appt.getByRole('textbox', { name: 'Bei wem' }).fill('Hausarzt');
  await expect(appt.getByLabel('Termin ändern')).toHaveValue('2026-12-10');

  // „Das sage ich“: höchstens 4 Zeilen, nur gezählt; Hinweis auf auffällige Befunde
  const say = page.getByRole('region', { name: 'Das sage ich' });
  await expect(say.locator('.doc-talk-period')).toHaveText('letzte 30 Tage');
  const lines = say.locator('.doc-say li');
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(0)).toContainText('Bauchschmerz an 12 von 12 Tagen');
  await expect(lines.nth(1)).toContainText('Kopfschmerz an 6 von 12 Tagen');
  await expect(lines.nth(2)).toContainText('Knie rechts · Schmerz an 5 Tagen');
  await expect(lines.nth(3)).toContainText('Ibuprofen 400 an 4 Tagen genommen');
  await expect(say.locator('.doc-labs')).toContainText('Ferritin außerhalb des Bereichs des Labors');
  await expect(say).toContainText('Nur gezählt, nicht gedeutet.');
  await expect(say).not.toContainText(/wegen|weil|verursacht|Diagnose/);

  // Weg ist: Vorschau des Berichts, „Inhalt anpassen“, Anhang, Name und Geburtsdatum auf der Seite
  await expect(page.locator('article.report')).toHaveCount(0);
  await expect(page.getByText('Inhalt anpassen')).toHaveCount(0);
  await expect(page.getByText(/Anhang/)).toHaveCount(0);
  await expect(page.getByText('Test Person')).toHaveCount(0);
  await expect(page.locator('.page')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'arzttermin');

  // Fragen: hinzufügen, abhaken, entfernen
  const questions = page.getByRole('region', { name: 'Meine Fragen' });
  await questions.getByRole('textbox', { name: 'Neue Frage' }).fill('Brauche ich ein MRT?');
  await questions.getByRole('textbox', { name: 'Neue Frage' }).press('Enter');
  await expect(questions.locator('.doc-questions li')).toHaveCount(3);
  await questions.getByRole('checkbox', { name: 'Brauche ich ein MRT?' }).check();
  await questions.getByRole('button', { name: 'Frage entfernen: Woher kommt das Knie?' }).click();
  await expect(questions.locator('.doc-questions li')).toHaveCount(2);

  // Mehr zeigt Termin, bei wem, offene Fragen
  await page.goto('/#/mehr');
  await expect(page.locator('.set-row').first()).toContainText('1 Frage offen · Do., 10.12. · Hausarzt');
  // Heute: der Hinweis auf den nahen Termin führt zur Seite
  await page.goto('/#/');
  await page.getByRole('button', { name: /Arzttermin in 8 Tagen/ }).click();
  await expect(page).toHaveURL(/#\/mehr\/arzt$/);

  // MEHR-3: vor dem Termin kein „Termin war ✓“ – nur „Absagen“ mit Rückfrage
  await expect(appt.getByRole('button', { name: 'Termin war ✓' })).toHaveCount(0);
  await appt.getByRole('button', { name: 'Absagen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(appt).toContainText('in 8 Tagen');
  await expect(appt.getByRole('textbox', { name: 'Bei wem' })).toHaveValue('Hausarzt');

  // „Termin war ✓“ am Tag des Termins: Datum weg, abgehakte Frage fällt weg, offene bleibt (nicht wieder offen)
  await appt.getByLabel('Termin ändern').fill('2026-12-02');
  await expect(appt).toContainText('heute');
  await expect(appt).toContainText('Mit „Termin war ✓“ fallen abgehakte Fragen weg');
  await appt.getByRole('button', { name: 'Termin war ✓' }).click();
  await expect(appt.getByLabel('Termin')).toHaveValue('');
  // Rückgängig bringt Datum und „bei wem“ zurück; danach noch einmal erledigen
  await appt.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(appt.getByRole('textbox', { name: 'Bei wem' })).toHaveValue('Hausarzt');
  await appt.getByRole('button', { name: 'Termin war ✓' }).click();
  await expect(appt.getByLabel('Termin')).toHaveValue('');
  await expect(questions.locator('.doc-questions li')).toHaveText(['Soll ich Eisen nehmen?✕']);
  await expect(questions.getByRole('checkbox', { name: 'Soll ich Eisen nehmen?' })).not.toBeChecked();
  const data = await stored(page);
  expect(data.profile.appointment).toBeUndefined();
  expect(data.profile.questionsDone).toEqual([]);
  // Name und Geburtsdatum bleiben gespeichert und lesbar (Mehr › Daten & Sicherung)
  expect([data.profile.name, data.profile.birthdate]).toEqual(['Test Person', '1980-01-01']);
  await page.goto('/#/mehr/data');
  const profile = page.locator('.profile-card');
  await expect(profile.getByLabel('Name')).toHaveValue('Test Person');
  await expect(profile.getByLabel('Geburtsdatum')).toHaveValue('1980-01-01');
});

test('Blatt für den Arzt: Zeitraum und Drucken/Teilen im Blatt, eine Seite, ohne Name und Anhang', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { __copied: string }).__copied = t; } } });
  });
  await startDiary(page);
  await editData(page, (d, { tracker: t, fieldId: id }) => {
    const day = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(12, 0, 0, 0); return x; };
    for (let o = 0; o < 60; o++) {
      const values: Record<string, unknown> = { [id('Müdigkeit')]: 1 };
      if (o % 4 === 0) values[id('Kopfschmerz')] = 2;
      d.entries.push({ id: `bl-${o}`, trackerId: t.id, timestamp: day(o).toISOString(), values });
    }
    d.history = [{ id: 'h1', type: 'injury', title: 'Testverletzung', start: { date: '2018', precision: 'year' }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' }];
    d.profile = { ...(d.profile ?? {}), name: 'Test Person', birthdate: '1980-01-01', questions: 'Frage A?\nFrage B?', questionsDone: ['Frage B?'] };
  });
  await page.goto('/#/mehr/arzt');
  await page.reload();
  await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
  await expect(page).toHaveURL(/#\/mehr\/arzt\/blatt$/);
  await expect(page.locator('.backbar-title')).toHaveText('Blatt für den Arzt');

  const range = page.getByRole('group', { name: 'Zeitraum' });
  await expect(range.getByRole('button')).toHaveText(['14 Tage', '30 Tage', '90 Tage']);
  await expect(range.getByRole('button', { name: '30 Tage' })).toHaveAttribute('aria-pressed', 'true');
  const sheet = page.locator('article.report');
  await expect(sheet.locator('.op-lead')).toHaveText('30 Tage, davon an 30 etwas eingetragen.');
  await range.getByRole('button', { name: '90 Tage' }).click();
  await expect(sheet.locator('.op-lead')).toHaveText('90 Tage, davon an 60 etwas eingetragen.');
  await range.getByRole('button', { name: '14 Tage' }).click();
  await expect(sheet.locator('.op-lead')).toHaveText('14 Tage, davon an 14 etwas eingetragen.');
  for (const name of ['Drucken / PDF', 'Teilen / Datei', 'Als Text kopieren']) await expect(page.getByRole('button', { name })).toBeVisible();

  // offene Fragen oben, ohne Name, Geburtsdatum, Anhang, Vorgeschichte
  await expect(sheet.locator('.report-questions li')).toHaveText(['Frage A?']);
  await expect(sheet).not.toContainText(/Name:|geboren|Test Person|Anhang|Testverletzung/);
  await expect(page.getByText('Inhalt anpassen')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'arzt-blatt');

  // Text: ohne Name
  await page.getByRole('button', { name: 'Als Text kopieren' }).click();
  await page.getByRole('button', { name: 'OK' }).click().catch(() => undefined);
  const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
  expect(copied).toContain('MEINE FRAGEN\n1. Frage A?');
  expect(copied).not.toMatch(/Test Person|Name:|VORGESCHICHTE|ANHANG/);

  // Druck: genau eine Seite, schwarze Schrift auf Weiß
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
  await page.emulateMedia({ media: 'print' });
  expect(await page.locator('.report-head h2').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(0, 0, 0)');
  await page.emulateMedia({ media: 'screen' });

  // Zurück führt zur Seite Arzttermin; gespeicherte Angaben bleiben
  await page.locator('.backbar').getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible();
  const data = await stored(page);
  expect(data.profile.name).toBe('Test Person');
  expect(data.history.map((h: { id: string }) => h.id)).toEqual(['h1']);
});
