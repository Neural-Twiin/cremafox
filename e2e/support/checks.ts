import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

export async function checkScreen(page: Page, state: string) {
  await test.step(state, async () => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    for (const control of await page.locator('button:visible, a:visible, input:visible').all()) {
      const box = await control.boundingBox()
      expect(box?.width, String(control)).toBeGreaterThanOrEqual(44)
      expect(box?.height, String(control)).toBeGreaterThanOrEqual(44)
    }
    await test.info().attach(state, { body: await page.screenshot(), contentType: 'image/png' })
  })
}
