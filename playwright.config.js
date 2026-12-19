import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  outputDir: process.env.HELLOSTRANGER_TEST_OUTPUT_DIR || './test-results',
  timeout: 45_000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5174',
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    headless: true,
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm --prefix server start',
      url: 'http://127.0.0.1:3101/health',
      env: { PORT: '3101', CLIENT_ORIGINS: 'http://localhost:5174,http://127.0.0.1:5174' },
    },
    {
      command: 'npm run dev:web -- --host 127.0.0.1 --port 5174 --bypass-lock',
      url: 'http://127.0.0.1:5174',
      env: { VITE_SERVER_URL: '', DEV_SERVER_URL: 'http://127.0.0.1:3101' },
    },
    {
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4175',
      url: 'http://127.0.0.1:4175',
      env: { VITE_SERVER_URL: '' },
    },
  ],
});
