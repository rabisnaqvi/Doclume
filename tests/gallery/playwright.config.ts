import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4181';

export default defineConfig({
  testDir: './specs',
  use: {
    baseURL,
    viewport: { width: 1440, height: 1200 },
  },
  webServer: {
    command: 'pnpm --filter @doclume/web dev --host 127.0.0.1 --port 4181 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
