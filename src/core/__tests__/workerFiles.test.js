import { describe, expect, it } from 'vitest';
import { browser, fakeKV, loadWorker } from './workerHarness';

/**
 * K1c: Dokumente (Fotos/PDF) im Worker – nur nach Anmeldung, nur erlaubte Typen mit passendem Inhalt,
 * höchstens 10 MB, Abruf und Löschen. Nur synthetische Bytes.
 */

async function setup() {
  const worker = await loadWorker({ files: { '/index.html': { type: 'text/html; charset=utf-8', text: '<!doctype html>' } } });
  const env = { DATA: fakeKV(), PASSWORT: 'geheim-123' };
  const { go } = browser(worker, env, { ip: '203.0.113.9' });
  return { env, go, login: () => go('POST', '/login', { form: { password: 'geheim-123' } }) };
}

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]); // %PDF-1.7
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);

describe('Worker: Dokumente (K1c)', () => {
  it('ohne Anmeldung: weder hochladen noch abrufen', async () => {
    const { go, env } = await setup();
    expect((await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf' } })).status).toBe(401);
    await env.DATA.put('file:' + 'a'.repeat(32), PDF, { metadata: { type: 'application/pdf', name: 'x.pdf' } });
    expect((await go('GET', '/api/file/' + 'a'.repeat(32))).status).toBe(401);
  });

  it('hochladen, abrufen (gleiche Bytes, Typ, privat), löschen', async () => {
    const { go, login } = await setup();
    await login();
    const up = await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent('Arztbrief Ü.pdf') } });
    expect(up.status).toBe(200);
    const meta = await up.json();
    expect(meta).toMatchObject({ type: 'application/pdf', name: 'Arztbrief Ü.pdf', size: PDF.length });
    expect(meta.id).toMatch(/^[0-9a-f]{32}$/);
    const get = await go('GET', `/api/file/${meta.id}`);
    expect(get.status).toBe(200);
    expect(get.headers.get('content-type')).toBe('application/pdf');
    expect(get.headers.get('cache-control')).toBe('private, no-store');
    expect(get.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(PDF);
    expect((await go('DELETE', `/api/file/${meta.id}`)).status).toBe(200);
    expect((await go('GET', `/api/file/${meta.id}`)).status).toBe(404);
  });

  it('nur Fotos und PDF, Inhalt muss zum Typ passen, höchstens 10 MB', async () => {
    const { go, login } = await setup();
    await login();
    expect((await go('POST', '/api/file', { body: '<svg onload=alert(1)>', headers: { 'content-type': 'image/svg+xml' } })).status).toBe(415);
    expect((await go('POST', '/api/file', { body: '<html>', headers: { 'content-type': 'text/html' } })).status).toBe(415);
    expect((await go('POST', '/api/file', { body: '<html>', headers: { 'content-type': 'application/pdf' } })).status).toBe(415);
    expect((await go('POST', '/api/file', { body: JPG, headers: { 'content-type': 'image/jpeg' } })).status).toBe(200);
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    big.set(PDF);
    expect((await go('POST', '/api/file', { body: big, headers: { 'content-type': 'application/pdf' } })).status).toBe(413);
    expect((await go('GET', '/api/file/../auth:pw')).status).not.toBe(200);
    expect((await go('GET', '/api/file/xyz')).status).toBe(400);
  });

  it('gefährliche Zeichen im Dateinamen werden entfernt', async () => {
    const { go, login } = await setup();
    await login();
    const up = await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent('../../a<b>\n.pdf') } });
    expect((await up.json()).name).toBe('.. .. a b .pdf');
  });

  it('langer Name mit Emoji an der Schnittstelle: kein halbes Zeichen, Datei bleibt abrufbar', async () => {
    const { go, login, env } = await setup();
    await login();
    const name = 'a'.repeat(119) + '📄' + '.pdf';
    const up = await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(name) } });
    const meta = await up.json();
    expect(Array.from(meta.name)).toHaveLength(120);
    expect(meta.name.endsWith('📄')).toBe(true);
    expect((await go('GET', `/api/file/${meta.id}`)).status).toBe(200);
    // alter, kaputter Name im Speicher: Abruf wirft nicht
    await env.DATA.put('file:' + 'b'.repeat(32), PDF, { metadata: { type: 'application/pdf', name: 'x\ud83d' } });
    const old = await go('GET', '/api/file/' + 'b'.repeat(32));
    expect(old.status).toBe(200);
    expect(old.headers.get('content-disposition')).toContain('Dokument');
  });
});

