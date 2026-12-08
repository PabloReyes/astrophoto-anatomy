import { expect, test, type Page } from '@playwright/test'

const canvasSnapshot = (page: Page, selector: string) =>
  page.locator(selector).evaluate((c: HTMLCanvasElement) => c.toDataURL())

test.describe('Spanish locale (auto-detected via es-ES)', () => {
  test.use({ locale: 'es-ES' })

  test('loads hero with zero external requests and explores all 9 observatory stages', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`)
    })
    page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`)
    })
    page.on('request', (r) => {
      const url = r.url()
      if (!url.startsWith('http://127.0.0.1:4184/astrophoto-anatomy/') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        errors.push(`external request: ${url}`)
      }
    })

    await page.goto('./')
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.locator('#hero-intro')).toBeVisible()
    await expect(page.locator('#hero-coords')).toContainText('NEBULOSA ROSETA')
    await expect(page.locator('#hero-intro [data-lang="es"]')).toHaveAttribute('aria-pressed', 'true')

    // Enter interactive observatory
    await page.locator('#hero-enter').click()
    await expect(page.locator('#hero-intro')).toBeHidden()

    // Stage 01: Optics bench
    await expect(page.locator('#step-pill')).toHaveText('01 / 09')
    await page.locator('[data-optics-view="telescope"]').click()
    await page.locator('[data-optics-kind="newtonian"]').click()
    await expect(page.locator('[data-optics-kind="newtonian"]')).toHaveAttribute('aria-pressed', 'true')
    const gainBefore = await page.locator('#m-gain').innerText()
    await page.locator('#ap-slider').fill('180')
    await page.locator('#ap-slider').dispatchEvent('input')
    await expect(page.locator('#m-gain')).not.toHaveText(gainBefore)

    // Wait for Web Worker pipeline to finish synthesizing observatory frames (#stage-status hides on completion)
    await expect(page.locator('#stage-status')).toBeHidden({ timeout: 25000 })
    await expect(page.locator('#obs-photo-credit')).toContainText('Pablo Reyes')

    // Stage 02: Ocular
    await page.locator('[data-stage="1"]').click()
    await expect(page.locator('#step-pill')).toHaveText('02 / 09')
    await page.locator('#bortle-slider').fill('7')
    await page.locator('#bortle-slider').dispatchEvent('input')
    await expect(page.locator('#bortle-out')).toContainText('Ciudad')

    // Stage 03: Equatorial mount & autoguiding
    await page.locator('[data-stage="2"]').click()
    await expect(page.locator('#step-pill')).toHaveText('03 / 09')
    await page.locator('[data-track="eq-guided"]').click()
    await expect(page.locator('#t-stars')).toContainText('Puntuales')

    // Stage 04: Single Light frame
    await page.locator('[data-stage="3"]').click()
    await expect(page.locator('#step-pill')).toHaveText('04 / 09')
    await expect(page.locator('#stage-canvas')).toBeVisible()
    const shotBefore = await canvasSnapshot(page, '#stage-canvas')
    await page.locator('#btn-shoot-light').click()
    await expect(page.locator('#shot-num')).toHaveText('#2')
    await page.waitForTimeout(120)
    expect(await canvasSnapshot(page, '#stage-canvas')).not.toBe(shotBefore)

    // Stage 05: Stacking 1 -> 64 lights
    await page.locator('[data-stage="4"]').click()
    await expect(page.locator('#step-pill')).toHaveText('05 / 09')
    await page.locator('#stack-slider').fill('64')
    await page.locator('#stack-slider').dispatchEvent('input')
    await expect(page.locator('#stack-out')).toContainText('64 / 64')
    await page.locator('#btn-stack-cmp').click()
    await expect(page.locator('#btn-stack-cmp')).toHaveAttribute('aria-pressed', 'true')

    // Stage 06: Dark calibration
    await page.locator('[data-stage="5"]').click()
    await expect(page.locator('#step-pill')).toHaveText('06 / 09')
    await page.locator('[data-dark-mode="master"]').click()
    await expect(page.locator('[data-dark-mode="master"]')).toHaveAttribute('aria-pressed', 'true')

    // Stage 07: Flat & Bias calibration
    await page.locator('[data-stage="6"]').click()
    await expect(page.locator('#step-pill')).toHaveText('07 / 09')
    await page.locator('[data-flat-mode="flat"]').click()
    await expect(page.locator('[data-flat-mode="flat"]')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('[data-flat-mode="bias"]').click()
    await expect(page.locator('[data-flat-mode="bias"]')).toHaveAttribute('aria-pressed', 'true')

    // Stage 08: RGB Color reconstruction
    await page.locator('[data-stage="7"]').click()
    await expect(page.locator('#step-pill')).toHaveText('08 / 09')
    await page.locator('#btn-merge-rgb').click()
    await expect(page.locator('[data-ch="RGB"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#bayer-cells')).toContainText(/R\s*\d/)

    // Stage 09: Final post-processing & finale
    await page.locator('[data-stage="8"]').click()
    await expect(page.locator('#step-pill')).toHaveText('09 / 09')
    await page.locator('#stretch-slider').fill('0')
    await page.locator('#stretch-slider').dispatchEvent('input')
    const histAtZero = await page.locator('#hist-r').getAttribute('points')
    await page.locator('#stretch-slider').fill('100')
    await page.locator('#stretch-slider').dispatchEvent('input')
    expect(await page.locator('#hist-r').getAttribute('points')).not.toBe(histAtZero)
    await page.locator('[data-final-cmp="ocular"]').click()
    await expect(page.locator('[data-final-cmp="ocular"]')).toHaveAttribute('aria-pressed', 'true')

    // Open finale
    await page.locator('#btn-next').click()
    await expect(page.locator('#tour-finale')).toBeVisible()
    await page.locator('#finale-explore').click()
    await expect(page.locator('#tour-finale')).toBeHidden()

    // No horizontal overflow
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    expect(errors).toEqual([])
  })

  test('supports deep-linking (?paso=) and reduced motion', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`)
    })

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./?paso=color')
    await expect(page.locator('#hero-intro')).toBeHidden()
    await expect(page.locator('#step-pill')).toHaveText('08 / 09')
    await expect(page.locator('#stage-status')).toBeHidden({ timeout: 25000 })

    // Autoguide dock opens and closes cleanly
    await page.locator('#btn-autoguide').click()
    await expect(page.locator('#autoguide-dock')).toBeVisible()
    await expect(page.locator('#ag-chapter')).toContainText('Fotones')
    await page.locator('#ag-stop').click()
    await expect(page.locator('#autoguide-dock')).toBeHidden()

    expect(errors).toEqual([])
  })

  test('requires explicit button click on hero and ignores scroll, swipe, and keyboard shortcuts', async ({ page }) => {
    await page.goto('./')
    const hero = page.locator('#hero-intro')
    await expect(hero).toBeVisible()
    await expect(page.locator('#hero-scroll-cue')).toHaveCount(0)
    await expect(page.locator('#hero-start-guided')).toBeVisible()
    await expect(page.locator('#hero-enter')).toBeVisible()

    // Wheel scroll down must NOT dismiss hero
    await page.mouse.move(400, 400)
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(200)
    await expect(hero).toBeVisible()
    await expect(hero).not.toHaveClass(/leaving/)

    // Touch swipe up (mobile scroll gesture) must NOT dismiss hero
    await hero.evaluate((el) => {
      const makeTouch = (y: number) =>
        new Touch({ identifier: 1, target: el, clientX: 200, clientY: y, pageX: 200, pageY: y })
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [makeTouch(500)] }))
      el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [makeTouch(200)] }))
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] }))
    })
    await page.waitForTimeout(200)
    await expect(hero).toBeVisible()
    await expect(hero).not.toHaveClass(/leaving/)

    // ArrowDown, Space, and Enter without focusing a CTA must NOT dismiss hero
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Space')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    await expect(hero).toBeVisible()
    await expect(hero).not.toHaveClass(/leaving/)

    // Clicking the narrated tour CTA enters guided mode
    await page.locator('#hero-start-guided').click()
    await expect(hero).toBeHidden()
    await expect(page.locator('#autoguide-dock')).toBeVisible()
    await page.locator('#ag-stop').click()
  })
})

test.describe('English locale auto-detection & live bilingual switching', () => {
  test.use({ locale: 'en-US' })

  test('auto-detects English, switches ES/EN live, and loads English autoguide audio & subtitles', async ({ page }) => {
    const errors: string[] = []
    const requestedAudio: string[] = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`)
      if (r.url().endsWith('.mp3')) requestedAudio.push(r.url())
    })

    await page.goto('./')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page).toHaveTitle(/Anatomy of an Astrophotograph/)
    await expect(page.locator('#hero-coords')).toContainText('ROSETTE NEBULA · 5,200 LIGHT-YEARS')
    await expect(page.locator('.hero-title')).toContainText('astrophotograph')
    await expect(page.locator('#hero-intro [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true')

    // Switch to Spanish right on the hero, then back to English
    await page.locator('#hero-intro [data-lang="es"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.locator('#hero-coords')).toContainText('NEBULOSA ROSETA')
    await page.locator('#hero-intro [data-lang="en"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#hero-coords')).toContainText('ROSETTE NEBULA')

    // Enter observatory in English
    await page.locator('#hero-enter').click()
    await expect(page.locator('#hero-intro')).toBeHidden()
    await expect(page.locator('#stage-heading')).toContainText('Gathering light')
    await expect(page.locator('#btn-autoguide')).toContainText('Narrated tour')

    // Check English controls on Stage 02 and Stage 03
    await page.locator('[data-stage="1"]').click()
    await page.locator('#bortle-slider').fill('7')
    await page.locator('#bortle-slider').dispatchEvent('input')
    await expect(page.locator('#bortle-out')).toContainText('City')

    await page.locator('[data-stage="2"]').click()
    await page.locator('[data-track="eq-guided"]').click()
    await expect(page.locator('#t-stars')).toContainText('Pinpoint')

    // Start narrated tour in English and verify English chapter, subtitle, and MP3 load
    await page.locator('#btn-autoguide').click()
    await expect(page.locator('#autoguide-dock')).toBeVisible()
    await expect(page.locator('#ag-chapter')).toContainText('01 · Photons & optics')
    await expect(page.locator('#ag-subtitle')).toContainText('Welcome.')

    // Switch to Spanish mid-tour and verify live switch to Spanish narration & UI
    await page.locator('.obs-header [data-lang="es"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.locator('#ag-chapter')).toContainText('01 · Fotones y óptica')
    await expect(page.locator('#ag-subtitle')).toContainText('Bienvenido.')

    // Switch back to English and verify preference persists across reload
    await page.locator('.obs-header [data-lang="en"]').click()
    await expect(page.locator('#ag-chapter')).toContainText('01 · Photons & optics')
    await page.locator('#ag-stop').click()

    await page.goto('./?step=finishing')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#step-pill')).toHaveText('09 / 09')
    await expect(page.locator('#stage-status')).toBeHidden({ timeout: 25000 })

    // Verify both English and Spanish MP3s were fetched without 404s
    expect(requestedAudio.some((u) => u.includes('/audio/en/autoguide-01-optics.mp3'))).toBe(true)
    expect(requestedAudio.some((u) => u.includes('/audio/autoguia-01-optica.mp3'))).toBe(true)

    // No horizontal overflow
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    expect(errors).toEqual([])
  })
})

