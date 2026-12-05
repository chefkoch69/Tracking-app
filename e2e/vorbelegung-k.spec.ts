import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, seed, shot, startDiary, stored } from './helpers';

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
      // 15:02 − 45 Min = 14:17 → abgerundet 14:15 (wie die Dauer-Knöpfe); Ende = Beginn + 45 Min, nie nach jetzt
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:15');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('15:00');
      await expect(f.locator('.act-until')).toContainText('= 45 Min');
      await bigTargets(f.locator('.act-until'));
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `vorbelegung-k1-bis-${width}`);
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Spazieren', minutes: 45 });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-02T14:15:00+01:00').toISOString());
    });

    test('K1: „bis …“ ohne frühere Dauer – Beginn jetzt − 30 Min', async ({ page }) => {
      await startDiary(page, NOW);
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'Radfahren' }).tap();
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:30');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('15:00');
    });

    test('K1 (Review): „bis …“ → „1 Std“ → „bis …“ rechnet neu statt „= 2 Min“; auch aus- und wieder einschalten', async ({ page }) => {
      await startDiary(page, NOW);
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      const start = f.getByLabel('Wann ging es los?');
      const until = f.getByLabel('bis', { exact: true });
      await f.getByRole('button', { name: 'Radfahren' }).tap();
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(start).toHaveValue('14:30');
      await f.getByRole('button', { name: '1 Std', exact: true }).tap();
      await expect(start).toHaveValue('14:00');
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(start).toHaveValue('14:30');
      await expect(until).toHaveValue('15:00');
      await expect(f.locator('.act-until')).toContainText('= 30 Min');
      // aus und wieder an
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(start).toHaveValue('15:00');
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(start).toHaveValue('14:30');
      await expect(until).toHaveValue('15:00');
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      expect((await stored(page)).entries.at(-1).activity).toEqual({ name: 'Radfahren', minutes: 30 });
    });

    test('K1 (Review): Aktivität erst nach „bis …“ gewählt – mit ihrer letzten Dauer neu gerechnet', async ({ page }) => {
      await startDiary(page, NOW);
      await seedActivity(page, 'walk1', [2026, 11, 1, 10, 0], { name: 'Spazieren', minutes: 45 });
      await page.reload();
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'bis …' }).tap();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:30');
      await f.getByRole('button', { name: 'Spazieren' }).tap();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:15');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('15:00');
      // von Hand geändert: ein anderer Name rechnet nicht mehr um
      await f.getByLabel('bis', { exact: true }).fill('14:55');
      await f.getByRole('button', { name: 'Radfahren' }).tap();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:15');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('14:55');
    });

    test('K1 (Review): Beginn gerade eben – „bis“ ohne Startwert in der Zukunft; ein Ende in der Zukunft bekommt einen Hinweis', async ({ page }) => {
      await startDiary(page, NOW);
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Aktivität' }).click();
      const f = actForm(page);
      await f.getByRole('button', { name: 'Radfahren' }).tap();
      await f.getByLabel('Wann ging es los?').fill('14:59');
      await f.getByRole('button', { name: 'bis …' }).tap();
      const until = f.getByLabel('bis', { exact: true });
      await until.tap();
      await expect(until).toHaveValue('');
      await until.fill('16:00');
      await expect(f.locator('.act-span.warn')).toContainText('bis 16:00 – das liegt noch in der Zukunft');
      await until.fill('15:00');
      await expect(f.locator('.act-span.warn')).toHaveCount(0);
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
      // Review K1, D-039 (4): Beginn leer, kein erfundenes 12:00 – ohne Beginn wird nichts gespeichert
      const start = f.getByLabel('Wann ging es los?');
      await expect(start).toHaveValue('');
      const before = (await stored(page)).entries.length;
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(f.locator('.act-err')).toHaveText('Bitte gib an, wann es losging');
      expect((await stored(page)).entries.length).toBe(before);
      // ein Tipp setzt 12:00 sichtbar, ✕ entfernt
      await start.tap();
      await expect(start).toHaveValue('12:00');
      await f.getByRole('button', { name: 'Beginn entfernen' }).tap();
      await expect(start).toHaveValue('');
      await start.fill('19:00');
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

    // ---------- K2: Beschwerde von–bis und „Seit wann?“ ----------

    const openHeadache = async (page: Page) => {
      const l = log(page);
      await l.getByRole('tab', { name: /Abend/ }).click();
      await l.getByRole('radio', { name: 'Kopfschmerz: leicht' }).tap();
      await l.getByRole('button', { name: /Kopfschmerz genauer/ }).tap();
      return { l, from: l.getByRole('group', { name: 'von' }), to: l.getByRole('group', { name: 'bis' }), since: l.getByRole('group', { name: 'Seit wann' }) };
    };

    test('K2 heute: „von“ mit jetzt · vor 30 Min · vor 1 Std · vor 2 Std, „bis“ mit „hält noch an“ (gespeichert ohne Ende)', async ({ page }) => {
      await startDiary(page, '2026-12-02T20:00:00+01:00');
      const { l, from, to, since } = await openHeadache(page);
      await expect(from.getByRole('button')).toHaveText(['jetzt', 'vor 30 Min', 'vor 1 Std', 'vor 2 Std']);
      await expect(since.getByRole('button')).toHaveText(['gerade eben', 'heute', 'gestern', 'Datum']);
      await from.getByRole('button', { name: 'vor 1 Std' }).tap();
      await expect(from.getByLabel('von')).toHaveValue('19:00');
      const ongoing = to.getByRole('button', { name: 'hält noch an' });
      // Review: nur „von“ gesetzt – „hält noch an“ ist nicht von selbst gewählt
      await expect(ongoing).toHaveAttribute('aria-pressed', 'false');
      await ongoing.tap();
      await expect(ongoing).toHaveAttribute('aria-pressed', 'true');
      // zweiter Tipp nimmt die Wahl zurück, dritter wählt wieder
      await ongoing.tap();
      await expect(ongoing).toHaveAttribute('aria-pressed', 'false');
      await ongoing.tap();
      await expect(ongoing).toHaveAttribute('aria-pressed', 'true');
      await expect(to.getByLabel('bis')).toHaveValue('');
      await bigTargets(l.locator('.timerange-wrap'));
      await bigTargets(since);
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `vorbelegung-k2-heute-${width}`);
      await l.locator('.mc-save button[type=submit]').click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.values[await fieldIdOf(page, 'Kopfschmerz von–bis')]).toEqual({ from: '19:00', to: '' });
      expect(e.values[await fieldIdOf(page, 'Kopfschmerz')]).toBe(1);
    });

    test('K2 Nachtragen: kein „jetzt“/„vor …“, Räder ab der Uhrzeit des Eintrags, Chips mit Datum statt heute/gestern', async ({ page }) => {
      await startDiary(page, NOW);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      const { l, from, to, since } = await openHeadache(page);
      await expect(from.getByRole('button', { name: /jetzt|vor / })).toHaveCount(0);
      await expect(to.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
      await expect(since.getByRole('button')).toHaveText(['zur Eintragszeit', 'am Di 01.12.', 'am Vortag 30.11.', 'Datum']);
      // Abend beim Nachtragen: sichtbar „um 21:00“ – das Rad „von“ startet dort, nicht bei jetzt (15:02)
      await from.getByLabel('von').tap();
      await expect(from.getByLabel('von')).toHaveValue('21:00');
      await expect(to.getByRole('button', { name: 'hält noch an' })).toHaveAttribute('aria-pressed', 'false');
      await to.getByLabel('bis').tap();
      await expect(to.getByLabel('bis')).toHaveValue('21:30');
      await to.getByRole('button', { name: 'Ende entfernen' }).tap();
      await expect(to.getByLabel('bis')).toHaveValue('');
      // Review: „am Vortag“ – Hinweis mit Wochentag, die Zusammenfassung der Karte ohne „seit gestern“
      await since.getByRole('button', { name: 'am Vortag 30.11.' }).tap();
      await expect(l.locator('.anam-hint')).toHaveText('seit Mo 30.11.');
      await expect(l.getByText(/seit gestern/)).toHaveCount(0);
      await since.getByRole('button', { name: 'zur Eintragszeit' }).tap();
      await expect(l.locator('.anam-hint')).toHaveText('seit Di 01.12. 21:00');
      await shot(page, `vorbelegung-k2-nachtragen-${width}`);
      await l.locator('.mc-save button[type=submit]').click();
      const e = (await stored(page)).entries.at(-1);
      const id = await fieldIdOf(page, 'Kopfschmerz');
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-01T21:00:00+01:00').toISOString());
      expect(e.values[await fieldIdOf(page, 'Kopfschmerz von–bis')]).toEqual({ from: '21:00', to: '' });
      expect(e.symptomDetails[id]).toEqual({ onset: { date: '2026-12-01', time: '21:00' } });
    });

    test('K2 (Review): „von jetzt“, dann Tipp auf „bis“ – kein Ende in der Zukunft', async ({ page }) => {
      await startDiary(page, '2026-12-02T20:00:00+01:00');
      const { from, to } = await openHeadache(page);
      await from.getByRole('button', { name: 'jetzt' }).tap();
      await expect(from.getByLabel('von')).toHaveValue('20:00');
      await to.getByLabel('bis').tap();
      await expect(to.getByLabel('bis')).toHaveValue('');
      await expect(to.getByRole('button', { name: 'hält noch an' })).toHaveAttribute('aria-pressed', 'false');
    });

    test('K2 (Review): Formular „seit dem Aufwachen“ – Aufwachzeit nur als Startwert, ohne Tipp nichts gespeichert', async ({ page }) => {
      await startDiary(page, NOW);
      await editData(page, (data) => {
        data.trackers.push({
          id: 'kopf-k2', name: 'Kopf-Test', icon: '🤕', color: '#5f3dc4', createdAt: new Date().toISOString(),
          fields: [
            { id: 'k2-range', type: 'timerange', label: 'Kopfweh', config: { fromWake: true } },
            { id: 'k2-n', type: 'number', label: 'Gläser Wasser', config: { min: 0, max: 20 } },
          ],
          schedule: { mode: 'none' }, views: ['history'],
        });
        data.health = { ...(data.health ?? {}), '2026-12-02': { date: '2026-12-02', wake: '06:40', source: 'manual' } };
      });
      await page.goto('/#/t/kopf-k2/entry');
      await page.reload();
      const from = page.getByRole('group', { name: 'von' });
      const to = page.getByRole('group', { name: 'bis' });
      // nichts vorausgefüllt, kein „hält noch an“ gewählt
      await expect(from.getByLabel('von')).toHaveValue('');
      await expect(to.getByRole('button', { name: 'hält noch an' })).toHaveCount(0);
      await page.getByLabel('Gläser Wasser').fill('3');
      await page.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect.poll(async () => (await stored(page)).entries.filter((x: { trackerId: string }) => x.trackerId === 'kopf-k2').length).toBe(1);
      const e = (await stored(page)).entries.find((x: { trackerId: string }) => x.trackerId === 'kopf-k2');
      expect(e.values).toEqual({ 'k2-n': 3 });
      // neuer Eintrag: ein Tipp auf „von“ startet bei der Aufwachzeit
      await page.goto('/#/t/kopf-k2/entry');
      await page.reload();
      await from.getByLabel('von').tap();
      await expect(from.getByLabel('von')).toHaveValue('06:40');
      await expect(to.getByRole('button', { name: 'hält noch an' })).toHaveAttribute('aria-pressed', 'false');
    });

    test('K2 ohne Tipp: von–bis und „Seit wann?“ bleiben leer und werden nicht gespeichert', async ({ page }) => {
      await startDiary(page, '2026-12-02T20:00:00+01:00');
      const { l, from, to } = await openHeadache(page);
      await expect(from.getByLabel('von')).toHaveValue('');
      await expect(to.getByRole('button', { name: 'hält noch an' })).toHaveCount(0);
      await l.locator('.mc-save button[type=submit]').click();
      const e = (await stored(page)).entries.at(-1);
      expect(Object.keys(e.values)).not.toContain(await fieldIdOf(page, 'Kopfschmerz von–bis'));
      expect(e.symptomDetails).toBeUndefined();
    });

    test('K2: „seit dem Aufwachen“ fragt die Aufwachzeit ab der letzten eigenen (nicht fest 07:00)', async ({ page }) => {
      await startDiary(page, '2026-12-02T20:00:00+01:00');
      await editData(page, (data) => {
        data.health = { ...(data.health ?? {}), '2026-12-01': { date: '2026-12-01', wake: '06:40', source: 'manual' } };
      });
      await page.reload();
      const { l, from } = await openHeadache(page);
      await l.getByRole('button', { name: /seit dem Aufwachen/ }).tap();
      const wake = l.getByLabel('Wann bist du aufgewacht?');
      await expect(wake).toHaveValue('06:40');
      await bigTargets(l.locator('.wake-ask'));
      await l.getByRole('button', { name: 'Übernehmen' }).tap();
      await expect(from.getByLabel('von')).toHaveValue('06:40');
      expect((await stored(page)).health['2026-12-02'].wake).toBe('06:40');
    });

    // ---------- K3: Vorschläge nach Tageszeit ----------

    const meals = [
      { id: 'm1', at: [2026, 10, 30, 7, 30] as [number, number, number, number, number], values: { 'Was gegessen?': 'Müsli' } },
      { id: 'm2', at: [2026, 10, 30, 12, 30] as [number, number, number, number, number], values: { 'Was gegessen?': 'Nudeln' } },
      { id: 'm3', at: [2026, 10, 28, 19, 0] as [number, number, number, number, number], values: { 'Was gegessen?': 'Brot' } },
      { id: 'm4', at: [2026, 10, 29, 19, 0] as [number, number, number, number, number], values: { 'Was gegessen?': 'Brot, Käse' } },
      { id: 'm5', at: [2026, 11, 1, 19, 0] as [number, number, number, number, number], values: { 'Was gegessen?': 'Brot' } },
    ];
    const suggest = (page: Page) => log(page).getByRole('group', { name: 'Zuletzt verwendet' }).getByRole('button');
    const openMeal = async (page: Page) => {
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Essen', exact: true }).click();
      await expect(log(page).getByLabel('Was hast du gegessen?')).toBeVisible();
    };

    test('K3: morgens zuerst, was es morgens gab, dann nach Häufigkeit – nichts vorausgefüllt', async ({ page }) => {
      await startDiary(page, '2026-12-02T08:00:00+01:00');
      await seed(page, meals);
      await openMeal(page);
      await expect(suggest(page)).toHaveText(['＋ Müsli', '＋ Brot', '＋ Nudeln', '＋ Käse']);
      await expect(log(page).getByLabel('Was hast du gegessen?')).toHaveValue('');
      await bigTargets(log(page).getByRole('group', { name: 'Zuletzt verwendet' }));
      await suggest(page).first().tap();
      await expect(log(page).getByLabel('Was hast du gegessen?')).toHaveValue('Müsli');
    });

    test('K3: mittags Nudeln zuerst', async ({ page }) => {
      await startDiary(page, '2026-12-02T12:45:00+01:00');
      await seed(page, meals);
      await openMeal(page);
      await expect(suggest(page)).toHaveText(['＋ Nudeln', '＋ Brot', '＋ Müsli', '＋ Käse']);
    });

    test('K3 Nachtragen: zählt die gewählte Uhrzeit, ohne Uhrzeit nur die Häufigkeit', async ({ page }) => {
      await startDiary(page, NOW);
      await seed(page, meals);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await openMeal(page);
      // noch keine Uhrzeit gewählt: nach Häufigkeit (Brot 3×), sonst das zuletzt Verwendete
      await expect(suggest(page).first()).toHaveText('＋ Brot');
      const wheel = log(page).getByLabel('Uhrzeit wählen');
      await wheel.fill('07:45');
      await expect(suggest(page).first()).toHaveText('＋ Müsli');
    });

    test('K3 (Review): Ein-Tipp-Favoriten nach Tageszeit – um 07:10 das Morgenmittel zuerst, nichts ohne Tipp', async ({ page }) => {
      await startDiary(page, '2026-12-05T07:10:00+01:00');
      type At = [number, number, number, number, number];
      const items = [
        ...[2, 3].flatMap((d) => [
          { id: `f${d}`, at: [2026, 11, d, 7, 15] as At, values: { 'Was gegessen?': 'Haferbrei' } },
          { id: `k${d}`, at: [2026, 11, d, 7, 30] as At, values: { 'Was gegessen?': 'Kaffee' } },
          { id: `m${d}`, at: [2026, 11, d, 7, 15] as At, values: { Medikamente: 'Testomed 5 mg' } },
        ]),
        ...[1, 2, 3].flatMap((d) => [
          { id: `b${d}`, at: [2026, 11, d, 19, 0] as At, values: { 'Was gegessen?': 'Brot' } },
          { id: `p${d}`, at: [2026, 11, d, 21, 0] as At, values: { 'Was gegessen?': 'Pfefferminztee' } },
          { id: `a${d}`, at: [2026, 11, d, 21, 30] as At, values: { Medikamente: 'Abendmittel 10 mg' } },
        ]),
      ];
      await seed(page, items);
      const before = (await stored(page)).entries.length;
      const chips = log(page).locator('.fav-chip');
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Medizin', exact: true }).click();
      await expect(chips.first()).toHaveText(/Testomed 5 mg/);
      await expect(chips).toHaveText([/Testomed 5 mg/, /Abendmittel 10 mg/]);
      await bigTargets(log(page).locator('.fav-chips'));
      await shot(page, `vorbelegung-k3-favoriten-${width}`);
      await page.reload();
      await log(page).locator('.cp-extra').getByRole('button', { name: 'Essen', exact: true }).click();
      await expect(chips.nth(0)).toHaveText(/Kaffee/);
      await expect(chips.nth(1)).toHaveText(/Haferbrei/);
      // nichts eingetragen ohne Tipp
      expect((await stored(page)).entries.length).toBe(before);
    });

    // ---------- K4: Ja/Nein ohne Antwort ist nicht „Nein“ ----------

    test('K4 „Alles“: ja/nein ohne Vorauswahl, „nein“ zählt und wird gespeichert, ohne Tipp nichts', async ({ page }) => {
      await startDiary(page, NOW);
      await editData(page, (data, { tracker }) => {
        tracker.fields.push({ id: 'fx-walk', type: 'checkbox', label: 'Draußen spazieren gewesen', config: {} });
      });
      await page.goto('/#/now?m=all');
      await page.reload();
      const yn = page.getByRole('radiogroup', { name: 'Draußen spazieren gewesen' });
      await expect(yn.getByRole('radio')).toHaveText(['ja', 'nein']);
      for (const r of await yn.getByRole('radio').all()) await expect(r).toHaveAttribute('aria-checked', 'false');
      await expect(page.locator('.quick-count')).toHaveText('Tippe an, was zutrifft');
      await bigTargets(yn);
      await yn.getByRole('radio', { name: 'nein' }).tap();
      await expect(yn.getByRole('radio', { name: 'nein' })).toHaveAttribute('aria-checked', 'true');
      await expect(page.locator('.quick-count')).toHaveText('1 Angabe');
      // ein zweiter Tipp nimmt die Antwort zurück
      await yn.getByRole('radio', { name: 'nein' }).tap();
      await expect(page.locator('.quick-count')).toHaveText('Tippe an, was zutrifft');
      await yn.getByRole('radio', { name: 'nein' }).tap();
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `vorbelegung-k4-${width}`);
      await page.locator('.quick-save button[type=submit]').click();
      const e = (await stored(page)).entries.at(-1);
      expect(e.values).toEqual({ 'fx-walk': false });
    });

    test('K4 Formular: alte Werte true/false/fehlend lesen sich als ja/nein/unbeantwortet; ohne Tipp wird kein „nein“ gespeichert', async ({ page }) => {
      await startDiary(page, NOW);
      await editData(page, (data) => {
        data.trackers.push({
          id: 'sleep-k4', name: 'Schlaf-Test', icon: '😴', color: '#5f3dc4', createdAt: new Date().toISOString(),
          fields: [
            { id: 'k4-woke', type: 'checkbox', label: 'Nachts aufgewacht', config: {} },
            { id: 'k4-hours', type: 'number', label: 'Schlafdauer', config: { min: 0, max: 24 } },
          ],
          schedule: { mode: 'none' }, views: ['history'],
        });
        const ts = (d: number) => new Date(2026, 11, d, 7, 30).toISOString();
        data.entries.push(
          { id: 'old-yes', trackerId: 'sleep-k4', timestamp: ts(1), values: { 'k4-woke': true } },
          { id: 'old-no', trackerId: 'sleep-k4', timestamp: ts(2), values: { 'k4-woke': false, 'k4-hours': 7 } },
          { id: 'old-none', trackerId: 'sleep-k4', timestamp: ts(2), values: { 'k4-hours': 6 } },
        );
      });
      const radios = (page: Page) => page.getByRole('radiogroup', { name: 'Nachts aufgewacht' }).getByRole('radio');
      const checked = async (page: Page) => (await radios(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-checked'))));
      for (const [id, want] of [['old-yes', ['true', 'false']], ['old-no', ['false', 'true']], ['old-none', ['false', 'false']]] as const) {
        await page.goto(`/#/t/sleep-k4/entry/${id}`);
        await page.reload();
        await expect(radios(page)).toHaveCount(2);
        expect(await checked(page)).toEqual(want);
      }
      // alten Eintrag ohne Antwort speichern: es kommt kein „nein“ dazu
      await page.getByRole('button', { name: 'Speichern', exact: true }).click();
      const none = (await stored(page)).entries.find((x: { id: string }) => x.id === 'old-none');
      expect(none.values).toEqual({ 'k4-hours': 6 });
      // alten „nein“-Eintrag speichern: „nein“ bleibt
      await page.goto('/#/t/sleep-k4/entry/old-no');
      await page.reload();
      await page.getByRole('button', { name: 'Speichern', exact: true }).click();
      const no = (await stored(page)).entries.find((x: { id: string }) => x.id === 'old-no');
      expect(no.values).toEqual({ 'k4-woke': false, 'k4-hours': 7 });
    });

    // ---------- K5: Befund-Datum und Start eines Versuchs ----------

    test('K5 Befund: „Datum der Blutabnahme“ leer mit heute · gestern · Datum…, Speichern erst nach einer Wahl', async ({ page }) => {
      await startDiary(page, NOW);
      await page.goto('/#/befunde');
      await page.getByRole('button', { name: '＋ Befund eintragen' }).click();
      const sheet = page.getByRole('dialog', { name: 'Befund eintragen' });
      const day = sheet.getByRole('group', { name: 'Datum der Blutabnahme' });
      await expect(day.getByRole('button')).toHaveText(['heute', 'gestern', 'Datum…']);
      for (const b of await day.getByRole('button').all()) await expect(b).toHaveAttribute('aria-pressed', 'false');
      await bigTargets(day);
      await sheet.getByLabel('Name 1').fill('Testwert K');
      await sheet.getByLabel('Ergebnis 1').fill('3');
      const saveBtn = sheet.getByRole('button', { name: '1 Wert speichern' });
      // ohne Datum: gesperrt, mit Hinweis – nichts gespeichert
      await expect(saveBtn).toBeDisabled();
      await expect(sheet.locator('.labs-date-hint')).toHaveText('Bitte zuerst das Datum der Blutabnahme wählen.');
      await day.getByRole('button', { name: 'gestern' }).tap();
      await expect(day.getByRole('button', { name: 'gestern' })).toHaveAttribute('aria-pressed', 'true');
      // „Datum…“: leeres Datumsfeld, keine Zukunft; Speichern wieder gesperrt, bis ein Datum steht
      await day.getByRole('button', { name: 'Datum…' }).tap();
      const input = day.getByLabel('Datum der Blutabnahme: Datum');
      await expect(input).toHaveValue('');
      await expect(input).toHaveAttribute('max', '2026-12-02');
      await expect(saveBtn).toBeDisabled();
      await input.fill('2026-11-20');
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, `vorbelegung-k5-befund-${width}`);
      await saveBtn.click();
      const labs = (await stored(page)).labs;
      expect(labs.map((l: { date: string; name: string }) => [l.date, l.name])).toEqual([['2026-11-20', 'Testwert K']]);
    });

    test('K5 Versuch: „Start: heute · gestern · Datum…“ – ohne Wahl startet nichts, gestern startet sofort', async ({ page }) => {
      await startDiary(page, NOW);
      await page.goto('/#/try');
      await page.getByLabel('Was möchtest du ausprobieren?').fill('Früher schlafen (Test)');
      await page.getByRole('button', { name: 'Jetzt ausprobieren …' }).tap();
      const start = page.getByRole('group', { name: 'Start' });
      await expect(start.getByRole('button')).toHaveText(['heute', 'gestern', 'Datum…', 'Abbrechen']);
      await bigTargets(start);
      // nichts gespeichert, solange kein Start gewählt ist
      expect((await stored(page)).experiments ?? []).toEqual([]);
      await start.getByRole('button', { name: 'gestern' }).tap();
      const x = (await stored(page)).experiments;
      expect(x).toHaveLength(1);
      expect(x[0]).toMatchObject({ title: 'Früher schlafen (Test)', status: 'running', startedAt: '2026-12-01' });
      await expect(page.locator('.exp-card.running')).toContainText('seit 1.12.');
    });

    test('K5 Versuch von der Liste: „Datum…“ ohne Zukunft, „Starten“ erst mit Datum', async ({ page }) => {
      await startDiary(page, NOW);
      await page.goto('/#/try');
      await page.getByLabel('Was möchtest du ausprobieren?').fill('Laktosefrei (Test)');
      await page.getByRole('button', { name: 'Auf die Liste' }).click();
      await page.locator('.exp-list li', { hasText: 'Laktosefrei (Test)' }).getByRole('button', { name: 'Starten' }).tap();
      const start = page.getByRole('group', { name: 'Start' });
      await start.getByRole('button', { name: 'Datum…' }).tap();
      const go = start.getByRole('button', { name: 'Starten' });
      await expect(go).toBeDisabled();
      const input = start.getByLabel('Start: Datum');
      await expect(input).toHaveAttribute('max', '2026-12-02');
      await input.fill('2026-12-05');
      await expect(go).toBeDisabled();
      await input.fill('2026-11-25');
      await go.tap();
      const x = (await stored(page)).experiments[0];
      expect(x).toMatchObject({ status: 'running', startedAt: '2026-11-25' });
    });
  });
}
