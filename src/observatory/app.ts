import './styles.css'
import { StarfieldBackdrop } from './starfield.ts'
import { OpticsBenchRenderer } from './optics-stage.ts'
import { TrackingStageRenderer, type TrackingMode } from './tracking-stage.ts'
import { AutoGuideController } from './autoguide.ts'
import {
  StageRenderer,
  type ColorViewMode,
  type DarkViewMode,
  type FinalCompareMode,
  type FlatViewMode,
  type StageId,
  type StageState,
} from './stage-renderer.ts'
import {
  bayerSchematic,
  buildHistogramPoints,
  buildTransferCurvePath,
  darkSchematic,
  flatBiasSchematic,
  lightSchematic,
  ocularSchematic,
  snrCurveSvg,
  trackingSchematic,
} from './schematics.ts'
import type { PipelineInitMessage, PipelineReadyMessage } from './pipeline-worker.ts'
import type { Telescope } from '../science/optics.ts'

interface StageMeta {
  id: StageId
  num: string
  short: string
  tag: string
  eyebrow: string
  title: string
  description: string
  nextLabel: string
  hint: string
}

const STAGES: readonly StageMeta[] = [
  {
    id: 'optica',
    num: '01',
    short: 'Fotones',
    tag: 'Luz y óptica',
    eyebrow: 'Captura de fotones · Óptica',
    title: 'Recoger luz de hace <em>millones de años.</em>',
    description:
      'La luz de Andrómeda viaja <strong>2,5 millones de años</strong> hasta llegar a la Tierra. Un telescopio no sirve ante todo para ampliar: es un <strong>embudo de luz</strong> cuya lente o espejo parabólico concentra esos fotones sobre un punto exacto llamado <strong>plano focal</strong>.',
    nextLabel: 'Mirar por el ocular',
    hint: 'Alterna entre el viaje de los fotones y el telescopio, o ajusta la abertura y distancia focal.',
  },
  {
    id: 'ocular',
    num: '02',
    short: 'Ocular',
    tag: 'El ojo humano',
    eyebrow: 'Visión directa · Ocular',
    title: 'Lo que ve <em>tu ojo</em> en la noche.',
    description:
      'Al acercar el ojo al ocular, tu retina solo acumula luz durante <strong>~0,06 segundos</strong> antes de reiniciarse. Por eso una galaxia gigante aparece como un pequeño núcleo grisáceo y difuso.',
    nextLabel: 'Montura y autoguiado',
    hint: 'Compara el cielo oscuro con una ciudad para ver cómo la contaminación lumínica apaga la galaxia.',
  },
  {
    id: 'seguimiento',
    num: '03',
    short: 'Montura',
    tag: 'Guiado polar',
    eyebrow: 'Rotación terrestre · Montura ecuatorial',
    title: 'Frenar el giro de <em>la Tierra.</em>',
    description:
      'La Tierra gira a <strong>15″ por segundo</strong>: sin seguimiento, una foto larga sale totalmente movida. Necesitamos una <strong>montura ecuatorial motorizada</strong> alineada con Polaris y, encima del telescopio principal, un <strong>2.º tubo con una cámara guía</strong> que envía microcorrecciones a los motores para mantener cada estrella clavada.',
    nextLabel: 'Abrir el obturador (1 light)',
    hint: 'Alterna entre trípode tradicional, ecuatorial y ecuatorial con autoguiado, y ajusta la duración de la toma.',
  },
  {
    id: 'light',
    num: '04',
    short: '1 Light',
    tag: 'Larga exp. RAW',
    eyebrow: 'Exposición inicial · Toma Light',
    title: 'Acumulando fotones <em>en el sensor.</em>',
    description:
      'Con la montura siguiendo el cielo, abrimos el obturador durante una exposición larga (aquí 30 s, aunque suelen ser minutos). Esa foto es un <strong>Light</strong>: ya asoma el disco, pero compite con <strong>ruido aleatorio, píxeles calientes, resplandor térmico, viñeteo y motas de polvo</strong>.',
    nextLabel: 'Apilar 64 lights (32 min)',
    hint: 'Dispara otro light para ver cómo el ruido aleatorio cambia mientras los defectos fijos permanecen.',
  },
  {
    id: 'apilado',
    num: '05',
    short: 'Apilado',
    tag: '64 × 30 s',
    eyebrow: 'Integración · Promedio de tomas',
    title: 'Sumar tiempo para <em>vencer al ruido.</em>',
    description:
      'Cada light trae ruido aleatorio distinto, pero la galaxia está siempre en el mismo sitio. Al alinear y promediar <strong>64 tomas (32 min)</strong>, el ruido cae por √64 = <strong>8×</strong>. Sin embargo, los píxeles calientes y el polvo siguen ahí porque se repiten en todas.',
    nextLabel: 'Calibrar con Darks',
    hint: 'Arrastra el control de tomas o activa el comparador para contrastar 1 light frente a 64.',
  },
  {
    id: 'darks',
    num: '06',
    short: 'Darks',
    tag: 'Señal térmica',
    eyebrow: 'Calibración térmica · Toma Dark',
    title: 'Tapa el tubo y <em>fotografía el calor.</em>',
    description:
      'Aunque no entre ni un fotón del cielo, el calor electrónico del sensor genera un <strong>resplandor térmico lateral (amp glow)</strong> y <strong>píxeles calientes</strong> fijos. Un <strong>Dark</strong> se dispara con la <strong>tapa opaca puesta</strong>, exactamente la misma exposición y temperatura. Al restarlo, esa huella térmica desaparece.',
    nextLabel: 'Corregir con Flats y Bias',
    hint: 'Explora el Master Dark puro, repite la resta animada o usa el comparador manual.',
  },
  {
    id: 'flats',
    num: '07',
    short: 'Flats y Bias',
    tag: 'Polvo y viñeteo',
    eyebrow: 'Calibración óptica · Flat y Bias',
    title: 'Ilumina por igual para <em>borrar sombras.</em>',
    description:
      'Un <strong>Flat</strong> fotografía una superficie de luz perfectamente uniforme <strong>sin mover el enfoque ni la cámara</strong>: revela esquinas oscuras (viñeteo) y aros de polvo. Tras restarle el <strong>Bias</strong> (nivel electrónico base), dividimos el Light por el Flat y el campo queda plano.',
    nextLabel: 'Reconstruir el color RGB',
    hint: 'Observa el perfil de luz inferior: el bache de la mota de polvo y las esquinas se nivelan al dividir.',
  },
  {
    id: 'color',
    num: '08',
    short: 'Color RGB',
    tag: 'Luz real · RGB',
    eyebrow: 'Color real · Sin Photoshop',
    title: 'El color ya existe <em>en el cielo.</em>',
    description:
      'El color del espacio <strong>no se inventa ni se pinta con Photoshop</strong>: llega en la luz real de las estrellas. Tanto las <strong>cámaras réflex normales</strong> como muchas cámaras astronómicas llevan diminutos filtros sobre el sensor que separan la luz en tres colores básicos: <strong>rojo, verde y azul</strong>.',
    nextLabel: 'Finalizar la imagen',
    hint: 'Observa las 3 bandas separadas (Rojo, Verde, Azul) y combínalas para revelar el color real.',
  },
  {
    id: 'revelado',
    num: '09',
    short: 'Finalización',
    tag: 'PixInsight · Edición',
    eyebrow: 'Finalización · Procesado avanzado',
    title: 'Horas de <em>procesado fino.</em>',
    description:
      'Aunque los datos están calibrados y en color, la imagen sigue muy oscura y apagada. Esta fase recuerda a la edición fotográfica tradicional, pero es mucho más compleja y lleva <strong>horas en programas especializados como PixInsight</strong>. Aquí la resumimos en <strong>tres controles simplificados</strong>; en un flujo real intervienen decenas de pasos más.',
    nextLabel: 'Ver cierre final',
    hint: 'Prueba estos tres controles simplificados y compara el resultado con la vista por el ocular.',
  },
] as const

