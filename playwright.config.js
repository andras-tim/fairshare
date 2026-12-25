import { defineConfig, devices } from '@playwright/test';

// Uses the installed Google Chrome (channel), so no browser download is needed locally or in CI.
export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:4173/', channel: 'chrome', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: [{
    // The explicit host matters: `localhost` may resolve to ::1 only, e.g. on the CI runner
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: false,
    stdout: 'pipe',
    env: { VITE_SHARE_API: 'http://127.0.0.1:8787' },
  }, {
    // The real worker in Cloudflare's local runtime; needs `npm --prefix worker ci`
    command: 'npm --prefix worker run dev',
    port: 8787,
    reuseExistingServer: false,
    stdout: 'pipe',
    env: { WRANGLER_SEND_METRICS: 'false' },
  }],
});
