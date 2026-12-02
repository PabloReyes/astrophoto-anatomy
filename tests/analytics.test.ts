import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_GA_MEASUREMENT_ID,
  initAnalytics,
  isLocalHostname,
  resetAnalyticsStateForTests,
  resolveMeasurementId,
  shouldEnableAnalytics,
  trackAutoguideComplete,
  trackAutoguideStart,
  trackAutoguideStop,
  trackFinaleView,
  trackLanguageChange,
  trackObservatoryEnter,
  trackStageView,
  type AnalyticsWindowLike,
} from '../src/observatory/analytics.ts'

interface FakeScript {
  async: boolean
  src: string
  dataset: Record<string, string>
}

function createFakeWindow(options: {
  hostname?: string
  protocol?: string
  webdriver?: boolean
  title?: string
} = {}) {
  const scripts: FakeScript[] = []
  const win: AnalyticsWindowLike = {
    location: {
      hostname: options.hostname ?? 'pabloreyes.es',
      protocol: options.protocol ?? 'https:',
    },
    navigator: {
      webdriver: options.webdriver ?? false,
    },
    document: {
      title: options.title ?? 'Anatomía de una astrofotografía',
      head: {
        appendChild(node: HTMLScriptElement) {
          scripts.push(node as unknown as FakeScript)
          return node
        },
      },
      querySelector(selector: string) {
        const match = /data-astrophoto-ga="([^"]+)"/.exec(selector)
        if (!match) return null
        return (scripts.find((s) => s.dataset.astrophotoGa === match[1]) as unknown as Element) ?? null
      },
      createElement() {
        return { async: false, src: '', dataset: {} } as unknown as HTMLScriptElement
      },
    },
  }
  return { win, scripts }
}

test('resolveMeasurementId defaults to pabloreyes.es GA4 property and supports overrides or opt-out', () => {
  assert.equal(resolveMeasurementId({}), DEFAULT_GA_MEASUREMENT_ID)
  assert.equal(resolveMeasurementId({ VITE_GA_ID: 'G-CUSTOM1234' }), 'G-CUSTOM1234')
  assert.equal(resolveMeasurementId({ VITE_GA_ID: 'off' }), null)
  assert.equal(resolveMeasurementId({ VITE_GA_ID: 'false' }), null)
  assert.equal(resolveMeasurementId({ VITE_GA_ID: '' }), null)
  assert.equal(resolveMeasurementId({ VITE_GA_ID: 'not-a-ga-id' }), null)
})

test('isLocalHostname blocks localhost, loopback, and private network addresses', () => {
  for (const local of ['', 'localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]', 'dev.local', 'app.localhost', '192.168.1.42', '10.0.0.5', '172.16.0.1']) {
    assert.equal(isLocalHostname(local), true, `expected ${local} to be local`)
  }
  for (const prod of ['pabloreyes.es', 'www.pabloreyes.es', 'pabloreyes.github.io']) {
    assert.equal(isLocalHostname(prod), false, `expected ${prod} to be public`)
  }
})

test('shouldEnableAnalytics runs only on real production hosts unless explicitly enabled for dev', () => {
  const prodWin = createFakeWindow({ hostname: 'pabloreyes.es', protocol: 'https:' }).win
  const previewWin = createFakeWindow({ hostname: '127.0.0.1', protocol: 'http:' }).win
  const botWin = createFakeWindow({ hostname: 'pabloreyes.es', protocol: 'https:', webdriver: true }).win
  const fileWin = createFakeWindow({ hostname: '', protocol: 'file:' }).win

  assert.equal(shouldEnableAnalytics(prodWin, { PROD: true }), true)
  assert.equal(shouldEnableAnalytics(prodWin, { PROD: false }), false)
  assert.equal(shouldEnableAnalytics(previewWin, { PROD: true }), false)
  assert.equal(shouldEnableAnalytics(botWin, { PROD: true }), false)
  assert.equal(shouldEnableAnalytics(fileWin, { PROD: true }), false)
  assert.equal(shouldEnableAnalytics(prodWin, { PROD: true, VITE_GA_ID: 'off' }), false)
  assert.equal(shouldEnableAnalytics(previewWin, { PROD: false, VITE_GA_ENABLE_DEV: 'true' }), true)
})

