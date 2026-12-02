/**
 * Choreographed "Autoguía" (Cinema Guided Tour) engine.
 * Synchronizes pre-recorded ElevenLabs narration MP3s + word-level timestamps
 * (`autoguide-timings.json`) with live subtitles, a luminous guided pointer,
 * spotlight ripples, and automated UI interactions.
 */

import rawTimings from './autoguide-timings.json'
import type { CalibrationBurstKind } from './stage-renderer.ts'

interface ChapterTimingData {
  file: string
  duration: number
  cues: GuideCue[]
  triggers: Record<string, number>
}

const TIMINGS = rawTimings as Record<string, ChapterTimingData>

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
  id: string
  stageIndex: number
  title: string
  audioUrl?: string
  fallbackDurationSec: number
  cues: GuideCue[]
  actions: GuideAction[]
}

/** Lead time (seconds) before a click so the ghost pointer finishes gliding right on the word */
const CLICK_LEAD = 0.36

function atTrigger(chapterId: string, phrase: string, fallback: number, lead = 0): number {
  const t = TIMINGS[chapterId]?.triggers?.[phrase]
  return Math.max(0.05, Number(((typeof t === 'number' ? t : fallback) - lead).toFixed(3)))
}

function buildChapter(
  id: string,
  stageIndex: number,
  title: string,
  fallbackDurationSec: number,
  fallbackCues: GuideCue[],
  actions: GuideAction[],
): GuideChapter {
  const timing = TIMINGS[id]
  return {
    id,
    stageIndex,
    title,
    audioUrl: timing ? `./audio/${timing.file}` : undefined,
    fallbackDurationSec: timing ? timing.duration : fallbackDurationSec,
    cues: timing?.cues?.length ? timing.cues : fallbackCues,
    actions,
  }
}

