/**
 * Google Analytics 4 (gtag.js) integration for Anatomy of an Astrophotograph.
 *
 * Design notes:
 * - Shares the pabloreyes.es GA4 property (`G-9Y5XMH5J4B`) by default since the
 *   site is published at `https://pabloreyes.es/astrophoto-anatomy/`.
 * - The Measurement ID is public configuration and can be overridden (or
 *   disabled with `VITE_GA_ID=off`) at build time.
 * - Analytics only loads on real production hosts (`import.meta.env.PROD`,
 *   non-local hostname, non-webdriver), keeping `vite dev`, `vite preview`,
 *   and Playwright E2E runs completely free of external network requests.
 * - For local GA4 DebugView testing, set `VITE_GA_ENABLE_DEV=true` and
 *   `VITE_GA_DEBUG=true`.
 */

import type { Lang } from './i18n.ts'
import type { StageId } from './stage-renderer.ts'

export const DEFAULT_GA_MEASUREMENT_ID = 'G-9Y5XMH5J4B'
export const GA_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,}$/i
const GTAG_SCRIPT_ORIGIN = 'https://www.googletagmanager.com/gtag/js'
const DISABLED_VALUES = new Set(['', 'off', 'false', 'none', '0'])

export interface AnalyticsEnv {
  readonly PROD?: boolean
  readonly VITE_GA_ID?: string
  readonly VITE_GA_ENABLE_DEV?: string
  readonly VITE_GA_DEBUG?: string
}

export interface AnalyticsWindowLike {
  readonly location: {
    readonly hostname: string
    readonly protocol: string
  }
  readonly navigator?: {
    readonly webdriver?: boolean
  }
  readonly document: {
    readonly title: string
    readonly head: {
      appendChild: (node: HTMLScriptElement) => unknown
    }
    querySelector: (selector: string) => Element | null
    createElement: (tagName: 'script') => HTMLScriptElement
  }
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
  __astrophotoGaInitialized?: boolean
}

export type EntryMode = 'guided' | 'explore'
export type EntryTrigger = 'cta_guided' | 'cta_explore'
export type StageViewMode = 'guided' | 'manual' | 'deeplink'
export type AutoguideSource = 'hero' | 'header' | 'finale_replay'
export type FinaleSource = 'autoguide' | 'manual'
export type LangSwitchLocation = 'hero' | 'observatory' | 'finale'

let activeWindow: AnalyticsWindowLike | null = null
let debugMode = false

export function resolveMeasurementId(env: AnalyticsEnv): string | null {
  if (env.VITE_GA_ID === undefined) return DEFAULT_GA_MEASUREMENT_ID
  const candidate = env.VITE_GA_ID.trim()
  if (DISABLED_VALUES.has(candidate.toLowerCase())) return null
  return GA_MEASUREMENT_ID_PATTERN.test(candidate) ? candidate : null
}

export function isLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase()
  if (!host) return true
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]'
  ) {
    return true
  }
  if (host.endsWith('.localhost') || host.endsWith('.local')) return true
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true
  return false
}

export function shouldEnableAnalytics(
  win: Pick<AnalyticsWindowLike, 'location' | 'navigator'>,
  env: AnalyticsEnv,
): boolean {
  if (!resolveMeasurementId(env)) return false
  if (env.VITE_GA_ENABLE_DEV === 'true') return true
  if (!env.PROD) return false
  if (win.location.protocol !== 'http:' && win.location.protocol !== 'https:') return false
  if (isLocalHostname(win.location.hostname)) return false
  if (win.navigator?.webdriver === true) return false
  return true
}

function ensureGtagStub(win: AnalyticsWindowLike) {
  win.dataLayer = win.dataLayer || []
  if (!win.gtag) {
    const dataLayer = win.dataLayer
    win.gtag = function gtag() {
      // gtag.js requires the canonical Arguments object pushed onto dataLayer
      dataLayer.push(arguments)
    }
  }
}

