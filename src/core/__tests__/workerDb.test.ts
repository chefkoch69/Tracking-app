import { afterEach, describe, expect, it } from 'vitest';
import { createWorkerDb } from '../../platform/workerDb';

/**
 * Client-Adapter zum Worker (src/platform/workerDb.ts) mit nachgebildetem fetch und minimalem
 * Browser (document/window). Nur synthetische Werte.
 */

type Listener = () => void;

function fakeBrowser() {
  const docListeners: Record<string, Listener[]> = {};
  const intervals: Listener[] = [];
  const state = { focused: null as null | { tagName: string }, dirtyForm: false };
  const location = { href: 'https://x.test/#/heute', pathname: '/', hash: '#/heute' };
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = {
    visibilityState: 'visible',
    addEventListener: (t: string, f: Listener) => (docListeners[t] ??= []).push(f),
    get activeElement() {
      return state.focused;
    },
    querySelector: (sel: string) => (sel === '[data-dirty="true"]' && state.dirtyForm ? {} : null),
  };
  g.window = {
    location,
    setInterval: (f: Listener) => intervals.push(f),
    setTimeout: (f: Listener) => f(),
  };
  return {
    state,
    location,
    fire: (t: string) => (docListeners[t] ?? []).forEach((f) => f()),
    tick: () => intervals.forEach((f) => f()),
  };
}

