import { defineConfig } from '@playwright/test';

// WebKit ist in dieser Umgebung nicht installiert; die Tests laufen mit Chromium in iPhone- und iPad-Größe.
// Auf einem Mac oder Windows-PC mit installiertem WebKit: Projekte unten auf browserName 'webkit' stellen.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    geolocation: { latitude: 51.2001, longitude: 6.8001 },
    permissions: ['geolocation'],
    acceptDownloads: true,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  },
  projects: [
    { name: 'iPhone', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
    { name: 'iPad', use: { browserName: 'chromium', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  ],
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
