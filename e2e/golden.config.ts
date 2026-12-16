import { defineConfig } from '@playwright/test'
import smoke from './playwright.config'

export default defineConfig({
  testDir: '.',
  testMatch: 'golden-path.spec.ts',
  workers: 1,
  timeout: 300_000,
  outputDir: '../test-results/golden',
  projects: smoke.projects,
  use: smoke.use,
  reporter: smoke.reporter,
})
