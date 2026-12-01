import { defineConfig } from '@playwright/test'

// Browser e2e suite. The app under test is the production build served by
// `vite preview` — same dist/ the CI build job produced. The backend is
// never contacted: each spec stubs the /agent/* routes with page.route,
// which is exactly the boundary the nginx container proxies.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  // A flaky rerun should not hide a real regression forever.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: {} }],
  webServer: {
    // Build first so a cold local checkout works; in CI this reuses the
    // same Dockerfile-equivalent pipeline (tsc + vite build).
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
