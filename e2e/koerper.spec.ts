import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/** K1a/K1b: Körper › Jetzt | Vorgeschichte – nur synthetische Daten. */

test('Jetzt: häufigste Stelle → Stellen-Fenster → Beschwerde hier eintragen', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    const t = data.trackers[0].id;
    const now = Date.now();
    for (let i = 0; i < 4; i++) data.entries.push({ id: `k${i}`, trackerId: t, timestamp: new Date(now - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
    data.entries.push({ id: 'n1', trackerId: t, timestamp: new Date(now - 86400000).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] });
  });
  await page.reload();
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Jetzt' })).toHaveAttribute('aria-selected', 'true');

  const top = page.getByRole('region', { name: 'Häufigste Stellen' });
  await expect(top.getByRole('listitem')).toHaveCount(2);
  await expect(top.getByRole('listitem').first()).toContainText('Knie rechts');
  await expect(top.getByRole('listitem').first()).toContainText('4×');
  // Zeitraum „Heute“: nur der heutige Eintrag
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: 'Heute' }).click();
  await expect(top.getByRole('listitem')).toHaveCount(1);
  // was leuchtet, steht unter der Figur – und passt zu den Einträgen des Zeitraums (Rückmeldung 02.12.)
  await expect(page.locator('.body-lit')).toContainText('Leuchtet (Heute): Knie rechts');
  await expect(page.locator('.body-lit')).not.toContainText('Nacken');
  const b3d = page.locator('.body3d');
  if (await b3d.count()) await expect(b3d).toHaveAttribute('data-marked', 'knie-r');
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '30 T' }).click();
  await shot(page, 'koerper-jetzt');

  await top.getByRole('button', { name: /Knie rechts/ }).click();
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(page.getByRole('button', { name: /Weiter|Überspringen/ }).first()).toBeVisible();
});

test('Vorgeschichte: ungefähres Ereignis mit Stelle und eins ohne Stelle (Tor G1)', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body');
  await page.getByRole('tab', { name: 'Vorgeschichte' }).click();
  await expect(page).toHaveURL(/v=vorgeschichte/);
  await expect(page.getByRole('region', { name: 'Zeitachse' })).toContainText('ein ungefähres Jahr reicht', { ignoreCase: true });

  // 1) Verletzung ca. 2018 an der rechten Schulter, eigene Angabe
  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
  await expect(sheet.getByRole('button', { name: 'Kurz beschreiben' })).toBeDisabled();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Testverletzung');
  await sheet.getByRole('combobox', { name: 'Körperstelle hinzufügen' }).selectOption('schulter-r');
  const when = sheet.getByRole('group', { name: /^Wann\?/ });
  await when.getByRole('textbox', { name: 'Jahr' }).fill('2018');
  await when.getByRole('checkbox', { name: /ungefähr/ }).check();
  await shot(page, 'vorgeschichte-formular');
  await sheet.getByRole('button', { name: 'Speichern' }).click();

  // 2) Erkrankung 2009 ohne Körperstelle, ärztlich bestätigt
  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  await sheet.getByRole('button', { name: /Erkrankung/ }).click();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Mandelentzündung');
  await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2009');
  await sheet.getByRole('button', { name: 'Ärztin/Arzt' }).click();
  await sheet.getByRole('checkbox', { name: /ärztlich bestätigt/ }).check();
  await sheet.getByRole('button', { name: 'Speichern' }).click();

  const tl = page.getByRole('region', { name: 'Zeitachse' });
  await expect(tl.getByRole('heading', { level: 3 })).toHaveText(['2018', '2009']);
  const first = tl.getByRole('button', { name: /Testverletzung/ });
  await expect(first).toContainText('ca. 2018');
  await expect(first).toContainText('Schulter rechts');
  await expect(first).toContainText('eigene Angabe · nicht bestätigt');
  const second = tl.getByRole('button', { name: /Mandelentzündung/ });
  await expect(second).toContainText('ohne Körperstelle');
  await expect(second).toContainText('Ärztin/Arzt · ärztlich bestätigt');
  await shot(page, 'vorgeschichte');

  // bleibt nach dem Neuladen, Adresse öffnet direkt die Vorgeschichte
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Vorgeschichte' })).toHaveAttribute('aria-selected', 'true');
  await expect(tl.getByRole('button')).toHaveCount(2);

  // bearbeiten: Ende vor Beginn wird abgefangen, dann löschen
  await tl.getByRole('button', { name: /Mandelentzündung/ }).click();
  const edit = page.getByRole('dialog', { name: 'Ereignis bearbeiten' });
  await edit.getByRole('group', { name: /Bis wann/ }).getByRole('textbox', { name: 'Jahr' }).fill('2001');
  await expect(edit.getByText('Das Ende liegt vor dem Beginn.')).toBeVisible();
  await expect(edit.getByRole('button', { name: 'Datum prüfen' })).toBeDisabled();
  await edit.getByRole('button', { name: 'Ereignis löschen' }).click();
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(tl.getByRole('button')).toHaveCount(1);
});