const ANDROMEDA = {
  code: 'M 31',
  name: 'Andrómeda',
  src: './images/andromeda.webp',
  author: 'Adam Evans',
  license: 'CC BY 2.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Andromeda_Galaxy_(with_h-alpha).jpg',
} as const

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

class ObservatoryApp {
  private starfield: StarfieldBackdrop
  private opticsBench: OpticsBenchRenderer
  private trackingStage: TrackingStageRenderer
  private stageRenderer: StageRenderer
  private autoGuide: AutoGuideController
  private worker: Worker | null = null

  private stageIndex = 0
  private shotSeed = 0
  private loading = true
  private heroVisible = true
  private finaleVisible = false

  private state: StageState = {
    stage: 'optica',
    bortle: 2,
    showCallouts: true,
    stackFrames: 1,
    stackPlaying: false,
    stackCompare: false,
    darkMode: 'sweep',
    flatMode: 'sweep',
    colorChannel: 'split3',
    probeU: 0.56,
    probeV: 0.48,
    stretchStrength: 92,
    denoiseColor: 95,
    detailContrast: 88,
    finalCompare: 'none',
    wipe: 0.45,
    loupeActive: false,
    loupeU: 0.5,
    loupeV: 0.5,
  }

  private opticsKind: Telescope = 'refractor'
  private apertureMm = 120
  private focalMm = 600
  private opticsPaused = false
  private manualOpticsRevealTimer: number | null = null

  private trackingMode: TrackingMode = 'tripod'
  private trackingExposureSec = 90

  // Reveal bloom animation on entering Stage 7
  private stretchBloomActive = false
  private stretchBloomStart = 0
  private lastTickMs = 0
  private draggingWipe = false

  constructor() {
    this.starfield = new StarfieldBackdrop(el<HTMLCanvasElement>('starfield'))
    this.opticsBench = new OpticsBenchRenderer(el<HTMLCanvasElement>('optics-canvas'))
    this.trackingStage = new TrackingStageRenderer(el<HTMLCanvasElement>('tracking-canvas'))
    this.stageRenderer = new StageRenderer(el<HTMLCanvasElement>('stage-canvas'))
    this.autoGuide = new AutoGuideController(
      (idx) => this.setStage(idx, true),
      (running) => {
        const btn = el('btn-autoguide')
        btn.setAttribute('aria-pressed', String(running))
        btn.textContent = running ? '■ Detener autoguía' : '▶ Autoguía narrada'
        document.querySelector('.stage-panel')?.classList.toggle('autoguide-on', running)
        if (!running) {
          this.stageRenderer.clearCalibrationBurst()
          this.syncOpticsViewButtons()
        }
      },
      (kind) => this.stageRenderer.triggerCalibrationBurst(kind),
      () => {
        this.opticsBench.revealTelescope()
        this.syncOpticsViewButtons()
      },
      () => this.openFinale(),
    )

    this.buildTimeline()
    this.bindGlobalEvents()
    this.bindHeroIntro()
    this.bindTourFinale()
    this.bindViewportInteractions()
    this.setStage(this.readInitialStage(), false)
    this.loadObservation()
    this.startLoop()
  }

  private clearManualOpticsReveal() {
    if (this.manualOpticsRevealTimer !== null) {
      window.clearTimeout(this.manualOpticsRevealTimer)
      this.manualOpticsRevealTimer = null
    }
  }

  private scheduleManualOpticsReveal(delayMs = 2600) {
    this.clearManualOpticsReveal()
    this.manualOpticsRevealTimer = window.setTimeout(() => {
      this.manualOpticsRevealTimer = null
      if (!this.autoGuide.isActive() && STAGES[this.stageIndex]?.id === 'optica' && this.opticsBench.isHoldingIntro()) {
        this.opticsBench.revealTelescope()
        this.syncOpticsViewButtons()
      }
    }, delayMs)
  }

  private revealOpticsIfHolding() {
    this.clearManualOpticsReveal()
    if (this.opticsBench.isHoldingIntro()) {
      this.opticsBench.revealTelescope()
      this.syncOpticsViewButtons()
    }
  }

  private syncOpticsViewButtons() {
    const holding = this.opticsBench.isHoldingIntro()
    document.querySelector('[data-optics-view="voyage"]')?.setAttribute('aria-pressed', String(holding))
    document.querySelector('[data-optics-view="telescope"]')?.setAttribute('aria-pressed', String(!holding))
  }

