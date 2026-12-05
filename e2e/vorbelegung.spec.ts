import { expect, test, type Page } from '@playwright/test';
import { editData, seed, shot, startDiary, stored, storedEntries } from './helpers';

// D-039 – Vorbelegungen und Startwerte. Mobile Breite 390 px, feste Uhr, nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
/** Abend heute, 21:45 (Freitag, 04.12.2026) */
const EVENING = '2026-12-04T21:45:00+01:00';

/** Das Uhrzeitfeld und seine Knöpfe (jetzt, „… wie zuletzt“, ✕). */
const timeField = (page: Page, label: string) => {
  const input = log(page).getByLabel(label);
  return { input, box: input.locator('xpath=ancestor::div[contains(@class,"time-input")][1]') };
};

test('Wecker: Antippen setzt 08:00, kein „jetzt“, ✕ leert, ohne Antippen bleibt es leer (N1)', async ({ page }) => {
  await startDiary(page, EVENING);
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const save = l.locator('.mc-save button[type=submit]');
  // abends direkt sichtbar, nicht unter „Mehr Angaben“
  const alarm = timeField(page, 'Worauf stellst du den Wecker?');
  await expect(alarm.input).toBeVisible();
  await expect(alarm.input).toHaveValue('');
  await expect(alarm.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await expect(save).toHaveText('Speichern');
  // Handy weggelegt: heute abends gibt es „jetzt“
  await expect(timeField(page, 'Wann hast du das Handy weggelegt?').box.getByRole('button', { name: 'jetzt' })).toBeVisible();

  await alarm.input.click();
  await expect(alarm.input).toHaveValue('08:00');
  await expect(save).toHaveText('Speichern (1)');
  await shot(page, 'vorbelegung-wecker');
  await alarm.box.getByRole('button', { name: 'Uhrzeit entfernen' }).click();
  await expect(alarm.input).toHaveValue('');
  await expect(save).toHaveText('Speichern');
});

test('Wecker: eigene letzte Werte als Chips „wie zuletzt“, 08:00 nicht doppelt (N1)', async ({ page }) => {
  await startDiary(page, EVENING);
  await seed(page, [
    { id: 'w1', at: [2026, 11, 2, 22, 0], values: { 'Wecker gestellt auf': '07:00' } },
    { id: 'w2', at: [2026, 11, 3, 22, 0], values: { 'Wecker gestellt auf': '06:30' } },
    { id: 'w3', at: [2026, 11, 1, 22, 0], values: { 'Wecker gestellt auf': '08:00' } },
  ]);
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const alarm = timeField(page, 'Worauf stellst du den Wecker?');
  const chips = alarm.box.getByRole('button', { name: /wie zuletzt/ });
  await expect(chips).toHaveText(['06:30 wie zuletzt', '07:00 wie zuletzt']);
  // das Rad startet trotzdem bei 08:00
  await alarm.input.click();
  await expect(alarm.input).toHaveValue('08:00');
  await chips.first().click();
  await expect(alarm.input).toHaveValue('06:30');
});

test('Nachtragen: kein „jetzt“ bei „Handy weggelegt“, Start beim eigenen letzten Wert (F1, N3)', async ({ page }) => {
  await startDiary(page, EVENING);
  await seed(page, [{ id: 'h1', at: [2026, 11, 1, 23, 20], values: { 'Handy weggelegt um': '23:12' } }]);
  await page.getByRole('button', { name: 'Tag davor' }).click();
  const l = log(page);
  await expect(l.getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  await l.getByRole('tab', { name: /Abend/ }).click();
  const phone = timeField(page, 'Wann hast du das Handy weggelegt?');
  await expect(phone.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  // Chip genau wie eingetragen (passt zu „zuletzt 23:12 Uhr“), nur das Rad startet gerundet
  await expect(phone.box.getByRole('button', { name: '23:12 wie zuletzt' })).toBeVisible();
  // auch beim Wecker nie „jetzt“
  await expect(timeField(page, 'Worauf stellst du den Wecker?').box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await phone.input.click();
  await expect(phone.input).toHaveValue('23:10');
  await shot(page, 'vorbelegung-nachtragen');
});

test('Nachtragen ohne eigene Werte: „Handy weggelegt“ startet bei 23:00', async ({ page }) => {
  await startDiary(page, EVENING);
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await log(page).getByRole('tab', { name: /Abend/ }).click();
  const phone = timeField(page, 'Wann hast du das Handy weggelegt?');
  await expect(phone.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await phone.input.click();
  await expect(phone.input).toHaveValue('23:00');
});

test('Messen: erstes + beginnt beim typischen Wert, mit Verlauf beim letzten eigenen Wert (N5)', async ({ page }) => {
  await startDiary(page, '2026-12-04T09:00:00+01:00');
  await seed(page, [{ id: 'p1', at: [2026, 11, 3, 8, 0], values: { Puls: 64 } }]);
  const l = log(page);
  await l.locator('.cp-chip', { hasText: 'Messen' }).first().click();
  const row = (label: string) => l.locator('.cp-body .field', { hasText: label });
  const top = row('Blutdruck oben');
  await expect(top.locator('input')).toHaveValue('');
  // ohne Verlauf kein Hinweis „zuletzt …“
  await expect(top.locator('.number-last')).toHaveCount(0);
  await top.getByRole('button', { name: 'mehr' }).click();
  await expect(top.locator('input')).toHaveValue('121');
  // − beim leeren Feld: typischer Wert minus 1
  const bottom = row('Blutdruck unten');
  await bottom.getByRole('button', { name: 'weniger' }).click();
  await expect(bottom.locator('input')).toHaveValue('79');
  // Puls: grauer Hinweis, nicht als Wert; + beginnt beim letzten Wert
  const pulse = row('Puls');
  await expect(pulse.locator('.number-last')).toHaveText('zuletzt 64 bpm · gestern');
  await expect(pulse.locator('input')).toHaveValue('');
  await shot(page, 'vorbelegung-messen');
  await pulse.getByRole('button', { name: 'mehr' }).click();
  await expect(pulse.locator('input')).toHaveValue('65');
  await expect(pulse.locator('.number-last')).toHaveCount(0);
  // nichts getippt = nichts gespeichert: Temperatur und Gewicht bleiben leer
  await l.locator('.cp-body .mc-save').getByRole('button', { name: /^Speichern/ }).click();
  const saved = (await storedEntries(page)).find((x) => x.id !== 'p1')!;
  expect(saved.values).toEqual({ 'Blutdruck oben': 121, 'Blutdruck unten': 79, Puls: 65 });
});

test('Wecker: Wischen über das Feld und Fokus allein setzen nichts; ✕ und Speichern ohne Wecker speichern keinen Wecker (Regel 1)', async ({ page }) => {
  await startDiary(page, EVENING);
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  const save = l.locator('.mc-save button[type=submit]');
  const alarm = timeField(page, 'Worauf stellst du den Wecker?');
  // Wischen: der Finger setzt auf (pointerdown), der Browser macht daraus ein Rollen (pointercancel) – kein Tipp
  await alarm.input.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 7 });
  await alarm.input.dispatchEvent('pointercancel', { pointerType: 'touch', isPrimary: true, pointerId: 7 });
  // die App (oder ein Bildschirmleser) fokussiert das Feld – auch das ist kein Tipp
  await alarm.input.focus();
  await expect(alarm.input).toHaveValue('');
  await expect(save).toHaveText('Speichern');

  // Tipp setzt 08:00, ✕ nimmt es wieder weg
  await alarm.input.click();
  await expect(alarm.input).toHaveValue('08:00');
  // Tippflächen am Uhrzeitfeld: mindestens 44 px
  const clear = alarm.box.getByRole('button', { name: 'Uhrzeit entfernen' });
  const size = await clear.boundingBox();
  expect(size!.height).toBeGreaterThanOrEqual(44);
  expect(size!.width).toBeGreaterThanOrEqual(44);
  await clear.click();
  await expect(alarm.input).toHaveValue('');

  // nur Handy weggelegt eintragen und speichern: kein Wecker im Eintrag
  const phone = timeField(page, 'Wann hast du das Handy weggelegt?');
  const now = phone.box.getByRole('button', { name: 'jetzt' });
  expect((await now.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await now.click();
  await expect(phone.input).toHaveValue('21:45');
  await expect(save).toHaveText('Speichern (1)');
  await save.click();
  const saved = await storedEntries(page);
  expect(saved).toHaveLength(1);
  expect(saved[0].values['Handy weggelegt um']).toBe('21:45');
  expect(saved[0].values).not.toHaveProperty('Wecker gestellt auf');
});

test('Schlaf (letzte Nacht) heute um 21:45: kein „jetzt“, Start 23:00, gespeichert wird nie 21:45 (F1, N3)', async ({ page }) => {
  await startDiary(page, EVENING);
  await page.getByLabel('Tageswerte', { exact: true }).getByRole('button', { name: /Schlaf/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Schlaf (letzte Nacht)' });
  const input = sheet.getByLabel('Wann hast du das Handy weggelegt?');
  const box = input.locator('xpath=ancestor::div[contains(@class,"time-input")][1]');
  await expect(input).toHaveValue('');
  await expect(box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
  await input.click();
  await expect(input).toHaveValue('23:00');
  await shot(page, 'vorbelegung-schlaf-letzte-nacht');
  const values = (await storedEntries(page)).map((x) => x.values['Handy weggelegt um']);
  expect(values).toContain('23:00');
  expect(values).not.toContain('21:45');
  // dieselbe Schlaf-Karte in „Mein Tag › Tageswerte“: auch dort kein „jetzt“
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.locator('.dc-head', { hasText: 'Schlaf (letzte Nacht)' }).click();
  const card = page.locator('.time-input').filter({ has: page.locator('input[id^="ds-"]') });
  await expect(card.first()).toBeVisible();
  await expect(card.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
});

test('Alle Felder: steht „zuletzt …“ schon über dem Messfeld, nicht noch einmal darunter', async ({ page }) => {
  await startDiary(page, EVENING);
  await seed(page, [{ id: 'g1', at: [2026, 11, 4, 18, 0], values: { Gewicht: 72.4 } }]);
  await page.goto('/#/now?m=all');
  const weight = page.locator('.quick-field', { has: page.getByLabel('Gewicht', { exact: true }) }).first();
  await expect(weight.locator('.quick-label small')).toContainText('72,4');
  // der Hinweis am Feld ist da, aber ausgeblendet
  await expect(weight.locator('.number-last')).toHaveCount(1);
  await expect(weight.locator('.number-last')).toBeHidden();
  await weight.getByRole('button', { name: 'mehr' }).click();
  await expect(weight.getByLabel('Gewicht', { exact: true })).toHaveValue('72.5');
});

// ---------------------------------------------------------------------------
// D-039 Teil 2: F2, F3, N2, N4, N5 (Tageswerte), N6, F5, N7 – bei 390 und 375 px, mit fester Uhr

/** Ortszeit Berlin als ISO-Zeitstempel, wie die App ihn speichert. */
const iso = (local: string) => new Date(`${local}+01:00`).toISOString();
/** Freitag, 04.12.2026 */
const at = (clock: string) => `2026-12-04T${clock}:00+01:00`;
const bar = (page: Page) => log(page).locator('.cp-body .mc-save');

for (const width of [390, 375]) {
  test.describe(`Teil 2 (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('F2: Beschwerde nachtragen – Speichern gesperrt bis zur Uhrzeit, keine erfundene 12:00, Rückmeldung mit Datum', async ({ page }) => {
      await startDiary(page, EVENING);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      const l = log(page);
      await l.locator('.cp-chip', { hasText: 'Beschwerde' }).click();
      const b = bar(page);
      // vor der ersten Kachel: „um“ ohne Uhrzeit, Speichern gesperrt, „Keine Beschwerden“ auch
      const time = b.getByLabel('Uhrzeit wählen');
      await expect(time).toHaveValue('');
      await expect(b.getByText('Uhrzeit wählen')).toBeVisible();
      await expect(b.getByRole('button', { name: /^Speichern/ })).toBeDisabled();
      await expect(l.getByRole('button', { name: /Keine Beschwerden/ })).toBeDisabled();
      // kein „Jetzt“ / „vor … Min“ beim Nachtragen
      await expect(b.locator('select')).toHaveCount(0);
      await l.getByRole('button', { name: 'Kopfschmerz' }).click();
      await expect(b.getByRole('button', { name: 'Speichern (1)' })).toBeDisabled();
      // ohne Tipp auf „Speichern“ nichts gespeichert
      expect(await storedEntries(page)).toHaveLength(0);
      // Tipp aufs leere Feld: Startwert sichtbar (12:00), dann selbst 14:00
      await time.click();
      await expect(b.getByLabel('Uhrzeit')).toHaveValue('12:00');
      await b.getByLabel('Uhrzeit').fill('14:00');
      await shot(page, `teil2-nachtragen-beschwerde-${width}`);
      await b.getByRole('button', { name: 'Speichern (1)' }).click();
      await expect(l.getByRole('status')).toContainText('Gespeichert · 14:00 am 03.12.');
      const [e] = await storedEntries(page);
      expect(e.timestamp).toBe(iso('2026-12-03T14:00:00'));
    });

    test('F2: Finger-Tipp aufs leere „um“ beim Nachtragen trifft das Feld, nichts anderes wird gewählt', async ({ page }) => {
      await startDiary(page, EVENING);
      await page.getByRole('button', { name: 'Tag davor' }).tap();
      const l = log(page);
      const b = bar(page);
      /** Wohin der Klick aus dem nächsten Finger-Tipp ging (der Browser prüft das erst nach pointerup). */
      const clickTarget = () =>
        page.evaluate(() => {
          (window as unknown as { __click: string[] }).__click = [];
          document.addEventListener('click', (e) => (window as unknown as { __click: string[] }).__click.push((e.target as HTMLElement).tagName + ':' + ((e.target as HTMLElement).getAttribute('type') ?? '')), { capture: true, once: true });
        });
      const clicked = () => page.evaluate(() => (window as unknown as { __click: string[] }).__click);
      // Beschwerde: nur Kopfschmerz gewählt
      await l.locator('.cp-chip', { hasText: 'Beschwerde' }).tap();
      await l.getByRole('button', { name: 'Kopfschmerz' }).tap();
      await expect(b.getByRole('button', { name: 'Speichern (1)' })).toBeDisabled();
      await clickTarget();
      await b.getByLabel('Uhrzeit wählen').tap();
      await expect(b.getByLabel('Uhrzeit')).toHaveValue('12:00');
      await expect.poll(clicked).toEqual(['INPUT:time']);
      await expect(b.getByRole('button', { name: 'Speichern (1)' })).toBeEnabled();
      await b.getByRole('button', { name: 'Speichern (1)' }).tap();
      const [e] = await storedEntries(page);
      expect(Object.keys(e.values).filter((k) => typeof e.values[k] === 'number')).toEqual(['Kopfschmerz']);
      // Essen: Tipp aufs Feld setzt die Startzeit, der Klick bleibt am Feld
      await l.locator('.cp-chip', { hasText: /^\s*\S*\s*Essen\s*$/ }).tap();
      await l.getByLabel('Was hast du gegessen?').fill('Brot');
      await clickTarget();
      await b.getByLabel('Uhrzeit wählen').tap();
      await expect(b.getByLabel('Uhrzeit')).toHaveValue('12:30');
      await expect.poll(clicked).toEqual(['INPUT:time']);
    });

    test('F2: heute „um …“ – Rad beim Essen ab 18:30, Zukunft gesperrt, gespeichert genau zur Uhrzeit', async ({ page }) => {
      await startDiary(page, EVENING);
      const l = log(page);
      await l.locator('.cp-chip', { hasText: /^\s*\S*\s*Essen\s*$/ }).click();
      await l.getByLabel('Was hast du gegessen?').fill('Brot');
      const b = bar(page);
      await b.getByLabel('Zeitpunkt').selectOption({ label: 'um …' });
      const time = b.getByLabel('Uhrzeit', { exact: true });
      // keine eigene Mahlzeit bisher: die letzte übliche Essenszeit vor jetzt (21:45 → 18:30)
      await expect(time).toHaveValue('18:30');
      await time.fill('22:30');
      await expect(b.getByRole('alert')).toHaveText('liegt in der Zukunft');
      await expect(b.getByRole('button', { name: /^Speichern/ })).toBeDisabled();
      await time.fill('12:30');
      await expect(b.getByRole('alert')).toHaveCount(0);
      await b.getByRole('button', { name: /^Speichern/ }).click();
      await expect(l.getByRole('status')).toContainText('Gespeichert · 12:30');
      const [e] = await storedEntries(page);
      expect(e.timestamp).toBe(iso('2026-12-04T12:30:00'));
      expect(e.values['Was gegessen?']).toBe('Brot');
    });

    test('F2: Abend nachtragen – „um 21:00“ steht sichtbar da und ist änderbar', async ({ page }) => {
      await startDiary(page, EVENING);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      const l = log(page);
      await l.getByRole('tab', { name: /Abend/ }).click();
      const b = bar(page);
      await expect(b.getByLabel('Uhrzeit', { exact: true })).toHaveValue('21:00');
      await timeField(page, 'Wann hast du das Handy weggelegt?').input.click();
      await b.getByLabel('Uhrzeit', { exact: true }).fill('22:15');
      await b.getByRole('button', { name: 'Speichern (1)' }).click();
      await expect(l.getByRole('status')).toContainText('Gespeichert · 22:15 am 03.12.');
      const [e] = await storedEntries(page);
      expect(e.timestamp).toBe(iso('2026-12-03T22:15:00'));
    });

    test('F3: Morgen um 11:30 speichern setzt keine Aufwachzeit', async ({ page }) => {
      await startDiary(page, at('11:30'));
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      // kein „jetzt“ nach 10 Uhr, Feld bleibt leer (unbekannt)
      const wake = timeField(page, 'Wann bist du aufgewacht?');
      await expect(wake.input).toHaveValue('');
      await expect(wake.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
      await l.getByRole('radio', { name: 'ja, sofort' }).click();
      await l.locator('.mc-save button[type=submit]').click();
      await expect(l.getByRole('status')).toContainText('Gespeichert · 11:30');
      expect((await stored(page)).health?.['2026-12-04']?.wake).toBeUndefined();
    });

    test('F3: Aufwachzeit startet beim Wecker vom Vorabend, ✕ löscht sie, Fokus allein setzt nichts', async ({ page }) => {
      await startDiary(page, at('08:00'));
      await seed(page, [{ id: 'ev', at: [2026, 11, 3, 22, 0], values: { 'Wecker gestellt auf': '06:30', 'Was ist passiert?': ['schlafen gegangen'] } }]);
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      const wake = timeField(page, 'Wann bist du aufgewacht?');
      await wake.input.focus();
      await expect(wake.input).toHaveValue('');
      expect((await stored(page)).health?.['2026-12-04']).toBeUndefined();
      // heute vor 10 Uhr gibt es „jetzt“
      await expect(wake.box.getByRole('button', { name: 'jetzt' })).toBeVisible();
      await wake.input.click();
      await expect(wake.input).toHaveValue('06:30');
      expect((await stored(page)).health['2026-12-04']).toMatchObject({ wake: '06:30', source: 'manual' });
      await wake.box.getByRole('button', { name: 'Aufwachzeit entfernen' }).click();
      await expect(wake.input).toHaveValue('');
      expect((await stored(page)).health?.['2026-12-04']?.wake).toBeUndefined();
    });

    test('F3: Aufwachzeit vom Armband bleibt – kein ✕; ohne Wecker startet das Rad bei der letzten Aufwachzeit', async ({ page }) => {
      await startDiary(page, at('09:00'));
      await editData(page, (d) => {
        d.health = {
          '2026-12-02': { date: '2026-12-02', wake: '06:40', source: 'manual' },
          '2026-12-04': { date: '2026-12-04', wake: '06:55', source: 'health' },
        };
      });
      await page.reload();
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      const wake = timeField(page, 'Wann bist du aufgewacht?');
      await expect(wake.input).toHaveValue('06:55');
      await expect(wake.box.getByRole('button', { name: 'Aufwachzeit entfernen' })).toHaveCount(0);
      // heute 09:00 (vor 10 Uhr): trotzdem kein „jetzt“ – ein Tipp ersetzte den Armband-Wert, und er stünde
      // weiter als „aus Apple Health“ da (Review)
      await expect(wake.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
      await expect(l.getByText('aus Apple Health')).toBeVisible();
      expect((await stored(page)).health['2026-12-04']).toMatchObject({ wake: '06:55', source: 'health' });
      // früherer Tag: kein „jetzt“, Start bei der letzten Aufwachzeit davor
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await l.getByRole('tab', { name: /Morgen/ }).click();
      await expect(wake.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
      await wake.input.click();
      await expect(wake.input).toHaveValue('06:40');
    });

    test('N4: Aufgestanden um startet bei Aufwachzeit + 10, ✕ leert, Chips bleiben', async ({ page }) => {
      await startDiary(page, at('11:00'));
      await editData(page, (d) => {
        d.health = { '2026-12-04': { date: '2026-12-04', wake: '06:50', source: 'manual' } };
      });
      await page.reload();
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      await l.getByRole('radio', { name: 'nach Schlummern' }).click();
      const up = timeField(page, 'Wann bist du aufgestanden?');
      await expect(up.input).toHaveValue('');
      await expect(up.box.getByRole('button', { name: 'jetzt' })).toHaveCount(0);
      await up.input.click();
      await expect(up.input).toHaveValue('07:00');
      await expect(l.locator('.getup-lie')).toContainText('10 Min liegen geblieben');
      await up.box.getByRole('button', { name: 'Uhrzeit entfernen' }).click();
      await expect(up.input).toHaveValue('');
      await expect(l.getByRole('group', { name: 'Nach dem Aufwachen' }).getByRole('button', { name: '+20 Min' })).toBeVisible();
    });

    test('N4: ohne Aufwachzeit heute vor 10 Uhr startet „Aufgestanden um“ bei jetzt', async ({ page }) => {
      await startDiary(page, at('08:12'));
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      await l.getByRole('radio', { name: 'nach Schlummern' }).click();
      const up = timeField(page, 'Wann bist du aufgestanden?');
      await up.input.click();
      // „jetzt“ ist die echte Uhrzeit, nicht gerundet
      await expect(up.input).toHaveValue('08:12');
    });

    test('N6: Favorit trägt zur Zeit der Leiste ein, Rückmeldung mit Zeit ändern und Rückgängig, Doppeltipp fragt nach', async ({ page }) => {
      await startDiary(page, EVENING);
      await seed(page, [
        { id: 'm1', at: [2026, 11, 2, 9, 0], values: { Medikamente: 'Ibuprofen 400 mg', 'Was ist passiert?': ['Medikament genommen'] } },
        { id: 'm2', at: [2026, 11, 3, 9, 0], values: { Medikamente: 'Ibuprofen 400 mg', 'Was ist passiert?': ['Medikament genommen'] } },
      ]);
      const l = log(page);
      await l.locator('.cp-chip', { hasText: 'Medizin' }).click();
      await bar(page).getByLabel('Zeitpunkt').selectOption({ label: 'vor 30 Min' });
      const chip = l.locator('.fav-chip', { hasText: 'Ibuprofen 400 mg' });
      await chip.click();
      const done = l.locator('.fav-done');
      await expect(done).toContainText('Eingetragen · 21:15');
      let mine = (await storedEntries(page)).filter((x) => !['m1', 'm2'].includes(x.id));
      expect(mine).toHaveLength(1);
      expect(mine[0].timestamp).toBe(iso('2026-12-04T21:15:00'));
      await shot(page, `teil2-favorit-${width}`);
      // derselbe Chip gleich noch einmal: Rückfrage, Abbrechen trägt nichts ein
      await chip.click();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toContainText('noch einmal eintragen?');
      await dialog.getByRole('button', { name: 'Abbrechen' }).click();
      expect((await storedEntries(page)).filter((x) => !['m1', 'm2'].includes(x.id))).toHaveLength(1);
      // Zeit ändern
      await done.getByRole('button', { name: 'Zeit ändern' }).click();
      await done.getByLabel('Uhrzeit ändern').fill('20:00');
      await expect(done).toContainText('Eingetragen · 20:00');
      mine = (await storedEntries(page)).filter((x) => !['m1', 'm2'].includes(x.id));
      expect(mine[0].timestamp).toBe(iso('2026-12-04T20:00:00'));
      // Rückgängig
      await done.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(done).toContainText('Rückgängig gemacht');
      expect((await storedEntries(page)).filter((x) => !['m1', 'm2'].includes(x.id))).toHaveLength(0);
    });

    test('N6: beim Nachtragen fragt der Favorit zuerst nach der Uhrzeit', async ({ page }) => {
      await startDiary(page, EVENING);
      await seed(page, [
        { id: 'm1', at: [2026, 11, 1, 9, 0], values: { Medikamente: 'Ibuprofen 400 mg', 'Was ist passiert?': ['Medikament genommen'] } },
        { id: 'm2', at: [2026, 11, 2, 9, 0], values: { Medikamente: 'Ibuprofen 400 mg', 'Was ist passiert?': ['Medikament genommen'] } },
      ]);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      const l = log(page);
      await l.locator('.cp-chip', { hasText: 'Medizin' }).click();
      await l.locator('.fav-chip', { hasText: 'Ibuprofen 400 mg' }).click();
      // nichts gespeichert, stattdessen die Frage nach der Uhrzeit
      expect(await storedEntries(page)).toHaveLength(2);
      const ask = l.getByRole('group', { name: 'Uhrzeit für den Eintrag' });
      await expect(ask.getByRole('button', { name: 'Eintragen' })).toBeDisabled();
      await ask.getByLabel('Uhrzeit wählen').fill('14:00');
      await ask.getByRole('button', { name: 'Eintragen' }).click();
      await expect(l.locator('.fav-done')).toContainText('Eingetragen · 14:00 am 03.12.');
      const mine = (await storedEntries(page)).filter((x) => !['m1', 'm2'].includes(x.id));
      expect(mine[0].timestamp).toBe(iso('2026-12-03T14:00:00'));
    });

    test('N2: Morgen zeigt den Wecker vom Vorabend, Ändern schreibt in den Abend-Eintrag', async ({ page }) => {
      await startDiary(page, at('08:00'));
      await seed(page, [{ id: 'ev', at: [2026, 11, 3, 22, 0], values: { 'Wecker gestellt auf': '06:30', 'Was ist passiert?': ['schlafen gegangen'] } }]);
      const l = log(page);
      await l.getByRole('tab', { name: /Morgen/ }).click();
      await l.getByRole('button', { name: /Mehr Angaben/ }).click();
      const line = l.locator('.alarm-from-evening');
      await expect(line).toContainText('Wecker (gestern Abend gestellt): 06:30');
      // kein zweites, leeres Feld „Worauf war der Wecker gestellt?“
      await expect(l.getByText('Worauf war der Wecker gestellt?')).toHaveCount(0);
      await shot(page, `teil2-wecker-morgen-${width}`);
      await line.getByRole('button', { name: 'Ändern' }).click();
      await line.getByLabel('Wecker am Abend davor').fill('06:45');
      const ev = (await storedEntries(page)).find((x) => x.id === 'ev')!;
      expect(ev.values['Wecker gestellt auf']).toBe('06:45');
      // nichts im Morgen gespeichert, solange nicht gespeichert wird
      expect(await storedEntries(page)).toHaveLength(1);
    });

    test('F5: „Handy weggelegt“ in „Schlaf (letzte Nacht)“ ohne Abend-Eintrag bleibt bei dieser Nacht, ein alter Wert vom Vortag bleibt unverändert', async ({ page }) => {
      await startDiary(page, at('08:00'));
      // schon gespeicherter Wert der Nacht davor (02.→03.12.) im Tageseintrag vom 03.: gehört nicht zur letzten Nacht
      await editData(page, (data, { tracker, fieldId }) => {
        data.entries.push({ id: 'd3', trackerId: tracker.id, timestamp: new Date(2026, 11, 3, 9, 0).toISOString(), values: { [fieldId('Handy weggelegt um')]: '23:40' }, daily: true });
      });
      await page.reload();
      await page.locator('.dc-head', { hasText: 'Schlaf (letzte Nacht)' }).click();
      const sheet = page.getByRole('dialog', { name: 'Schlaf (letzte Nacht)' });
      const input = sheet.getByLabel('Wann hast du das Handy weggelegt?');
      await expect(input).toHaveValue('');
      await input.click();
      // Start beim eigenen letzten Wert (N3)
      await expect(input).toHaveValue('23:40');
      await input.fill('23:05');
      const list = await storedEntries(page);
      // der alte Wert bleibt unverändert, der neue steht im Tageseintrag von heute (Nacht 03.→04.)
      expect(list.find((x) => x.id === 'd3')!.values['Handy weggelegt um']).toBe('23:40');
      const e = list.find((x) => x.id !== 'd3')!;
      expect(e.values['Handy weggelegt um']).toBe('23:05');
      expect(e.timestamp).toBe(iso('2026-12-04T08:00:00'));
    });

    test('„Jetzt“ gilt beim Tipp auf „Speichern“, nicht beim letzten Neuzeichnen (auch über 04:00)', async ({ page }) => {
      await startDiary(page, '2026-12-05T03:59:45+01:00');
      const l = log(page);
      await l.locator('.cp-chip', { hasText: 'Beschwerde' }).click();
      await l.getByRole('button', { name: 'Kopfschmerz' }).click();
      // 20 s später, ohne weitere Eingabe
      await page.clock.setFixedTime(new Date('2026-12-05T04:00:05+01:00'));
      await bar(page).getByRole('button', { name: /^Speichern/ }).click();
      await expect(l.getByRole('status')).toContainText('Gespeichert · 04:00');
      const [e] = await storedEntries(page);
      expect(e.timestamp).toBe(iso('2026-12-05T04:00:05'));
    });

    test('N7: beim Nachtragen öffnet der erste offene Moment', async ({ page }) => {
      await startDiary(page, EVENING);
      await seed(page, [{ id: 'mo', at: [2026, 11, 3, 8, 0], values: { 'Was ist passiert?': ['aufgestanden'] } }]);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await expect(log(page).getByRole('tab', { name: /Mittag/ })).toHaveAttribute('aria-selected', 'true');
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await expect(log(page).getByRole('tab', { name: /Morgen/ })).toHaveAttribute('aria-selected', 'true');
    });

    test('Messwerte in „Tageswerte“: grauer Hinweis, + ab letztem bzw. typischem Wert, ohne Tipp nichts gespeichert', async ({ page }) => {
      await startDiary(page, at('09:00'));
      // Karte „Messwerte“ einblenden (wie „Ausführlich“ beim Einrichten)
      await page.evaluate(() => localStorage.setItem('byot:dashboard-layout', JSON.stringify({ order: [], hidden: [], trackers: [] })));
      await seed(page, [{ id: 'p1', at: [2026, 11, 3, 8, 0], values: { Puls: 64 } }]);
      await page.locator('.dc-head', { hasText: 'Messwerte' }).click();
      const sheet = page.getByRole('dialog', { name: 'Messwerte' });
      // öffnen und ohne Eingabe verlassen: nichts gespeichert
      await sheet.getByRole('button', { name: 'Gewicht eintragen' }).click();
      await sheet.getByLabel('Gewicht in kg').blur();
      expect(await storedEntries(page)).toHaveLength(1);
      await sheet.getByRole('button', { name: 'Puls eintragen' }).click();
      const pulse = sheet.getByLabel('Puls in bpm');
      await expect(pulse).toHaveValue('');
      await expect(pulse).toHaveAttribute('placeholder', 'zuletzt 64 bpm · gestern');
      await sheet.getByRole('button', { name: 'Puls mehr' }).click();
      await expect(pulse).toHaveValue('65');
      await pulse.press('Enter');
      await sheet.getByRole('button', { name: 'Blutdruck oben eintragen' }).click();
      await sheet.getByRole('button', { name: 'Blutdruck oben mehr' }).click();
      await expect(sheet.getByLabel('Blutdruck oben in mmHg')).toHaveValue('121');
      await sheet.getByLabel('Blutdruck oben in mmHg').press('Enter');
      const daily = (await storedEntries(page)).find((x) => x.id !== 'p1')!;
      expect(daily.values).toEqual({ Puls: 65, 'Blutdruck oben': 121 });
    });
  });
}
