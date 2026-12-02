import { chromium } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PREVIEW_DIR = 'docs/previews'
const PORT = 4185
const BASE = process.env.PREVIEW_URL || `http://127.0.0.1:${PORT}/`

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

async function startPreviewServer() {
  if (process.env.PREVIEW_URL) return null
  const child = spawn(
    'npx',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { stdio: 'ignore' },
  )
  await waitForServer(BASE)
  return child
}

const server = await startPreviewServer()
const tempDir = await mkdtemp(join(tmpdir(), 'telescope-capture-'))
await mkdir(PREVIEW_DIR, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })

try {
  // 1. Capture crisp high-res static previews + Open Graph cover (1200x630) in English
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'en-US' })
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)

  const shot = (name) =>
    page.screenshot({ path: `${PREVIEW_DIR}/${name}.jpg`, type: 'jpeg', quality: 88 })

  await shot('hero')

  // Open Graph cover (1200x630)
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'public/og-cover.jpg', type: 'jpeg', quality: 90 })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.waitForTimeout(200)

  // Enter observatory and wait for pipeline worker
  await page.locator('#hero-enter').click()
  await page.locator('#hero-intro').waitFor({ state: 'hidden' })
  await page.locator('#stage-status').filter({ hasText: 'NGC 2237' }).waitFor({ timeout: 25000 })

  // Stage 01: Optical bench (telescope view)
  await page.locator('[data-optics-view="telescope"]').click()
  await page.waitForTimeout(900)
  await shot('01-optics')

  // Stage 03: Equatorial mount & autoguiding
  await page.locator('[data-stage="2"]').click()
  await page.locator('[data-track="eq-guided"]').click()
  await page.waitForTimeout(1400)
  await shot('03-tracking')

  // Stage 05: Stacking comparator (1 vs 64)
  await page.locator('[data-stage="4"]').click()
  await page.locator('#stack-slider').fill('64')
  await page.locator('#stack-slider').dispatchEvent('input')
  await page.locator('#btn-stack-cmp').click()
  await page.waitForTimeout(350)
  await shot('05-stacking')

  // Stage 07: Flat & Bias calibration (Master Flat + profile)
  await page.locator('[data-stage="6"]').click()
  await page.locator('[data-flat-mode="compare"]').click()
  await page.waitForTimeout(350)
  await shot('07-calibration')

  // Stage 08: RGB Color split
  await page.locator('[data-stage="7"]').click()
  await page.locator('[data-ch="split3"]').click()
  await page.waitForTimeout(350)
  await shot('08-color')

  // Stage 09: Final post-processing (vs Ocular comparator)
  await page.locator('[data-stage="8"]').click()
  await page.locator('#stretch-slider').fill('94')
  await page.locator('#stretch-slider').dispatchEvent('input')
  await page.locator('#denoise-slider').fill('96')
  await page.locator('#denoise-slider').dispatchEvent('input')
  await page.locator('#detail-slider').fill('90')
  await page.locator('#detail-slider').dispatchEvent('input')
  await page.locator('[data-final-cmp="ocular"]').click()
  await page.waitForTimeout(400)
  await shot('09-processing')

  // Mobile responsive preview
  const mobilePage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
    isMobile: true,
    hasTouch: true,
  })
  await mobilePage.goto(`${BASE}?step=finishing`, { waitUntil: 'networkidle' })
  await mobilePage.evaluate(() => document.fonts.ready)
  await mobilePage.locator('#stage-status').filter({ hasText: 'NGC 2237' }).waitFor({ timeout: 25000 })
  await mobilePage.locator('#stretch-slider').fill('94')
  await mobilePage.locator('#stretch-slider').dispatchEvent('input')
  await mobilePage.evaluate(() => window.scrollTo(0, 0))
  await mobilePage.waitForTimeout(450)
  await mobilePage.screenshot({ path: `${PREVIEW_DIR}/mobile.jpg`, type: 'jpeg', quality: 86 })
  await mobilePage.close()

  // 2. Capture animated showcase GIF via crisp frame sequence + ffmpeg 2-pass palette
  const gifPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
  const framesDir = join(tempDir, 'frames')
  await mkdir(framesDir, { recursive: true })
  let frameIndex = 0
  const captureFrames = async (count, stepMs = 95) => {
    for (let i = 0; i < count; i++) {
      const name = String(++frameIndex).padStart(4, '0')
      await gifPage.screenshot({ path: join(framesDir, `f-${name}.png`) })
      if (stepMs > 0) await gifPage.waitForTimeout(stepMs)
    }
  }

  await gifPage.goto(BASE, { waitUntil: 'networkidle' })
  await gifPage.evaluate(() => document.fonts.ready)
  await gifPage.waitForTimeout(350)

  // Scene 1: Cinematic Hero (NGC 2237 Rosette Nebula)
  await captureFrames(14, 70)

  // Scene 2: Optical bench (Refractor -> Newtonian with live photons streaming)
  await gifPage.locator('#hero-enter').click()
  await gifPage.locator('#hero-intro').waitFor({ state: 'hidden' })
  await gifPage.locator('[data-optics-view="telescope"]').click()
  await gifPage.waitForTimeout(300)
  await captureFrames(12, 85)
  await gifPage.locator('[data-optics-kind="newtonian"]').click()
  await gifPage.waitForTimeout(180)
  await captureFrames(12, 85)

  // Ensure worker ready before sensor stages
  await gifPage.locator('#stage-status').filter({ hasText: 'NGC 2237' }).waitFor({ timeout: 25000 })

  // Scene 3: Equatorial mount & autoguiding (live guide star telemetry & pulses)
  await gifPage.locator('[data-stage="2"]').click()
  await gifPage.locator('[data-track="eq-guided"]').click()
  await gifPage.waitForTimeout(250)
  await captureFrames(16, 95)

  // Scene 4: Stacking sweep 1 -> 64 + split comparator
  await gifPage.locator('[data-stage="4"]').click()
  for (const n of [1, 2, 4, 8, 16, 32, 64]) {
    await gifPage.locator('#stack-slider').fill(String(n))
    await gifPage.locator('#stack-slider').dispatchEvent('input')
    await captureFrames(3, 60)
  }
  await gifPage.locator('#btn-stack-cmp').click()
  await captureFrames(10, 80)

  // Scene 5: RGB split -> merge
  await gifPage.locator('[data-stage="7"]').click()
  await gifPage.locator('[data-ch="split3"]').click()
  await captureFrames(9, 80)
  await gifPage.locator('#btn-merge-rgb').click()
  await captureFrames(9, 80)

  // Scene 6: Final post-processing & vs. Ocular comparison
  await gifPage.locator('[data-stage="8"]').click()
  await gifPage.waitForTimeout(150)
  for (const val of [18, 40, 68, 94]) {
    await gifPage.locator('#stretch-slider').fill(String(val))
    await gifPage.locator('#stretch-slider').dispatchEvent('input')
    await captureFrames(3, 70)
  }
  await gifPage.locator('#denoise-slider').fill('96')
  await gifPage.locator('#denoise-slider').dispatchEvent('input')
  await gifPage.locator('#detail-slider').fill('90')
  await gifPage.locator('#detail-slider').dispatchEvent('input')
  await captureFrames(8, 80)
  await gifPage.locator('[data-final-cmp="ocular"]').click()
  await captureFrames(14, 80)

  await gifPage.close()

  // Encode frame sequence into a crisp, GitHub-friendly animated GIF (900px wide, 10fps, 2-pass palette)
  const palettePath = join(tempDir, 'palette.png')
  const gifPath = `${PREVIEW_DIR}/showcase.gif`
  const framePattern = join(framesDir, 'f-%04d.png')
  const filters = 'fps=10,scale=900:-1:flags=lanczos'

  execFileSync('ffmpeg', [
    '-y',
    '-framerate', '10',
    '-i', framePattern,
    '-vf', `${filters},palettegen=max_colors=256:stats_mode=diff`,
    palettePath,
  ], { stdio: 'ignore' })

  execFileSync('ffmpeg', [
    '-y',
    '-framerate', '10',
    '-i', framePattern,
    '-i', palettePath,
    '-lavfi', `${filters} [x]; [x][1:v] paletteuse=dither=sierra2_4a:diff_mode=rectangle`,
    '-loop', '0',
    gifPath,
  ], { stdio: 'ignore' })

  console.log(`✓ Captured previews, public/og-cover.jpg, and ${gifPath} (${frameIndex} frames)`)
} finally {
  await browser.close()
  if (server) server.kill()
  await rm(tempDir, { recursive: true, force: true })
}