test('N1: fünf Reiter, jede Hauptseite in höchstens zwei Tipps', async ({ page }) => {
  await startDiary(page);
  const bar = page.locator('nav.tabbar');
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Körper', 'Arzt', 'Mehr']);
  // alle fünf gleich breit und über die ganze Breite (390 px)
  const widths = await bar.getByRole('link').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  expect(await bar.getByRole('link').last().evaluate((e) => e.getBoundingClientRect().right)).toBeGreaterThan(390 - 20);

  await bar.getByRole('link', { name: 'Arzt' }).click();
  await expect(page.getByRole('heading', { name: 'Arzt', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Arzt' })).toHaveAttribute('aria-current', 'page');

  await bar.getByRole('link', { name: 'Mehr' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
  // Versionsanzeige: welche Fassung läuft, ist sie die neueste, „App neu laden“
  const version = page.getByRole('region', { name: 'App-Version' });
  await expect(version).toContainText(/Version [0-9a-f]{7}|Version lokal/);
  await expect(version).toContainText('✓ neueste Fassung');
  await expect(version.getByRole('button', { name: 'App neu laden' })).toBeVisible();
  await shot(page, 'mehr');
  for (const [row, heading] of [
    ['Befunde', 'Befunde'],
    ['Armband & Schlaf', null],
    ['Wirkungen', 'Wirkungen'],
    ['Ausprobieren', 'Ausprobieren'],
    ['Erinnerungen', null],
    ['Daten & Sicherung', 'Wo deine Daten liegen'],
  ] as const) {
    await page.goto('/#/mehr');
    await page.getByRole('link', { name: new RegExp(`^${row}`) }).click();
    if (heading) await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    // Unterseite gehört zum Reiter „Mehr“
    await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  }
  await page.goto('/#/mehr');
  await page.getByRole('link', { name: /^Vorgeschichte/ }).click();
  await expect(page.getByRole('tab', { name: 'Vorgeschichte' })).toHaveAttribute('aria-selected', 'true');
  // alte Adressen funktionieren weiter
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});

test('B2: Beschwerde genau beschreiben – Beginn, Verlauf, schlimmer/besser, Ausstrahlung', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body?r=nacken&f=schmerz');
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow).toContainText('Nacken · Schmerz');
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await expect(flow).toContainText('6/10');
  await flow.getByRole('button', { name: 'Weiter' }).click();
  await flow.getByRole('button', { name: 'ziehend' }).click();
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await expect(flow.getByRole('heading', { name: 'Seit wann?' })).toBeVisible();
  await flow.getByRole('group', { name: 'Beginn' }).getByRole('button', { name: 'gestern' }).click();
  await flow.getByLabel(/Uhrzeit/).fill('07:30');
  await expect(flow.locator('.bfl-hint')).toHaveText('seit gestern 07:30');
  await flow.getByRole('button', { name: 'plötzlich' }).click();
  await flow.getByRole('button', { name: 'nach dem Aufwachen' }).click();
  await shot(page, 'b2-seit-wann');
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await expect(flow.getByRole('heading', { name: 'Wie verläuft es?' })).toBeVisible();
  await flow.getByRole('button', { name: 'kommt und geht' }).click();
  await flow.getByRole('group', { name: 'Dauer je Episode' }).getByRole('button', { name: 'Minuten' }).click();
  await flow.getByRole('group', { name: 'Tageszeit' }).getByRole('button', { name: 'morgens' }).click();
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await flow.getByRole('group', { name: 'Schlimmer bei' }).getByRole('button', { name: 'Bewegung', exact: true }).click();
  await flow.getByRole('group', { name: 'Besser durch' }).getByRole('button', { name: 'Wärme', exact: true }).click();
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await flow.getByRole('combobox', { name: 'Ausstrahlung hinzufügen' }).selectOption('schulter-r');
  await flow.getByRole('button', { name: 'Weiter' }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();

  const saved = await stored(page);
  const o = saved.entries.at(-1).body[0];
  expect(o).toMatchObject({ region: 'nacken', feature: 'schmerz', score: 6, quality: ['ziehend'], context: ['nach dem Aufwachen'], onset: { time: '07:30', mode: 'sudden' }, pattern: 'episodes', episode: 'minutes', daytime: ['morgens'], worse: ['Bewegung'], better: ['Wärme'], radiates: ['schulter-r'] });

  // Stellen-Fenster zeigt alles in einer Zeile; nächster Eintrag bietet „wie zuletzt“ an
  await expect(page.locator('.rp-history')).toContainText('seit gestern 07:30, plötzlich');
  await expect(page.locator('.rp-history')).toContainText('schlimmer bei Bewegung');
  await expect(page.locator('.rp-history')).toContainText('strahlt aus in Schulter rechts');
  await page.getByRole('button', { name: 'Schmerz', exact: true }).first().click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  await flow.getByRole('button', { name: 'Überspringen' }).click();
  await expect(flow.getByRole('heading', { name: 'Wie fühlt es sich an?' })).toBeVisible();
  await flow.getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.getByRole('group', { name: 'Beginn' }).getByRole('button', { name: /wie zuletzt: seit gestern/ })).toHaveAttribute('aria-pressed', 'true');
});

test('A2: Arzt – Termin, „Was ich sagen will“ mit seit wann, Fragen abhaken, Vorgeschichte im Bericht', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    const t = data.trackers[0];
    const head = t.fields.find((f: { label: string }) => f.label === 'Kopfschmerz').id;
    const day = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(12, 0, 0, 0); return x; };
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (let o = 0; o < 6; o++) data.entries.push({ id: `a${o}`, trackerId: t.id, timestamp: day(o).toISOString(), values: { [head]: 2 } });
    data.entries.push({ id: 'n1', trackerId: t.id, timestamp: day(1).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'schmerz', score: 6, onset: { date: key(day(3)), mode: 'sudden' }, worse: ['Bewegung'] }] });
    data.history = [{ id: 'h1', type: 'injury', title: 'Testverletzung', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' }];
    data.profile = { ...(data.profile ?? {}), questions: 'Kann das vom Nacken kommen?' };
  });
  await page.reload();
  await page.locator('nav.tabbar').getByRole('link', { name: 'Arzt' }).click();

  // Termin eintragen → Countdown
  const appt = page.getByRole('region', { name: 'Termin' });
  // zehn Tage nach dem festen Testtag (02.12.2026, e2e/helpers.ts)
  await appt.getByLabel('Termin').fill('2026-12-12');
  await expect(appt).toContainText('in 10 Tagen');
  await appt.getByRole('textbox', { name: 'Bei wem' }).fill('Hausarzt');

  const talk = page.getByRole('region', { name: 'Was ich sagen will' });
  await expect(talk.getByRole('listitem').filter({ hasText: 'Kopfschmerz' })).toContainText('an 6 von 6 Tagen');
  await expect(talk.locator('.doc-points li').filter({ hasText: 'Nacken · Schmerz' })).toContainText('plötzlich');
  await expect(talk.locator('.doc-points li').filter({ hasText: 'Nacken · Schmerz' })).toContainText('schlimmer bei Bewegung');

  // Frage hinzufügen und abhaken → abgehakte Fragen stehen nicht im Bericht
  await talk.getByRole('textbox', { name: 'Neue Frage' }).fill('Brauche ich Physiotherapie?');
  await talk.getByRole('textbox', { name: 'Neue Frage' }).press('Enter');
  const report = page.locator('article.report');
  await expect(report.locator('.report-questions li')).toHaveCount(2);
  await talk.getByRole('checkbox', { name: 'Kann das vom Nacken kommen?' }).check();
  await expect(report.locator('.report-questions li')).toHaveText(['Brauche ich Physiotherapie?']);

  // Vorgeschichte im Bericht, abschaltbar
  await expect(report.getByRole('heading', { name: 'Vorgeschichte' })).toBeVisible();
  await expect(report).toContainText('eigene Angabe · nicht bestätigt');
  await shot(page, 'arzt');
  await page.getByText('Inhalt anpassen').click();
  await page.getByRole('checkbox', { name: 'Vorgeschichte' }).uncheck();
  await expect(report.getByRole('heading', { name: 'Vorgeschichte' })).toHaveCount(0);

  // bleibt nach Neuladen
  await page.reload();
  await expect(page.getByRole('region', { name: 'Termin' })).toContainText('in 10 Tagen');
  await expect(page.getByRole('region', { name: 'Termin' }).getByRole('textbox', { name: 'Bei wem' })).toHaveValue('Hausarzt');

  // Datum leeren (iOS „Löschen“) löscht den Termin nicht nebenbei
  await appt.locator('input[type="date"]').fill('');
  await expect(appt).toContainText('in 10 Tagen');

  // „Termin war“: abgehakte Frage fällt weg, offene bleibt – kommt nicht als offene Frage zurück
  await expect(appt).toContainText('Abgehakte Fragen fallen dabei weg');
  await appt.getByRole('button', { name: 'Termin war / löschen' }).click();
  await expect(talk.locator('.doc-questions li')).toHaveText(['Brauche ich Physiotherapie?✕']);
  await expect(talk.getByRole('checkbox', { name: 'Brauche ich Physiotherapie?' })).not.toBeChecked();
  await expect(report.locator('.report-questions li')).toHaveText(['Brauche ich Physiotherapie?']);
  await expect(appt.getByLabel('Termin')).toHaveValue('');
});

