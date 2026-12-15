import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import en from '../apps/web/src/i18n/locales/en.json' with { type: 'json' }
import fr from '../apps/web/src/i18n/locales/fr.json' with { type: 'json' }

test('the public shell is translated and accessible', async ({ page }, { project }) => {
  const { app } = project.name === 'fr' ? fr : en
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', project.name)
  await expect(page).toHaveTitle(app.name)
  await expect(page.getByRole('heading', { name: app.name })).toBeVisible()
  await expect(page.getByText(app.tagline, { exact: true })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([])
})
