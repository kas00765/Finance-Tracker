import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 2,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1050 } },
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node ../backend/server.js',
    env: {
      NODE_ENV: 'production',
      PORT: '5173',
      DATABASE_URL: 'postgresql://unused:unused@127.0.0.1:1/unused',
      JWT_SECRET: 'local-browser-tests-only',
    },
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: false,
  },
});