  private bindHeroIntro() {
    const hero = document.getElementById('hero-intro')
    if (!hero) {
      this.heroVisible = false
      return
    }
    // If the visitor opened a deep link like ?paso=flats, skip the Hero directly into the stage
    if (new URLSearchParams(location.search).has('paso')) {
      hero.hidden = true
      this.heroVisible = false
      return
    }

    const enterObservatory = (startGuided = false) => {
      if (!this.heroVisible) return
      this.heroVisible = false
      this.clearManualOpticsReveal()
      // Always start on the Andromeda -> Earth photon-voyage prelude BEFORE the Hero fades out
      // so both guided and self-paced visitors experience the light arriving first (no telescope flash).
      this.opticsBench.setIntroHold(true)
      hero.classList.add('leaving')
      window.setTimeout(() => {
        hero.hidden = true
        hero.classList.remove('leaving')
        if (startGuided) {
          this.autoGuide.start(0)
        } else if (STAGES[this.stageIndex]?.id === 'optica') {
          this.scheduleManualOpticsReveal(2600)
        }
      }, 560)
    }

    document.getElementById('hero-start-guided')?.addEventListener('click', () => enterObservatory(true))
    document.getElementById('hero-enter')?.addEventListener('click', () => enterObservatory(false))
    document.getElementById('hero-scroll-cue')?.addEventListener('click', () => enterObservatory(false))

    // Natural wheel-down or swipe-up gesture dismisses the Hero cleanly into full-screen observatory
    hero.addEventListener(
      'wheel',
      (e) => {
        if (e.deltaY > 18) enterObservatory(false)
      },
      { passive: true },
    )
    let touchStartY = 0
    hero.addEventListener(
      'touchstart',
      (e) => {
        touchStartY = e.touches[0]?.clientY ?? 0
      },
      { passive: true },
    )
    hero.addEventListener(
      'touchmove',
      (e) => {
        const y = e.touches[0]?.clientY ?? touchStartY
        if (touchStartY - y > 36) enterObservatory(false)
      },
      { passive: true },
    )
    window.addEventListener('keydown', (e) => {
      if (!this.heroVisible) return
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        enterObservatory(false)
      }
    })
  }

  private bindTourFinale() {
    document.getElementById('finale-replay')?.addEventListener('click', () => {
      this.closeFinale(true)
    })
    document.getElementById('finale-explore')?.addEventListener('click', () => {
      this.closeFinale(false)
    })
  }

  private openFinale() {
    const finale = document.getElementById('tour-finale')
    if (!finale || this.finaleVisible) return
    this.finaleVisible = true
    finale.hidden = false
    finale.classList.remove('leaving')
    // Force layout frame so CSS opacity transition animates cleanly in
    void finale.offsetWidth
    finale.classList.add('visible')
  }

  private closeFinale(replayGuided = false) {
    const finale = document.getElementById('tour-finale')
    if (!finale || !this.finaleVisible) return
    this.finaleVisible = false
    if (replayGuided) {
      this.opticsBench.setIntroHold(true)
    }
    finale.classList.remove('visible')
    finale.classList.add('leaving')
    window.setTimeout(() => {
      finale.hidden = true
      finale.classList.remove('leaving')
      if (replayGuided) {
        this.autoGuide.start(0)
      }
    }, 440)
  }

  private readInitialStage(): number {
    const param = new URLSearchParams(location.search).get('paso')
    if (!param) return 0
    const map: Record<string, StageId> = {
      fotones: 'optica',
      optica: 'optica',
      ocular: 'ocular',
      montura: 'seguimiento',
      seguimiento: 'seguimiento',
      guiado: 'seguimiento',
      light: 'light',
      media: 'apilado',
      apilado: 'apilado',
      dark: 'darks',
      darks: 'darks',
      flat: 'flats',
      flats: 'flats',
      rgb: 'color',
      color: 'color',
      revelado: 'revelado',
    }
    const id = map[param]
    return Math.max(0, STAGES.findIndex((s) => s.id === id))
  }

  private buildTimeline() {
    const rail = el('pipeline-steps')
    rail.innerHTML = STAGES.map(
      (s, i) => `
      <button type="button" class="pipe-step" data-stage="${i}">
        <span class="pipe-num">${s.num}</span>
        <span class="pipe-name">${s.short}</span>
        <span class="pipe-tag">${s.tag}</span>
      </button>`,
    ).join('')
    rail.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('[data-stage]')
      if (!btn) return
      this.navigateStage(Number(btn.dataset.stage))
    })
  }

  private navigateStage(index: number) {
    if (this.autoGuide.isActive()) {
      this.autoGuide.jumpToStage(index)
    } else {
      this.setStage(index)
    }
  }

  private bindGlobalEvents() {
    // Previous / Next buttons
    el('btn-prev').addEventListener('click', () => {
      if (this.stageIndex > 0) this.navigateStage(this.stageIndex - 1)
    })
    el('btn-next').addEventListener('click', () => {
      if (this.stageIndex === STAGES.length - 1) {
        if (this.autoGuide.isActive()) this.autoGuide.stop()
        this.openFinale()
      } else {
        this.navigateStage(this.stageIndex + 1)
      }
    })

    // Loupe toggle
    el('btn-loupe').addEventListener('click', () => {
      this.state.loupeActive = !this.state.loupeActive
      el('btn-loupe').setAttribute('aria-pressed', String(this.state.loupeActive))
    })

    // Autoguía cinema tour button
    el('btn-autoguide').addEventListener('click', () => {
      if (this.autoGuide.isActive()) this.autoGuide.stop()
      else this.autoGuide.start(0)
    })

    // Keyboard navigation
    window.addEventListener('keydown', (e) => {
      if (this.heroVisible) return
      if (this.finaleVisible) {
        if (e.key === 'Escape') this.closeFinale()
        return
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        this.navigateStage(Math.min(STAGES.length - 1, this.stageIndex + 1))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        this.navigateStage(Math.max(0, this.stageIndex - 1))
      } else if (e.key.toLowerCase() === 'l' && this.stageIndex >= 3) {
        this.state.loupeActive = !this.state.loupeActive
        el('btn-loupe').setAttribute('aria-pressed', String(this.state.loupeActive))
      }
    })
  }

  private bindViewportInteractions() {
    const vp = el('stage-viewport')

    const toUV = (e: PointerEvent) => {
      const box = vp.getBoundingClientRect()
      const { x, y, w, h } = this.stageRenderer.drawRect
      const u = Math.max(0, Math.min(1, (e.clientX - box.left - x) / Math.max(1, w)))
      const v = Math.max(0, Math.min(1, (e.clientY - box.top - y) / Math.max(1, h)))
      return { u, v }
    }

    const isComparing = () =>
      (this.state.stage === 'apilado' && this.state.stackCompare) ||
      (this.state.stage === 'darks' && this.state.darkMode === 'compare') ||
      (this.state.stage === 'flats' && this.state.flatMode === 'compare') ||
      (this.state.stage === 'revelado' && this.state.finalCompare !== 'none')

    vp.addEventListener('pointerdown', (e) => {
      if (this.state.stage === 'optica' || this.state.stage === 'ocular') return
      const { u, v } = toUV(e)
      if (isComparing()) {
        this.draggingWipe = true
        vp.setPointerCapture(e.pointerId)
        this.state.wipe = u
      } else if (this.state.stage === 'color' && this.state.colorChannel !== 'split3') {
        this.state.probeU = u
        this.state.probeV = v
        this.updateBayerReadout()
      }
    })

    vp.addEventListener('pointermove', (e) => {
      if (this.state.stage === 'optica') return
      const { u, v } = toUV(e)
      this.state.loupeU = u
      this.state.loupeV = v
      if (this.draggingWipe) {
        this.state.wipe = u
      }
    })

    vp.addEventListener('pointerup', (e) => {
      if (this.draggingWipe) {
        this.draggingWipe = false
        if (vp.hasPointerCapture(e.pointerId)) vp.releasePointerCapture(e.pointerId)
      }
    })
  }

  private async loadObservation(shotSeed = 0) {
    this.loading = true
    this.shotSeed = shotSeed
    el('stage-status').textContent = `Simulando ${ANDROMEDA.name}…`

    const img = new Image()
    img.src = ANDROMEDA.src
    await img.decode()
    this.trackingStage.setImage(img, ANDROMEDA.code)
    this.stageRenderer.setReferenceImage(img)

    const width = 560
    const height = 2 * Math.round((width * img.naturalHeight) / img.naturalWidth / 2)
    const scratch = document.createElement('canvas')
    scratch.width = width
    scratch.height = height
    const ctx = scratch.getContext('2d')!
    ctx.drawImage(img, 0, 0, width, height)
    const pixels = ctx.getImageData(0, 0, width, height).data

    this.worker?.terminate()
    const worker = new Worker(new URL('./pipeline-worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker

    worker.onmessage = ({ data }: MessageEvent<PipelineReadyMessage | { type: 'progress'; framesDone: number; totalFrames: number }>) => {
      if (this.worker !== worker) return
      if (data.type === 'progress') {
        el('stage-status').textContent = `Integrando ${data.framesDone}/${data.totalFrames} lights…`
        return
      }
      this.loading = false
      this.stageRenderer.setPipelineData(data)
      el('stage-status').innerHTML = `${ANDROMEDA.code} · ${ANDROMEDA.name} · Foto base: <a class="credit-link" href="${ANDROMEDA.sourceUrl}" target="_blank" rel="noreferrer">${ANDROMEDA.author}</a> (<a class="credit-link" href="${ANDROMEDA.licenseUrl}" target="_blank" rel="noreferrer">${ANDROMEDA.license}</a>)`
      if (this.state.stage === 'ocular') this.stageRenderer.triggerOcularApproach()
      if (this.state.stage === 'color') this.updateBayerReadout()
      if (this.state.stage === 'revelado') this.renderConsoleControls()
    }

    const msg: PipelineInitMessage = { width, height, pixels, shotSeed }
    worker.postMessage(msg, [pixels.buffer])
  }

  private setStage(index: number, animate = true) {
    this.stageIndex = index
    const meta = STAGES[index]
    this.state.stage = meta.id
    this.state.stackPlaying = false
    this.stretchBloomActive = false
    this.stageRenderer.clearCalibrationBurst()

    this.starfield.setStage(index)

    // Toggle optical bench vs tracking simulation vs imaging canvas
    const isOptics = meta.id === 'optica'
    const isTracking = meta.id === 'seguimiento'
    el('optics-canvas').hidden = !isOptics
    el('tracking-canvas').hidden = !isTracking
    el('stage-canvas').hidden = isOptics || isTracking
    el('btn-loupe').hidden = isOptics || isTracking || meta.id === 'ocular'
    if (isOptics || isTracking || meta.id === 'ocular') {
      this.state.loupeActive = false
      el('btn-loupe').setAttribute('aria-pressed', 'false')
    }

    const guided = this.autoGuide.isActive()

    // When Autoguía enters any stage, reset that stage's interactive controls
    // to its clean canonical starting state so narration and visuals always match.
    if (guided) {
      if (meta.id === 'optica') {
        this.opticsKind = 'refractor'
        this.apertureMm = 90
        this.focalMm = 550
        this.opticsPaused = false
        this.opticsBench.setState({
          kind: this.opticsKind,
          apertureMm: this.apertureMm,
          focalMm: this.focalMm,
          paused: false,
        })
        this.opticsBench.setIntroHold(true)
      } else if (meta.id === 'ocular') {
        this.state.bortle = 2
      } else if (meta.id === 'seguimiento') {
        this.trackingMode = 'tripod'
        this.trackingExposureSec = 90
      } else if (meta.id === 'color') {
        this.state.colorChannel = 'split3'
      } else if (meta.id === 'revelado') {
        this.state.stretchStrength = 0
        this.state.denoiseColor = 0
        this.state.detailContrast = 0
        this.state.wipe = 0.5
      }
    }

    this.clearManualOpticsReveal()
    if (!guided && meta.id === 'optica') {
      // The Andromeda -> Earth photon voyage is always the opening scene of Stage 01 (Fotones).
      this.opticsBench.setIntroHold(true)
      if (!this.heroVisible) {
        this.scheduleManualOpticsReveal(2600)
      }
    }

    if (isTracking) {
      this.trackingStage.setState({ mode: this.trackingMode, exposureSec: this.trackingExposureSec })
      if (guided) this.trackingStage.holdAtZero()
      else this.trackingStage.replayExposure()
    }

    // Update console storytelling
    el('step-pill').textContent = `${meta.num} / 0${STAGES.length}`
    el('step-eyebrow').textContent = meta.eyebrow
    el('stage-heading').innerHTML = meta.title
    el('stage-copy').innerHTML = meta.description
    el('stage-hint-text').textContent = meta.hint
    el('btn-prev').toggleAttribute('disabled', index === 0)
    el('btn-next-label').textContent = meta.nextLabel

    // Update timeline rail active pill
    document.querySelectorAll<HTMLButtonElement>('.pipe-step').forEach((btn, i) => {
      if (i === index) btn.setAttribute('aria-current', 'step')
      else btn.removeAttribute('aria-current')
    })

    // Trigger bespoke entrance animations for each stage!
    if (animate) {
      if (meta.id === 'ocular') {
        this.stageRenderer.triggerOcularApproach()
      } else if (meta.id === 'light') {
        this.shotSeed = 0
        this.stageRenderer.resetLightBurst()
        this.stageRenderer.triggerShutter()
      } else if (meta.id === 'apilado') {
        this.state.stackFrames = 1
        this.state.stackCompare = false
        this.state.stackPlaying = !guided
      } else if (meta.id === 'darks') {
        if (guided) {
          this.state.darkMode = 'compare'
          this.state.wipe = 1
        } else {
          this.state.darkMode = 'sweep'
          this.stageRenderer.triggerSweep('dark')
        }
      } else if (meta.id === 'flats') {
        if (guided) {
          this.state.flatMode = 'compare'
          this.state.wipe = 1
        } else {
          this.state.flatMode = 'sweep'
          this.stageRenderer.triggerSweep('flat')
        }
      } else if (meta.id === 'color') {
        // Always enter Stage 08 showing the 3 vertical R | G | B strips first (never spoiling color!)
        this.state.colorChannel = 'split3'
      } else if (meta.id === 'revelado') {
        this.state.finalCompare = 'none'
        this.state.stretchStrength = 0
        this.state.denoiseColor = 0
        this.state.detailContrast = 0
        this.stretchBloomActive = !guided
        this.stretchBloomStart = performance.now()
      }
    }

    this.renderConsoleControls()
    this.updateViewportCursor()
    el('console-scroll').scrollTop = 0
  }

  private updateViewportCursor() {
    const vp = el('stage-viewport')
    const comparing =
      (this.state.stage === 'apilado' && this.state.stackCompare) ||
      (this.state.stage === 'darks' && this.state.darkMode === 'compare') ||
      (this.state.stage === 'flats' && this.state.flatMode === 'compare') ||
      (this.state.stage === 'revelado' && this.state.finalCompare !== 'none')
    vp.classList.toggle('comparing', comparing)
    vp.classList.toggle('probing', this.state.stage === 'color' && this.state.colorChannel !== 'split3')
  }

  private renderConsoleControls() {
    const container = el('console-dynamic')
    const s = this.state.stage

    if (s === 'optica') {
      const m = this.opticsBench.getMetrics()
      const holding = this.opticsBench.isHoldingIntro()
      container.innerHTML = `
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="Vista de la fase Fotones">
            <button type="button" class="seg-btn" data-optics-view="voyage" aria-pressed="${holding}">✦ Viaje de fotones</button>
            <button type="button" class="seg-btn" data-optics-view="telescope" aria-pressed="${!holding}">◎ Telescopio</button>
          </div>
          <div class="seg-group" role="group" aria-label="Tipo de telescopio">
            <button type="button" class="seg-btn" data-optics-kind="refractor" aria-pressed="${this.opticsKind === 'refractor'}">Refractor (lente)</button>
            <button type="button" class="seg-btn" data-optics-kind="newtonian" aria-pressed="${this.opticsKind === 'newtonian'}">Newtoniano (espejos)</button>
          </div>
          <div class="slider-row">
            <div class="slider-head"><label for="ap-slider">Abertura (diámetro)</label><output id="ap-out">${this.apertureMm} mm</output></div>
            <input id="ap-slider" class="obs-range" type="range" min="60" max="200" step="10" value="${this.apertureMm}">
          </div>
          <div class="slider-row">
            <div class="slider-head"><label for="fl-slider">Distancia focal</label><output id="fl-out">${this.focalMm} mm</output></div>
            <input id="fl-slider" class="obs-range" type="range" min="350" max="850" step="25" value="${this.focalMm}">
          </div>
          <div class="metric-grid">
            <div class="metric-card"><span>Luz vs. ojo</span><strong id="m-gain">${m.lightGain}×</strong></div>
            <div class="metric-card"><span>Relación focal</span><strong id="m-fratio">f/${m.fRatio.toFixed(1)}</strong></div>
            <div class="metric-card"><span>Campo APS-C</span><strong id="m-fov">${m.fovDeg.toFixed(1)}°</strong></div>
          </div>
          <button type="button" class="seg-btn" id="optics-pause">${this.opticsPaused ? '▶ Reanudar flujo de fotones' : '⏸ Pausar rayos'}</button>
        </div>`

      container.querySelectorAll<HTMLButtonElement>('[data-optics-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.clearManualOpticsReveal()
          if (btn.dataset.opticsView === 'voyage') {
            this.opticsBench.setIntroHold(true)
          } else {
            this.opticsBench.revealTelescope()
          }
          this.syncOpticsViewButtons()
        })
      })

      container.querySelectorAll<HTMLButtonElement>('[data-optics-kind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.revealOpticsIfHolding()
          this.opticsKind = btn.dataset.opticsKind as Telescope
          this.opticsBench.setState({ kind: this.opticsKind })
          this.renderConsoleControls()
        })
      })
      el<HTMLInputElement>('ap-slider').addEventListener('input', (e) => {
        this.revealOpticsIfHolding()
        this.apertureMm = Number((e.target as HTMLInputElement).value)
        this.opticsBench.setState({ apertureMm: this.apertureMm })
        this.updateOpticsMetrics()
      })
      el<HTMLInputElement>('fl-slider').addEventListener('input', (e) => {
        this.revealOpticsIfHolding()
        this.focalMm = Number((e.target as HTMLInputElement).value)
        this.opticsBench.setState({ focalMm: this.focalMm })
        this.updateOpticsMetrics()
      })
      el('optics-pause').addEventListener('click', () => {
        this.opticsPaused = !this.opticsPaused
        this.opticsBench.setState({ paused: this.opticsPaused })
        this.renderConsoleControls()
      })
      return
    }

    if (s === 'ocular') {
      const bortleLabels: Record<number, string> = {
        1: 'Bortle 1 · Cielo prístino',
        2: 'Bortle 2 · Parque astronómico',
        3: 'Bortle 3 · Rural',
        4: 'Bortle 4 · Transición rural',
        5: 'Bortle 5 · Suburbio',
        6: 'Bortle 6 · Periferia',
        7: 'Bortle 7 · Ciudad',
        8: 'Bortle 8 · Centro urbano',
      }
      container.innerHTML = `
        ${ocularSchematic()}
        <div class="controls-box">
          <div class="slider-row">
            <div class="slider-head"><label for="bortle-slider">Oscuridad del cielo</label><output id="bortle-out">${bortleLabels[this.state.bortle]}</output></div>
            <input id="bortle-slider" class="obs-range" type="range" min="1" max="8" step="1" value="${this.state.bortle}">
          </div>
        </div>`

      el<HTMLInputElement>('bortle-slider').addEventListener('input', (e) => {
        this.state.bortle = Number((e.target as HTMLInputElement).value)
        el('bortle-out').textContent = bortleLabels[this.state.bortle]
      })
      return
    }

    if (s === 'seguimiento') {
      const m = this.trackingStage.getMetrics()
      container.innerHTML = `
        ${trackingSchematic(this.trackingMode)}
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="Sistema de seguimiento">
            <button type="button" class="seg-btn crimson" data-track="tripod" aria-pressed="${this.trackingMode === 'tripod'}">Trípode tradicional</button>
            <button type="button" class="seg-btn" data-track="eq-motor" aria-pressed="${this.trackingMode === 'eq-motor'}">Ecuatorial</button>
            <button type="button" class="seg-btn emerald" data-track="eq-guided" aria-pressed="${this.trackingMode === 'eq-guided'}">Ecuatorial + Autoguiado</button>
          </div>
          <div class="slider-row">
            <div class="slider-head"><label for="track-exp-slider">Duración de la toma</label><output id="track-exp-out">${this.trackingExposureSec} s</output></div>
            <input id="track-exp-slider" class="obs-range" type="range" min="15" max="180" step="15" value="${this.trackingExposureSec}">
          </div>
          <div class="metric-grid">
            <div class="metric-card"><span>Deriva terrestre</span><strong id="t-drift">${m.driftText}</strong></div>
            <div class="metric-card"><span>Error guiado</span><strong id="t-rms">${m.rmsText}</strong></div>
            <div class="metric-card"><span>Estrellas</span><strong id="t-stars" style="color:${m.statusColor}">${m.starsText}</strong></div>
          </div>
          <button type="button" class="seg-btn" id="btn-track-replay">↻ Repetir exposición (${this.trackingExposureSec} s)</button>
        </div>`

      container.querySelectorAll<HTMLButtonElement>('[data-track]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.trackingMode = btn.dataset.track as TrackingMode
          this.trackingStage.setState({ mode: this.trackingMode, exposureSec: this.trackingExposureSec })
          this.trackingStage.replayExposure()
          this.renderConsoleControls()
        })
      })
      el<HTMLInputElement>('track-exp-slider').addEventListener('input', (e) => {
        this.trackingExposureSec = Number((e.target as HTMLInputElement).value)
        this.trackingStage.setState({ exposureSec: this.trackingExposureSec })
        this.trackingStage.replayExposure()
        const upd = this.trackingStage.getMetrics()
        el('track-exp-out').textContent = `${this.trackingExposureSec} s`
        el('t-drift').textContent = upd.driftText
        el('t-rms').textContent = upd.rmsText
        const st = el('t-stars')
        st.textContent = upd.starsText
        st.style.color = upd.statusColor
        el('btn-track-replay').textContent = `↻ Repetir exposición (${this.trackingExposureSec} s)`
      })
      el('btn-track-replay').addEventListener('click', () => {
        this.trackingStage.replayExposure()
      })
      return
    }

    if (s === 'light') {
      container.innerHTML = `
        ${lightSchematic()}
        <div class="controls-box">
          <button type="button" class="action-btn" id="btn-shoot-light">📷 Disparar otro Light (30 s)</button>
          <div class="metric-grid">
            <div class="metric-card"><span>Exposición</span><strong>30 s</strong></div>
            <div class="metric-card"><span>Toma n.º</span><strong id="shot-num">#${this.shotSeed + 1}</strong></div>
            <div class="metric-card"><span>Tapa</span><strong>Abierta</strong></div>
          </div>
        </div>`

      el('btn-shoot-light').addEventListener('click', () => {
        const shotNum = this.stageRenderer.cycleLightShot()
        this.shotSeed = shotNum - 1
        el('shot-num').textContent = `#${shotNum}`
      })
      return
    }

    if (s === 'apilado') {
      const n = Math.round(this.state.stackFrames)
      container.innerHTML = `
        <div id="snr-slot">${snrCurveSvg(n)}</div>
        <div class="controls-box">
          <div class="slider-row">
            <div class="slider-head"><label for="stack-slider">Lights promediados</label><output id="stack-out">${n} / 64 (${this.formatTime(n)})</output></div>
            <input id="stack-slider" class="obs-range" type="range" min="1" max="64" step="1" value="${n}">
          </div>
          <div class="seg-group">
            <button type="button" class="action-btn" id="btn-stack-play" style="flex:1">${this.state.stackPlaying ? '⏸ Pausar apilado' : n >= 64 ? '↻ Repetir apilado 1→64' : '▶ Apilar tomas'}</button>
            <button type="button" class="seg-btn" id="btn-stack-cmp" aria-pressed="${this.state.stackCompare}">Comparar 1 vs ${n}</button>
          </div>
        </div>`

      el<HTMLInputElement>('stack-slider').addEventListener('input', (e) => {
        this.state.stackPlaying = false
        this.state.stackFrames = Number((e.target as HTMLInputElement).value)
        this.updateStackReadout()
      })
      el('btn-stack-play').addEventListener('click', () => {
        if (this.state.stackPlaying) {
          this.state.stackPlaying = false
        } else {
          if (this.state.stackFrames >= 63.5) this.state.stackFrames = 1
          this.state.stackCompare = false
          this.state.stackPlaying = true
        }
        this.renderConsoleControls()
        this.updateViewportCursor()
      })
      el('btn-stack-cmp').addEventListener('click', () => {
        this.state.stackCompare = !this.state.stackCompare
        if (this.state.stackCompare) {
          this.state.wipe = 0.5
          if (this.state.stackFrames < 16) {
            this.state.stackFrames = 64
            this.state.stackPlaying = false
          }
        }
        this.renderConsoleControls()
        this.updateViewportCursor()
      })
      return
    }

    if (s === 'darks') {
      container.innerHTML = `
        ${darkSchematic()}
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="Modo de visualización de Darks">
            <button type="button" class="seg-btn crimson" data-dark-mode="sweep" aria-pressed="${this.state.darkMode === 'sweep'}">⚡ Animar resta</button>
            <button type="button" class="seg-btn crimson" data-dark-mode="master" aria-pressed="${this.state.darkMode === 'master'}">🔥 Ver Master Dark</button>
            <button type="button" class="seg-btn crimson" data-dark-mode="compare" aria-pressed="${this.state.darkMode === 'compare'}">⇆ Antes / Después</button>
          </div>
        </div>`

      container.querySelectorAll<HTMLButtonElement>('[data-dark-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.state.darkMode = btn.dataset.darkMode as DarkViewMode
          if (this.state.darkMode === 'sweep') this.stageRenderer.triggerSweep('dark')
          this.renderConsoleControls()
          this.updateViewportCursor()
        })
      })
      return
    }

    if (s === 'flats') {
      const schematicMode = this.state.flatMode === 'bias' ? 'bias' : 'flat'
      container.innerHTML = `
        ${flatBiasSchematic(schematicMode)}
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="Modo de visualización de Flats y Bias">
            <button type="button" class="seg-btn cyan" data-flat-mode="sweep" aria-pressed="${this.state.flatMode === 'sweep'}">⚡ Animar ÷ Flat</button>
            <button type="button" class="seg-btn cyan" data-flat-mode="flat" aria-pressed="${this.state.flatMode === 'flat'}">☀ Ver Master Flat</button>
            <button type="button" class="seg-btn cyan" data-flat-mode="bias" aria-pressed="${this.state.flatMode === 'bias'}">〰 Ver Bias</button>
            <button type="button" class="seg-btn cyan" data-flat-mode="compare" aria-pressed="${this.state.flatMode === 'compare'}">⇆ Comparador</button>
          </div>
        </div>`

      container.querySelectorAll<HTMLButtonElement>('[data-flat-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.state.flatMode = btn.dataset.flatMode as FlatViewMode
          if (this.state.flatMode === 'sweep') this.stageRenderer.triggerSweep('flat')
          this.renderConsoleControls()
          this.updateViewportCursor()
        })
      })
      return
    }

    if (s === 'color') {
      const isMerged = this.state.colorChannel === 'RGB'
      container.innerHTML = `
        ${bayerSchematic()}
        <div class="controls-box">
          <button type="button" class="action-btn" id="btn-merge-rgb">
            ${isMerged ? '▦ Separar en 3 bandas (R | G | B)' : '✦ Combinar R + G + B en color'}
          </button>
          <div class="seg-group" role="group" aria-label="Banda de color">
            ${(
              [
                ['split3', '3 bandas'],
                ['R', 'Rojo (R)'],
                ['G', 'Verde (G)'],
                ['B', 'Azul (B)'],
                ['RGB', 'Color RGB'],
              ] as const
            )
              .map(
                ([ch, label]) =>
                  `<button type="button" class="seg-btn" data-ch="${ch}" aria-pressed="${this.state.colorChannel === ch}">${label}</button>`,
              )
              .join('')}
          </div>
          <div class="bayer-live">
            <div class="bayer-cells" id="bayer-cells">
              <div class="bayer-cell r"><small>R</small><b>–</b></div>
              <div class="bayer-cell g"><small>G₁</small><b>–</b></div>
              <div class="bayer-cell g"><small>G₂</small><b>–</b></div>
              <div class="bayer-cell b"><small>B</small><b>–</b></div>
            </div>
            <div class="bayer-info">
              <strong id="bayer-dominant">Lectura en 4 píxeles vecinos</strong>
              <span>Cantidad de luz medida en rojo, verde y azul en el punto seleccionado.</span>
            </div>
          </div>
        </div>`

      el('btn-merge-rgb').addEventListener('click', () => {
        if (this.state.colorChannel === 'RGB') {
          this.state.colorChannel = 'split3'
          this.stageRenderer.triggerRgbMerge('split')
        } else {
          this.state.colorChannel = 'RGB'
          this.stageRenderer.triggerRgbMerge('merge')
        }
        this.renderConsoleControls()
        this.updateViewportCursor()
      })
      container.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.ch as ColorViewMode
          const prev = this.state.colorChannel
          this.state.colorChannel = next
          if (next === 'RGB' && prev === 'split3') this.stageRenderer.triggerRgbMerge('merge')
          else if (next === 'split3' && prev === 'RGB') this.stageRenderer.triggerRgbMerge('split')
          else if (next === 'split3' && prev === 'split3') this.stageRenderer.triggerRgbBandHighlight()
          this.renderConsoleControls()
          this.updateViewportCursor()
        })
      })
      this.updateBayerReadout()
      return
    }

    // Stage 9: Finalización (PixInsight-style progressive finishing)
    container.innerHTML = `
      <div class="darkroom-graphs">
        <div class="graph-box">
          <span>Curva de luz</span>
          <svg viewBox="0 0 340 100" role="img" aria-label="Curva de ajuste de luz">
            <line x1="28" y1="86" x2="324" y2="16" stroke="rgba(255,255,255,0.16)" stroke-dasharray="4 4"/>
            <line x1="28" y1="86" x2="324" y2="86" stroke="#304152"/>
            <line x1="28" y1="16" x2="28" y2="86" stroke="#304152"/>
            <polyline id="curve-line" fill="none" stroke="#f0c078" stroke-width="2.4" stroke-linecap="round" points="${buildTransferCurvePath((this.state.stretchStrength / 100) * 16)}"/>
          </svg>
        </div>
        <div class="graph-box">
          <span>Histograma RGB en vivo</span>
          <svg viewBox="0 0 320 66" role="img" aria-label="Histograma de brillo en canales R, G y B">
            <polygon id="hist-r" fill="rgba(255, 84, 112, 0.34)" stroke="rgba(255, 110, 134, 0.85)" stroke-width="1"/>
            <polygon id="hist-g" fill="rgba(59, 232, 152, 0.28)" stroke="rgba(84, 240, 170, 0.85)" stroke-width="1"/>
            <polygon id="hist-b" fill="rgba(84, 168, 255, 0.3)" stroke="rgba(110, 186, 255, 0.85)" stroke-width="1"/>
          </svg>
        </div>
      </div>
      <div class="controls-box">
        <div class="simplify-banner">
          <strong>Resumen simplificado · 3 de las decenas de pasos reales</strong>
          <span>En PixInsight un flujo completo también incluye:</span>
          <div class="simplify-tags">
            <span>Extracción de gradientes</span>
            <span>Calibración fotométrica</span>
            <span>Separación de estrellas</span>
            <span>Deconvolución</span>
            <span>Máscaras y curvas HDR</span>
          </div>
        </div>
        <div class="slider-row">
          <div class="slider-head"><label for="stretch-slider">Estirado del histograma</label><output id="stretch-out">${Math.round(this.state.stretchStrength)} %</output></div>
          <input id="stretch-slider" class="obs-range" type="range" min="0" max="100" step="2" value="${Math.round(this.state.stretchStrength)}">
        </div>
        <div class="slider-row">
          <div class="slider-head"><label for="denoise-slider">Reducción de ruido y color estelar</label><output id="denoise-out">${Math.round(this.state.denoiseColor)} %</output></div>
          <input id="denoise-slider" class="obs-range" type="range" min="0" max="100" step="2" value="${Math.round(this.state.denoiseColor)}">
        </div>
        <div class="slider-row">
          <div class="slider-head"><label for="detail-slider">Contraste y detalle de polvo</label><output id="detail-out">${Math.round(this.state.detailContrast)} %</output></div>
          <input id="detail-slider" class="obs-range" type="range" min="0" max="100" step="2" value="${Math.round(this.state.detailContrast)}">
        </div>
        <div class="seg-group" role="group" aria-label="Comparar resultado final">
          ${(
            [
              ['none', 'Imagen final'],
              ['ocular', 'vs. Ocular'],
              ['light', 'vs. 1 Light'],
              ['linear', 'vs. Sin procesar'],
            ] as const
          )
            .map(
              ([id, label]) =>
                `<button type="button" class="seg-btn" data-final-cmp="${id}" aria-pressed="${this.state.finalCompare === id}">${label}</button>`,
            )
            .join('')}
        </div>
        <p class="photo-credit">
          Fotografía base de ${ANDROMEDA.code} (${ANDROMEDA.name}):
          <strong>${ANDROMEDA.author}</strong> ·
          <a href="${ANDROMEDA.sourceUrl}" target="_blank" rel="noreferrer">Original</a> ·
          <a href="${ANDROMEDA.licenseUrl}" target="_blank" rel="noreferrer">${ANDROMEDA.license}</a>
        </p>
      </div>`

    el<HTMLInputElement>('stretch-slider').addEventListener('input', (e) => {
      this.stretchBloomActive = false
      this.state.stretchStrength = Number((e.target as HTMLInputElement).value)
      el('stretch-out').textContent = `${Math.round(this.state.stretchStrength)} %`
      this.updateDarkroomGraphs()
    })
    el<HTMLInputElement>('denoise-slider').addEventListener('input', (e) => {
      this.stretchBloomActive = false
      this.state.denoiseColor = Number((e.target as HTMLInputElement).value)
      el('denoise-out').textContent = `${Math.round(this.state.denoiseColor)} %`
      this.updateDarkroomGraphs()
    })
    el<HTMLInputElement>('detail-slider').addEventListener('input', (e) => {
      this.stretchBloomActive = false
      this.state.detailContrast = Number((e.target as HTMLInputElement).value)
      el('detail-out').textContent = `${Math.round(this.state.detailContrast)} %`
      this.updateDarkroomGraphs()
    })
    container.querySelectorAll<HTMLButtonElement>('[data-final-cmp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.finalCompare = btn.dataset.finalCmp as FinalCompareMode
        this.renderConsoleControls()
        this.updateViewportCursor()
      })
    })
    this.updateDarkroomGraphs()
  }

  private updateOpticsMetrics() {
    const m = this.opticsBench.getMetrics()
    el('ap-out').textContent = `${this.apertureMm} mm`
    el('fl-out').textContent = `${this.focalMm} mm`
    el('m-gain').textContent = `${m.lightGain}×`
    el('m-fratio').textContent = `f/${m.fRatio.toFixed(1)}`
    el('m-fov').textContent = `${m.fovDeg.toFixed(1)}°`
  }

  private updateStackReadout() {
    const n = Math.max(1, Math.min(64, Math.round(this.state.stackFrames)))
    const out = document.getElementById('stack-out')
    if (out) out.textContent = `${n} / 64 (${this.formatTime(n)})`
    const slider = document.getElementById('stack-slider') as HTMLInputElement | null
    if (slider) slider.value = String(n)
    const cmpBtn = document.getElementById('btn-stack-cmp')
    if (cmpBtn) cmpBtn.textContent = `Comparar 1 vs ${n}`
    const slot = document.getElementById('snr-slot')
    if (slot) slot.innerHTML = snrCurveSvg(n)
  }

  private updateBayerReadout() {
    const sample = this.stageRenderer.sampleBayerAt(this.state.probeU, this.state.probeV)
    const cells = document.getElementById('bayer-cells')
    const dom = document.getElementById('bayer-dominant')
    if (!sample || !cells || !dom) return
    const vals = [sample.r, sample.g1, sample.g2, sample.b]
    vals.forEach((v, i) => {
      cells.children[i].querySelector('b')!.textContent = v.toFixed(1)
    })
    const means = [sample.r, (sample.g1 + sample.g2) / 2, sample.b]
    const best = means.indexOf(Math.max(...means))
    dom.textContent = `Domina el canal ${['rojo (estrellas frías/polvo)', 'verde (luminancia media)', 'azul (estrellas jóvenes calientes)'][best]}`
  }

  private updateDarkroomGraphs() {
    const curve = document.getElementById('curve-line')
    if (curve) curve.setAttribute('points', buildTransferCurvePath((this.state.stretchStrength / 100) * 16))
    const bins = this.stageRenderer.updateFinishing(
      this.state.stretchStrength,
      this.state.denoiseColor,
      this.state.detailContrast,
    )
    if (!bins) return
    document.getElementById('hist-r')?.setAttribute('points', buildHistogramPoints(bins.r))
    document.getElementById('hist-g')?.setAttribute('points', buildHistogramPoints(bins.g))
    document.getElementById('hist-b')?.setAttribute('points', buildHistogramPoints(bins.b))
  }

  private formatTime(frames: number) {
    const sec = frames * 30
    const m = Math.floor(sec / 60)
    const r = sec % 60
    if (m && r) return `${m} min 30 s`
    if (m) return `${m} min`
    return `${r} s`
  }

  private startLoop() {
    const tick = (now: number) => {
      const dt = this.lastTickMs ? Math.min(0.05, (now - this.lastTickMs) * 0.001) : 0.016
      this.lastTickMs = now

      if (this.state.stage === 'optica') {
        this.opticsBench.render(now)
      } else if (this.state.stage === 'seguimiento') {
        this.trackingStage.render(now)
      } else {
        // Advance progressive stacking animation smoothly (1 -> 64)
        if (this.state.stage === 'apilado' && this.state.stackPlaying && !this.loading) {
          const prevInt = Math.round(this.state.stackFrames)
          // Start gently so the first few noisy exposures register, then accelerate
          const rate = this.state.stackFrames < 6 ? 3.5 : this.state.stackFrames < 18 ? 9 : 18
          this.state.stackFrames = Math.min(64, this.state.stackFrames + rate * dt)
          const nextInt = Math.round(this.state.stackFrames)
          if (nextInt !== prevInt) {
            this.stageRenderer.spawnFlyingCard(nextInt, now)
            this.updateStackReadout()
          }
          if (this.state.stackFrames >= 64) {
            this.state.stackPlaying = false
            this.state.stackCompare = true
            this.state.wipe = 0.5
            this.renderConsoleControls()
            this.updateViewportCursor()
          }
        }

        // Advance initial progressive finishing animation when manually visiting Stage 09
        if (this.state.stage === 'revelado' && this.stretchBloomActive && !this.loading) {
          const p = Math.min(1, (now - this.stretchBloomStart) / 2400)
          const eased = 1 - Math.pow(1 - p, 3)
          this.state.stretchStrength = Math.round(eased * 94)
          this.state.denoiseColor = Math.round(Math.max(0, (p - 0.15) / 0.85) * 96)
          this.state.detailContrast = Math.round(Math.max(0, (p - 0.3) / 0.7) * 90)
          const s1 = document.getElementById('stretch-slider') as HTMLInputElement | null
          const s2 = document.getElementById('denoise-slider') as HTMLInputElement | null
          const s3 = document.getElementById('detail-slider') as HTMLInputElement | null
          if (s1) s1.value = String(this.state.stretchStrength)
          if (s2) s2.value = String(this.state.denoiseColor)
          if (s3) s3.value = String(this.state.detailContrast)
          const o1 = document.getElementById('stretch-out')
          const o2 = document.getElementById('denoise-out')
          const o3 = document.getElementById('detail-out')
          if (o1) o1.textContent = `${this.state.stretchStrength} %`
          if (o2) o2.textContent = `${this.state.denoiseColor} %`
          if (o3) o3.textContent = `${this.state.detailContrast} %`
          this.updateDarkroomGraphs()
          if (p >= 1) this.stretchBloomActive = false
        }

        this.stageRenderer.render(this.state, now)
      }

      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
}

new ObservatoryApp()
