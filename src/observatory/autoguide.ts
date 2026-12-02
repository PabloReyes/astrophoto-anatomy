/**
 * Choreographed "Autoguide" (Cinema Guided Tour) engine.
 * Synchronizes pre-recorded ElevenLabs narration MP3s + word-level timestamps
 * (`autoguide-timings.json` for ES, `autoguide-timings-en.json` for EN) with live
 * subtitles, a luminous guided pointer, spotlight ripples, and automated UI interactions.
 */

import rawTimingsEs from './autoguide-timings.json'
import rawTimingsEn from './autoguide-timings-en.json'
import { MESSAGES, type Lang } from './i18n.ts'
import type { CalibrationBurstKind, StageId } from './stage-renderer.ts'

interface ChapterTimingData {
  file: string
  duration: number
  cues: GuideCue[]
  triggers: Record<string, number>
}

const TIMINGS_BY_LANG: Record<Lang, Record<string, ChapterTimingData>> = {
  es: rawTimingsEs as Record<string, ChapterTimingData>,
  en: rawTimingsEn as Record<string, ChapterTimingData>,
}

export type GuideAction =
  | { at: number; type: 'click'; selector: string }
  | { at: number; type: 'slider'; selector: string; from: number; to: number; durationMs: number }
  | { at: number; type: 'spotlight'; selector: string; durationMs?: number }
  | { at: number; type: 'burst'; kind: CalibrationBurstKind }
  | { at: number; type: 'reveal-optics' }

export interface GuideCue {
  start: number
  end: number
  text: string
}

export interface GuideChapter {
  id: StageId
  stageIndex: number
  title: string
  audioUrl?: string
  fallbackDurationSec: number
  cues: GuideCue[]
  actions: GuideAction[]
}

/** Lead time (seconds) before a click so the ghost pointer finishes gliding right on the word */
const CLICK_LEAD = 0.36

function atTrigger(
  timings: Record<string, ChapterTimingData>,
  chapterId: StageId,
  phrase: string,
  fallback: number,
  lead = 0,
): number {
  const t = timings[chapterId]?.triggers?.[phrase]
  return Math.max(0.05, Number(((typeof t === 'number' ? t : fallback) - lead).toFixed(3)))
}

function buildChapter(
  timings: Record<string, ChapterTimingData>,
  lang: Lang,
  id: StageId,
  stageIndex: number,
  fallbackDurationSec: number,
  actions: GuideAction[],
): GuideChapter {
  const timing = timings[id]
  return {
    id,
    stageIndex,
    title: MESSAGES[lang].autoguide.chapters[id],
    audioUrl: timing ? `./audio/${timing.file}` : undefined,
    fallbackDurationSec: timing ? timing.duration : fallbackDurationSec,
    cues: timing?.cues?.length ? timing.cues : [],
    actions,
  }
}

