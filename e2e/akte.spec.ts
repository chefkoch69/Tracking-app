import { expect, test, type Page } from '@playwright/test';
import { findDiagnosisLanguage } from '../src/core/clinical/language';
import { demoPatient } from '../src/core/model/demoPatients';

/**
 * Arztansicht (#/arzt/akte) am Klinik-PC: 1280 px, Maus und Tastatur. Nur synthetische Demo-Patienten.
 * Prüfaufgaben aus dem Auftrag mit gezählten Klicks.
 */

test.use({
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
});

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
};

async function open(page: Page, patient?: string) {
  await page.goto('/#/arzt/akte');
  await expect(page.getByRole('note').filter({ hasText: 'Demo – erfundene Daten' })).toBeVisible();
  if (patient) await page.getByLabel('Demo-Patient').selectOption({ label: new RegExp(patient) as unknown as string });
}
const pick = (page: Page, id: string) => page.getByLabel('Demo-Patient').selectOption(id);
const cave = (page: Page) => page.getByRole('region', { name: 'CAVE – sicherheitsrelevant' });

test('Markus: Allergien und Implantate ohne Klick, linkes Knie mit 1 Klick, seit letztem Termin mit 1 Klick', async ({ page }) => {
  let clicks = 0;
  await open(page);
  await expect(page.locator('.ak-name')).toHaveText('Markus Muster');
  await expect(page.locator('.ak-birth')).toContainText('geb. 14.03.1974');

  // 1) „Welche Allergien und Implantate?“ – steht ohne Klick im Kopf (≤ 2 Klicks)
  const c = cave(page);
  await expect(c.locator('[data-cave="allergien"]')).toContainText('Penicillin');
  await expect(c.locator('[data-cave="allergien"]')).toContainText('Hautausschlag');
  await expect(c.locator('[data-cave="implantate"]')).toContainText('Interferenzschrauben nach Kreuzbandplastik');
  await expect(c.locator('[data-cave="implantate"]')).toContainText('Knie links');
  await expect(c.locator('[data-cave="gerinnung"]')).toContainText('keine Gerinnungshemmer');
  expect(clicks).toBeLessThanOrEqual(2);
  await shot(page, 'akte-1-ueberblick');

  // 2) „Was wurde am linken Knie gemacht und wann?“ (≤ 3 Klicks)
  await page.getByRole('region', { name: 'Körper' }).getByRole('button', { name: /^Knie links \d+ Tage/ }).click();
  clicks++;
  const knee = page.getByRole('region', { name: 'Körperstelle: Knie links' });
  await expect(knee).toContainText('Kreuzbandplastik (Sehnentransplantat)');
  await expect(knee).toContainText('März 2007');
  await expect(knee).toContainText('Arthroskopie mit Teilentfernung Innenmeniskus');
  await expect(knee).toContainText('12.06.2019');
  await expect(knee).toContainText('Vorderer Kreuzbandriss');
  await expect(knee).toContainText('ca. 2006');
  await expect(knee).toContainText('MRT linkes Knie');
  await expect(knee).toContainText('Krankengymnastik Knie links');
  await expect(knee.getByText('ärztlich bestätigt').first()).toBeVisible();
  expect(clicks).toBeLessThanOrEqual(3);
  await shot(page, 'akte-2-knie-links');

  // 3) „Was hat sich seit dem letzten Termin geändert?“ (≤ 2 Klicks)
  clicks = 0;
  await page.getByRole('tab', { name: /Seit letztem Termin/ }).click();
  clicks++;
  const ch = page.getByRole('region', { name: /^Seit \d{2}\.\d{2}\.\d{4}/ });
  await expect(ch.getByRole('list', { name: 'Neue Beschwerden' })).toContainText('Schmerz unterer Rücken rechts');
  await expect(ch.getByRole('table', { name: 'Verlauf bekannter Beschwerden' })).toContainText('Schmerz Knie links');
  await expect(ch.getByRole('list', { name: 'Medikamente geändert' })).toContainText('Pantoprazol 20 mg – neu angesetzt');
  await expect(ch.getByRole('list', { name: 'Medikamente geändert' })).toContainText('Diclofenac-Gel – abgesetzt');
  await expect(ch.getByRole('list', { name: 'Neue Befunde' })).toContainText('MRT linkes Knie');
  await expect(ch.getByRole('list', { name: 'Behandlungen seit dem Datum' })).toContainText('Wirkung laut Patient');
  expect(clicks).toBeLessThanOrEqual(2);
  await expect(page).toHaveURL(/#\/arzt\/akte\/anamnese\?m=seit$/);
  await shot(page, 'akte-3-seit-termin');
});

test('„Nicht erfasst“ und „keine bekannt“ sind klar unterscheidbar', async ({ page }) => {
  await open(page);
  await pick(page, 'anna');
  const allergies = cave(page).locator('[data-cave="allergien"]');
  await expect(allergies).toContainText(/keine bekannt \(Angabe vom \d{2}\.\d{2}\.\d{4}\)/);
  await expect(allergies.locator('.ak-unrec')).toHaveCount(0);
  await expect(allergies.locator('.ak-none')).toHaveCount(1);

  await pick(page, 'unklar');
  const implants = cave(page).locator('[data-cave="implantate"]');
  await expect(implants.locator('.ak-unrec')).toHaveText(/nicht erfasst/);
  await expect(implants).not.toContainText('keine');
  // Verfügungen ohne Angabe: „nicht erfasst“, nie ausgeblendet
  await expect(cave(page).locator('.ak-directives .ak-unrec')).toHaveCount(3);
});

test('Fall „Unklar“: Widersprüche und ungenaue Angaben stehen sichtbar, nichts still korrigiert', async ({ page }) => {
  await open(page);
  await pick(page, 'unklar');
  await expect(page.locator('.ak-name')).toHaveText('Kim Unklar');
  const allergies = cave(page).locator('[data-cave="allergien"]');
  await expect(allergies).toContainText('Ibuprofen');
  await expect(allergies).toContainText('außerdem angegeben: „keine bekannt“ (10.03.2026) – widersprüchlich');
  await expect(cave(page).locator('[data-cave="gerinnung"]')).toContainText('ASS');
  await expect(page.getByLabel('Freigabe')).toContainText('widersprüchliche Angaben');

  const inc = page.getByRole('list', { name: 'Widersprüchliche Angaben' });
  await expect(inc).toContainText('mit unterschiedlicher Seite: Leiste rechts und Leiste links');
  await expect(inc).toContainText('mit unterschiedlichem Zeitpunkt: Kindheit und ca. 1992');
  await expect(inc).toContainText('Ende (2018) liegt vor dem Beginn (2019)');
  await expect(inc).toContainText('unterschiedlichen Einheiten');
  const ops = page.getByRole('list', { name: 'Operationen' });
  await expect(ops.getByText('Kindheit', { exact: true })).toBeVisible();
  await expect(ops.getByText('ca. 1992', { exact: true })).toBeVisible();
  await expect(ops.locator('.ak-flag')).toHaveCount(4);
  await expect(page.getByRole('list', { name: 'Erkrankungen' })).toContainText('Datum unbekannt');
  // Lücken in der Zeitachse (Tage)
  await page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name: 'Tage' }).click();
  await expect(page.locator('.ak-gap-row').first()).toContainText(/ohne Einträge|keine Einträge/);
  await shot(page, 'akte-4-unklar');
});

