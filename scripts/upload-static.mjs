// Lädt die großen Dateien (3D-Modelle), die scripts/build-worker.mjs nicht ins Skript einbettet,
// in den KV-Speicher (Bindung DATA, Schlüssel static:<pfad>). Die Dateinamen enthalten einen Hash,
// daher wird jede Datei nur einmal hochgeladen; vorhandene Schlüssel werden übersprungen.
// Aufruf: node scripts/upload-static.mjs [--env staging]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const envArgs = process.argv.includes('--env') ? ['--env', process.argv[process.argv.indexOf('--env') + 1]] : [];
const manifest = existsSync('dist-worker/static-files.json') ? JSON.parse(readFileSync('dist-worker/static-files.json', 'utf8')) : [];
const wrangler = (args, opts = {}) => execFileSync('npx', ['--yes', 'wrangler@4.166.0', ...args, ...envArgs], { encoding: 'utf8', ...opts });

if (!manifest.length) {
  console.log('Keine großen Dateien hochzuladen.');
  process.exit(0);
}
const listed = JSON.parse(wrangler(['kv', 'key', 'list', '--binding', 'DATA', '--prefix', 'static:', '--remote']));
const have = new Set(listed.map((k) => k.name));
for (const { path, file } of manifest) {
  const key = `static:${path}`;
  if (have.has(key)) {
    console.log(`vorhanden: ${path}`);
    continue;
  }
  wrangler(['kv', 'key', 'put', key, '--path', file, '--binding', 'DATA', '--remote'], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`hochgeladen: ${path}`);
}
