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
import { detectInitialLang, MESSAGES, persistLang, type Lang } from './i18n.ts'
import { getTarget, type TargetSpec } from './targets.ts'
import {
  initAnalytics,
  trackAutoguideComplete,
  trackAutoguideStart,
  trackAutoguideStop,
  trackFinaleView,
  trackLanguageChange,
  trackObservatoryEnter,
  trackStageView,
  type EntryTrigger,
  type FinaleSource,
  type LangSwitchLocation,
  type StageViewMode,
} from './analytics.ts'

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

function buildStages(lang: Lang): readonly StageMeta[] {
  if (lang === 'en') {
    return [
      {
        id: 'optica',
        num: '01',
        short: 'Photons',
        tag: 'Light & optics',
        eyebrow: 'Deep sky · Optics',
        title: 'Gathering light from <em>thousands of years ago.</em>',
        description:
          'Unlike planetary imaging — which captures high-speed video of bright planets — <strong>deep-sky astrophotography</strong> targets vast, extremely faint nebulae and galaxies. Light from the <strong>Rosette Nebula</strong> travels <strong>5,200 years</strong> to reach Earth, where the telescope acts as a <strong>light funnel</strong> focusing those photons onto the <strong>focal plane</strong>.',
        nextLabel: 'Look through the eyepiece',
        hint: 'Switch between the photon voyage and the telescope, or adjust aperture and focal length.',
      },
      {
        id: 'ocular',
        num: '02',
        short: 'Eyepiece',
        tag: 'Human eye',
        eyebrow: 'Direct vision · Eyepiece',
        title: 'What <em>your eye</em> sees at night.',
        description:
          'When you bring your eye to the eyepiece, your retina only accumulates light for <strong>~0.06 seconds</strong> and barely detects the deep red glow of hydrogen. That is why you mostly see the <strong>central star cluster (NGC 2244)</strong> wrapped in a ghostly gray veil.',
        nextLabel: 'Mount & autoguiding',
        hint: 'Compare dark skies with a city to see how light pollution washes out the nebula.',
      },
      {
        id: 'seguimiento',
        num: '03',
        short: 'Mount',
        tag: 'Polar guiding',
        eyebrow: 'Earth rotation · Equatorial mount',
        title: 'Freezing the spin of <em>the Earth.</em>',
        description:
          'The Earth spins at <strong>15″ per second</strong>: without tracking, any long exposure blurs into trails. We need a <strong>motorized equatorial mount</strong> aligned with Polaris and, riding on top of the main telescope, a <strong>2nd scope with a guide camera</strong> sending micro-corrections to the motors to keep every star pinpoint.',
        nextLabel: 'Open the shutter (1 light)',
        hint: 'Switch between standard tripod, equatorial, and equatorial with autoguiding, and adjust exposure time.',
      },
      {
        id: 'light',
        num: '04',
        short: '1 Light',
        tag: 'Long exp. RAW',
        eyebrow: 'Initial exposure · Light frame',
        title: 'Collecting photons <em>on the sensor.</em>',
        description:
          'With the mount tracking the sky, we open the shutter for a long exposure (30 s here, though often several minutes). That shot is a <strong>Light frame</strong>: the nebula’s gas ring already peeks through, competing with <strong>random noise, hot pixels, thermal glow, vignetting, and dust motes</strong>.',
        nextLabel: 'Stack 64 lights (32 min)',
        hint: 'Shoot another light to see random noise jump around while fixed defects stay in place.',
      },
      {
        id: 'apilado',
        num: '05',
        short: 'Stacking',
        tag: '64 × 30 s',
        eyebrow: 'Integration · Averaging frames',
        title: 'Adding time to <em>defeat noise.</em>',
        description:
          'Each light carries different random noise, while the nebula stays in the exact same spot. Aligning and averaging <strong>64 frames (32 min)</strong> cuts noise by √64 = <strong>8×</strong>. Yet hot pixels and dust remain because they repeat in every exposure.',
        nextLabel: 'Calibrate with Darks',
        hint: 'Drag the frame slider or toggle the comparator to contrast 1 light against 64.',
      },
      {
        id: 'darks',
        num: '06',
        short: 'Darks',
        tag: 'Thermal signal',
        eyebrow: 'Thermal calibration · Dark frame',
        title: 'Cap the tube and <em>photograph heat.</em>',
        description:
          'Even when zero sky photons enter, electronic sensor heat produces a <strong>lateral thermal glow (amp glow)</strong> and fixed <strong>hot pixels</strong>. A <strong>Dark</strong> is shot with the <strong>opaque cap on</strong>, at the exact same exposure and temperature. Subtracting it cleanly erases that thermal footprint.',
        nextLabel: 'Correct with Flats & Bias',
        hint: 'Inspect the pure Master Dark, replay the animated subtraction, or use the manual comparator.',
      },
      {
        id: 'flats',
        num: '07',
        short: 'Flats & Bias',
        tag: 'Dust & vignetting',
        eyebrow: 'Optical calibration · Flat & Bias',
        title: 'Light evenly to <em>erase shadows.</em>',
        description:
          'A <strong>Flat</strong> photographs a perfectly uniform white light panel <strong>without touching focus or camera rotation</strong>: it reveals dark corners (vignetting) and dust rings. After subtracting the <strong>Bias</strong> (electronic baseline), dividing the Light by the Flat levels the entire field.',
        nextLabel: 'Reconstruct RGB color',
        hint: 'Watch the light profile below: the dust dip and darkened corners level out when dividing.',
      },
      {
        id: 'color',
        num: '08',
        short: 'RGB Color',
        tag: 'Real light · RGB',
        eyebrow: 'Real color · No Photoshop paint',
        title: 'Color already exists <em>in the sky.</em>',
        description:
          'The colors of space are <strong>not invented or painted on in Photoshop</strong>: they arrive in the real light of gas and stars. In the Rosette, ionized hydrogen shines brightly in the <strong>red (Hα)</strong> filter, while the <strong>green and blue</strong> filters capture the stars and cluster glow.',
        nextLabel: 'Finish the image',
        hint: 'Inspect the 3 separated bands (Red, Green, Blue) and combine them to reveal real color.',
      },
      {
        id: 'revelado',
        num: '09',
        short: 'Finishing',
        tag: 'PixInsight · Edit',
        eyebrow: 'Finishing · Advanced processing',
        title: 'Hours of <em>fine processing.</em>',
        description:
          'Even with calibrated color data, the raw image stays very dark and muted. This stage echoes traditional photo editing, yet it is far more intricate and takes <strong>hours in specialized tools like PixInsight</strong>. Here we distill it into <strong>three simplified controls</strong>; a real workflow spans dozens more steps.',
        nextLabel: 'Finish',
        hint: 'Try these three simplified controls and compare the result against the eyepiece view.',
      },
    ]
  }

  return [
    {
      id: 'optica',
      num: '01',
      short: 'Fotones',
      tag: 'Luz y óptica',
      eyebrow: 'Cielo profundo · Óptica',
      title: 'Recoger luz de hace <em>miles de años.</em>',
      description:
        'A diferencia de la planetaria —que graba vídeos rápidos de planetas brillantes—, la <strong>astrofotografía de cielo profundo</strong> retrata nebulosas y galaxias extremadamente tenues. La luz de la <strong>Nebulosa Roseta</strong> viaja <strong>5.200 años</strong> hasta la Tierra, donde el telescopio actúa como un <strong>embudo de luz</strong> concentrándola en el <strong>plano focal</strong>.',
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
        'Al acercar el ojo al ocular, tu retina solo acumula luz durante <strong>~0,06 segundos</strong> y apenas capta el rojo profundo del hidrógeno. Por eso verás sobre todo el <strong>cúmulo central de estrellas (NGC 2244)</strong> envuelto en un velo grisáceo casi fantasmal.',
      nextLabel: 'Montura y autoguiado',
      hint: 'Compara el cielo oscuro con una ciudad para ver cómo la contaminación lumínica borra la nebulosa.',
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
        'Con la montura siguiendo el cielo, abrimos el obturador durante una exposición larga (aquí 30 s, aunque suelen ser minutos). Esa foto es un <strong>Light</strong>: ya asoma el anillo de gas de la nebulosa, pero compite con <strong>ruido aleatorio, píxeles calientes, resplandor térmico, viñeteo y motas de polvo</strong>.',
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
        'Cada light trae ruido aleatorio distinto, pero la nebulosa está siempre en el mismo sitio. Al alinear y promediar <strong>64 tomas (32 min)</strong>, el ruido cae por √64 = <strong>8×</strong>. Sin embargo, los píxeles calientes y el polvo siguen ahí porque se repiten en todas.',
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
        'El color del espacio <strong>no se inventa ni se pinta con Photoshop</strong>: llega en la luz real del gas y las estrellas. En la Roseta, el hidrógeno ionizado brilla intensamente en el filtro <strong>rojo (Hα)</strong>, mientras que los filtros <strong>verde y azul</strong> recogen las estrellas y el brillo del cúmulo.',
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
      nextLabel: 'Fin',
      hint: 'Prueba estos tres controles simplificados y compara el resultado con la vista por el ocular.',
    },
  ]
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

class ObservatoryApp {
  private starfield: StarfieldBackdrop
  private opticsBench: OpticsBenchRenderer
  private trackingStage: TrackingStageRenderer
  private stageRenderer: StageRenderer
  private autoGuide: AutoGuideController
  private worker: Worker | null = null

  private lang: Lang = detectInitialLang()
  private stages: readonly StageMeta[] = buildStages(this.lang)
  private stageIndex = 0
  private shotSeed = 0
  private loading = true
  private heroVisible = true
  private finaleVisible = false
  private lastTrackedStageKey: string | null = null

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
    probeU: getTarget(this.lang).defaultProbe.u,
    probeV: getTarget(this.lang).defaultProbe.v,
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

  // Reveal bloom animation on entering Stage 9
  private stretchBloomActive = false
  private stretchBloomStart = 0
  private lastTickMs = 0
  private draggingWipe = false

  constructor() {
    this.starfield = new StarfieldBackdrop(el<HTMLCanvasElement>('starfield'))
    this.opticsBench = new OpticsBenchRenderer(el<HTMLCanvasElement>('optics-canvas'))
    this.trackingStage = new TrackingStageRenderer(el<HTMLCanvasElement>('tracking-canvas'))
    this.stageRenderer = new StageRenderer(el<HTMLCanvasElement>('stage-canvas'))
    this.stageRenderer.setLang(this.lang)
    this.opticsBench.setState({ lang: this.lang })
    this.trackingStage.setState({ lang: this.lang })

    this.autoGuide = new AutoGuideController(
      (idx) => this.setStage(idx, true),
      (running, completed = false) => {
        const m = MESSAGES[this.lang].header
        const btn = el('btn-autoguide')
        btn.setAttribute('aria-pressed', String(running))
        btn.textContent = running ? m.autoguideStop : m.autoguideStart
        document.querySelector('.stage-panel')?.classList.toggle('autoguide-on', running)
        if (!running) {
          this.stageRenderer.clearCalibrationBurst()
          this.syncOpticsViewButtons()
          if (!completed) {
            const meta = this.stages[this.stageIndex]
            if (meta) trackAutoguideStop(meta.id, this.stageIndex + 1, this.lang)
          }
        }
      },
      (kind) => this.stageRenderer.triggerCalibrationBurst(kind),
      () => {
        this.opticsBench.revealTelescope()
        this.syncOpticsViewButtons()
      },
      () => {
        trackAutoguideComplete(this.lang)
        this.openFinale('autoguide')
      },
      this.lang,
    )

    this.bindTimelineEvents()
    this.renderTimeline()
    this.bindGlobalEvents()
    this.bindLangSwitchers()
    this.bindHeroIntro()
    this.bindTourFinale()
    this.bindViewportInteractions()
    this.syncStaticLocale()
    this.syncTargetChrome()
    initAnalytics()
    this.maybeShowMobileDesktopHint()
    this.setStage(this.readInitialStage(), false, this.heroVisible ? undefined : 'deeplink')
    this.loadObservation()
    this.startLoop()
  }

  private get target(): TargetSpec {
    return getTarget(this.lang)
  }

  private get msg() {
    return MESSAGES[this.lang]
  }

  private emitStageView(mode: StageViewMode) {
    const meta = this.stages[this.stageIndex]
    if (!meta) return
    const key = `${meta.id}:${mode}`
    if (key === this.lastTrackedStageKey) return
    this.lastTrackedStageKey = key
    trackStageView(meta.id, this.stageIndex + 1, mode, this.lang)
  }

  private bindLangSwitchers() {
    document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.lang as Lang | undefined
        if (!next || (next !== 'es' && next !== 'en') || next === this.lang) return
        const location: LangSwitchLocation = btn.closest('#hero-intro')
          ? 'hero'
          : btn.closest('#tour-finale')
            ? 'finale'
            : 'observatory'
        trackLanguageChange(this.lang, next, location)
        this.setLang(next)
      })
    })
  }

  private setLang(nextLang: Lang) {
    this.lang = nextLang
    persistLang(nextLang)
    this.stages = buildStages(this.lang)

    this.stageRenderer.setLang(this.lang)
    this.opticsBench.setState({ lang: this.lang })
    this.trackingStage.setState({ lang: this.lang })

    this.syncStaticLocale()
    this.syncTargetChrome()
    this.renderTimeline()

    const meta = this.stages[this.stageIndex]
    if (meta) {
      el('step-eyebrow').textContent = meta.eyebrow
      el('stage-heading').innerHTML = meta.title
      el('stage-copy').innerHTML = meta.description
      el('stage-hint-text').textContent = meta.hint
      el('btn-next-label').textContent = meta.nextLabel
    }

    const statusEl = el('stage-status')
    if (!this.loading) {
      statusEl.textContent = ''
      statusEl.hidden = true
    } else {
      statusEl.hidden = false
      statusEl.textContent = this.msg.workspace.simulatingStatus(this.target.fullName)
    }

    this.renderConsoleControls()
    this.autoGuide.setLang(this.lang)
  }

  private syncStaticLocale() {
    const m = this.msg
    document.documentElement.lang = this.lang
    document.title = m.meta.title

    const setMeta = (selector: string, content: string) => {
      document.querySelector<HTMLMetaElement>(selector)?.setAttribute('content', content)
    }
    setMeta('meta[name="description"]', m.meta.description)
    setMeta('meta[property="og:locale"]', m.meta.ogLocale)
    setMeta('meta[property="og:title"]', m.meta.ogTitle)
    setMeta('meta[property="og:description"]', m.meta.ogDescription)
    setMeta('meta[property="og:image:alt"]', m.meta.ogImageAlt)
    setMeta('meta[name="twitter:title"]', m.meta.twitterTitle)
    setMeta('meta[name="twitter:description"]', m.meta.twitterDescription)

    // Language switchers
    document.querySelectorAll<HTMLElement>('.lang-switch').forEach((group) => {
      group.setAttribute('aria-label', m.langSwitchAria)
    })
    document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === this.lang))
    })

    // Brand lockups (Hero, Header, Finale)
    document.querySelectorAll<HTMLElement>('.brand-title').forEach((n) => {
      n.textContent = m.brand.title
    })

    // Hero
    const hero = document.getElementById('hero-intro')
    hero?.setAttribute('aria-label', m.hero.ariaLabel)
    const heroTitle = document.querySelector<HTMLElement>('.hero-title')
    if (heroTitle) heroTitle.innerHTML = m.hero.titleHtml
    const heroLead = document.querySelector<HTMLElement>('.hero-lead')
    if (heroLead) heroLead.textContent = m.hero.lead
    const heroStartSpan = document.querySelector<HTMLElement>('#hero-start-guided span')
    if (heroStartSpan) heroStartSpan.textContent = m.hero.startGuided
    const heroEnterSpan = document.querySelector<HTMLElement>('#hero-enter span:first-child')
    if (heroEnterSpan) heroEnterSpan.textContent = m.hero.enter
    const heroScrollSpan = document.querySelector<HTMLElement>('#hero-scroll-cue span')
    if (heroScrollSpan) heroScrollSpan.textContent = m.hero.scrollCue

    // Header HUD
    document.querySelector<HTMLElement>('.hud-actions')?.setAttribute('aria-label', m.header.toolsAria)
    const agBtn = el('btn-autoguide')
    agBtn.textContent = this.autoGuide.isActive() ? m.header.autoguideStop : m.header.autoguideStart

    // Workspace & Canvases
    document.querySelector<HTMLElement>('.stage-panel')?.setAttribute('aria-label', m.workspace.stagePanelAria)
    el('optics-canvas').setAttribute('aria-label', m.workspace.opticsCanvasAria)
    el('tracking-canvas').setAttribute('aria-label', m.workspace.trackingCanvasAria)
    el('stage-canvas').setAttribute('aria-label', m.workspace.stageCanvasAria)

    // Autoguide dock
    el('autoguide-dock').setAttribute('aria-label', m.autoguide.dockAria)
    const agPrev = document.getElementById('ag-prev')
    agPrev?.setAttribute('aria-label', m.autoguide.prevLabel)
    agPrev?.setAttribute('title', m.autoguide.prevLabel)
    const agPlay = document.getElementById('ag-play-pause')
    agPlay?.setAttribute('title', m.autoguide.playPauseTitle)
    agPlay?.setAttribute('aria-label', m.autoguide.pauseLabel)
    const agNext = document.getElementById('ag-next')
    agNext?.setAttribute('aria-label', m.autoguide.nextLabel)
    agNext?.setAttribute('title', m.autoguide.nextLabel)
    const agStop = document.getElementById('ag-stop')
    agStop?.setAttribute('aria-label', m.autoguide.stopLabel)
    agStop?.setAttribute('title', m.autoguide.stopLabel)

    // Console & Pipeline
    document.querySelector<HTMLElement>('.console-panel')?.setAttribute('aria-label', m.console.ariaLabel)
    el('btn-prev').textContent = m.console.prevBtn
    document.querySelector<HTMLElement>('.pipeline-rail')?.setAttribute('aria-label', m.console.pipelineAria)

    // Finale
    const finale = document.getElementById('tour-finale')
    finale?.setAttribute('aria-label', m.finale.ariaLabel)
    const finaleTitle = document.querySelector<HTMLElement>('.finale-title')
    if (finaleTitle) finaleTitle.innerHTML = m.finale.titleHtml
    const finaleReplay = document.querySelector<HTMLElement>('#finale-replay span')
    if (finaleReplay) finaleReplay.textContent = m.finale.replayBtn
    const finaleExplore = document.querySelector<HTMLElement>('#finale-explore span')
    if (finaleExplore) finaleExplore.textContent = m.finale.exploreBtn

    // Mobile desktop-recommendation toast
    const mobileHintText = document.getElementById('mobile-desktop-hint-text')
    if (mobileHintText) mobileHintText.textContent = m.mobileHint.text
    const mobileHintClose = document.getElementById('mobile-desktop-hint-close')
    mobileHintClose?.setAttribute('aria-label', m.mobileHint.closeLabel)
  }

  private maybeShowMobileDesktopHint() {
    const toast = document.getElementById('mobile-desktop-hint')
    if (!toast) return
    const isNarrow = window.innerWidth <= 900 || window.matchMedia?.('(pointer: coarse)').matches
    if (!isNarrow) return

    const storageKey = 'astrophoto-mobile-hint-shown'
    try {
      if (sessionStorage.getItem(storageKey)) return
      sessionStorage.setItem(storageKey, '1')
    } catch {
      // ignore restricted storage contexts
    }

    let hideTimer = 0
    const dismiss = () => {
      window.clearTimeout(hideTimer)
      toast.classList.remove('visible')
      window.setTimeout(() => {
        toast.hidden = true
      }, 360)
    }

    document.getElementById('mobile-desktop-hint-close')?.addEventListener('click', dismiss, { once: true })

    window.setTimeout(() => {
      toast.hidden = false
      void toast.offsetWidth
      toast.classList.add('visible')
      hideTimer = window.setTimeout(dismiss, 5500)
    }, 350)
  }

  private syncTargetChrome() {
    const t = this.target
    const hero = document.getElementById('hero-intro')
    if (hero) hero.dataset.activeTarget = t.id
    const heroBg = document.getElementById('hero-bg-img') as HTMLImageElement | null
    if (heroBg) heroBg.src = t.src
    const heroCoords = document.getElementById('hero-coords')
    if (heroCoords) heroCoords.textContent = t.coordsBadge
    const heroCredit = document.getElementById('hero-credit')
    if (heroCredit) heroCredit.innerHTML = t.heroCreditHtml

    const obsCredit = document.getElementById('obs-photo-credit')
    if (obsCredit) obsCredit.innerHTML = t.footerCreditHtml

    const finaleBg = document.getElementById('finale-bg-img') as HTMLImageElement | null
    if (finaleBg) finaleBg.src = t.src
    const finaleLead = document.getElementById('finale-lead')
    if (finaleLead) finaleLead.textContent = t.finaleLead
    const finaleCredit = document.getElementById('finale-credit')
    if (finaleCredit) finaleCredit.innerHTML = t.footerCreditHtml

    this.opticsBench.setState({
      targetName: t.code,
      targetKind: t.kind,
      targetLabel: t.preludeLabel,
      distanceLabel: t.preludeDistance,
      lang: this.lang,
    })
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
      if (!this.autoGuide.isActive() && this.stages[this.stageIndex]?.id === 'optica' && this.opticsBench.isHoldingIntro()) {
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
    // If the visitor opened a deep link like ?paso=flats or ?step=flats, skip the Hero directly into the stage
    const params = new URLSearchParams(location.search)
    if (params.has('paso') || params.has('step')) {
      hero.hidden = true
      this.heroVisible = false
      return
    }

    const enterObservatory = (startGuided = false, trigger: EntryTrigger = 'cta_explore') => {
      if (!this.heroVisible) return
      this.heroVisible = false
      trackObservatoryEnter(startGuided ? 'guided' : 'explore', trigger, this.lang)
      if (!startGuided) {
        this.emitStageView('manual')
      }
      this.clearManualOpticsReveal()
      this.opticsBench.setIntroHold(true)
      hero.classList.add('leaving')
      window.setTimeout(() => {
        hero.hidden = true
        hero.classList.remove('leaving')
        if (startGuided) {
          trackAutoguideStart('hero', this.stages[0].id, this.lang)
          this.autoGuide.start(0)
        } else if (this.stages[this.stageIndex]?.id === 'optica') {
          this.scheduleManualOpticsReveal(2600)
        }
      }, 560)
    }

    document.getElementById('hero-start-guided')?.addEventListener('click', () => enterObservatory(true, 'cta_guided'))
    document.getElementById('hero-enter')?.addEventListener('click', () => enterObservatory(false, 'cta_explore'))
    document.getElementById('hero-scroll-cue')?.addEventListener('click', () => enterObservatory(false, 'scroll_cue'))

    hero.addEventListener(
      'wheel',
      (e) => {
        if (e.deltaY > 18) enterObservatory(false, 'wheel')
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
        if (touchStartY - y > 36) enterObservatory(false, 'swipe')
      },
      { passive: true },
    )
    window.addEventListener('keydown', (e) => {
      if (!this.heroVisible) return
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        enterObservatory(false, 'keyboard')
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

  private openFinale(source: FinaleSource = 'manual') {
    const finale = document.getElementById('tour-finale')
    if (!finale || this.finaleVisible) return
    this.finaleVisible = true
    trackFinaleView(source, this.lang)
    finale.hidden = false
    finale.classList.remove('leaving')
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
        trackAutoguideStart('finale_replay', this.stages[0].id, this.lang)
        this.autoGuide.start(0)
      }
    }, 440)
  }

  private readInitialStage(): number {
    const params = new URLSearchParams(location.search)
    const param = (params.get('paso') ?? params.get('step'))?.toLowerCase().trim()
    if (!param) return 0
    const map: Record<string, StageId> = {
      fotones: 'optica',
      photons: 'optica',
      optica: 'optica',
      optics: 'optica',
      ocular: 'ocular',
      eyepiece: 'ocular',
      montura: 'seguimiento',
      mount: 'seguimiento',
      seguimiento: 'seguimiento',
      tracking: 'seguimiento',
      guiado: 'seguimiento',
      guiding: 'seguimiento',
      light: 'light',
      media: 'apilado',
      apilado: 'apilado',
      stacking: 'apilado',
      dark: 'darks',
      darks: 'darks',
      flat: 'flats',
      flats: 'flats',
      rgb: 'color',
      color: 'color',
      revelado: 'revelado',
      finishing: 'revelado',
      processing: 'revelado',
    }
    const id = map[param]
    return Math.max(0, this.stages.findIndex((s) => s.id === id))
  }

  private bindTimelineEvents() {
    const rail = el('pipeline-steps')
    rail.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('[data-stage]')
      if (!btn) return
      this.navigateStage(Number(btn.dataset.stage))
    })
  }

  private renderTimeline() {
    const rail = el('pipeline-steps')
    rail.innerHTML = this.stages
      .map(
        (s, i) => `
      <button type="button" class="pipe-step" data-stage="${i}"${i === this.stageIndex ? ' aria-current="step"' : ''}>
        <span class="pipe-num">${s.num}</span>
        <span class="pipe-name">${s.short}</span>
        <span class="pipe-tag">${s.tag}</span>
      </button>`,
      )
      .join('')
  }

  private navigateStage(index: number) {
    if (this.autoGuide.isActive()) {
      this.autoGuide.jumpToStage(index)
    } else {
      this.setStage(index)
    }
  }

  private bindGlobalEvents() {
    el('btn-prev').addEventListener('click', () => {
      if (this.stageIndex > 0) this.navigateStage(this.stageIndex - 1)
    })
    el('btn-next').addEventListener('click', () => {
      if (this.stageIndex === this.stages.length - 1) {
        if (this.autoGuide.isActive()) this.autoGuide.stop()
        this.openFinale('manual')
      } else {
        this.navigateStage(this.stageIndex + 1)
      }
    })

    el('btn-autoguide').addEventListener('click', () => {
      if (this.autoGuide.isActive()) {
        this.autoGuide.stop()
      } else {
        trackAutoguideStart('header', this.stages[0].id, this.lang)
        this.autoGuide.start(0)
      }
    })

    window.addEventListener('keydown', (e) => {
      if (this.heroVisible) return
      if (this.finaleVisible) {
        if (e.key === 'Escape') this.closeFinale()
        return
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        this.navigateStage(Math.min(this.stages.length - 1, this.stageIndex + 1))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        this.navigateStage(Math.max(0, this.stageIndex - 1))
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
    const target = this.target
    this.loading = true
    this.shotSeed = shotSeed
    const statusEl = el('stage-status')
    statusEl.hidden = false
    statusEl.textContent = this.msg.workspace.simulatingStatus(target.fullName)

    const img = new Image()
    img.src = target.src
    await img.decode()
    this.trackingStage.setImage(img, target.code, target.kind)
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
        el('stage-status').textContent = this.msg.workspace.integratingStatus(data.framesDone, data.totalFrames)
        return
      }
      this.loading = false
      this.stageRenderer.setPipelineData(data)
      const doneStatus = el('stage-status')
      doneStatus.textContent = ''
      doneStatus.hidden = true
      if (this.state.stage === 'ocular') this.stageRenderer.triggerOcularApproach()
      if (this.state.stage === 'color') this.updateBayerReadout()
      if (this.state.stage === 'revelado') this.renderConsoleControls()
    }

    const msg: PipelineInitMessage = { width, height, pixels, shotSeed, targetKind: target.kind }
    worker.postMessage(msg, [pixels.buffer])
  }

  private setStage(index: number, animate = true, trackMode?: StageViewMode) {
    this.stageIndex = index
    const meta = this.stages[index]
    this.state.stage = meta.id
    this.state.stackPlaying = false
    this.stretchBloomActive = false
    this.stageRenderer.clearCalibrationBurst()

    this.starfield.setStage(index)

    const isOptics = meta.id === 'optica'
    const isTracking = meta.id === 'seguimiento'
    el('optics-canvas').hidden = !isOptics
    el('tracking-canvas').hidden = !isTracking
    el('stage-canvas').hidden = isOptics || isTracking

    const guided = this.autoGuide.isActive()
    if (!this.heroVisible) {
      this.emitStageView(trackMode ?? (guided ? 'guided' : 'manual'))
    }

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
          lang: this.lang,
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
      this.opticsBench.setIntroHold(true)
      if (!this.heroVisible) {
        this.scheduleManualOpticsReveal(2600)
      }
    }

    if (isTracking) {
      this.trackingStage.setState({ mode: this.trackingMode, exposureSec: this.trackingExposureSec, lang: this.lang })
      if (guided) this.trackingStage.holdAtZero()
      else this.trackingStage.replayExposure()
    }

    el('step-pill').textContent = `${meta.num} / 0${this.stages.length}`
    el('step-eyebrow').textContent = meta.eyebrow
    el('stage-heading').innerHTML = meta.title
    el('stage-copy').innerHTML = meta.description
    el('stage-hint-text').textContent = meta.hint
    el('btn-prev').toggleAttribute('disabled', index === 0)
    el('btn-next-label').textContent = meta.nextLabel

    document.querySelectorAll<HTMLButtonElement>('.pipe-step').forEach((btn, i) => {
      if (i === index) btn.setAttribute('aria-current', 'step')
      else btn.removeAttribute('aria-current')
    })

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
    const c = this.msg.console

    if (s === 'optica') {
      const m = this.opticsBench.getMetrics()
      const holding = this.opticsBench.isHoldingIntro()
      const o = c.optics
      container.innerHTML = `
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="${o.viewGroupAria}">
            <button type="button" class="seg-btn" data-optics-view="voyage" aria-pressed="${holding}">${o.voyageBtn}</button>
            <button type="button" class="seg-btn" data-optics-view="telescope" aria-pressed="${!holding}">${o.telescopeBtn}</button>
          </div>
          <div class="seg-group" role="group" aria-label="${o.kindGroupAria}">
            <button type="button" class="seg-btn" data-optics-kind="refractor" aria-pressed="${this.opticsKind === 'refractor'}">${o.refractorBtn}</button>
            <button type="button" class="seg-btn" data-optics-kind="newtonian" aria-pressed="${this.opticsKind === 'newtonian'}">${o.newtonianBtn}</button>
          </div>
          <div class="slider-row">
            <div class="slider-head"><label for="ap-slider">${o.apertureLabel}</label><output id="ap-out">${this.apertureMm} mm</output></div>
            <input id="ap-slider" class="obs-range" type="range" min="60" max="200" step="10" value="${this.apertureMm}">
          </div>
          <div class="slider-row">
            <div class="slider-head"><label for="fl-slider">${o.focalLabel}</label><output id="fl-out">${this.focalMm} mm</output></div>
            <input id="fl-slider" class="obs-range" type="range" min="350" max="850" step="25" value="${this.focalMm}">
          </div>
          <div class="metric-grid">
            <div class="metric-card"><span>${o.lightVsEye}</span><strong id="m-gain">${m.lightGain}×</strong></div>
            <div class="metric-card"><span>${o.focalRatio}</span><strong id="m-fratio">f/${m.fRatio.toFixed(1)}</strong></div>
            <div class="metric-card"><span>${o.fovApsc}</span><strong id="m-fov">${m.fovDeg.toFixed(1)}°</strong></div>
          </div>
          <button type="button" class="seg-btn" id="optics-pause">${this.opticsPaused ? o.resumeFlow : o.pauseRays}</button>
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
      const oc = c.ocular
      container.innerHTML = `
        ${ocularSchematic(this.target.kind, this.lang)}
        <div class="controls-box">
          <div class="slider-row">
            <div class="slider-head"><label for="bortle-slider">${oc.skyDarkness}</label><output id="bortle-out">${oc.bortle[this.state.bortle]}</output></div>
            <input id="bortle-slider" class="obs-range" type="range" min="1" max="8" step="1" value="${this.state.bortle}">
          </div>
        </div>`

      el<HTMLInputElement>('bortle-slider').addEventListener('input', (e) => {
        this.state.bortle = Number((e.target as HTMLInputElement).value)
        el('bortle-out').textContent = oc.bortle[this.state.bortle]
      })
      return
    }

    if (s === 'seguimiento') {
      const m = this.trackingStage.getMetrics()
      const t = c.tracking
      container.innerHTML = `
        ${trackingSchematic(this.trackingMode, this.lang)}
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="${t.groupAria}">
            <button type="button" class="seg-btn crimson" data-track="tripod" aria-pressed="${this.trackingMode === 'tripod'}">${t.tripodBtn}</button>
            <button type="button" class="seg-btn" data-track="eq-motor" aria-pressed="${this.trackingMode === 'eq-motor'}">${t.eqBtn}</button>
            <button type="button" class="seg-btn emerald" data-track="eq-guided" aria-pressed="${this.trackingMode === 'eq-guided'}">${t.eqGuidedBtn}</button>
          </div>
          <div class="slider-row">
            <div class="slider-head"><label for="track-exp-slider">${t.exposureLabel}</label><output id="track-exp-out">${this.trackingExposureSec} s</output></div>
            <input id="track-exp-slider" class="obs-range" type="range" min="15" max="180" step="15" value="${this.trackingExposureSec}">
          </div>
          <div class="metric-grid">
            <div class="metric-card"><span>${t.earthDrift}</span><strong id="t-drift">${m.driftText}</strong></div>
            <div class="metric-card"><span>${t.guidingError}</span><strong id="t-rms">${m.rmsText}</strong></div>
            <div class="metric-card"><span>${t.stars}</span><strong id="t-stars" style="color:${m.statusColor}">${m.starsText}</strong></div>
          </div>
          <button type="button" class="seg-btn" id="btn-track-replay">${t.replayBtn(this.trackingExposureSec)}</button>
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
        el('btn-track-replay').textContent = t.replayBtn(this.trackingExposureSec)
      })
      el('btn-track-replay').addEventListener('click', () => {
        this.trackingStage.replayExposure()
      })
      return
    }

    if (s === 'light') {
      const l = c.light
      container.innerHTML = `
        ${lightSchematic(this.target.kind, this.lang)}
        <div class="controls-box">
          <button type="button" class="action-btn" id="btn-shoot-light">${l.shootBtn}</button>
          <div class="metric-grid">
            <div class="metric-card"><span>${l.exposure}</span><strong>30 s</strong></div>
            <div class="metric-card"><span>${l.frameNum}</span><strong id="shot-num">#${this.shotSeed + 1}</strong></div>
            <div class="metric-card"><span>${l.cap}</span><strong>${l.capOpen}</strong></div>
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
      const st = c.stacking
      container.innerHTML = `
        <div id="snr-slot">${snrCurveSvg(n, this.lang)}</div>
        <div class="controls-box">
          <div class="slider-row">
            <div class="slider-head"><label for="stack-slider">${st.averagedLights}</label><output id="stack-out">${n} / 64 (${this.formatTime(n)})</output></div>
            <input id="stack-slider" class="obs-range" type="range" min="1" max="64" step="1" value="${n}">
          </div>
          <div class="seg-group">
            <button type="button" class="action-btn" id="btn-stack-play" style="flex:1">${this.state.stackPlaying ? st.pauseStack : n >= 64 ? st.replayStack : st.playStack}</button>
            <button type="button" class="seg-btn" id="btn-stack-cmp" aria-pressed="${this.state.stackCompare}">${st.compareBtn(n)}</button>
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
      const dk = c.darks
      container.innerHTML = `
        ${darkSchematic(this.lang)}
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="${dk.groupAria}">
            <button type="button" class="seg-btn crimson" data-dark-mode="sweep" aria-pressed="${this.state.darkMode === 'sweep'}">${dk.sweepBtn}</button>
            <button type="button" class="seg-btn crimson" data-dark-mode="master" aria-pressed="${this.state.darkMode === 'master'}">${dk.masterBtn}</button>
            <button type="button" class="seg-btn crimson" data-dark-mode="compare" aria-pressed="${this.state.darkMode === 'compare'}">${dk.compareBtn}</button>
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
      const fl = c.flats
      container.innerHTML = `
        ${flatBiasSchematic(schematicMode, this.lang)}
        <div class="controls-box">
          <div class="seg-group" role="group" aria-label="${fl.groupAria}">
            <button type="button" class="seg-btn cyan" data-flat-mode="sweep" aria-pressed="${this.state.flatMode === 'sweep'}">${fl.sweepBtn}</button>
            <button type="button" class="seg-btn cyan" data-flat-mode="flat" aria-pressed="${this.state.flatMode === 'flat'}">${fl.flatBtn}</button>
            <button type="button" class="seg-btn cyan" data-flat-mode="bias" aria-pressed="${this.state.flatMode === 'bias'}">${fl.biasBtn}</button>
            <button type="button" class="seg-btn cyan" data-flat-mode="compare" aria-pressed="${this.state.flatMode === 'compare'}">${fl.compareBtn}</button>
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
      const co = c.color
      container.innerHTML = `
        ${bayerSchematic(this.lang)}
        <div class="controls-box">
          <button type="button" class="action-btn" id="btn-merge-rgb">
            ${isMerged ? co.splitBtn : co.mergeBtn}
          </button>
          <div class="seg-group" role="group" aria-label="${co.groupAria}">
            ${(
              [
                ['split3', co.bands.split3],
                ['R', co.bands.R],
                ['G', co.bands.G],
                ['B', co.bands.B],
                ['RGB', co.bands.RGB],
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
              <strong id="bayer-dominant">${co.bayerTitleDefault}</strong>
              <span>${co.bayerSubtitle}</span>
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

    // Stage 9: Finishing (PixInsight-style progressive finishing)
    const fin = c.finishing
    container.innerHTML = `
      <div class="darkroom-graphs">
        <div class="graph-box">
          <span>${fin.toneCurveTitle}</span>
          <svg viewBox="0 0 340 100" role="img" aria-label="${fin.toneCurveAria}">
            <line x1="28" y1="86" x2="324" y2="16" stroke="rgba(255,255,255,0.16)" stroke-dasharray="4 4"/>
            <line x1="28" y1="86" x2="324" y2="86" stroke="#304152"/>
            <line x1="28" y1="16" x2="28" y2="86" stroke="#304152"/>
            <polyline id="curve-line" fill="none" stroke="#f0c078" stroke-width="2.4" stroke-linecap="round" points="${buildTransferCurvePath((this.state.stretchStrength / 100) * 16)}"/>
          </svg>
        </div>
        <div class="graph-box">
          <span>${fin.histogramTitle}</span>
          <svg viewBox="0 0 320 66" role="img" aria-label="${fin.histogramAria}">
            <polygon id="hist-r" fill="rgba(255, 84, 112, 0.34)" stroke="rgba(255, 110, 134, 0.85)" stroke-width="1"/>
            <polygon id="hist-g" fill="rgba(59, 232, 152, 0.28)" stroke="rgba(84, 240, 170, 0.85)" stroke-width="1"/>
            <polygon id="hist-b" fill="rgba(84, 168, 255, 0.3)" stroke="rgba(110, 186, 255, 0.85)" stroke-width="1"/>
          </svg>
        </div>
      </div>
      <div class="controls-box">
        <div class="simplify-banner">
          <strong>${fin.simplifyTitle}</strong>
          <span>${fin.simplifySub}</span>
          <div class="simplify-tags">
            ${fin.simplifyTags.map((tag) => `<span>${tag}</span>`).join('')}
          </div>
        </div>
        <div class="slider-row">
          <div class="slider-head"><label for="stretch-slider">${fin.stretchLabel}</label><output id="stretch-out">${Math.round(this.state.stretchStrength)} %</output></div>
          <input id="stretch-slider" class="obs-range" type="range" min="0" max="100" step="2" value="${Math.round(this.state.stretchStrength)}">
        </div>
        <div class="slider-row">
          <div class="slider-head"><label for="denoise-slider">${fin.denoiseLabel}</label><output id="denoise-out">${Math.round(this.state.denoiseColor)} %</output></div>
          <input id="denoise-slider" class="obs-range" type="range" min="0" max="100" step="2" value="${Math.round(this.state.denoiseColor)}">
        </div>
        <div class="slider-row">
          <div class="slider-head"><label for="detail-slider">${fin.detailLabel(this.target.kind)}</label><output id="detail-out">${Math.round(this.state.detailContrast)} %</output></div>
          <input id="detail-slider" class="obs-range" type="range" min="0" max="100" step="2" value="${Math.round(this.state.detailContrast)}">
        </div>
        <div class="seg-group" role="group" aria-label="${fin.compareGroupAria}">
          ${(
            [
              ['none', fin.compareNone],
              ['ocular', fin.compareOcular],
              ['light', fin.compareLight],
              ['linear', fin.compareLinear],
            ] as const
          )
            .map(
              ([id, label]) =>
                `<button type="button" class="seg-btn" data-final-cmp="${id}" aria-pressed="${this.state.finalCompare === id}">${label}</button>`,
            )
            .join('')}
        </div>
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
    if (cmpBtn) cmpBtn.textContent = this.msg.console.stacking.compareBtn(n)
    const slot = document.getElementById('snr-slot')
    if (slot) slot.innerHTML = snrCurveSvg(n, this.lang)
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
    const labels = this.msg.console.color.bayerChannelLabels[this.target.kind]
    dom.textContent = this.msg.console.color.bayerDominant(labels[best])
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
        if (this.state.stage === 'apilado' && this.state.stackPlaying && !this.loading) {
          const prevInt = Math.round(this.state.stackFrames)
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