test('initAnalytics loads gtag.js once on production hosts and emits typed events', () => {
  resetAnalyticsStateForTests()
  const { win, scripts } = createFakeWindow({
    hostname: 'pabloreyes.es',
    protocol: 'https:',
    title: 'Anatomía de una astrofotografía',
  })

  assert.equal(initAnalytics({ win, env: { PROD: true } }), true)
  // Second call must be idempotent
  assert.equal(initAnalytics({ win, env: { PROD: true } }), true)

  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].async, true)
  assert.equal(scripts[0].src, `https://www.googletagmanager.com/gtag/js?id=${DEFAULT_GA_MEASUREMENT_ID}`)
  assert.equal(scripts[0].dataset.astrophotoGa, DEFAULT_GA_MEASUREMENT_ID)

  trackObservatoryEnter('guided', 'cta_guided', 'es')
  trackStageView('optica', 1, 'guided', 'es')
  trackAutoguideStart('hero', 'optica', 'es')
  trackAutoguideStop('darks', 6, 'es')
  trackAutoguideComplete('en')
  trackFinaleView('autoguide', 'en')
  trackLanguageChange('es', 'en', 'observatory')

  const entries = (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>))
  assert.equal(entries[0][0], 'js')
  assert.ok(entries[0][1] instanceof Date)
  assert.deepEqual(entries[1], [
    'config',
    DEFAULT_GA_MEASUREMENT_ID,
    { page_title: 'Anatomía de una astrofotografía' },
  ])
  assert.deepEqual(entries[2], [
    'event',
    'observatory_enter',
    { entry_mode: 'guided', entry_trigger: 'cta_guided', lang: 'es' },
  ])
  assert.deepEqual(entries[3], [
    'event',
    'stage_view',
    { stage_id: 'optica', stage_number: 1, mode: 'guided', lang: 'es' },
  ])
  assert.deepEqual(entries[4], [
    'event',
    'autoguide_start',
    { source: 'hero', start_stage: 'optica', lang: 'es' },
  ])
  assert.deepEqual(entries[5], [
    'event',
    'autoguide_stop',
    { stage_id: 'darks', stage_number: 6, lang: 'es' },
  ])
  assert.deepEqual(entries[6], ['event', 'autoguide_complete', { lang: 'en' }])
  assert.deepEqual(entries[7], ['event', 'tour_finale_view', { source: 'autoguide', lang: 'en' }])
  assert.deepEqual(entries[8], [
    'event',
    'language_change',
    { from_lang: 'es', to_lang: 'en', location: 'observatory' },
  ])
})

test('initAnalytics stays silent on localhost/preview and keeps track helpers no-op', () => {
  resetAnalyticsStateForTests()
  const { win, scripts } = createFakeWindow({ hostname: '127.0.0.1', protocol: 'http:' })

  assert.equal(initAnalytics({ win, env: { PROD: true } }), false)
  assert.equal(scripts.length, 0)
  assert.equal(win.dataLayer, undefined)
  assert.equal(win.gtag, undefined)

  // Must not throw when inactive
  trackObservatoryEnter('explore', 'cta_explore', 'en')
  trackStageView('color', 8, 'manual', 'en')
})

test('VITE_GA_DEBUG attaches debug_mode to config and events', () => {
  resetAnalyticsStateForTests()
  const { win } = createFakeWindow({ hostname: '127.0.0.1', protocol: 'http:' })

  assert.equal(
    initAnalytics({
      win,
      env: { PROD: false, VITE_GA_ENABLE_DEV: 'true', VITE_GA_DEBUG: 'true' },
    }),
    true,
  )
  trackFinaleView('manual', 'es')

  const entries = (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>))
  assert.deepEqual(entries[1], [
    'config',
    DEFAULT_GA_MEASUREMENT_ID,
    { page_title: 'Anatomía de una astrofotografía', debug_mode: true },
  ])
  assert.deepEqual(entries[2], [
    'event',
    'tour_finale_view',
    { source: 'manual', lang: 'es', debug_mode: true },
  ])
})