test('Seiten sind immer ausgeschrieben – nie „li“/„re“', async ({ page }) => {
  await open(page);
  for (const id of ['markus', 'anna', 'lena', 'unklar']) {
    await pick(page, id);
    const names = await page.locator('.ak-region, .ak-region-link, .ak-region-btn, .ak-side').allInnerTexts();
    for (const n of names.map((x) => x.replace(/\s+\d+ (Tage|Einträge)$/, '').trim()).filter(Boolean))
      for (const part of n.split(', ')) expect(part, `${id}: ${part}`).not.toMatch(/(^|\s)(li|re|l|r)\.?$/);
    const text = await page.locator('.akte').innerText();
    expect(text).not.toMatch(/\b(li|re)\b\.?/);
  }
  await pick(page, 'markus');
  await expect(page.locator('.ak-figure .map-caption')).toHaveText(['rechts', 'links']);
  await expect(page.getByRole('region', { name: 'Körper' })).toContainText('die rechte Körperseite ist links im Bild');
  await pick(page, 'lena');
  await expect(cave(page).locator('[data-cave="implantate"]')).toContainText('Brust links');
  await expect(cave(page).locator('[data-cave="implantate"]')).toContainText('Hüfte rechts');
});

test('Bericht: Druck ergibt eine Seite mit Kopfzeile; „Als Text kopieren“ gegliedert', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await page.getByRole('tab', { name: /^Bericht/ }).click();
  const sheet = page.getByRole('article', { name: 'Kurzfassung zum Drucken' });
  await expect(sheet).toContainText('VERTRAULICH');
  await expect(sheet).toContainText('Markus Muster · geb. 14.03.1974');
  await expect(sheet).toContainText(/Erstellt \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr/);
  await expect(sheet).toContainText('DEMO – erfundene Daten');

  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  await expect(page.getByRole('region', { name: 'CAVE – sicherheitsrelevant' })).toBeHidden();
  await expect(page.locator('.ak-band')).toBeHidden();
  // zurück auf „keine Vorgabe“ – page.pdf druckt dann wie der Browser (Druck-CSS)
  await page.emulateMedia({ media: null });
  for (const id of ['markus', 'unklar', 'lena']) {
    await pick(page, id);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages, id).toBe(1);
  }
  await pick(page, 'markus');

  await page.getByRole('button', { name: 'Als Text kopieren' }).click();
  await expect(page.getByRole('status')).toContainText('Kopiert');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.split('\n')[0]).toBe('VERTRAULICH – DEMO, ERFUNDENE DATEN – Patientenakte (Auszug, nur lesen)');
  expect(text).toContain('Patient/in: Markus Muster · geb. 14.03.1974');
  for (const h of ['CAVE (sicherheitsrelevant)', '1. ANLASS UND FRAGEN', '2. JETZIGE BESCHWERDEN', '3. VORGESCHICHTE', '4. MEDIKATION', '5. BEFUNDE', '9. BEHANDELNDE']) expect(text).toContain(h);
  await expect(page.getByRole('textbox', { name: 'Text zum Einfügen' })).toHaveValue(/VERTRAULICH/);
  // Zugriffsprotokoll: Öffnen, Druck/Kopie vermerkt (nur im Arbeitsspeicher)
  await page.getByText(/Zugriffsprotokoll dieser Sitzung/).click();
  await expect(page.locator('.ak-log')).toContainText('copy-text');
});

