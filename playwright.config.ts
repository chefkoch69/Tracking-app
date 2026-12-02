import { defineConfig, devices } from '@playwright/test';

// Mobile Ansicht 390 px (AGENTS.md), deutsche Sprache und Berliner Zeit, damit Datum und
// Tagebuch-Tag (ab 4 Uhr) überall gleich gerechnet werden. Die feste Uhr stellt e2e/helpers.ts.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 844 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'on-first-retry',
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: { executablePath: process.env.TRACKING_CHROMIUM_PATH },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
});