function loadGtagScript(win: AnalyticsWindowLike, measurementId: string) {
  if (win.document.querySelector(`script[data-astrophoto-ga="${measurementId}"]`)) {
    return
  }
  const script = win.document.createElement('script')
  script.async = true
  script.src = `${GTAG_SCRIPT_ORIGIN}?id=${encodeURIComponent(measurementId)}`
  script.dataset.astrophotoGa = measurementId
  win.document.head.appendChild(script)
}

function readDefaultEnv(): AnalyticsEnv {
  // Access `import.meta.env.*` statically without aliasing `import.meta` so
  // Vite replaces them at build time (while remaining safe under Node tests).
  if (typeof import.meta.env === 'undefined') return {}
  return {
    PROD: import.meta.env.PROD,
    VITE_GA_ID: import.meta.env.VITE_GA_ID,
    VITE_GA_ENABLE_DEV: import.meta.env.VITE_GA_ENABLE_DEV,
    VITE_GA_DEBUG: import.meta.env.VITE_GA_DEBUG,
  }
}

/**
 * Initializes GA4 (`gtag.js`) if running on an eligible host/build.
 * Idempotent per window; returns true when analytics is active.
 */
export function initAnalytics(
  options: {
    win?: AnalyticsWindowLike
    env?: AnalyticsEnv
  } = {},
): boolean {
  const win = options.win ?? (typeof window !== 'undefined' ? (window as unknown as AnalyticsWindowLike) : undefined)
  if (!win) return false

  const env = options.env ?? readDefaultEnv()
  const measurementId = resolveMeasurementId(env)
  if (!measurementId || !shouldEnableAnalytics(win, env)) {
    return false
  }

  debugMode = env.VITE_GA_DEBUG === 'true'
  if (win.__astrophotoGaInitialized) {
    activeWindow = win
    return true
  }

  win.__astrophotoGaInitialized = true
  activeWindow = win

  ensureGtagStub(win)
  loadGtagScript(win, measurementId)

  win.gtag?.('js', new Date())
  const configParams: Record<string, unknown> = {
    page_title: win.document.title,
  }
  if (debugMode) configParams.debug_mode = true
  win.gtag?.('config', measurementId, configParams)
  return true
}

export function trackEvent(
  name: string,
  params: Record<string, string | number | boolean> = {},
): void {
  if (!activeWindow?.gtag) return
  const payload = debugMode ? { ...params, debug_mode: true } : params
  activeWindow.gtag('event', name, payload)
}

export function trackObservatoryEnter(
  entryMode: EntryMode,
  entryTrigger: EntryTrigger,
  lang: Lang,
): void {
  trackEvent('observatory_enter', {
    entry_mode: entryMode,
    entry_trigger: entryTrigger,
    lang,
  })
}

export function trackStageView(
  stageId: StageId,
  stageNumber: number,
  mode: StageViewMode,
  lang: Lang,
): void {
  trackEvent('stage_view', {
    stage_id: stageId,
    stage_number: stageNumber,
    mode,
    lang,
  })
}

export function trackAutoguideStart(
  source: AutoguideSource,
  startStage: StageId,
  lang: Lang,
): void {
  trackEvent('autoguide_start', {
    source,
    start_stage: startStage,
    lang,
  })
}

export function trackAutoguideStop(
  stageId: StageId,
  stageNumber: number,
  lang: Lang,
): void {
  trackEvent('autoguide_stop', {
    stage_id: stageId,
    stage_number: stageNumber,
    lang,
  })
}

export function trackAutoguideComplete(lang: Lang): void {
  trackEvent('autoguide_complete', { lang })
}

export function trackFinaleView(source: FinaleSource, lang: Lang): void {
  trackEvent('tour_finale_view', { source, lang })
}

export function trackLanguageChange(
  fromLang: Lang,
  toLang: Lang,
  location: LangSwitchLocation,
): void {
  trackEvent('language_change', {
    from_lang: fromLang,
    to_lang: toLang,
    location,
  })
}

export function resetAnalyticsStateForTests(): void {
  activeWindow = null
  debugMode = false
}