test.describe('K1c: Dokumente an Ereignissen', () => {
  test.use({ serviceWorkers: 'block' });
  test('PDF hochladen, Art vorgeschlagen, ansehen, entfernen – Abbrechen löscht neu Hochgeladenes', async ({ page }) => {
    const uploads = new Map<string, { type: string; name: string; body: Buffer }>();
    const deleted: string[] = [];
    let n = 0;
    await page.route('**/api/file', async (route) => {
      const id = String(++n).padStart(32, 'a');
      const req = route.request();
      const name = decodeURIComponent(req.headers()['x-file-name'] ?? 'x');
      uploads.set(id, { type: req.headers()['content-type'], name, body: req.postDataBuffer() ?? Buffer.from('') });
      await route.fulfill({ json: { id, type: req.headers()['content-type'], name, size: req.postDataBuffer()?.length ?? 0, at: new Date().toISOString() } });
    });
    await page.route('**/api/file/*', async (route) => {
      const id = route.request().url().split('/').pop()!;
      if (route.request().method() === 'DELETE') {
        deleted.push(id);
        return route.fulfill({ json: { ok: true } });
      }
      const f = uploads.get(id)!;
      return route.fulfill({ body: f.body, contentType: f.type });
    });
    await startDiary(page);
    await page.goto('/#/body?v=vorgeschichte');
    await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
    const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
    await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Testverletzung');
    await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2018');
    const pdf = Buffer.from('%PDF-1.4\n% synthetisch\n');
    await sheet.getByLabel('Datei wählen').setInputFiles({ name: 'Testbrief.pdf', mimeType: 'application/pdf', buffer: pdf });
    const docs = sheet.getByRole('group', { name: 'Dokumente' });
    await expect(docs.locator('.hist-doc-open').filter({ hasText: 'Testbrief.pdf' })).toBeVisible();
    await expect(docs.getByRole('combobox', { name: 'Art von Testbrief.pdf' })).toHaveValue('letter');
    await sheet.getByLabel('Datei wählen').setInputFiles({ name: 'MRT Testbild.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(docs.locator('.hist-doc')).toHaveCount(2);
    await expect(docs.getByRole('combobox', { name: 'Art von MRT Testbild.pdf' })).toHaveValue('imaging');
    await shot(docs, 'k1c-dokumente');
    await sheet.getByRole('button', { name: 'Speichern' }).click();

    const tl = page.getByRole('region', { name: 'Zeitachse' });
    await expect(tl.getByRole('button', { name: /Testverletzung/ })).toContainText('📎 2 Dokumente');

    // ansehen: PDF wird erst jetzt geladen
    await tl.getByRole('button', { name: /Testverletzung/ }).click();
    const edit = page.getByRole('dialog', { name: 'Ereignis bearbeiten' });
    await edit.locator('.hist-doc-open').filter({ hasText: 'MRT Testbild.pdf' }).click();
    await expect(page.getByRole('dialog', { name: 'MRT Testbild.pdf' }).getByRole('link', { name: 'PDF öffnen' })).toBeVisible();
    await page.getByRole('dialog', { name: 'MRT Testbild.pdf' }).getByRole('button', { name: 'Fertig' }).click();

    // eines entfernen → erst beim Speichern gelöscht
    await edit.getByRole('button', { name: 'MRT Testbild.pdf entfernen' }).click();
    expect(deleted).toEqual([]);
    await edit.getByRole('button', { name: 'Speichern' }).click();
    await expect(tl.getByRole('button', { name: /Testverletzung/ })).toContainText('📎 1 Dokument');
    expect(deleted).toEqual(['2'.padStart(32, 'a')]);
    // nach dem Ansehen eines Dokuments lässt sich die Seite wieder scrollen (Prüfung #64, Fund 1)
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');

    // frisch hochgeladen, mit ✕ entfernt, dann gespeichert → Datei wird gelöscht (keine Waisen)
    await tl.getByRole('button', { name: /Testverletzung/ }).click();
    await edit.getByLabel('Datei wählen').setInputFiles({ name: 'Versehen.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(edit.locator('.hist-doc')).toHaveCount(2);
    await edit.getByRole('button', { name: 'Versehen.pdf entfernen' }).click();
    await edit.getByRole('button', { name: 'Speichern' }).click();
    await expect.poll(() => deleted.length).toBe(2);
    const docs2 = (await stored(page)).docs.map((d: { name: string }) => d.name);
    expect(docs2).toEqual(['Testbrief.pdf']);

    // neues Ereignis mit Upload, dann abbrechen → Datei wird wieder gelöscht
    await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
    await sheet.getByLabel('Datei wählen').setInputFiles({ name: 'Foto.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(sheet.locator('.hist-doc')).toHaveCount(1);
    await sheet.getByRole('button', { name: 'Schließen' }).click();
    await expect.poll(() => deleted.length).toBe(3);
  });

  test('V-15: Papierkorb – gelöschte Datei an ein Ereignis zurückholen; Abbrechen legt sie wieder hinein', async ({ page }) => {
    const id = 'b'.repeat(32);
    const trash = [{ id, name: 'MRT Knie.pdf', type: 'application/pdf', size: 250000, at: '2026-11-01T08:00:00.000Z', deletedAt: '2026-11-20T08:00:00.000Z', expiresAt: '2026-12-20T08:00:00.000Z' }];
    const restored: string[] = [];
    const deleted: string[] = [];
    let listed = 0;
    await page.route('**/api/trash', (route) => {
      listed++;
      return route.fulfill({ json: { files: trash } });
    });
    await page.route('**/api/file/*/restore', (route) => {
      const rid = route.request().url().split('/').slice(-2)[0];
      restored.push(rid);
      return route.fulfill({ json: { id: rid, type: 'application/pdf', name: 'MRT Knie.pdf', size: 250000, at: '2026-11-01T08:00:00.000Z' } });
    });
    await page.route('**/api/file/*', (route) => {
      if (route.request().method() === 'DELETE') deleted.push(route.request().url().split('/').pop()!);
      return route.fulfill({ json: { ok: true } });
    });
    await startDiary(page);
    await page.goto('/#/body?v=vorgeschichte');

    // erst beim Aufklappen geladen
    await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
    const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
    await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Knie verdreht');
    await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2021');
    const bin = sheet.locator('.hist-trash');
    expect(listed).toBe(0);
    await bin.getByText('Papierkorb (30 Tage)').click();
    await expect(bin).toContainText('MRT Knie.pdf');
    await expect(bin).toContainText('gelöscht am 20.11.2026');
    expect(listed).toBe(1);
    await shot(bin, 'v15-papierkorb');

    // Abbrechen nach dem Wiederherstellen: Datei geht zurück in den Papierkorb (DELETE), nichts bleibt verknüpft
    await bin.getByRole('button', { name: 'MRT Knie.pdf wiederherstellen' }).click();
    await expect(sheet.locator('.hist-doc')).toHaveCount(1);
    await expect(bin).not.toContainText('MRT Knie.pdf');
    await sheet.getByRole('button', { name: 'Schließen' }).click();
    await expect.poll(() => deleted).toEqual([id]);
    expect((await stored(page)).docs ?? []).toEqual([]);

    // wiederherstellen und speichern: Datei hängt am Ereignis, Art neu vorgeschlagen
    await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
    await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Knie verdreht');
    await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2021');
    await bin.getByText('Papierkorb (30 Tage)').click();
    await bin.getByRole('button', { name: 'MRT Knie.pdf wiederherstellen' }).click();
    await expect(sheet.getByRole('combobox', { name: 'Art von MRT Knie.pdf' })).toHaveValue('imaging');
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    const tl = page.getByRole('region', { name: 'Zeitachse' });
    await expect(tl.getByRole('button', { name: /Knie verdreht/ })).toContainText('📎 1 Dokument');
    expect(restored).toEqual([id, id]);
    expect(deleted).toEqual([id]);
    const data = await stored(page);
    expect(data.docs).toEqual([expect.objectContaining({ id, name: 'MRT Knie.pdf', kind: 'imaging' })]);
    expect(data.history[0].docIds).toEqual([id]);
  });
});

test('B3: auch Beschwerden ohne Körperstelle (z. B. Übelkeit) genau beschreiben', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('button', { name: 'Beschwerde', exact: true }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click(); // leicht
  const more = log.locator('.qc-details.open');
  await expect(more).toContainText('Übel – genauer');
  await more.getByRole('group', { name: 'Seit wann' }).getByRole('button', { name: 'gestern' }).click();
  await more.getByRole('group', { name: 'Wie angefangen' }).getByRole('button', { name: 'allmählich' }).click();
  await more.getByRole('group', { name: 'Verlauf' }).getByRole('button', { name: 'kommt und geht' }).click();
  await more.getByRole('group', { name: 'Wie lange jeweils' }).getByRole('button', { name: 'Stunden' }).click();
  await more.getByText('Schlimmer bei', { exact: true }).click();
  await more.getByRole('group', { name: 'Schlimmer bei' }).getByRole('button', { name: 'Essen' }).click();
  await more.getByText('Besser durch', { exact: true }).click();
  await more.getByRole('group', { name: 'Besser durch' }).getByRole('button', { name: 'Ruhe' }).click();
  await shot(more, 'b3-uebel');
  await more.getByRole('button', { name: 'Fertig ✓' }).click();
  await expect(log.locator('.qc-details-sum')).toContainText('seit gestern, allmählich');
  await log.getByRole('button', { name: 'Speichern', exact: true }).click();

  const saved = await stored(page);
  const e = saved.entries.at(-1);
  const d = Object.values(e.symptomDetails)[0];
  expect(d).toMatchObject({ onset: { mode: 'gradual' }, pattern: 'episodes', episode: 'hours', worse: ['Essen'], better: ['Ruhe'] });
  // Beschwerdeliste zeigt den angegebenen Beginn statt der gezählten Tage
  await expect(page.getByRole('region', { name: 'Beschwerden' })).toContainText('seit gestern, allmählich');
  // nächster Eintrag bietet „wie zuletzt“ an
  await log.getByRole('button', { name: 'Fertig', exact: true }).click();
  await log.getByRole('button', { name: 'Beschwerde', exact: true }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click();
  await expect(log.locator('.qc-details.open').getByRole('button', { name: /wie zuletzt: seit gestern/ })).toBeVisible();
});

test('B3 auch bei Morgen/Abend: Beschwerde genauer, wird gespeichert', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  // die feste Speichern-Leiste unten kann Knöpfe verdecken – vor dem Tippen in die Mitte holen
  const tap = async (l: ReturnType<typeof page.locator>) => {
    await l.waitFor();
    await l.dispatchEvent('click');
  };
  await log.getByRole('tab', { name: /Abend/ }).click();
  await tap(log.getByRole('button', { name: /Wie geht’s dir gerade\?/ }));
  await tap(log.getByRole('radio', { name: /^Kopfschmerz: mittel/ }).first());
  await tap(log.getByRole('button', { name: /Kopfschmerz genauer/ }));
  await tap(log.getByRole('group', { name: 'Seit wann' }).getByRole('button', { name: 'heute' }));
  await tap(log.getByRole('group', { name: 'Verlauf' }).getByRole('button', { name: 'dauerhaft da' }));
  await expect(log.getByRole('button', { name: /seit heute · dauerhaft da/ })).toBeVisible();
  await tap(log.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first());
  await expect.poll(async () => ((await stored(page)).entries.length)).toBeGreaterThan(0);
  const e = (await stored(page)).entries.at(-1);
  expect(Object.values(e.symptomDetails)[0]).toMatchObject({ pattern: 'constant' });
});

/**
 * Durchsicht 02.12.: Synthetische Daten, alles relativ zum Tagebuch-Tag (beginnt um 4 Uhr).
 * - heute: Knie rechts 5/10, Wade links 0/10 („keine“), Beispiel-Tracker mit kalten Füßen
 * - kurz vor 4 Uhr (zählt zu gestern): kalte Füße aus dem Tagebuch, rechts kälter
 * - vor 3 Tagen Schulter rechts 8/10, vor 2 Tagen Zehen rechts, genau 7 Kalendertage alt: Nacken
 * - vor 4 Tagen im Tagebuch: „ganzer Körper“ kalt (keine Stelle auf der Figur)
 */
async function seedBody(page: Page) {
  await editData(page, (data) => {
    const t = data.trackers[0];
    const fid = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
    const now = new Date();
    const dayStart = new Date(now);
    if (dayStart.getHours() < 4) dayStart.setDate(dayStart.getDate() - 1);
    dayStart.setHours(4, 0, 0, 0);
    const ago = (days: number, h = 12) => { const d = new Date(dayStart); d.setDate(d.getDate() - days); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    const demo = { ...t, id: 'demo-t', quick: false, demo: true, name: 'Beispiel (Demo)' };
    data.trackers.push(demo);
    data.entries.push(
      { id: 'knie', trackerId: t.id, timestamp: now.toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2 }] },
      { id: 'wade', trackerId: t.id, timestamp: now.toISOString(), values: {}, body: [{ region: 'wade-l', feature: 'schmerz', score: 0 }] },
      { id: 'demo1', trackerId: demo.id, timestamp: now.toISOString(), values: { [fid('Kälteempfinden')]: 2, [fid('Wo kalt?')]: ['Hände'] } },
      { id: 'kalt', trackerId: t.id, timestamp: new Date(dayStart.getTime() - 90 * 60000).toISOString(), values: { [fid('Kälteempfinden')]: 2, [fid('Wo kalt?')]: ['Füße'], [fid('Kälte – welche Seite?')]: 'rechts kälter' } },
      { id: 'schulter', trackerId: t.id, timestamp: ago(3), values: {}, body: [{ region: 'schulter-r', feature: 'schmerz', score: 8, level: 3 }] },
      { id: 'zehen', trackerId: t.id, timestamp: ago(2), values: {}, body: [{ region: 'zehen-r', feature: 'kribbeln', level: 1 }] },
      { id: 'nacken', trackerId: t.id, timestamp: ago(7), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] },
      { id: 'ganz', trackerId: t.id, timestamp: ago(4), values: { [fid('Kälteempfinden')]: 1, [fid('Wo kalt?')]: ['ganzer Körper'] } },
    );
  });
  await page.reload();
}

test('Durchsicht: Heute zeigt Beschwerden am Körper wie die Figur', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  // Kachel: stärkste Beschwerde des Tages ist „mittel“ (Knie 5/10), nicht 0
  const tile = page.locator('.tw-tile').filter({ hasText: 'Beschwerden' });
  await expect(tile.locator('.tw-val strong')).toHaveText('2');
  const list = page.getByRole('region', { name: 'Beschwerden' }).first();
  await expect(list.locator('.tw-count b')).toHaveText('1');
  await expect(list.getByRole('listitem')).toHaveText([/Knie rechts · Schmerz.*mittel/]);
  await expect(list).not.toContainText('Keine Beschwerden eingetragen');
  // die Wade mit „keine“ (0/10) ist keine Beschwerde, der Beispiel-Tracker zählt nicht
  await expect(list).not.toContainText('Wade');
  await expect(list).not.toContainText('Hand');
});

test('Durchsicht: Körper – Zeitraum nach Tagebuch-Tag, Stärke 0, Reihenfolge, Farbe, ein Knopf', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await seedBody(page);
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  const range = page.getByRole('group', { name: 'Zeitraum' });
  const lit = page.locator('.body-lit');
  const top = page.getByRole('region', { name: 'Häufigste Stellen' });

  // Heute = Tagebuch-Tag: die Füße von kurz vor 4 Uhr gehören zu gestern, die Wade (0/10) und der Beispiel-Tracker leuchten nicht
  await range.getByRole('button', { name: 'Heute' }).click();
  await expect(lit).toHaveText('Leuchtet (Heute): Knie rechts');
  await expect(top.getByRole('listitem')).toHaveCount(1);
  await expect(page.locator('.body-cold-all')).toHaveCount(0);

  // 7 T = heute und 6 Tage davor: der 7 Kalendertage alte Nacken fehlt; „rechts kälter“ zeigt beide Füße
  await range.getByRole('button', { name: '7 T' }).click();
  await expect(lit).toContainText('Fuß rechts');
  await expect(lit).toContainText('Fuß links');
  await expect(lit).not.toContainText('Nacken');
  // „ganzer Körper“ kalt hat keine Stelle – steht als Hinweis unter „Leuchtet“
  await expect(page.locator('.body-cold-all')).toHaveText('Dazu: ganzer Körper kalt (1×, aus dem Tagebuch)');

  // 30 T: sechs Stellen, alle einmal – die stärkste (Schulter 8/10) steht oben, der Rest „und 1 weitere“
  await range.getByRole('button', { name: '30 T' }).click();
  await expect(top.getByRole('listitem')).toHaveCount(5);
  await expect(top.getByRole('listitem').first()).toContainText('Schulter rechts');
  await expect(top.getByRole('listitem').nth(1)).toContainText('Knie rechts');
  await expect(top).toContainText('und 1 weitere');

  // Filter „Art“: Farbe bleibt die Stärke-Farbe (wie Legende und Listenpunkte), nicht die Merkmalsfarbe
  await page.getByRole('combobox').filter({ hasText: 'Alle Beschwerden' }).selectOption('kaelte');
  const foot = page.locator('.bf-region.has[aria-label="Fuß rechts"]');
  await expect(foot).toBeVisible();
  const footColor = await foot.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bf'));
  expect(footColor.toLowerCase()).not.toBe('#4fb3c4');
  const dot = await top.getByRole('button', { name: /Fuß rechts/ }).locator('i').evaluate((el) => (el as HTMLElement).style.background);
  expect(await foot.evaluate((el, c) => { const s = document.createElement('i'); s.style.background = c; return s.style.background; }, footColor)).toBe(dot);
  await page.getByRole('combobox').filter({ hasText: 'Kälte' }).selectOption('');

  // ohne gewählte Stelle: großer Knopf; mit gewählter Stelle nur „Beschwerde hier eintragen“ und das Stellen-Fenster
  await expect(page.getByRole('button', { name: '＋ Beschwerde eintragen' })).toBeVisible();
  await top.getByRole('button', { name: /Knie rechts/ }).click();
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Beschwerde eintragen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Beschwerde hier eintragen' })).toBeVisible();

  // nach dem Speichern: Bestätigung sichtbar oben bei der Figur
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  for (let i = 0; i < 12 && !(await flow.getByRole('button', { name: 'Speichern', exact: true }).isVisible()); i++) await flow.getByRole('button', { name: /Weiter|Überspringen/ }).first().click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gespeichert um' })).toBeInViewport();
});

test('Durchsicht: Zeitraffer nennt die Woche, letzte Woche endet heute', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  const range = page.getByRole('group', { name: 'Zeitraum' });
  const lastWeek = await page.evaluate(() => {
    const d = new Date();
    if (d.getHours() < 4) d.setDate(d.getDate() - 1);
    d.setDate(d.getDate() - 6);
    return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  });
  await page.getByRole('button', { name: /Zeitraffer/ }).click();
  await expect(range.getByRole('button', { name: '30 T' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('heading')).toContainText('Woche ab');
  await expect(page.locator('.body-lit')).toContainText(`Leuchtet (Woche ab ${lastWeek}): `, { timeout: 20000 });
  await expect(page.locator('.body-lit')).toContainText('Knie rechts');
  await expect(range.getByRole('button', { name: '30 T' })).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 });
});

test('Durchsicht: „Verlauf hier“ – Körper-Angabe bleibt im Körper, Zurück behält Stelle und Zeitraum', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '7 T' }).click();

  // Tagebuch-Angabe (kalte Füße) öffnet den Tagebuch-Eintrag; Zurück → gleiche Stelle, gleicher Zeitraum
  await page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('button', { name: /Fuß rechts/ }).click();
  await page.locator('.rp-history').getByRole('button', { name: /aus dem Tagebuch/ }).click();
  await expect(page).toHaveURL(/#\/t\/.+\/entry\/kalt/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Fuß rechts' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '7 T' })).toHaveAttribute('aria-pressed', 'true');

  // Körper-Angabe: bleibt auf der Seite, zeigt „Angabe löschen“; löschen entfernt nur diese
  await page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('button', { name: /Knie rechts/ }).click();
  const row = page.locator('.rp-history li').filter({ hasText: '5/10' });
  await row.getByRole('button').first().click();
  await expect(page).toHaveURL(/#\/body/);
  await row.getByRole('button', { name: 'Angabe löschen' }).click();
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(page.locator('.rp-history')).toHaveCount(0);
  await expect(page.getByText('Hier ist noch nichts eingetragen.')).toBeVisible();
  const ids = (await stored(page)).entries.map((e: { id: string }) => e.id);
  expect(ids).not.toContain('knie');
  expect(ids).toContain('wade');
});

