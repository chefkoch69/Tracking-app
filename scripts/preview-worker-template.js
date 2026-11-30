/* global FILES */
/** Statische Branch-Vorschau. Die Web-App nutzt hier ihren Browserspeicher. */
export default {
  fetch(request, env) {
    if (env.APP_MODE !== 'preview' || env.DATA || env.DB) {
      return new Response('Dieser Build benötigt eine isolierte Preview-Konfiguration.', { status: 503 });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const pathname = new URL(request.url).pathname;
    const path = pathname === '/' ? '/index.html' : pathname;
    if (!Object.hasOwn(FILES, path)) return new Response('Nicht gefunden.', { status: 404 });

    const file = FILES[path];
    const body = request.method === 'HEAD'
      ? null
      : file.text ?? Uint8Array.from(atob(file.b64), (character) => character.charCodeAt(0));
    return new Response(body, {
      headers: {
        'content-type': file.type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  },
};
