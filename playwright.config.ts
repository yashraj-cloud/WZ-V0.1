import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  timeout: 120000,
  expect: { timeout: 15000 },
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3310', browserName: 'chromium', channel: process.env.WZ_BROWSER_CHANNEL, headless: true, viewport: { width: 1440, height: 1000 }, video: process.env.WZ_BROWSER_CHANNEL ? 'off' : 'on', screenshot: 'only-on-failure' },
  webServer: {
    command: process.env.WZ_USE_EXISTING_BUILD === '1'
      ? 'node --import tsx tests/browser-server.ts'
      : 'npm run build && node --import tsx tests/browser-server.ts',
    url: 'http://127.0.0.1:3310/health',
    timeout: 180000,
    reuseExistingServer: false,
    stdout: 'pipe'
  }
});