test('Keine Patientendaten im Browser-Speicher nach Verlassen; keine fremden Anfragen', async ({ page }) => {
  const foreign: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) foreign.push(r.url());
  });
  // Service Worker aktiv werden lassen, damit sein Zwischenspeicher mitgeprüft wird
  await page.goto('/');
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 4000))]);
  });
  await page.reload();
  await page.goto('/#/arzt/akte');
  await expect(page.locator('.ak-name')).toHaveText('Markus Muster');
  for (const id of ['anna', 'lena', 'unklar', 'markus']) await pick(page, id);
  await page.keyboard.press('Control+k');
  await page.getByRole('searchbox', { name: 'Suchbegriff' }).fill('penicillin');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Schließen' }).click();
  await expect(page).toHaveURL(/#\/arzt$/);
  await expect(page.locator('.akte')).toHaveCount(0);

  const stored = await page.evaluate(async () => {
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join('\n');
    const dbs = 'databases' in indexedDB ? (await indexedDB.databases()).map((d) => d.name ?? '') : [];
    const cached: string[] = [];
    if ('caches' in window) for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) cached.push(r.url);
    return { local: dump(localStorage), session: dump(sessionStorage), dbs, cached };
  });
  for (const needle of ['Markus Muster', 'Anna Beispiel', 'Lena Probe', 'Kim Unklar', 'Penicillin', 'Kreuzband', 'Apixaban', 'Interferenzschrauben']) {
    expect(stored.local, needle).not.toContain(needle);
    expect(stored.session, needle).not.toContain(needle);
  }
  expect(stored.dbs).toEqual([]);
  expect(stored.cached.filter((u) => /AkteRoute/.test(u))).toEqual([]);
  expect(foreign).toEqual([]);
});

