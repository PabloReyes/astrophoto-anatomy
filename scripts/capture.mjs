import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/'
const folder = 'docs/previews'
await mkdir(folder, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, reducedMotion: 'reduce', deviceScaleFactor: 1 })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: folder + '/opening.jpg', type: 'jpeg', quality: 87 })
  await page.locator('#light').screenshot({ path: folder + '/light.jpg', type: 'jpeg', quality: 85 })
  await page.locator('#optics').screenshot({ path: folder + '/refractor.jpg', type: 'jpeg', quality: 85 })
  await page.getByRole('button', { name: 'Newtonian reflector' }).click()
  await page.locator('#optics').screenshot({ path: folder + '/newtonian.jpg', type: 'jpeg', quality: 85 })
  await page.locator('#stacking').scrollIntoViewIfNeeded()
  await page.waitForFunction(() => document.getElementById('stack-status').textContent.includes('480 s'))
  await page.locator('#stacking').screenshot({ path: folder + '/stacking.jpg', type: 'jpeg', quality: 85 })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.screenshot({ path: folder + '/mobile.jpg', type: 'jpeg', quality: 85 })
  await page.getByRole('button', { name: 'Newtonian reflector' }).click()
  await page.locator('.instrument').screenshot({ path: folder + '/mobile-optics.jpg', type: 'jpeg', quality: 85 })
} finally {
  await browser.close()
}
