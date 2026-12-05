import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/** K1a: Körper (Vorgeschichte seit D-028 ausgeblendet) – nur synthetische Daten. */

test('D-028: Verlauf › Am Körper (Tage je Stelle, 3D-Vorschau) → Stelle in 3D → Wo · Was · Wie stark → Speichern', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    const t = data.trackers[0].id;
    const now = Date.now();
    // zwei Einträge am selben Tag zählen als ein Tag
    for (let i = 0; i < 4; i++) data.entries.push({ id: `k${i}`, trackerId: t, timestamp: new Date(now - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
    data.entries.push({ id: 'k9', trackerId: t, timestamp: new Date(now - 3600000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 1 }] });
    data.entries.push({ id: 'n1', trackerId: t, timestamp: new Date(now - 86400000).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] });
    // außerhalb von 4 Wochen
    data.entries.push({ id: 'alt', trackerId: t, timestamp: new Date(now - 40 * 86400000).toISOString(), values: {}, body: [{ region: 'huefte-l', feature: 'schmerz', level: 2 }] });
    data.bodyFavorites = [{ region: 'knie-r', feature: 'schmerz' }];
  });
  await page.reload();
  // Körper-Favoriten bleiben auf „Heute“
  await expect(page.getByRole('region', { name: 'Körper-Favoriten' })).toContainText('Knie rechts · Schmerz');
  await page.locator('.tabbar').getByRole('link', { name: 'Verlauf' }).click();
  const card = page.getByRole('region', { name: 'Am Körper' });
  const rows = card.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Knie rechts');
  await expect(rows.first()).toContainText('4 Tage');
  await expect(rows.nth(1)).toContainText('Nacken');
  await expect(rows.nth(1)).toContainText('1 Tag');
  // kleine 3D-Vorschau ohne Bedienung, mit den Stellen des Zeitraums
  const b3d = card.locator('.body3d');
  if (await b3d.count()) {
    await expect(b3d).toHaveAttribute('data-marked', 'knie-r,nacken');
    await expect(card.getByRole('group', { name: 'Anatomie-Ebene' })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Vergrößern' })).toHaveCount(0);
  }
  // Nacken ist hinten → Vorschau zeigt zuerst die Seite der häufigsten Stelle (Knie: vorne)
  await expect(card.getByRole('tab', { name: 'Vorne' })).toHaveAttribute('aria-selected', 'true');
  // 3 Monate: die Hüfte von vor 40 Tagen kommt dazu
  await page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '3 Monate' }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '4 Wochen' }).click();
  await shot(page, 'verlauf-am-koerper');

  // nur Beschwerden (keine Kälte): keine Auswahl der Art, die Adresse bleibt ohne Art
  await expect(card.getByRole('tablist', { name: 'Art' })).toHaveCount(0);
  await rows.first().getByRole('button').click();
  await expect(page).toHaveURL(/#\/body\?r=knie-r$/);
  await expect(page.locator('.backbar-title')).toHaveText('Am Körper');
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  // Ebenen bleiben in der 3D-Ansicht
  if (await page.locator('.body3d').count()) await expect(page.getByRole('group', { name: 'Anatomie-Ebene' }).getByRole('button')).toHaveText(['Körper', 'Muskeln', 'Knochen', 'Beides']);
  // weg: Zeitraffer, „Leuchtet“-Liste, Favoriten-Kopie, „Häufigste Stellen“
  await expect(page.getByRole('button', { name: /Zeitraffer/ })).toHaveCount(0);
  await expect(page.locator('.body-lit')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Häufigste Stellen' })).toHaveCount(0);
  await expect(page.locator('.body-page .body-favs')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '3D-Modelle · Lizenzen' })).toHaveCount(0);

  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  // Wo ist schon gewählt → Schritt 2 von 3
  await expect(flow.getByRole('heading', { name: 'Was ist dort?' })).toBeVisible();
  await expect(flow).toContainText('Schritt 2 von 3');
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  await expect(flow).toContainText('Schritt 3 von 3');
  // 0 … 10: keine links, stark rechts (D-035)
  await expect(flow.getByRole('group', { name: 'Stärke von 0 bis 10' }).getByRole('button')).toHaveText(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await expect(flow.getByRole('button', { name: /Mehr Angaben/ })).toHaveAttribute('aria-expanded', 'false');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Gespeichert');
  const data = await stored(page);
  const saved = data.entries.find((e: any) => e.body?.[0]?.score === 6);
  expect(saved.body).toEqual([{ region: 'knie-r', feature: 'schmerz', score: 6, level: 2 }]);
});