test('Sperre nach 5 Minuten ohne Eingabe (gefälschte Uhr), Entsperren', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await expect(page.locator('.ak-name')).toHaveText('Markus Muster');
  await page.clock.fastForward('04:30');
  await expect(page.locator('.ak-name')).toBeVisible();
  await page.clock.fastForward('00:40');
  const locked = page.getByRole('dialog', { name: 'Akte gesperrt' });
  await expect(locked).toBeVisible();
  // gesperrt: keine Patientendaten mehr im Dokument
  await expect(page.locator('.ak-name')).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toContain('Penicillin');
  await locked.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.locator('.ak-name')).toHaveText('Markus Muster');
  // Rückkehr in den Tab nach Ablauf
  await page.clock.fastForward('06:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('dialog', { name: 'Akte gesperrt' })).toBeVisible();
});

test('Tastatur: Modi, Reiter und Suche ohne Maus', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Alt+2');
  await expect(page.getByRole('tab', { name: /Seit letztem Termin/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Alt+3');
  await expect(page.getByRole('tab', { name: /Fachansicht/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Fach', { exact: true })).toHaveValue('ortho');
  await page.keyboard.press('Alt+b');
  await expect(page.getByRole('tab', { name: /Befunde & Labor/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: /Befunde & Labor/ })).toBeFocused();
  await expect(page.getByRole('table', { name: 'Laborwerte' })).toContainText('über dem Referenzbereich');
  await page.keyboard.press('Alt+1');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('searchbox', { name: 'Suchbegriff' })).toBeFocused();
  await page.keyboard.type('kreuzbandplastik');
  await expect(page.getByRole('listbox', { name: 'Treffer' })).toContainText('Kreuzbandplastik (Sehnentransplantat)');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Suche in der Akte' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /^Anamnese/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('searchbox', { name: 'Suchbegriff' })).toBeFocused();
  await page.keyboard.type('knie links');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Körperstelle: Knie links' })).toBeVisible();
});

test('Fachansicht filtert nach Konfiguration; Dunkelmodus umschaltbar', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: /Fachansicht/ }).click();
  const sp = page.getByRole('region', { name: 'Fachansicht' });
  await expect(sp).toContainText('Kreuzbandplastik');
  await expect(sp).not.toContainText('Bluthochdruck');
  await page.getByLabel('Fach', { exact: true }).selectOption('innere');
  await expect(sp).toContainText('Bluthochdruck');
  await expect(sp).not.toContainText('Kreuzbandplastik (Sehnentransplantat)');
  await page.getByRole('button', { name: 'Dunkel' }).click();
  await expect(page.locator('.akte')).toHaveAttribute('data-akte-theme', 'dunkel');
  const bg = await page.locator('.akte').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe('rgb(15, 23, 32)');
});

test('Kein Text formuliert eine Diagnose, Ursache oder Empfehlung', async ({ page }) => {
  await open(page);
  const tabs = ['Anamnese', 'Verlauf', 'Befunde & Labor', 'Therapien', 'Dokumente', 'Bericht'];
  for (const id of ['markus', 'anna', 'lena', 'unklar']) {
    await pick(page, id);
    for (const mode of ['Überblick', 'Seit letztem Termin', 'Fachansicht']) {
      await page.getByRole('tab', { name: new RegExp(`^${mode}`) }).click();
      for (const t of tabs) {
        await page.getByRole('tab', { name: new RegExp(`^${t.replace('&', '&')}`) }).click();
        const text = await page.locator('.akte').innerText();
        // Fragen des Patienten sind seine eigenen Worte, keine App-Aussage
        const questions = (demoPatient(id as 'markus').profile?.questions ?? '').split('\n').filter(Boolean);
        const own = questions.reduce((acc, q) => acc.split(q).join(''), text);
        expect(findDiagnosisLanguage(own), `${id} · ${mode} · ${t}`).toEqual([]);
      }
    }
  }
});

test('Zugang von „Arzt“ und alte Adresse #/arzt bleibt', async ({ page }) => {
  await page.goto('/#/arzt');
  await page.getByRole('link', { name: 'Öffnen ›' }).first().click();
  await expect(page).toHaveURL(/#\/arzt\/akte/);
  await expect(page.locator('.ak-name')).toHaveText('Markus Muster');
  await page.goto('/#/arzt/akte/befunde?m=seit');
  await expect(page.getByRole('tab', { name: /Befunde & Labor/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: /Seit letztem Termin/ })).toHaveAttribute('aria-selected', 'true');
});
