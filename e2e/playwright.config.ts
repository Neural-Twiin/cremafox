import { defineConfig } from '@playwright/test'

if (!process.env.CREMA_IMAGE) throw new Error('Set CREMA_IMAGE to the built image tag')

export default defineConfig({
  // Docker network changes in a sibling worker can interrupt Chromium requests.
  workers: process.env.CI ? 1 : undefined,
  retries: 0,
  testDir: '.',
  testIgnore: 'golden-path.spec.ts',
  reporter: [['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]],
  use: {
    permissions: ['clipboard-read', 'clipboard-write'],
    browserName: 'chromium',
    viewport: { width: 360, height: 800 },
  },
  projects: [
    { name: 'en', use: { locale: 'en-US' } },
    { name: 'fr', use: { locale: 'fr-FR' } },
  ],
})
