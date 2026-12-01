/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true, // busy 5173 fails loudly instead of drifting to 5174
    proxy: {
      // The only place the backend's absolute URL may appear — client code
      // must use relative URLs and rely on this proxy (no CORS in the spec).
      '/agent': { target: 'http://localhost:8000', changeOrigin: true },
      '/health': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // The e2e specs belong to Playwright (see playwright.config.ts) and
    // must not be picked up by Vitest's default **/*.spec.* glob. Setting
    // "exclude" overrides the defaults, so re-list node_modules and dist.
    exclude: ['e2e/**', '**/node_modules/**', '**/dist/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      // AppProviders is thin wiring of two providers (no logic of its own);
      // main/bootstrap are entrypoints jsdom never executes; src/test is test
      // infrastructure, not production code.
      exclude: [
        'coverage/**',
        'dist/**',
        '**/*.d.ts',
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
        'src/main.tsx',
        'src/bootstrap.ts',
        'src/app/AppProviders.tsx',
      ],
      // Ratcheted down from the measured suite — CI fails if coverage falls below.
      thresholds: {
        statements: 90,
        branches: 85,
        functions: 90,
        lines: 90,
      },
    },
  },
})