test.describe('Production GA4 activation on pabloreyes.es', () => {
  test.use({ locale: 'es-ES' })

  test('loads gtag.js and records observatory events on https://pabloreyes.es/astrophoto-anatomy/', async ({ page }) => {
    const gtagRequests: string[] = []
    const localBase = 'http://127.0.0.1:4184/astrophoto-anatomy/'
    const prodOrigin = 'https://pabloreyes.es/astrophoto-anatomy/'

    // Simulate a real user browser (non-webdriver) on the production origin
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false })
    })

    await page.route('https://www.googletagmanager.com/gtag/js*', async (route) => {
      gtagRequests.push(route.request().url())
      await route.fulfill({ status: 200, contentType: 'application/javascript', body: '// mocked gtag.js' })
    })

    await page.route(`${prodOrigin}**`, async (route) => {
      const target = route.request().url().replace(prodOrigin, localBase)
      const response = await page.request.get(target)
      await route.fulfill({ response })
    })

    await page.goto(prodOrigin)
    await expect(page.locator('#hero-intro')).toBeVisible()

    // Enter observatory and move to Stage 02
    await page.locator('#hero-enter').click()
    await expect(page.locator('#hero-intro')).toBeHidden()
    await page.locator('[data-stage="1"]').click()
    await expect(page.locator('#step-pill')).toHaveText('02 / 09')

    expect(gtagRequests).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-9Y5XMH5J4B'])

    const events = await page.evaluate(() => {
      const dl = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
      return dl.map((entry) => Array.from(entry))
    })

    expect(events[0][0]).toBe('js')
    expect(events[1][0]).toBe('config')
    expect(events[1][1]).toBe('G-9Y5XMH5J4B')
    expect(events).toContainEqual([
      'event',
      'observatory_enter',
      { entry_mode: 'explore', entry_trigger: 'cta_explore', lang: 'es' },
    ])
    expect(events).toContainEqual([
      'event',
      'stage_view',
      { stage_id: 'optica', stage_number: 1, mode: 'manual', lang: 'es' },
    ])
    expect(events).toContainEqual([
      'event',
      'stage_view',
      { stage_id: 'ocular', stage_number: 2, mode: 'manual', lang: 'es' },
    ])
  })
})
