// Packt die gebaute App (dist/) in ein Cloudflare-Worker-Skript: die App-Dateien eingebettet und
// mit Anmeldung und Datenspeicher aus scripts/worker-template.js.
// Große Binärdateien (3D-Modelle, .glb) werden NICHT eingebettet, sondern nach dist-worker/static
// kopiert und von scripts/upload-static.mjs in den KV-Speicher (Bindung DATA, Schlüssel static:<pfad>)
// geladen – sonst würde das Skript für den kostenlosen Tarif zu groß. Ausgeliefert werden sie nur
// über den Worker, also erst nach der Anmeldung.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = 'dist';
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
  '.glb': 'model/gltf-binary',
};
/** Diese Endungen liegen als statische Dateien neben dem Skript (für Tests erweiterbar). */
const STATIC_EXT = new Set(['.glb', ...(process.env.WORKER_STATIC_EXT ?? '').split(',').filter(Boolean)]);
const staticRoot = 'dist-worker/static';
rmSync(staticRoot, { recursive: true, force: true });
mkdirSync(staticRoot, { recursive: true });

const TEXT = new Set(['.html', '.js', '.css', '.webmanifest', '.json', '.svg', '.txt']);

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = {};
for (const p of walk(root)) {
  const rel = '/' + relative(root, p).split('\\').join('/');
  const ext = rel.slice(rel.lastIndexOf('.'));
  const type = TYPES[ext];
  if (!type) continue;
  if (STATIC_EXT.has(ext)) {
    const target = join(staticRoot, rel);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(p, target);
    files[rel] = { type, external: true };
    continue;
  }
  const buf = readFileSync(p);
  files[rel] = TEXT.has(ext) ? { type, text: buf.toString('utf8') } : { type, b64: buf.toString('base64') };
}

const template = readFileSync('scripts/worker-template.js', 'utf8');
const worker = `// Automatisch erzeugt von scripts/build-worker.mjs – nicht von Hand ändern.\nconst FILES = ${JSON.stringify(files)};\n${template}`;
mkdirSync('dist-worker', { recursive: true });
writeFileSync('dist-worker/worker.js', worker);
const externalFiles = Object.entries(files).filter(([, f]) => f.external).map(([rel]) => ({ path: rel, file: join(staticRoot, rel) }));
writeFileSync('dist-worker/static-files.json', JSON.stringify(externalFiles, null, 2));
const external = externalFiles.length;
console.log(`dist-worker/worker.js – ${Object.keys(files).length} Dateien (${external} statisch), ${(worker.length / 1024).toFixed(0)} KB`);

// Schutz vor zu großem Skript (kostenloser Tarif: 3 MB komprimiert) – Idee aus #45
const compressedBytes = gzipSync(worker).byteLength;
console.log(`Worker gzip: ${compressedBytes} Bytes`);
if (compressedBytes > 3_000_000) throw new Error('Das Worker-Skript überschreitet das komprimierte Limit von 3 MB.');
