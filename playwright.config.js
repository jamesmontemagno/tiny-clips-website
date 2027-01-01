import { defineConfig, devices } from '@playwright/test';

const pages = process.env.TEST_PAGES === '1';

export default defineConfig({
  testDir: './tests',
  testIgnore: pages ? [] : '**/web-editor.spec.js',
  timeout: 60_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:8765',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: pages ? 'npm run serve:pages' : 'npm run serve',
    url: 'http://127.0.0.1:8765/index.html',
    reuseExistingServer: !pages && !process.env.CI,
    timeout: 30_000,
  },
});
