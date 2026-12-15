import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

export async function checkScreen(page: Page, state: string) {
  await test.step(state, async () => {
    // Check the browser's actual CSS requests. A visible heading alone can be unstyled.
    const styles = (await page.requests()).filter(request => request.resourceType() === 'stylesheet')
    expect(styles.length, 'Expected a stylesheet request').toBeGreaterThan(0)
    for (const request of styles) {
      const status = (await request.response())?.status()
      expect({ status, failure: request.failure() }, request.url()).toEqual({ status: 200, failure: null })
    }
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
      return Array.from(document.styleSheets)
        .filter(sheet => !sheet.disabled && sheet.cssRules.length > 0)
        .map(sheet => sheet.href)
    })
    expect(loaded, 'Expected parsed stylesheets').toEqual(expect.arrayContaining(styles.map(r => r.url())))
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