test('N1: drei Reiter (D-028: Arzttermin unter Mehr, Körper im Verlauf), jede Hauptseite in höchstens zwei Tipps', async ({ page }) => {
  await startDiary(page);
  const bar = page.locator('nav.tabbar');
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Mehr']);
  // alle gleich breit und über die ganze Breite (390 px)
  const widths = await bar.getByRole('link').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  expect(await bar.getByRole('link').last().evaluate((e) => e.getBoundingClientRect().right)).toBeGreaterThan(390 - 20);

  // D-028: Arzttermin ist die erste Zeile unter „Mehr“ (zwei Tipps)
  await bar.getByRole('link', { name: 'Mehr' }).click();
  await page.locator('.set-row').filter({ hasText: 'Arzttermin' }).click();
  await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');

  await bar.getByRole('link', { name: 'Mehr' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
  // Versionsanzeige: welche Fassung läuft, ist sie die neueste, „App neu laden“
  const version = page.getByRole('region', { name: 'App-Version' });
  await expect(version).toContainText(/Version [0-9a-f]{7}|Version lokal/);
  await expect(version).toContainText('✓ neueste Fassung');
  await expect(version.getByRole('button', { name: 'App neu laden' })).toBeVisible();
  await shot(page, 'mehr');
  // D-028 Schritt 5: Reihenfolge – Gesundheitsdaten, dann Einstellungen (Lizenzen dabei, keine eigene Gruppe)
  await expect(page.locator('.set-group-title')).toHaveText(['Gesundheitsdaten', 'Einstellungen']);
  await expect(page.locator('.set-group').first().locator('.set-row strong')).toHaveText(['Arzttermin', 'Befunde', 'Wirkungen', 'Ausprobieren', 'Armband & Schlaf']);
  await expect(page.locator('.set-group').nth(1).locator('.set-row strong')).toHaveText(['Felder anpassen', 'Erinnerungen', 'Daten & Sicherung', 'Lizenzen']);
  for (const [row, heading] of [
    ['Befunde', 'Befunde'],
    ['Wirkungen', 'Wirkungen'],
    ['Ausprobieren', 'Ausprobieren'],
    ['Armband & Schlaf', null],
    ['Erinnerungen', null],
    ['Daten & Sicherung', 'Wo deine Daten liegen'],
  ] as const) {
    await page.goto('/#/mehr');
    await page.getByRole('link', { name: new RegExp(`^${row}`) }).click();
    if (heading) await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    // Unterseite gehört zum Reiter „Mehr“
    await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  }
  // D-028: die Vorgeschichte ist ausgeblendet – kein Eintrag unter „Mehr“, alte Adresse öffnet die 3D-Ansicht ohne sie
  await page.goto('/#/mehr');
  await expect(page.getByRole('link', { name: /Vorgeschichte/ })).toHaveCount(0);
  await page.goto('/#/body?v=vorgeschichte&from=mehr');
  await expect(page.locator('.backbar-title')).toHaveText('Am Körper');
  await expect(page.getByRole('tab', { name: 'Vorgeschichte' })).toHaveCount(0);
  // die 3D-Ansicht gehört zum Verlauf
  await expect(bar.getByRole('link', { name: 'Verlauf' })).toHaveAttribute('aria-current', 'page');
  // D-028: Lizenzen der 3D-Modelle stehen unter Mehr › Lizenzen
  await page.goto('/#/mehr');
  await page.getByRole('link', { name: /^Lizenzen/ }).click();
  await expect(page.locator('.backbar-title')).toHaveText('Lizenzen');
  await expect(page.getByRole('link', { name: '3D-Modelle · Lizenzen' })).toHaveAttribute('href', './muscles-attribution.html');
  await expect(page.locator('.licenses-card')).toContainText('CC BY-SA 4.0');
  // alte Adressen funktionieren weiter
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});

/** „＋ Mehr Angaben“ öffnen (falls zu) und einen Abschnitt aufklappen. */
async function moreSection(flow: Locator, title: string) {
  const toggle = flow.locator('.bfl-more-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  const sec = flow.locator('.bfl-sec', { has: flow.page().locator('summary', { hasText: title }) });
  if (!(await sec.evaluate((d) => (d as HTMLDetailsElement).open))) await sec.locator('summary').click();
  return sec;
}

test('B2/D-028: Beschwerde genau beschreiben – alles unter „＋ Mehr Angaben“ auf demselben Blatt', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body?r=nacken&f=schmerz');
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow).toContainText('Nacken · Schmerz');
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await expect(flow).toContainText('6/10');
  // keine weiteren Schritte – „Speichern“ steht gleich da, der Rest unter „Mehr Angaben“
  await expect(flow.getByRole('button', { name: 'Weiter' })).toHaveCount(0);
  await expect(flow.locator('.bfl-sec')).toHaveCount(0);

  const feel = await moreSection(flow, 'Wie fühlt es sich an?');
  await feel.getByRole('button', { name: 'ziehend' }).click();
  await expect(feel.locator('summary')).toContainText('ziehend');

  const since = await moreSection(flow, 'Seit wann?');
  await since.getByRole('group', { name: 'Beginn' }).getByRole('button', { name: 'gestern' }).click();
  await since.getByLabel(/Uhrzeit/).fill('07:30');
  await expect(since.locator('.bfl-hint')).toHaveText('seit gestern 07:30');
  await since.getByRole('button', { name: 'plötzlich' }).click();
  await since.getByRole('button', { name: 'nach dem Aufwachen' }).click();
  await shot(page, 'b2-seit-wann');

  const course = await moreSection(flow, 'Wie verläuft es?');
  await course.getByRole('button', { name: 'kommt und geht' }).click();
  await course.getByRole('group', { name: 'Dauer je Episode' }).getByRole('button', { name: 'Minuten' }).click();
  await course.getByRole('group', { name: 'Tageszeit' }).getByRole('button', { name: 'morgens' }).click();

  const factors = await moreSection(flow, 'Schlimmer oder besser?');
  await factors.getByRole('group', { name: 'Schlimmer bei' }).getByRole('button', { name: 'Bewegung', exact: true }).click();
  await factors.getByRole('group', { name: 'Besser durch' }).getByRole('button', { name: 'Wärme', exact: true }).click();

  const rad = await moreSection(flow, 'Strahlt es aus?');
  await rad.getByRole('combobox', { name: 'Ausstrahlung hinzufügen' }).selectOption('schulter-r');
  // Zahl am Knopf: so viele Angaben sind gemacht
  await flow.locator('.bfl-more-toggle').click();
  await expect(flow.locator('.bfl-more-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(flow.locator('.bfl-more-count')).toHaveText('8');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();

  const saved = await stored(page);
  const o = saved.entries.at(-1).body[0];
  expect(o).toMatchObject({ region: 'nacken', feature: 'schmerz', score: 6, quality: ['ziehend'], context: ['nach dem Aufwachen'], onset: { time: '07:30', mode: 'sudden' }, pattern: 'episodes', episode: 'minutes', daytime: ['morgens'], worse: ['Bewegung'], better: ['Wärme'], radiates: ['schulter-r'] });

  // Stellen-Fenster zeigt alles in einer Zeile; nächster Eintrag übernimmt „wie zuletzt“
  await expect(page.locator('.rs-history')).toContainText('seit gestern 07:30, plötzlich');
  await expect(page.locator('.rs-history')).toContainText('schlimmer bei Bewegung');
  await expect(page.locator('.rs-history')).toContainText('strahlt aus in Schulter rechts');
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  const since2 = await moreSection(flow, 'Seit wann?');
  await expect(since2.getByRole('group', { name: 'Beginn' }).getByRole('button', { name: /wie zuletzt: seit gestern/ })).toHaveAttribute('aria-pressed', 'true');
});

test('A2: Arzttermin – Termin, „Das sage ich“ mit seit wann, Fragen abhaken, Vorgeschichte nicht im Blatt', async ({ page }) => {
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
  await page.locator('nav.tabbar').getByRole('link', { name: 'Mehr' }).click();
  await page.locator('.set-row').filter({ hasText: 'Arzttermin' }).click();

  // Termin eintragen → Countdown
  const appt = page.getByRole('region', { name: 'Termin' });
  // zehn Tage nach dem festen Testtag (02.12.2026, e2e/helpers.ts)
  await appt.getByLabel('Termin').fill('2026-12-12');
  await expect(appt).toContainText('in 10 Tagen');
  await appt.getByRole('textbox', { name: 'Bei wem' }).fill('Hausarzt');

  const say = page.getByRole('region', { name: 'Das sage ich' });
  await expect(say.getByRole('listitem').filter({ hasText: 'Kopfschmerz' })).toContainText('an 6 von 6 Tagen');
  await expect(say.locator('.doc-say li').filter({ hasText: 'Nacken · Schmerz' })).toContainText('plötzlich');
  await expect(say.locator('.doc-say li').filter({ hasText: 'Nacken · Schmerz' })).toContainText('schlimmer bei Bewegung');

  // Frage hinzufügen und abhaken → abgehakte Fragen stehen nicht im Blatt
  const questions = page.getByRole('region', { name: 'Meine Fragen' });
  await questions.getByRole('textbox', { name: 'Neue Frage' }).fill('Brauche ich Physiotherapie?');
  await questions.getByRole('textbox', { name: 'Neue Frage' }).press('Enter');
  await questions.getByRole('checkbox', { name: 'Kann das vom Nacken kommen?' }).check();
  await shot(page, 'arzt');
  await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
  const report = page.locator('article.report');
  await expect(report.locator('.report-questions li')).toHaveText(['Brauche ich Physiotherapie?']);

  // D-028: Vorgeschichte ausgeblendet – nicht im Blatt, kein Schalter; gespeichert bleibt sie
  await expect(report.getByRole('heading', { name: 'Vorgeschichte' })).toHaveCount(0);
  await expect(report).not.toContainText('Testverletzung');
  await expect(page.getByRole('checkbox', { name: 'Vorgeschichte' })).toHaveCount(0);
  expect((await stored(page)).history.map((h: { id: string }) => h.id)).toEqual(['h1']);

  // bleibt nach Neuladen
  await page.goto('/#/mehr/arzt');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Termin' })).toContainText('in 10 Tagen');
  await expect(page.getByRole('region', { name: 'Termin' }).getByRole('textbox', { name: 'Bei wem' })).toHaveValue('Hausarzt');

  // Datum leeren (iOS „Löschen“) löscht den Termin nicht nebenbei
  await appt.locator('input[type="date"]').fill('');
  await expect(appt).toContainText('in 10 Tagen');

  // „Termin war ✓“ (erst am Tag des Termins): abgehakte Frage fällt weg, offene bleibt – kommt nicht als offene Frage zurück
  await appt.getByLabel('Termin ändern').fill('2026-12-02');
  await expect(appt).toContainText('abgehakte Fragen weg');
  await appt.getByRole('button', { name: 'Termin war ✓' }).click();
  await expect(questions.locator('.doc-questions li')).toHaveText(['Brauche ich Physiotherapie?✕']);
  await expect(questions.getByRole('checkbox', { name: 'Brauche ich Physiotherapie?' })).not.toBeChecked();
  await expect(appt.getByLabel('Termin')).toHaveValue('');
  await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
  await expect(report.locator('.report-questions li')).toHaveText(['Brauche ich Physiotherapie?']);
});

test('B3: auch Beschwerden ohne Körperstelle (z. B. Übelkeit) genau beschreiben', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('button', { name: 'Beschwerde', exact: true }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click(); // leicht
  // AUSKLAPPEN-6: „… – genauer“ öffnet sich nicht mehr von selbst – antippen
  await log.locator('.qc-details-head', { hasText: 'Übel – genauer' }).click();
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
  await expect(log.locator('.qc-details-sum').first()).toContainText('seit gestern, allmählich');
  await log.getByRole('button', { name: /^Speichern/ }).click();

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
  await log.locator('.qc-details-head', { hasText: 'Übel – genauer' }).click();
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

test('Durchsicht/D-028: Am Körper – Tagebuch-Tag, Stärke 0, Reihenfolge, Arten getrennt, Farbe wie in 3D, ein Knopf', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await seedBody(page);
  await page.locator('.tabbar').getByRole('link', { name: 'Verlauf' }).click();
  const card = page.getByRole('region', { name: 'Am Körper' });
  const rows = card.getByRole('listitem');
  // D-037: „Am Körper“ steht unter „Letzte Tage“ – die Figur lädt erst, wenn sie ins Bild kommt
  await card.scrollIntoViewIfNeeded();

  // 4 Wochen: sechs Stellen an je einem Tag. Smooth: Arten getrennt – Beschwerden (je 3) und Kälte, der Rest „und 1 weitere“.
  // Die Wade (0/10) und der Beispiel-Tracker (Hände) zählen nicht; die Füße kommen aus dem Tagebuch (kurz vor 4 Uhr = gestern).
  await expect(card.getByRole('tablist', { name: 'Art' }).getByRole('tab')).toHaveText(['Alle', 'Beschwerden', 'Kälte']);
  await expect(rows).toHaveCount(5);
  const besch = card.getByRole('list', { name: 'Beschwerden' }).getByRole('listitem');
  await expect(besch).toHaveCount(3);
  await expect(besch.first()).toContainText('Schulter rechts');
  await expect(besch.nth(1)).toContainText('Knie rechts');
  const kalt = card.getByRole('list', { name: 'Kälte' }).getByRole('listitem');
  await expect(kalt).toHaveCount(2);
  await expect(kalt.first()).toContainText('Fuß rechts');
  await expect(card).toContainText('und 1 weitere in der 3D-Ansicht');
  await expect(rows.filter({ hasText: 'Wade' })).toHaveCount(0);
  await expect(rows.filter({ hasText: 'Hand' })).toHaveCount(0);
  await expect(rows.filter({ hasText: 'Fuß rechts' })).toContainText('aus „Heute“');
  // flache Figur zeigt vorne und hinten zugleich: kein Umschalter
  await expect(card.getByRole('tablist', { name: 'Seite' })).toBeHidden();
  const dot = await rows.filter({ hasText: 'Fuß rechts' }).locator('i').evaluate((el) => (el as HTMLElement).style.background);

  await card.getByRole('button', { name: '3D-Ansicht öffnen', exact: true }).click();
  await expect(page).toHaveURL(/#\/body$/);
  // „ganzer Körper“ kalt hat keine Stelle – zählt zur Art Kälte (Legende unter der Figur)
  await expect(page.locator('.body-legend')).toContainText('Kälte 2 Tage (1× ganzer Körper)');

  // Art „Kälte“: Farbe der Art (D-029) – dieselbe wie der Punkt im Verlauf
  await page.getByRole('tablist', { name: 'Art' }).getByRole('tab', { name: 'Kälte' }).click();
  const foot = page.locator('.bf-region.has[aria-label="Fuß rechts"]');
  await expect(foot).toBeVisible();
  const footColor = await foot.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bf'));
  expect(footColor.toLowerCase()).toBe('#38c6ff');
  expect(await foot.evaluate((el, c) => { const s = document.createElement('i'); s.style.background = c; return s.style.background; }, footColor)).toBe(dot);
  await page.getByRole('tablist', { name: 'Art' }).getByRole('tab', { name: 'Alle' }).click();

  // ohne gewählte Stelle kein Eintragen-Knopf; mit Stelle das kleine Fenster mit „Neu eintragen“
  await expect(page.getByRole('button', { name: '＋ Neu eintragen' })).toHaveCount(0);
  await page.locator('.body-figure').getByRole('button', { name: 'Knie rechts', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Neu eintragen' })).toBeVisible();

  // nach dem Speichern: Bestätigung sichtbar oben bei der Figur
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gespeichert um' })).toBeInViewport();
});

test('Durchsicht: „Verlauf hier“ – Körper-Angabe bleibt im Körper, Zurück behält Stelle und Zeitraum', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  await page.goto('/#/body?r=fuss-r&z=3m');
  await expect(page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '3 Monate' })).toHaveAttribute('aria-selected', 'true');

  // Tagebuch-Angabe (kalte Füße) öffnet den Tagebuch-Eintrag; Zurück → gleiche Stelle, gleicher Zeitraum
  await page.locator('.rs-history').getByRole('button', { name: /aus dem Tagebuch/ }).click();
  await expect(page).toHaveURL(/#\/t\/.+\/entry\/kalt/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Fuß rechts' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '3 Monate' })).toHaveAttribute('aria-selected', 'true');

  // Körper-Angabe: bleibt auf der Seite, zeigt „Angabe löschen“; löschen entfernt nur diese
  await page.goto('/#/body?r=knie-r');
  const row = page.locator('.rs-history li').filter({ hasText: '5/10' });
  await row.getByRole('button').first().click();
  await expect(page).toHaveURL(/#\/body/);
  await row.getByRole('button', { name: 'Angabe löschen' }).click();
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(page.locator('.rs-history')).toHaveCount(0);
  await expect(page.getByText('Hier ist noch nichts eingetragen.')).toBeVisible();
  const ids = (await stored(page)).entries.map((e: { id: string }) => e.id);
  expect(ids).not.toContain('knie');
  expect(ids).toContain('wade');
});

test('Durchsicht: Beschwerde-Ablauf – 3 Schritte, Stärke neutral, Figur in der Farbe der Art, Abbrechen fragt nach', async ({ page }) => {
  await startDiary(page);
  // flache Figur: dort lässt sich die Farbe der Stelle direkt ablesen
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await page.goto('/#/body?r=knie-r');
  await page.reload();
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  const count = flow.locator('.bfl-head .muted');
  await expect(flow.getByRole('heading', { name: 'Was ist dort?' })).toBeVisible();
  await expect(count).toHaveText('Schritt 2 von 3');
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  // solange nichts gewählt ist, steht dort nicht „keine“
  await expect(count).toHaveText('Schritt 3 von 3');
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

  // gleiche Stärke = gleiche Farbe im Ablauf und im Fenster der Stelle (D-035); die Figur zeigt die Art (D-029)
  const badge = page.locator('.rs-history .rs-strength').first();
  await expect(badge).toHaveText('5/10');
  expect(await badge.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(flowColor);
  const knee = page.locator('.body-figure').getByRole('button', { name: 'Knie rechts', exact: true });
  const figureColor = await knee.evaluate((e) => (e as SVGElement).style.getPropertyValue('--bf'));
  expect(figureColor.toLowerCase()).toBe('#ff4d9d');

  // ohne eigene Eingaben schließt Abbrechen sofort
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(flow).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // mit Eingaben: „Verwerfen“ schließt ohne zu speichern
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  await flow.getByRole('button', { name: 'Kälte', exact: true }).click();
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Verwerfen' }).click();
  await expect(flow).toHaveCount(0);
  const saved = await stored(page);
  expect(saved.entries.filter((e: { body?: unknown[] }) => e.body?.length)).toHaveLength(1);
});

