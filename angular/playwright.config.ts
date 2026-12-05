import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:4271',
    channel: process.env['PLAYWRIGHT_CHANNEL'],
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'python3 -m http.server 4271 --bind 127.0.0.1 --directory dist/nexpt-angular/browser',
    url: 'http://127.0.0.1:4271/work/',
  },
});