describe('Worker: Papierkorb für Dokumente (V-15)', () => {
  const upload = async (go, name = 'Befund.pdf') =>
    (await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(name) } })).json();

  it('Löschen legt die Datei 30 Tage in den Papierkorb (gleiche Bytes, Metadaten, Ablauf)', async () => {
    const { go, login, env } = await setup();
    await login();
    const meta = await upload(go);
    const before = Math.floor(Date.now() / 1000);
    const del = await go('DELETE', `/api/file/${meta.id}`);
    expect(await del.json()).toEqual({ ok: true, trash: true });
    expect(env.DATA.m.has(`file:${meta.id}`)).toBe(false);
    const key = `trash:file:${meta.id}`;
    expect(new Uint8Array(env.DATA.m.get(key))).toEqual(PDF);
    const exp = env.DATA.exp.get(key);
    expect(exp - before).toBeGreaterThanOrEqual(30 * 24 * 3600 - 1);
    expect(exp - before).toBeLessThanOrEqual(30 * 24 * 3600 + 1);
    // im Papierkorb nicht abrufbar wie eine normale Datei
    expect((await go('GET', `/api/file/${meta.id}`)).status).toBe(404);
    // zweites Löschen schadet nicht und ersetzt den Papierkorb-Eintrag nicht
    expect((await go('DELETE', `/api/file/${meta.id}`)).status).toBe(200);
    expect(env.DATA.m.has(key)).toBe(true);
  });

  it('Liste zeigt Name, Typ, Größe, Lösch- und Ablaufzeit; privat und ohne Zwischenspeicher', async () => {
    const { go, login } = await setup();
    await login();
    const a = await upload(go, 'Arztbrief Ü.pdf');
    await upload(go, 'bleibt.pdf');
    await go('DELETE', `/api/file/${a.id}`);
    const res = await go('GET', '/api/trash');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const { files } = await res.json();
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ id: a.id, name: 'Arztbrief Ü.pdf', type: 'application/pdf', size: PDF.length, at: a.at });
    const days = (Date.parse(files[0].expiresAt) - Date.parse(files[0].deletedAt)) / 86400000;
    expect(Math.round(days)).toBe(30);
  });

  it('Wiederherstellen: Datei wieder abrufbar, ohne Ablauf, Papierkorb leer', async () => {
    const { go, login, env } = await setup();
    await login();
    const meta = await upload(go);
    await go('DELETE', `/api/file/${meta.id}`);
    const res = await go('POST', `/api/file/${meta.id}/restore`);
    expect(res.status).toBe(200);
    const back = await res.json();
    expect(back).toMatchObject({ id: meta.id, name: 'Befund.pdf', type: 'application/pdf', size: PDF.length });
    expect(back.deletedAt).toBeUndefined();
    expect(env.DATA.exp.has(`file:${meta.id}`)).toBe(false);
    expect(env.DATA.m.has(`trash:file:${meta.id}`)).toBe(false);
    const get = await go('GET', `/api/file/${meta.id}`);
    expect(get.status).toBe(200);
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(PDF);
    expect((await (await go('GET', '/api/trash')).json()).files).toEqual([]);
    // nicht (mehr) im Papierkorb → 404; falsche Methode → 405; kaputte ID → 400
    expect((await go('POST', `/api/file/${meta.id}/restore`)).status).toBe(404);
    expect((await go('GET', `/api/file/${meta.id}/restore`)).status).toBe(405);
    expect((await go('POST', '/api/file/../auth:pw/restore')).status).not.toBe(200);
  });

  it('ohne Anmeldung: weder Liste noch Wiederherstellen', async () => {
    const { go, env } = await setup();
    await env.DATA.put('trash:file:' + 'c'.repeat(32), PDF, { metadata: { type: 'application/pdf', name: 'x.pdf', deletedAt: new Date().toISOString() } });
    expect((await go('GET', '/api/trash')).status).toBe(401);
    expect((await go('POST', `/api/file/${'c'.repeat(32)}/restore`)).status).toBe(401);
    expect(env.DATA.m.has('trash:file:' + 'c'.repeat(32))).toBe(true);
  });
});