export function buildGuideChapters(lang: Lang): readonly GuideChapter[] {
  const timings = TIMINGS_BY_LANG[lang]
  const at = (id: StageId, phrase: string, fallback: number, lead = 0) =>
    atTrigger(timings, id, phrase, fallback, lead)

  if (lang === 'en') {
    const lightBurstStart = at('light', 'capture several light frames', 26.7, CLICK_LEAD)
    return [
      buildChapter(timings, 'en', 'optica', 0, 43.1, [
        { at: at('optica', 'It all starts with the telescope', 13.67), type: 'reveal-optics' },
        { at: at('optica', 'light funnel', 18.01), type: 'slider', selector: '#ap-slider', from: 90, to: 180, durationMs: 3200 },
        { at: at('optica', 'refractors', 29.07, CLICK_LEAD), type: 'click', selector: '[data-optics-kind="refractor"]' },
        { at: at('optica', 'Newtonians', 31.36, CLICK_LEAD), type: 'click', selector: '[data-optics-kind="newtonian"]' },
        { at: at('optica', 'focal plane', 36.59), type: 'slider', selector: '#fl-slider', from: 550, to: 750, durationMs: 2400 },
        { at: at('optica', 'eyepiece to observe', 39.01), type: 'spotlight', selector: '#btn-next', durationMs: 2800 },
      ]),
      buildChapter(timings, 'en', 'ocular', 1, 29.8, [
        { at: at('ocular', 'six hundredths', 7.43), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
        { at: at('ocular', 'from a city', 22.65), type: 'slider', selector: '#bortle-slider', from: 2, to: 7, durationMs: 2800 },
        { at: at('ocular', 'washes out almost all', 26.88) + 0.9, type: 'slider', selector: '#bortle-slider', from: 7, to: 2, durationMs: 1400 },
      ]),
      buildChapter(timings, 'en', 'seguimiento', 2, 38.4, [
        { at: at('seguimiento', 'standard tripod', 6.9, CLICK_LEAD), type: 'click', selector: '[data-track="tripod"]' },
        { at: at('seguimiento', 'equatorial mount', 15.2, CLICK_LEAD), type: 'click', selector: '[data-track="eq-motor"]' },
        { at: at('seguimiento', 'second scope with a guide camera', 29.5, CLICK_LEAD), type: 'click', selector: '[data-track="eq-guided"]' },
      ]),
      buildChapter(timings, 'en', 'light', 3, 35.9, [
        { at: at('light', 'long exposure', 5.2), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
        { at: lightBurstStart, type: 'click', selector: '#btn-shoot-light' },
        { at: lightBurstStart + 1.15, type: 'click', selector: '#btn-shoot-light' },
        { at: lightBurstStart + 2.3, type: 'click', selector: '#btn-shoot-light' },
        { at: lightBurstStart + 3.45, type: 'click', selector: '#btn-shoot-light' },
        { at: lightBurstStart + 4.6, type: 'click', selector: '#btn-shoot-light' },
        { at: lightBurstStart + 5.75, type: 'click', selector: '#btn-shoot-light' },
      ]),
      buildChapter(timings, 'en', 'apilado', 4, 38.8, [
        { at: at('apilado', 'stack the frames', 19.8, CLICK_LEAD), type: 'click', selector: '#btn-stack-play' },
        { at: at('apilado', 'compare a single exposure', 26.1), type: 'spotlight', selector: '#btn-stack-cmp', durationMs: 2400 },
      ]),
      buildChapter(timings, 'en', 'darks', 5, 31.8, [
        { at: 0.4, type: 'spotlight', selector: '.schematic-card', durationMs: 3000 },
        { at: at('darks', 'shoot several frames', 8.6), type: 'burst', kind: 'dark' },
        { at: at('darks', 'create a master dark', 18.6, CLICK_LEAD), type: 'click', selector: '[data-dark-mode="master"]' },
        { at: at('darks', 'subtract the master dark', 26.1, CLICK_LEAD), type: 'click', selector: '[data-dark-mode="sweep"]' },
      ]),
      buildChapter(timings, 'en', 'flats', 6, 41.8, [
        { at: 0.4, type: 'spotlight', selector: '.schematic-card', durationMs: 3000 },
        { at: at('flats', 'take several short exposures', 13.1), type: 'burst', kind: 'flat' },
        { at: at('flats', 'Those are the flats', 15.6, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="flat"]' },
        { at: at('flats', 'ultra-fast exposures', 28.0, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="bias"]' },
        { at: at('flats', 'ultra-fast exposures', 28.0), type: 'burst', kind: 'bias' },
        { at: at('flats', 'divide our lights', 34.4, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="sweep"]' },
      ]),
      buildChapter(timings, 'en', 'color', 7, 33.3, [
        { at: at('color', 'everyday DSLR cameras', 12.3), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
        { at: at('color', 'Separating those three layers', 23.2, CLICK_LEAD), type: 'click', selector: '[data-ch="split3"]' },
        { at: at('color', 'combine them back together', 28.9, CLICK_LEAD), type: 'click', selector: '#btn-merge-rgb' },
      ]),
      buildChapter(timings, 'en', 'revelado', 8, 53.1, [
        { at: at('revelado', 'lift the hidden light', 35.9), type: 'slider', selector: '#stretch-slider', from: 0, to: 94, durationMs: 2800 },
        { at: at('revelado', 'clean up the noise', 38.8), type: 'slider', selector: '#denoise-slider', from: 0, to: 96, durationMs: 3000 },
        { at: at('revelado', 'boost contrast', 43.5), type: 'slider', selector: '#detail-slider', from: 0, to: 92, durationMs: 2600 },
        { at: at('revelado', 'compare the result with the eyepiece view', 46.6, CLICK_LEAD), type: 'click', selector: '[data-final-cmp="ocular"]' },
      ]),
    ]
  }

  const lightBurstStart = at('light', 'disparamos varios lights', 26.7, CLICK_LEAD)
  return [
    buildChapter(timings, 'es', 'optica', 0, 45.7, [
      { at: at('optica', 'Todo empieza por el telescopio', 14.65), type: 'reveal-optics' },
      { at: at('optica', 'embudo de luz', 19.28), type: 'slider', selector: '#ap-slider', from: 90, to: 180, durationMs: 3200 },
      { at: at('optica', 'refractores', 30.47, CLICK_LEAD), type: 'click', selector: '[data-optics-kind="refractor"]' },
      { at: at('optica', 'newtonianos', 32.95, CLICK_LEAD), type: 'click', selector: '[data-optics-kind="newtonian"]' },
      { at: at('optica', 'plano focal', 38.49), type: 'slider', selector: '#fl-slider', from: 550, to: 750, durationMs: 2400 },
      { at: at('optica', 'ocular para observar', 41.44), type: 'spotlight', selector: '#btn-next', durationMs: 2800 },
    ]),
    buildChapter(timings, 'es', 'ocular', 1, 33.7, [
      { at: at('ocular', 'seis centésimas', 8.39), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
      { at: at('ocular', 'desde una ciudad', 25.34), type: 'slider', selector: '#bortle-slider', from: 2, to: 7, durationMs: 2800 },
      { at: at('ocular', 'apaga casi por completo', 30.76) + 1.4, type: 'slider', selector: '#bortle-slider', from: 7, to: 2, durationMs: 1400 },
    ]),
    buildChapter(timings, 'es', 'seguimiento', 2, 44.0, [
      { at: at('seguimiento', 'trípode tradicional', 8.5, CLICK_LEAD), type: 'click', selector: '[data-track="tripod"]' },
      { at: at('seguimiento', 'montura ecuatorial', 21.5, CLICK_LEAD), type: 'click', selector: '[data-track="eq-motor"]' },
      { at: at('seguimiento', 'segundo tubo con una cámara guía', 35.0, CLICK_LEAD), type: 'click', selector: '[data-track="eq-guided"]' },
    ]),
    buildChapter(timings, 'es', 'light', 3, 35.1, [
      { at: at('light', 'durante bastante tiempo', 5.2), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
      { at: lightBurstStart, type: 'click', selector: '#btn-shoot-light' },
      { at: lightBurstStart + 1.15, type: 'click', selector: '#btn-shoot-light' },
      { at: lightBurstStart + 2.3, type: 'click', selector: '#btn-shoot-light' },
      { at: lightBurstStart + 3.45, type: 'click', selector: '#btn-shoot-light' },
      { at: lightBurstStart + 4.6, type: 'click', selector: '#btn-shoot-light' },
      { at: lightBurstStart + 5.75, type: 'click', selector: '#btn-shoot-light' },
    ]),
    buildChapter(timings, 'es', 'apilado', 4, 44.7, [
      { at: at('apilado', 'apilar las tomas', 21.5, CLICK_LEAD), type: 'click', selector: '#btn-stack-play' },
      { at: at('apilado', 'comparar una sola toma', 28.4), type: 'spotlight', selector: '#btn-stack-cmp', durationMs: 2400 },
    ]),
    buildChapter(timings, 'es', 'darks', 5, 33.3, [
      { at: 0.4, type: 'spotlight', selector: '.schematic-card', durationMs: 3000 },
      { at: at('darks', 'disparamos varias tomas', 8.7), type: 'burst', kind: 'dark' },
      { at: at('darks', 'obtenemos un master dark', 20.7, CLICK_LEAD), type: 'click', selector: '[data-dark-mode="master"]' },
      { at: at('darks', 'restamos el master dark', 27.8, CLICK_LEAD), type: 'click', selector: '[data-dark-mode="sweep"]' },
    ]),
    buildChapter(timings, 'es', 'flats', 6, 39.1, [
      { at: 0.4, type: 'spotlight', selector: '.schematic-card', durationMs: 3000 },
      { at: at('flats', 'hacemos varias fotos cortas', 11.6), type: 'burst', kind: 'flat' },
      { at: at('flats', 'Eso son los flats', 13.5, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="flat"]' },
      { at: at('flats', 'unas tomas rapidísimas', 25.5, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="bias"]' },
      { at: at('flats', 'unas tomas rapidísimas', 25.5), type: 'burst', kind: 'bias' },
      { at: at('flats', 'dividimos nuestros lights', 31.6, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="sweep"]' },
    ]),
    buildChapter(timings, 'es', 'color', 7, 33.0, [
      { at: at('color', 'cámaras réflex normales', 12.9), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
      { at: at('color', 'separar esas tres capas', 23.6, CLICK_LEAD), type: 'click', selector: '[data-ch="split3"]' },
      { at: at('color', 'las volvemos a juntar', 28.6, CLICK_LEAD), type: 'click', selector: '#btn-merge-rgb' },
    ]),
    buildChapter(timings, 'es', 'revelado', 8, 56.1, [
      { at: at('revelado', 'levantamos la luz oculta', 36.4), type: 'slider', selector: '#stretch-slider', from: 0, to: 94, durationMs: 2800 },
      { at: at('revelado', 'limpiamos el ruido', 40.0), type: 'slider', selector: '#denoise-slider', from: 0, to: 96, durationMs: 3000 },
      { at: at('revelado', 'realzamos el contraste', 45.7), type: 'slider', selector: '#detail-slider', from: 0, to: 92, durationMs: 2600 },
      { at: at('revelado', 'con la vista por el ocular', 49.3, CLICK_LEAD), type: 'click', selector: '[data-final-cmp="ocular"]' },
    ]),
  ]
}

export class AutoGuideController {
  private onGoToStage: (stageIndex: number) => void
  private onStateChange: (running: boolean, completed?: boolean) => void
  private onCalibrationBurst: (kind: CalibrationBurstKind) => void
  private onRevealOptics: () => void
  private onComplete: () => void

  private lang: Lang = 'es'
  private chapters: readonly GuideChapter[] = buildGuideChapters('es')
  private active = false
  private paused = false
  private chapterIdx = 0
  private audio: HTMLAudioElement | null = null
  private firedActions = new Set<number>()
  private raf = 0
  private nextChapterTimer = 0
  private silentStartMs = 0
  private silentElapsedSec = 0
  private activeSliderAnims: number[] = []

  // UI elements
  private dock: HTMLElement
  private chapterLabel: HTMLElement
  private subtitleEl: HTMLElement
  private progressFill: HTMLElement
  private playPauseBtn: HTMLButtonElement
  private barsEl: HTMLElement
  private pointerEl: HTMLElement
  private rippleEl: HTMLElement

  constructor(
    onGoToStage: (stageIndex: number) => void,
    onStateChange: (running: boolean, completed?: boolean) => void,
    onCalibrationBurst: (kind: CalibrationBurstKind) => void,
    onRevealOptics: () => void,
    onComplete: () => void,
    initialLang: Lang = 'es',
  ) {
    this.onGoToStage = onGoToStage
    this.onStateChange = onStateChange
    this.onCalibrationBurst = onCalibrationBurst
    this.onRevealOptics = onRevealOptics
    this.onComplete = onComplete
    this.lang = initialLang
    this.chapters = buildGuideChapters(initialLang)

    this.dock = document.getElementById('autoguide-dock')!
    this.chapterLabel = document.getElementById('ag-chapter')!
    this.subtitleEl = document.getElementById('ag-subtitle')!
    this.progressFill = document.getElementById('ag-progress-fill')!
    this.playPauseBtn = document.getElementById('ag-play-pause') as HTMLButtonElement
    this.barsEl = document.getElementById('ag-bars')!
    this.pointerEl = document.getElementById('ag-pointer')!
    this.rippleEl = document.getElementById('ag-ripple')!

    this.playPauseBtn.addEventListener('click', () => this.togglePause())
    document.getElementById('ag-prev')?.addEventListener('click', () => {
      this.startChapter(Math.max(0, this.chapterIdx - 1))
    })
    document.getElementById('ag-next')?.addEventListener('click', () => {
      if (this.chapterIdx + 1 < this.chapters.length) {
        this.startChapter(this.chapterIdx + 1)
      } else {
        this.stop(true)
        this.onComplete()
      }
    })
    document.getElementById('ag-stop')?.addEventListener('click', () => this.stop())
  }

  setLang(lang: Lang) {
    if (this.lang === lang) return
    this.lang = lang
    this.chapters = buildGuideChapters(lang)
    if (this.active) {
      // Restart current chapter cleanly in the newly chosen language with matching audio & timings
      this.startChapter(this.chapterIdx)
    } else {
      const m = MESSAGES[lang].autoguide
      this.playPauseBtn.setAttribute('aria-label', m.pauseLabel)
      this.chapterLabel.textContent = this.chapters[this.chapterIdx]?.title ?? this.chapters[0].title
    }
  }

  isActive() {
    return this.active
  }

  start(chapterIndex = 0) {
    this.active = true
    this.paused = false
    this.dock.hidden = false
    if (this.isCompactLayout()) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    this.onStateChange(true)
    this.startChapter(chapterIndex)
  }

  jumpToStage(stageIndex: number) {
    if (!this.active) return
    const idx = this.chapters.findIndex((c) => c.stageIndex === stageIndex)
    if (idx === -1 || idx === this.chapterIdx) return
    this.startChapter(idx)
  }

  stop(completed = false) {
    const wasActive = this.active
    this.active = false
    this.paused = false
    this.cleanupChapter()
    this.dock.hidden = true
    this.pointerEl.classList.remove('visible')
    if (wasActive) {
      this.onStateChange(false, completed)
    }
  }

  togglePause() {
    if (!this.active) return
    const m = MESSAGES[this.lang].autoguide
    this.paused = !this.paused
    this.playPauseBtn.classList.toggle('is-paused', this.paused)
    this.playPauseBtn.setAttribute('aria-label', this.paused ? m.resumeLabel : m.pauseLabel)
    this.barsEl.classList.toggle('paused', this.paused)

    if (this.audio) {
      if (this.paused) this.audio.pause()
      else this.audio.play().catch(() => {})
    } else if (!this.paused) {
      this.silentStartMs = performance.now() - this.silentElapsedSec * 1000
    }
  }

  private cleanupChapter() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.nextChapterTimer)
    this.activeSliderAnims.forEach((id) => cancelAnimationFrame(id))
    this.activeSliderAnims = []
    if (this.audio) {
      this.audio.pause()
      this.audio.src = ''
      this.audio = null
    }
    this.firedActions.clear()
    document.querySelectorAll('.ag-spotlight').forEach((n) => n.classList.remove('ag-spotlight'))
  }

  private startChapter(index: number) {
    this.cleanupChapter()
    this.chapterIdx = index
    this.paused = false
    this.playPauseBtn.classList.remove('is-paused')
    this.playPauseBtn.setAttribute('aria-label', MESSAGES[this.lang].autoguide.pauseLabel)
    this.barsEl.classList.remove('paused')

    const chapter = this.chapters[index]
    this.onGoToStage(chapter.stageIndex)

    this.chapterLabel.textContent = chapter.title
    this.progressFill.style.width = '0%'
    this.subtitleEl.textContent = chapter.cues[0]?.text ?? ''

    if (chapter.audioUrl) {
      this.barsEl.hidden = false

      const audio = new Audio(chapter.audioUrl)
      audio.preload = 'auto'
      this.audio = audio
      audio.addEventListener('ended', () => {
        if (!this.active || this.audio !== audio) return
        // Generous 1.5s breathing pause between chapters
        this.pointerEl.classList.remove('visible')
        this.nextChapterTimer = window.setTimeout(() => {
          if (this.active && !this.paused) this.advanceOrFinish()
        }, 1500)
      })
      audio.play().catch(() => {
        this.audio = null
        this.silentStartMs = performance.now()
        this.silentElapsedSec = 0
      })
    } else {
      this.barsEl.hidden = true
      this.silentStartMs = performance.now()
      this.silentElapsedSec = 0
    }

    const tick = (now: number) => {
      if (!this.active) return
      if (!this.paused) {
        let elapsed = 0
        let total = chapter.fallbackDurationSec
        if (this.audio) {
          elapsed = this.audio.currentTime
          if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
            total = this.audio.duration
          }
        } else {
          elapsed = (now - this.silentStartMs) * 0.001
          this.silentElapsedSec = elapsed
          if (elapsed >= total) {
            this.advanceOrFinish()
            return
          }
        }

        this.progressFill.style.width = `${Math.min(100, (elapsed / Math.max(0.1, total)) * 100).toFixed(1)}%`

        const cue = chapter.cues.find((c) => elapsed >= c.start && elapsed <= c.end + 0.35)
        if (cue && this.subtitleEl.textContent !== cue.text) {
          this.subtitleEl.textContent = cue.text
        }

        chapter.actions.forEach((act, idx) => {
          if (elapsed >= act.at && !this.firedActions.has(idx)) {
            this.firedActions.add(idx)
            this.executeAction(act)
          }
        })
      }
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  private advanceOrFinish() {
    if (this.chapterIdx + 1 < this.chapters.length) {
      this.startChapter(this.chapterIdx + 1)
    } else {
      this.stop(true)
      this.onComplete()
    }
  }

  private isCompactLayout(): boolean {
    return window.innerWidth <= 1080
  }

  private isElementVisibleInViewport(el: HTMLElement): boolean {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return false
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    return cx >= 0 && cx <= window.innerWidth && cy >= 0 && cy <= window.innerHeight
  }

  /**
   * Scrolls ONLY the desktop side-by-side console pane internally.
   * On mobile/stacked layouts (<= 1080px), never scrolls the window so the main
   * nebula stage and subtitles stay pinned in view during the guided tour.
   */
  private scrollWithinConsoleOnly(target: HTMLElement) {
    if (this.isCompactLayout()) return
    const scroller = document.getElementById('console-scroll')
    if (!scroller || !scroller.contains(target)) return
    const sRect = scroller.getBoundingClientRect()
    const tRect = target.getBoundingClientRect()
    const margin = 16
    if (tRect.top < sRect.top + margin) {
      scroller.scrollTo({
        top: Math.max(0, scroller.scrollTop + (tRect.top - sRect.top) - margin),
        behavior: 'smooth',
      })
    } else if (tRect.bottom > sRect.bottom - margin) {
      scroller.scrollTo({
        top: scroller.scrollTop + (tRect.bottom - sRect.bottom) + margin,
        behavior: 'smooth',
      })
    }
  }

  private movePointerTo(el: HTMLElement): { cx: number; cy: number } | null {
    if (!this.isElementVisibleInViewport(el)) {
      this.pointerEl.classList.remove('visible')
      return null
    }
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    this.pointerEl.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`
    this.pointerEl.classList.add('visible')
    return { cx, cy }
  }

  private triggerRipple(cx: number, cy: number) {
    this.rippleEl.style.left = `${cx}px`
    this.rippleEl.style.top = `${cy}px`
    this.rippleEl.classList.remove('pop')
    void this.rippleEl.offsetWidth
    this.rippleEl.classList.add('pop')
  }

  private executeAction(action: GuideAction) {
    if (action.type === 'burst') {
      this.onCalibrationBurst(action.kind)
      return
    }
    if (action.type === 'reveal-optics') {
      this.onRevealOptics()
      return
    }

    const target = document.querySelector<HTMLElement>(action.selector)
    if (!target) return

    this.scrollWithinConsoleOnly(target)
    this.movePointerTo(target)
    target.classList.add('ag-spotlight')

    if (action.type === 'spotlight') {
      window.setTimeout(() => target.classList.remove('ag-spotlight'), action.durationMs ?? 1200)
      return
    }

    if (action.type === 'click') {
      window.setTimeout(() => {
        if (!this.active) return
        const fresh = document.querySelector<HTMLElement>(action.selector)
        if (!fresh) return
        const pos = this.movePointerTo(fresh)
        if (pos) this.triggerRipple(pos.cx, pos.cy)
        fresh.click()
        window.setTimeout(() => {
          document.querySelector<HTMLElement>(action.selector)?.classList.remove('ag-spotlight')
        }, 700)
      }, Math.round(CLICK_LEAD * 1000))
      return
    }

    if (action.type === 'slider') {
      const input = target as HTMLInputElement
      const startMs = performance.now()
      const stepVal = Number(input.step) || 1
      const animateSlider = (now: number) => {
        if (!this.active) return
        const p = Math.min(1, (now - startMs) / action.durationMs)
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
        const raw = action.from + (action.to - action.from) * ease
        const snapped = Math.round(raw / stepVal) * stepVal
        if (Number(input.value) !== snapped) {
          input.value = String(snapped)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
        if (this.isElementVisibleInViewport(input)) {
          const rect = input.getBoundingClientRect()
          const min = Number(input.min) || 0
          const max = Number(input.max) || 100
          const frac = (snapped - min) / Math.max(1, max - min)
          this.pointerEl.style.transform = `translate(${(rect.left + frac * rect.width).toFixed(1)}px, ${(rect.top + rect.height / 2).toFixed(1)}px)`
          this.pointerEl.classList.add('visible')
        } else {
          this.pointerEl.classList.remove('visible')
        }

        if (p < 1) {
          const id = requestAnimationFrame(animateSlider)
          this.activeSliderAnims.push(id)
        } else {
          input.classList.remove('ag-spotlight')
        }
      }
      const id = requestAnimationFrame(animateSlider)
      this.activeSliderAnims.push(id)
    }
  }
}
