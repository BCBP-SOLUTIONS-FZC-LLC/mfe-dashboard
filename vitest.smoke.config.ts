// The smoke suite (test/smoke, `npm run test:smoke`), left out of `npm test` as in web-shell and mfe-operator:
// GET-only checks against SMOKE_BASE_URL (the image in CI, or a deployment). Plain Node, no DOM, no setup file.
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/smoke/**/*.test.ts'],
    // Network round trips to a deployment: generous, but a hung origin still fails.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