/** fetch-Ersatz: Antwort je „METHOD pfad-ohne-query“, sonst 200 mit leerem Bestand. */
function fakeFetch(answers: Record<string, number | (() => Response)>) {
  const calls: string[] = [];
  (globalThis as unknown as Record<string, unknown>).fetch = async (path: string, init: { method?: string } = {}) => {
    const key = `${init.method ?? 'GET'} ${String(path).split('?')[0]}`;
    calls.push(`${init.method ?? 'GET'} ${path}`);
    const a = answers[key];
    if (typeof a === 'function') return a();
    if (typeof a === 'number') return new Response(JSON.stringify({ error: 'x' }), { status: a });
    if (key === 'GET /api/docs') return new Response(JSON.stringify({ docs: {}, revs: {} }));
    return new Response(JSON.stringify({ ok: true, rev: 1 }));
  };
  return calls;
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('Abgelaufene Anmeldung (V-08): nicht mitten aus einer Eingabe zur Anmeldung springen', () => {
  it('ohne laufende Eingabe: gleich zur Anmeldung, mit Rücksprung an dieselbe Stelle', async () => {
    const b = fakeBrowser();
    fakeFetch({ 'GET /api/docs': 401 });
    const db = createWorkerDb();
    await expect(db.loadAll()).rejects.toMatchObject({ code: 'login' });
    expect(b.location.href).toBe(`/login?next=${encodeURIComponent('/#/heute')}`);
  });

  it('während getippt wird: erst melden („login“), dann umleiten, sobald die Eingabe fertig ist', async () => {
    const b = fakeBrowser();
    b.state.focused = { tagName: 'TEXTAREA' };
    fakeFetch({ 'PUT /api/doc': 401 });
    const db = createWorkerDb();
    const errors: (string | undefined)[] = [];
    db.collection('entries').onSnapshot(() => {}, (e) => errors.push(e.code));
    await expect(db.doc('entries/2026-W48').set({ week: '2026-W48', items: {} }, { rev: 0 })).rejects.toMatchObject({ code: 'login' });
    expect(b.location.href).toBe('https://x.test/#/heute'); // nicht umgeleitet
    expect(errors).toEqual(['login']);
    // noch immer im Feld: Prüfen und Zurückkehren in die App leiten nicht um
    b.tick();
    b.fire('visibilitychange');
    expect(b.location.href).toBe('https://x.test/#/heute');
    // Formular halb ausgefüllt, aber Feld verlassen: weiter warten
    b.state.focused = null;
    b.state.dirtyForm = true;
    b.fire('focusout');
    expect(b.location.href).toBe('https://x.test/#/heute');
    // fertig: jetzt zur Anmeldung
    b.state.dirtyForm = false;
    b.tick();
    expect(b.location.href).toBe(`/login?next=${encodeURIComponent('/#/heute')}`);
  });

  it('wiederholte 401 melden „login“ nur einmal', async () => {
    const b = fakeBrowser();
    b.state.focused = { tagName: 'INPUT' };
    fakeFetch({ 'PUT /api/doc': 401, 'DELETE /api/doc': 401 });
    const db = createWorkerDb();
    const errors: (string | undefined)[] = [];
    db.doc('diary/meta').onSnapshot(() => {}, (e) => errors.push(e.code));
    await db.doc('diary/meta').set({ v: 1 }, { rev: 0 }).catch(() => undefined);
    await db.doc('entries/2026-W01').delete({ rev: 1 }).catch(() => undefined);
    expect(errors).toEqual(['login']);
  });
});

describe('Fehlerabgleich des Clients (V-09)', () => {
  it('409 → conflict, 428 → update_required, 413 → quota_exceeded, 500 → upstream_error, Netzfehler → unavailable', async () => {
    fakeBrowser();
    const cases: [number | 'netz', string][] = [
      [409, 'conflict'],
      [428, 'update_required'],
      [413, 'quota_exceeded'],
      [500, 'upstream_error'],
      ['netz', 'unavailable'],
    ];
    for (const [status, code] of cases) {
      fakeFetch({
        'PUT /api/doc': status === 'netz' ? () => { throw new TypeError('Failed to fetch'); } : status,
        'DELETE /api/doc': status === 'netz' ? () => { throw new TypeError('Failed to fetch'); } : status,
      });
      const db = createWorkerDb();
      await expect(db.doc('diary/meta').set({ v: 1 }, { rev: 3 }), String(status)).rejects.toMatchObject({ code });
      await expect(db.doc('entries/2026-W48').delete({ rev: 3 }), String(status)).rejects.toMatchObject({ code });
    }
  });

  it('Revision im Schreibaufruf: ausdrücklich übergeben, sonst die zuletzt bekannte; ohne Revisionen am Server keine', async () => {
    fakeBrowser();
    const calls = fakeFetch({ 'GET /api/docs': () => new Response(JSON.stringify({ docs: { 'diary/meta': { v: 1 } }, revs: { 'diary/meta': 7 } })) });
    const db = createWorkerDb();
    await db.loadAll();
    expect(db.hasRevisions()).toBe(true);
    await db.doc('diary/meta').set({ v: 2 }, { rev: 5 });
    await db.doc('diary/meta').set({ v: 3 });
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual(['PUT /api/doc?path=diary%2Fmeta&rev=5', 'PUT /api/doc?path=diary%2Fmeta&rev=1']);
    // alter Server ohne Revisionen
    const calls2 = fakeFetch({ 'GET /api/docs': () => new Response(JSON.stringify({ docs: {}, revs: null })), 'PUT /api/doc': () => new Response(JSON.stringify({ ok: true, rev: null })) });
    const old = createWorkerDb();
    await old.loadAll();
    expect(old.hasRevisions()).toBe(false);
    expect(await old.doc('diary/meta').set({ v: 1 })).toBeUndefined();
    expect(calls2.filter((c) => c.startsWith('PUT'))).toEqual(['PUT /api/doc?path=diary%2Fmeta']);
  });

  it('ein Abruf liefert Dokumente einer Sammlung samt Revisionen (auch gelöschter) an alle Beobachter', async () => {
    fakeBrowser();
    fakeFetch({ 'GET /api/docs': () => new Response(JSON.stringify({ docs: { 'diary/meta': { v: 1 }, 'entries/2026-W48': { week: '2026-W48' } }, revs: { 'diary/meta': 2, 'entries/2026-W48': 4, 'entries/2026-W40': 9 } })) });
    const db = createWorkerDb();
    const week = new Promise<{ ids: string[]; revs?: Record<string, number> }>((res) => db.collection('entries').onSnapshot((q) => res({ ids: q.docs.map((d) => d.id), revs: q.revs })));
    const meta = new Promise<{ rev?: number; exists: boolean }>((res) => db.doc('diary/meta').onSnapshot((s) => res({ rev: s.rev, exists: s.exists })));
    expect(await week).toEqual({ ids: ['2026-W48'], revs: { 'diary/meta': 2, 'entries/2026-W48': 4, 'entries/2026-W40': 9 } });
    expect(await meta).toEqual({ rev: 2, exists: true });
  });
});
