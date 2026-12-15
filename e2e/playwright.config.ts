import { defineConfig } from '@playwright/test'

if (!process.env.BASE_URL) throw new Error('Set BASE_URL to the running container URL')

export default defineConfig({
  testDir: '.',
  reporter: [['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL,
    browserName: 'chromium',
    viewport: { width: 360, height: 800 },
  },
  projects: [
    { name: 'en', use: { locale: 'en-US' } },
    { name: 'fr', use: { locale: 'fr-FR' } },
  ],
})
