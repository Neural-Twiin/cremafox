import { defineConfig } from '@playwright/test'

if (!process.env.CREMA_IMAGE) throw new Error('Set CREMA_IMAGE to the built image tag')

export default defineConfig({
  workers: 4,
  fullyParallel: true,
  testDir: '.',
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