test('Durchsicht: Beschwerde-Ablauf – stabile Schrittzahl, Stärke neutral, gleiche Farbe wie die Figur, Abbrechen fragt nach', async ({ page }) => {
  await startDiary(page);
  // flache Figur: dort lässt sich die Farbe der Stelle direkt ablesen
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await page.goto('/#/body?r=knie-r');
  await page.reload();
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  const count = flow.locator('.bfl-head .muted');
  await expect(flow.getByRole('heading', { name: 'Was ist dort?' })).toBeVisible();
  await expect(count).toHaveText('2/9');
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  // Gesamtzahl springt nicht, und solange nichts gewählt ist, steht dort nicht „keine“
  await expect(count).toHaveText('3/9');
  await expect(flow.locator('.bfl-score-head span')).toHaveText('bitte wählen');
  await flow.getByRole('button', { name: '5', exact: true }).click();
  await expect(flow.locator('.bfl-score-head span')).toHaveText('mittel');
  // helles Design: die Stärke-Farbe ist die Fläche hinter der dunklen Zahl (Lesbarkeit, Anzeige-Durchsicht)
  const flowColor = await flow.locator('.bfl-score-head b').evaluate((e) => getComputedStyle(e).backgroundColor);

  // Abbrechen mit Eingaben fragt nach – „Abbrechen“ im Dialog lässt alles stehen
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Eingaben verwerfen?');
  await ask.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(flow.locator('.bfl-score-head b')).toHaveText('5/10');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();

  // gleiche Stärke = gleiche Farbe im Ablauf und auf der Figur
  const knee = page.locator('.body-figure').getByRole('button', { name: 'Knie rechts', exact: true });
  const figureColor = await knee.evaluate((e) => (e as SVGElement).style.getPropertyValue('--bf'));
  expect(figureColor).toBe(flowColor);

  // ohne eigene Eingaben schließt Abbrechen sofort
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(flow).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // mit Eingaben: „Verwerfen“ schließt ohne zu speichern
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  await flow.getByRole('button', { name: 'Kälte', exact: true }).click();
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Verwerfen' }).click();
  await expect(flow).toHaveCount(0);
  const saved = await stored(page);
  expect(saved.entries.filter((e: { body?: unknown[] }) => e.body?.length)).toHaveLength(1);
});

