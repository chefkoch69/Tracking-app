// @ts-ignore – Node-Typen sind im Projekt nicht installiert; läuft nur beim Bauen in Node
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Version für die Anzeige unter „Mehr“: kurzer Git-Stand und Zeitpunkt des Builds. */
function version(): string {
  let sha = 'lokal';
  try {
    sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    /* ohne Git (z. B. im Archiv) */
  }
  return JSON.stringify({ sha, built: new Date().toISOString() });
}

export default defineConfig({
  plugins: [react()],
  base: './',
  define: { __APP_VERSION__: version() },
});
