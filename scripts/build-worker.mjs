// Packt die App-Dateien in das Worker-Skript und legt 3D-Modelle als Workers Static Assets ab.
import { copyFileSync, mkdirSync, rmSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { gzipSync } from 'node:zlib';

const root = 'dist';
const modelAssets = 'dist-worker/model-assets';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};
const TEXT = new Set(['.html', '.js', '.css', '.webmanifest', '.json', '.svg', '.txt']);

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

rmSync(modelAssets, { recursive: true, force: true });
mkdirSync(modelAssets, { recursive: true });
const files = {};
for (const p of walk(root)) {
  const rel = '/' + relative(root, p).split('\\').join('/');
  const ext = rel.slice(rel.lastIndexOf('.'));
  if (ext === '.glb' && rel.startsWith('/assets/')) {
    const target = join(modelAssets, rel.slice(1));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(p, target);
    continue;
  }
  const type = TYPES[ext];
  if (!type) continue;
  const buf = readFileSync(p);
  files[rel] = TEXT.has(ext) ? { type, text: buf.toString('utf8') } : { type, b64: buf.toString('base64') };
}

const template = readFileSync('scripts/worker-template.js', 'utf8');
const worker = `// Automatisch erzeugt von scripts/build-worker.mjs – nicht von Hand ändern.\nconst FILES = ${JSON.stringify(files)};\n${template}`;
mkdirSync('dist-worker', { recursive: true });
writeFileSync('dist-worker/worker.js', worker);
console.log(`dist-worker/worker.js – ${Object.keys(files).length} Dateien, ${(worker.length / 1024).toFixed(0)} KB`);

const compressedBytes = gzipSync(worker).byteLength;
console.log(`Worker gzip: ${compressedBytes} Bytes`);
if (compressedBytes > 3_000_000) {
  throw new Error('Das Worker-Skript überschreitet das komprimierte Limit von 3 MB.');
}