test('Durchsicht: Vorgeschichte – einen Tag, den es im Monat nicht gibt, nicht still verwerfen', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body?v=vorgeschichte');
  const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
  const tl = page.getByRole('region', { name: 'Zeitachse' });

  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Fuß umgeknickt');
  const when = sheet.getByRole('group', { name: /^Wann\?/ });
  await when.getByRole('textbox', { name: 'Jahr' }).fill('2019');
  await when.getByRole('combobox', { name: 'Monat' }).selectOption({ label: 'Feb' });
  await when.getByRole('textbox', { name: 'Tag' }).fill('31');
  // 31. Februar: Hinweis statt still „Februar 2019“, Speichern gesperrt
  await expect(when).toContainText('Diesen Tag gibt es in diesem Monat nicht.');
  await expect(sheet.getByRole('button', { name: 'Datum prüfen' })).toBeDisabled();
  await shot(page, 'vorgeschichte-tag-pruefen');
  // auch im Ende
  const until = sheet.getByRole('group', { name: /^Bis wann\?/ });
  await until.getByRole('textbox', { name: 'Jahr' }).fill('2019');
  await until.getByRole('combobox', { name: 'Monat' }).selectOption({ label: 'Apr' });
  await until.getByRole('textbox', { name: 'Tag' }).fill('31');
  await when.getByRole('textbox', { name: 'Tag' }).fill('28');
  await expect(when).not.toContainText('Diesen Tag gibt es');
  await expect(until).toContainText('Diesen Tag gibt es in diesem Monat nicht.');
  await expect(sheet.getByRole('button', { name: 'Datum prüfen' })).toBeDisabled();
  await until.getByRole('textbox', { name: 'Tag' }).fill('30');
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  await expect(tl.getByRole('button', { name: /Fuß umgeknickt/ })).toContainText('28.02.2019 – 30.04.2019');
  const saved = (await stored(page)).history[0];
  expect(saved.start).toEqual({ date: '2019-02-28', precision: 'day' });
});