export const GUIDE_CHAPTERS: readonly GuideChapter[] = [
  buildChapter(
    'optica',
    0,
    '01 · Fotones y óptica',
    37.6,
    [],
    [
      // Starts on poetic deep-space photon voyage; telescope emerges right at 8.15s ("Todo empieza por el telescopio...")!
      { at: 8.15, type: 'reveal-optics' },
      { at: atTrigger('optica', 'embudo de luz', 12.4), type: 'slider', selector: '#ap-slider', from: 90, to: 180, durationMs: 3200 },
      { at: atTrigger('optica', 'refractores', 22.3, CLICK_LEAD), type: 'click', selector: '[data-optics-kind="refractor"]' },
      { at: atTrigger('optica', 'newtonianos', 25.0, CLICK_LEAD), type: 'click', selector: '[data-optics-kind="newtonian"]' },
      { at: atTrigger('optica', 'plano focal', 30.6), type: 'slider', selector: '#fl-slider', from: 550, to: 750, durationMs: 2400 },
      { at: atTrigger('optica', 'ocular para observar', 33.5), type: 'spotlight', selector: '#btn-next', durationMs: 2800 },
    ],
  ),
  buildChapter(
    'ocular',
    1,
    '02 · Visión por el ocular',
    31.2,
    [],
    [
      { at: atTrigger('ocular', 'seis centésimas', 8.5), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
      { at: atTrigger('ocular', 'desde una ciudad', 21.8), type: 'slider', selector: '#bortle-slider', from: 2, to: 7, durationMs: 2800 },
      { at: atTrigger('ocular', 'apaga casi por completo', 27.8) + 1.4, type: 'slider', selector: '#bortle-slider', from: 7, to: 2, durationMs: 1400 },
    ],
  ),
  buildChapter(
    'seguimiento',
    2,
    '03 · Montura ecuatorial y autoguiado',
    44.0,
    [],
    [
      { at: atTrigger('seguimiento', 'trípode tradicional', 8.5, CLICK_LEAD), type: 'click', selector: '[data-track="tripod"]' },
      { at: atTrigger('seguimiento', 'montura ecuatorial', 21.5, CLICK_LEAD), type: 'click', selector: '[data-track="eq-motor"]' },
      { at: atTrigger('seguimiento', 'segundo tubo con una cámara guía', 35.0, CLICK_LEAD), type: 'click', selector: '[data-track="eq-guided"]' },
    ],
  ),
  buildChapter(
    'light',
    3,
    '04 · Primer Light (larga exposición)',
    35.1,
    [],
    [
      { at: atTrigger('light', 'durante bastante tiempo', 5.2), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
      // Burst of 6 consecutive Light shots (~1.15s apart) right as Rodrigo says "disparamos varios lights seguidos"!
      { at: atTrigger('light', 'disparamos varios lights', 26.7, CLICK_LEAD), type: 'click', selector: '#btn-shoot-light' },
      { at: atTrigger('light', 'disparamos varios lights', 26.7, CLICK_LEAD) + 1.15, type: 'click', selector: '#btn-shoot-light' },
      { at: atTrigger('light', 'disparamos varios lights', 26.7, CLICK_LEAD) + 2.3, type: 'click', selector: '#btn-shoot-light' },
      { at: atTrigger('light', 'disparamos varios lights', 26.7, CLICK_LEAD) + 3.45, type: 'click', selector: '#btn-shoot-light' },
      { at: atTrigger('light', 'disparamos varios lights', 26.7, CLICK_LEAD) + 4.6, type: 'click', selector: '#btn-shoot-light' },
      { at: atTrigger('light', 'disparamos varios lights', 26.7, CLICK_LEAD) + 5.75, type: 'click', selector: '#btn-shoot-light' },
    ],
  ),
  buildChapter(
    'apilado',
    4,
    '05 · Apilado de 64 lights',
    44.7,
    [],
    [
      // Let the user watch the live 1->64 stacking cascade right as Rodrigo explains "apilar las tomas";
      // ~5.3s later it reaches 64/64 and automatically opens the centered 50% comparator right on "comparar una sola toma"!
      { at: atTrigger('apilado', 'apilar las tomas', 21.5, CLICK_LEAD), type: 'click', selector: '#btn-stack-play' },
      { at: atTrigger('apilado', 'comparar una sola toma', 28.4), type: 'spotlight', selector: '#btn-stack-cmp', durationMs: 2400 },
    ],
  ),
  buildChapter(
    'darks',
    5,
    '06 · Calibración Dark',
    33.3,
    [],
    [
      { at: 0.4, type: 'spotlight', selector: '.schematic-card', durationMs: 3000 },
      { at: atTrigger('darks', 'disparamos varias tomas', 8.7), type: 'burst', kind: 'dark' },
      { at: atTrigger('darks', 'obtenemos un master dark', 20.7, CLICK_LEAD), type: 'click', selector: '[data-dark-mode="master"]' },
      { at: atTrigger('darks', 'restamos el master dark', 27.8, CLICK_LEAD), type: 'click', selector: '[data-dark-mode="sweep"]' },
    ],
  ),
  buildChapter(
    'flats',
    6,
    '07 · Calibración Flat y Bias',
    39.1,
    [],
    [
      { at: 0.4, type: 'spotlight', selector: '.schematic-card', durationMs: 3000 },
      { at: atTrigger('flats', 'hacemos varias fotos cortas', 11.6), type: 'burst', kind: 'flat' },
      { at: atTrigger('flats', 'Eso son los flats', 13.5, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="flat"]' },
      { at: atTrigger('flats', 'unas tomas rapidísimas', 25.5, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="bias"]' },
      { at: atTrigger('flats', 'unas tomas rapidísimas', 25.5), type: 'burst', kind: 'bias' },
      { at: atTrigger('flats', 'dividimos nuestros lights', 31.6, CLICK_LEAD), type: 'click', selector: '[data-flat-mode="sweep"]' },
    ],
  ),
  buildChapter(
    'color',
    7,
    '08 · Color RGB',
    33.0,
    [],
    [
      { at: atTrigger('color', 'cámaras réflex normales', 12.9), type: 'spotlight', selector: '.schematic-card', durationMs: 3200 },
      { at: atTrigger('color', 'separar esas tres capas', 23.6, CLICK_LEAD), type: 'click', selector: '[data-ch="split3"]' },
      { at: atTrigger('color', 'las volvemos a juntar', 28.6, CLICK_LEAD), type: 'click', selector: '#btn-merge-rgb' },
    ],
  ),
  buildChapter(
    'revelado',
    8,
    '09 · Finalización',
    56.1,
    [],
    [
      { at: atTrigger('revelado', 'levantamos la luz oculta', 36.4), type: 'slider', selector: '#stretch-slider', from: 0, to: 94, durationMs: 2800 },
      { at: atTrigger('revelado', 'limpiamos el ruido', 40.0), type: 'slider', selector: '#denoise-slider', from: 0, to: 96, durationMs: 3000 },
      { at: atTrigger('revelado', 'realzamos el contraste', 45.7), type: 'slider', selector: '#detail-slider', from: 0, to: 92, durationMs: 2600 },
      { at: atTrigger('revelado', 'con la vista por el ocular', 49.3, CLICK_LEAD), type: 'click', selector: '[data-final-cmp="ocular"]' },
    ],
  ),
]

export class AutoGuideController {
  private onGoToStage: (stageIndex: number) => void
  private onStateChange: (running: boolean) => void
  private onCalibrationBurst: (kind: CalibrationBurstKind) => void
  private onRevealOptics: () => void
  private onComplete: () => void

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
    onStateChange: (running: boolean) => void,
    onCalibrationBurst: (kind: CalibrationBurstKind) => void,
    onRevealOptics: () => void,
    onComplete: () => void,
  ) {
    this.onGoToStage = onGoToStage
    this.onStateChange = onStateChange
    this.onCalibrationBurst = onCalibrationBurst
    this.onRevealOptics = onRevealOptics
    this.onComplete = onComplete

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
      if (this.chapterIdx + 1 < GUIDE_CHAPTERS.length) {
        this.startChapter(this.chapterIdx + 1)
      } else {
        this.stop()
        this.onComplete()
      }
    })
    document.getElementById('ag-stop')?.addEventListener('click', () => this.stop())
  }

  isActive() {
    return this.active
  }

  start(chapterIndex = 0) {
    this.active = true
    this.paused = false
    this.dock.hidden = false
    this.onStateChange(true)
    this.startChapter(chapterIndex)
  }

  jumpToStage(stageIndex: number) {
    if (!this.active) return
    const idx = GUIDE_CHAPTERS.findIndex((c) => c.stageIndex === stageIndex)
    if (idx === -1 || idx === this.chapterIdx) return
    this.startChapter(idx)
  }

  stop() {
    this.active = false
    this.paused = false
    this.cleanupChapter()
    this.dock.hidden = true
    this.pointerEl.classList.remove('visible')
    this.onStateChange(false)
  }

  togglePause() {
    if (!this.active) return
    this.paused = !this.paused
    this.playPauseBtn.classList.toggle('is-paused', this.paused)
    this.playPauseBtn.setAttribute('aria-label', this.paused ? 'Reanudar autoguía' : 'Pausar autoguía')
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
    this.playPauseBtn.setAttribute('aria-label', 'Pausar autoguía')
    this.barsEl.classList.remove('paused')

    const chapter = GUIDE_CHAPTERS[index]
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
    if (this.chapterIdx + 1 < GUIDE_CHAPTERS.length) {
      this.startChapter(this.chapterIdx + 1)
    } else {
      this.stop()
      this.onComplete()
    }
  }

  private movePointerTo(el: HTMLElement): { cx: number; cy: number } {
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

    target.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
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
        this.triggerRipple(pos.cx, pos.cy)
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
        const rect = input.getBoundingClientRect()
        const min = Number(input.min) || 0
        const max = Number(input.max) || 100
        const frac = (snapped - min) / Math.max(1, max - min)
        this.pointerEl.style.transform = `translate(${(rect.left + frac * rect.width).toFixed(1)}px, ${(rect.top + rect.height / 2).toFixed(1)}px)`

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
