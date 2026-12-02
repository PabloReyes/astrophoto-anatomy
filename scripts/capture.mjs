import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/'
const folder = 'docs/previews'
await mkdir(folder, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  const capture = name => page.screenshot({ path: folder + '/' + name + '.jpg', type: 'jpeg', quality: 86 })
  await capture('ocular')
  await page.getByRole('link', { name: 'Explorar la mesa de luz' }).click()
  await page.waitForFunction(() => document.querySelector('#left-image')?.width === 448)
  await page.evaluate(() => document.fonts.ready)
  await capture('mesa')
  await page.locator('[data-step="1"]').click()
  await page.locator('[data-frame="dark"]').click()
  await capture('darks')
  await page.locator('[data-step="3"]').click()
  await page.waitForFunction(() => document.querySelector('#bayer-grid b')?.textContent !== '–')
  await capture('color')
  await page.locator('[data-step="4"]').click()
  await capture('revelado')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base+'mesa.html#captura', { waitUntil: 'networkidle' })
  await page.evaluate(() => window.scrollTo(0,0))
  await capture('mesa-movil')
} finally {
  await browser.close()
}