test('Durchsicht: Vorgeschichte – Stand je Art, gleiches Jahr einmal, „aktiv“ mit vergangenem Ende', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body?v=vorgeschichte');
  const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
  const tl = page.getByRole('region', { name: 'Zeitachse' });
  const status = (name: string) => sheet.getByRole('button', { name, exact: true });

  // Untersuchung startet nicht als „abgeheilt“; zurück zu Verletzung → wieder „abgeheilt“
  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  await expect(status('abgeheilt')).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: /Untersuchung/ }).click();
  await expect(status('unbekannt')).toHaveAttribute('aria-pressed', 'true');
  await expect(status('abgeheilt')).toHaveAttribute('aria-pressed', 'false');
  await sheet.getByRole('button', { name: /Verletzung/ }).click();
  await expect(status('abgeheilt')).toHaveAttribute('aria-pressed', 'true');
  // selbst gewählter Stand bleibt beim Wechsel der Art
  await status('chronisch').click();
  await sheet.getByRole('button', { name: /Behandlung/ }).click();
  await expect(status('chronisch')).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: /Untersuchung/ }).click();
  await status('unbekannt').click();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('MRT Knie');
  await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2023');
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  await expect(tl.getByRole('button', { name: /MRT Knie/ })).toContainText('2023 · Untersuchung · ohne Körperstelle · unbekannt');

  // gleiches Jahr am Anfang und Ende: einmal; „aktiv“ mit vergangenem Ende bekommt einen Hinweis
  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  await sheet.getByRole('button', { name: /Erkrankung/ }).click();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Gürtelrose');
  await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2021');
  await sheet.getByRole('group', { name: /^Bis wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2021');
  await status('aktiv').click();
  await expect(sheet).toContainText('„aktiv“, aber schon vorbei? Bitte Stand oder „Bis wann?“ prüfen.');
  await shot(page, 'vorgeschichte-aktiv-mit-ende');
  await status('abgeheilt').click();
  await expect(sheet).not.toContainText('schon vorbei');
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  const item = tl.getByRole('button', { name: /Gürtelrose/ });
  await expect(item).toContainText('2021 · Erkrankung');
  await expect(item).not.toContainText('2021 – 2021');
});
