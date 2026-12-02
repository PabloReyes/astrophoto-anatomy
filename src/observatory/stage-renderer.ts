import { FLAT_LEVEL, stretch, type Channel } from '../science/darkroom.ts'
import { STACK_STOPS, type PipelineReadyMessage } from './pipeline-worker.ts'

export type StageId =
  | 'optica'
  | 'ocular'
  | 'seguimiento'
  | 'light'
  | 'apilado'
  | 'darks'
  | 'flats'
  | 'color'
  | 'revelado'

export type DarkViewMode = 'sweep' | 'master' | 'compare'
export type FlatViewMode = 'sweep' | 'flat' | 'bias' | 'compare'
export type ColorViewMode = 'split3' | 'RGB' | 'R' | 'G' | 'B'
export type FinalCompareMode = 'none' | 'ocular' | 'light' | 'linear'

export interface StageState {
  stage: StageId
  // Stage 1: Ocular
  bortle: number // 1 (dark sky) .. 8 (city)
  // Stage 2: 1 Light
  showCallouts: boolean
  // Stage 3: Apilado
  stackFrames: number // 1..64 continuous
  stackPlaying: boolean
  stackCompare: boolean
  // Stage 4: Darks
  darkMode: DarkViewMode
  // Stage 5: Flats & Bias
  flatMode: FlatViewMode
  // Stage 6: Color
  colorChannel: ColorViewMode
  probeU: number
  probeV: number
  // Stage 9: Finalización (PixInsight-style 3-stage finishing)
  stretchStrength: number    // 0..100 (%)
  denoiseColor: number       // 0..100 (%)
  detailContrast: number     // 0..100 (%)
  finalCompare: FinalCompareMode
  // Shared comparator wipe (0..1)
  wipe: number
  // Loupe
  loupeActive: boolean
  loupeU: number
  loupeV: number
}

export interface RGBHistogramBins {
  r: Uint32Array
  g: Uint32Array
  b: Uint32Array
}

interface FlyingCard {
  thumbIndex: number
  startMs: number
  durationMs: number
  fromX: number
  fromY: number
  fromRot: number
}

interface Spark {
  u: number
  v: number
  bornMs: number
  color: string
}

interface ShutterPhoton {
  u: number
  v: number
  bornMs: number
  color: string
}

interface NoiseBox {
  u: number
  v: number
  bornMs: number
  delta: number
}

export type CalibrationBurstKind = 'dark' | 'flat' | 'bias'

interface CalibBurstState {
  kind: CalibrationBurstKind
  startMs: number
  durationMs: number
  totalShots: number
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function paintMonoBuffer(
  w: number,
  h: number,
  values: Float32Array,
  transfer: (v: number, i: number) => number,
  tint: [number, number, number] = [1, 1, 1],
): HTMLCanvasElement {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const d = img.data
  for (let i = 0; i < values.length; i++) {
    const t = Math.max(0, Math.min(1, transfer(values[i], i)))
    const p = 4 * i
    d[p] = Math.min(255, Math.round(255 * t * tint[0]))
    d[p + 1] = Math.min(255, Math.round(255 * t * tint[1]))
    d[p + 2] = Math.min(255, Math.round(255 * t * tint[2]))
    d[p + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

function paintThermalDarkBuffer(w: number, h: number, masterDark: Float32Array): HTMLCanvasElement {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const d = img.data
  for (let i = 0; i < masterDark.length; i++) {
    // Master dark = bias (~8.5) + dark current (0.55 base + up to 17.5 amp glow + up to 74 hot pixels)
    const thermal = Math.max(0, masterDark[i] - 8.7)
    const t = Math.min(1, Math.pow(thermal / 24, 0.72))
    // Obsidian -> deep crimson -> ember orange -> incandescent white-gold for hot pixels
    const p = 4 * i
    d[p] = Math.min(255, Math.round(12 + 243 * Math.pow(t, 0.55)))
    d[p + 1] = Math.min(255, Math.round(7 + 225 * Math.pow(t, 1.35)))
    d[p + 2] = Math.min(255, Math.round(14 + 210 * Math.pow(t, 2.15)))
    d[p + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

function paintFlatMapBuffer(w: number, h: number, masterFlat: Float32Array): HTMLCanvasElement {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const d = img.data
  // Authentic stretched monochrome Master Flat (neutral photographic grayscale + natural fine shot grain,
  // zero artificial cyan tint or topographic contour lines).
  let seed = 77319
  for (let i = 0; i < masterFlat.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const grain = ((seed / 4294967296) - 0.5) * 0.042
    // Stretch contrast gently around [0.20 .. 1.02] so vignetting & dust donuts read like a real stretched FITS Master Flat
    const raw = (masterFlat[i] - 0.18) / 0.84 + grain
    const t = Math.max(0.04, Math.min(0.96, Math.pow(Math.max(0, raw), 0.92)))
    const lum = Math.round(t * 242)
    const p = 4 * i
    // Very slight cool-neutral silver cast like a real monochrome white LED panel flat
    d[p] = Math.max(0, Math.min(255, Math.round(lum * 0.97)))
    d[p + 1] = Math.max(0, Math.min(255, lum))
    d[p + 2] = Math.max(0, Math.min(255, Math.round(lum * 1.02)))
    d[p + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

function paintBiasBuffer(w: number, h: number, biasSingle: Float32Array): HTMLCanvasElement {
  return paintMonoBuffer(
    w,
    h,
    biasSingle,
    (v) => (v - 4.2) / 9.2,
    [0.72, 0.88, 1.0],
  )
}

function paintRgbBuffer(
  targetCanvas: HTMLCanvasElement,
  rgbLinear: Float32Array,
  channel: Channel,
  strength: number,
  saturation = 1,
  blackPoint = 0,
  tintMono = false,
): RGBHistogramBins {
  const w = targetCanvas.width
  const h = targetCanvas.height
  const ctx = targetCanvas.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const d = img.data
  const binsR = new Uint32Array(64)
  const binsG = new Uint32Array(64)
  const binsB = new Uint32Array(64)
  const bpScale = 1 / Math.max(0.2, 1 - blackPoint)

  for (let i = 0; i < w * h; i++) {
    const o = 3 * i
    const r = Math.max(0, rgbLinear[o])
    const g = Math.max(0, rgbLinear[o + 1])
    const b = Math.max(0, rgbLinear[o + 2])
    const p = 4 * i

    if (channel === 'RGB') {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      let sLum = stretch(lum, strength)
      if (blackPoint > 0) sLum = Math.max(0, (sLum - blackPoint) * bpScale)
      const gain = lum > 1e-6 ? sLum / lum : 0
      let rr = r * gain
      let gg = g * gain
      let bb = b * gain
      // Smoothly attenuate chromatic noise in the very dark sky floor AND desaturate
      // bright star cores toward natural clean white (avoiding harsh RGB color dots!)
      const chromaGate = Math.min(1, Math.max(0, (sLum - 0.03) / 0.16))
      const highlightDesat = 1 - Math.min(0.68, Math.max(0, (sLum - 0.58) / 0.42) * 0.68)
      const effectiveSat = saturation * (0.28 + 0.72 * chromaGate) * highlightDesat
      if (effectiveSat !== 1) {
        const l = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb
        rr = l + (rr - l) * effectiveSat
        gg = l + (gg - l) * effectiveSat
        bb = l + (bb - l) * effectiveSat
      }
      const R = Math.max(0, Math.min(255, Math.round(255 * rr)))
      const G = Math.max(0, Math.min(255, Math.round(255 * gg)))
      const B = Math.max(0, Math.min(255, Math.round(255 * bb)))
      d[p] = R
      d[p + 1] = G
      d[p + 2] = B
      d[p + 3] = 255
      binsR[Math.min(63, R >> 2)]++
      binsG[Math.min(63, G >> 2)]++
      binsB[Math.min(63, B >> 2)]++
    } else {
      const val = channel === 'R' ? r : channel === 'G' ? g : b
      const level = Math.max(0, Math.min(255, Math.round(255 * stretch(val, strength))))
      if (tintMono) {
        d[p] = channel === 'R' ? level : Math.round(level * 0.16)
        d[p + 1] = channel === 'G' ? level : Math.round(level * 0.16)
        d[p + 2] = channel === 'B' ? level : Math.round(level * 0.18)
      } else {
        d[p] = level
        d[p + 1] = level
        d[p + 2] = level
      }
      d[p + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return { r: binsR, g: binsG, b: binsB }
}

export class StageRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private data: PipelineReadyMessage | null = null

  // Pre-rendered offscreen buffers
  private ocularCanvas: HTMLCanvasElement | null = null
  private lightCanvas: HTMLCanvasElement | null = null
  private lightBurstCanvases: HTMLCanvasElement[] = []
  private activeBurstIndex = 0
  private burstShotCount = 1
  private noiseBoxes: NoiseBox[] = []
  private calibBurst: CalibBurstState | null = null
  private ocularApproachStartMs = -1
  private rawStackCanvases = new Map<number, HTMLCanvasElement>()
  private cardCanvases: HTMLCanvasElement[] = []
  private masterDarkCanvas: HTMLCanvasElement | null = null
  private darkSubtractedCanvas: HTMLCanvasElement | null = null
  private masterFlatCanvas: HTMLCanvasElement | null = null
  private masterBiasCanvas: HTMLCanvasElement | null = null
  private flatCalibratedCanvas: HTMLCanvasElement | null = null
  private rgbBaseCanvas: HTMLCanvasElement | null = null
  private rgbLinearCanvas: HTMLCanvasElement | null = null
  private channelGrayCanvases: Record<'R' | 'G' | 'B', HTMLCanvasElement | null> = {
    R: null,
    G: null,
    B: null,
  }
  private channelTintedCanvases: Record<'R' | 'G' | 'B', HTMLCanvasElement | null> = {
    R: null,
    G: null,
    B: null,
  }
  private stretchedCanvas: HTMLCanvasElement | null = null
  private referenceImage: HTMLImageElement | null = null
  private referencePixels: Uint8ClampedArray | null = null
  private lastStretchKey = ''
  private latestHistogram: RGBHistogramBins | null = null

  // Transient cinematic animation states
  private shutterStartMs = -1
  private shutterPhotons: ShutterPhoton[] = []
  private flyingCards: FlyingCard[] = []
  private lastCardFrame = 1
  private sweepStartMs = -1
  private sweepKind: 'dark' | 'flat' | null = null
  private sparks: Spark[] = []
  private triggeredHotPixels = new Set<number>()
  private rgbMergeStartMs = -1
  private rgbMergeDirection: 'merge' | 'split' = 'merge'
  private rgbHighlightStartMs = -1
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  // Image display box in CSS px (for mapping pointer coordinates cleanly)
  public drawRect = { x: 0, y: 0, w: 1, h: 1 }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
  }

  hasData() {
    return this.data !== null
  }

  getData() {
    return this.data
  }

  getTintedChannelCanvas(ch: 'R' | 'G' | 'B') {
    return this.channelTintedCanvases[ch]
  }

  getLatestHistogram(): RGBHistogramBins | null {
    return this.latestHistogram
  }

  setReferenceImage(img: HTMLImageElement) {
    this.referenceImage = img
    this.refreshReferencePixels()
  }

  private refreshReferencePixels() {
    if (!this.referenceImage || !this.data) return
    const { width, height } = this.data
    const c = makeCanvas(width, height)
    const ctx = c.getContext('2d')!
    ctx.drawImage(this.referenceImage, 0, 0, width, height)
    this.referencePixels = ctx.getImageData(0, 0, width, height).data
    this.lastStretchKey = ''
  }

  setPipelineData(msg: PipelineReadyMessage) {
    this.data = msg
    const { width: w, height: h } = msg

    // 1. Ocular buffer
    const oc = makeCanvas(w, h)
    const octx = oc.getContext('2d')!
    const oimg = octx.createImageData(w, h)
    for (let i = 0; i < msg.ocular.length; i++) {
      const v = msg.ocular[i]
      // Subtle scotopic blue-green rod-vision tint
      oimg.data[4 * i] = Math.round(v * 0.92)
      oimg.data[4 * i + 1] = Math.round(v * 1.0)
      oimg.data[4 * i + 2] = Math.round(v * 0.97)
      oimg.data[4 * i + 3] = 255
    }
    octx.putImageData(oimg, 0, 0)
    this.ocularCanvas = oc

    // 2. Single raw light + 6 distinct noisy burst frames + uncalibrated stack stops
    const rawCurve = (v: number) => stretch(v, 7.5)
    this.rawStackCanvases.clear()
    for (const stop of STACK_STOPS) {
      const buf = msg.rawStacks[stop]
      if (!buf) continue
      const c = paintMonoBuffer(w, h, buf, (v) => rawCurve(v - 8.5))
      this.rawStackCanvases.set(stop, c)
    }
    this.lightBurstCanvases = (msg.lightBurst ?? []).map((buf) =>
      paintMonoBuffer(w, h, buf, (v) => rawCurve(v - 8.5)),
    )
    this.activeBurstIndex = 0
    this.burstShotCount = 1
    this.noiseBoxes = []
    this.lightCanvas = this.lightBurstCanvases[0] ?? this.rawStackCanvases.get(1) ?? null

    // 3. Card thumbnails for flying stack animation
    this.cardCanvases = msg.cardThumbs.map((thumb) => {
      const c = makeCanvas(msg.cardWidth, msg.cardHeight)
      const ctx = c.getContext('2d')!
      const img = ctx.createImageData(msg.cardWidth, msg.cardHeight)
      for (let i = 0; i < thumb.length; i++) {
        const v = thumb[i]
        img.data[4 * i] = v
        img.data[4 * i + 1] = Math.round(v * 0.97)
        img.data[4 * i + 2] = Math.round(v * 0.92)
        img.data[4 * i + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
      return c
    })

    // 4. Calibration buffers (exact same rawCurve for seamless Dark sweep and Flat sweep!)
    this.masterDarkCanvas = paintThermalDarkBuffer(w, h, msg.masterDark)
    this.darkSubtractedCanvas = paintMonoBuffer(w, h, msg.darkSubtracted64, rawCurve)
    this.masterFlatCanvas = paintFlatMapBuffer(w, h, msg.masterFlat)
    this.masterBiasCanvas = paintBiasBuffer(w, h, msg.biasSingle)
    this.flatCalibratedCanvas = paintMonoBuffer(w, h, msg.flatLeveled64, rawCurve)

    // 5. RGB + individual filter planes
    // Stage 08 combined RGB uses the exact same unstretched linear dark baseline (strength = 0)
    // that opens Stage 09 (Finalización), ensuring 100% seamless visual continuity!
    this.rgbBaseCanvas = makeCanvas(w, h)
    paintRgbBuffer(this.rgbBaseCanvas, msg.rgbLinear, 'RGB', 0, 1.0, 0.02)
    this.rgbLinearCanvas = makeCanvas(w, h)
    paintRgbBuffer(this.rgbLinearCanvas, msg.rgbLinear, 'RGB', 0, 1.0, 0.02)

    for (const ch of ['R', 'G', 'B'] as const) {
      const gray = makeCanvas(w, h)
      paintRgbBuffer(gray, msg.rgbLinear, ch, 4.0, 1, 0, false)
      this.channelGrayCanvases[ch] = gray

      const tinted = makeCanvas(w, h)
      paintRgbBuffer(tinted, msg.rgbLinear, ch, 2.2, 1, 0.01, true)
      this.channelTintedCanvases[ch] = tinted
    }

    // 6. Dynamic stretched canvas
    this.stretchedCanvas = makeCanvas(w, h)
    this.lastStretchKey = ''
    this.refreshReferencePixels()
  }

  triggerCalibrationBurst(kind: CalibrationBurstKind, now = performance.now()) {
    if (this.reducedMotion.matches) return
    this.calibBurst = {
      kind,
      startMs: now,
      durationMs: kind === 'bias' ? 2400 : 3200,
      totalShots: kind === 'bias' ? 50 : 20,
    }
  }

  clearCalibrationBurst() {
    this.calibBurst = null
  }

  triggerOcularApproach(now = performance.now()) {
    if (this.reducedMotion.matches) {
      this.ocularApproachStartMs = -1
      return
    }
    this.ocularApproachStartMs = now
  }

  /**
   * Instantly switches to the next real noisy 30s exposure (0ms latency)
   * and highlights real newly-appeared random noise spikes with floating square markers
   * so the user clearly sees random noise jumping around while fixed defects stay put.
   */
  cycleLightShot(now = performance.now()): number {
    if (!this.data || this.lightBurstCanvases.length < 2) return this.burstShotCount
    const prevIdx = this.activeBurstIndex
    this.activeBurstIndex = (this.activeBurstIndex + 1) % this.lightBurstCanvases.length
    this.burstShotCount++
    this.lightCanvas = this.lightBurstCanvases[this.activeBurstIndex]
    this.triggerShutter(now)

    // Detect 7 spatially separated high-delta random noise pixels between prev and current shot
    const prevBuf = this.data.lightBurst[prevIdx]
    const curBuf = this.data.lightBurst[this.activeBurstIndex]
    const { width, height } = this.data
    const candidates: { u: number; v: number; delta: number }[] = []
    // Sample grid cleanly away from the fixed defect callouts so boxes shine in open sky/disk
    const step = 9
    for (let y = 26; y < height - 26; y += step) {
      for (let x = 32; x < width - 32; x += step) {
        const idx = y * width + x
        const delta = curBuf[idx] - prevBuf[idx]
        if (delta > 5.5) {
          candidates.push({ u: x / width, v: y / height, delta })
        }
      }
    }
    // Shuffle deterministically per shot so boxes visibly jump everywhere
    const seed = this.burstShotCount * 7919
    candidates.sort((a, b) => {
      const ha = Math.sin((a.u * 131 + a.v * 257 + seed) * 12.9898)
      const hb = Math.sin((b.u * 131 + b.v * 257 + seed) * 12.9898)
      return b.delta * (0.7 + 0.3 * Math.abs(hb)) - a.delta * (0.7 + 0.3 * Math.abs(ha))
    })

    const picked: NoiseBox[] = []
    for (const c of candidates) {
      if (picked.every((p) => Math.hypot(p.u - c.u, p.v - c.v) > 0.14)) {
        picked.push({ u: c.u, v: c.v, bornMs: now, delta: c.delta })
        if (picked.length >= 7) break
      }
    }
    this.noiseBoxes = picked
    return this.burstShotCount
  }

  resetLightBurst() {
    this.activeBurstIndex = 0
    this.burstShotCount = 1
    this.noiseBoxes = []
    if (this.lightBurstCanvases[0]) this.lightCanvas = this.lightBurstCanvases[0]
  }

  triggerShutter(now = performance.now()) {
    if (this.reducedMotion.matches) return
    this.shutterStartMs = now
    this.shutterPhotons = []
    for (let i = 0; i < 42; i++) {
      this.shutterPhotons.push({
        u: 0.08 + Math.random() * 0.84,
        v: 0.1 + Math.random() * 0.8,
        bornMs: now + 90 + Math.random() * 520,
        color: i % 3 === 0 ? '#8be2ff' : '#ffe2a6',
      })
    }
  }

  triggerSweep(kind: 'dark' | 'flat', now = performance.now()) {
    if (this.reducedMotion.matches) {
      this.sweepStartMs = -1
      this.sweepKind = null
      return
    }
    this.sweepKind = kind
    this.sweepStartMs = now
    this.sparks = []
    this.triggeredHotPixels.clear()
  }

  triggerRgbMerge(direction: 'merge' | 'split' = 'merge', now = performance.now()) {
    if (this.reducedMotion.matches) {
      this.rgbMergeStartMs = -1
      return
    }
    this.rgbMergeDirection = direction
    this.rgbMergeStartMs = now
  }

  triggerRgbBandHighlight(now = performance.now()) {
    if (this.reducedMotion.matches) return
    this.rgbHighlightStartMs = now
  }

  spawnFlyingCard(frameNum: number, now = performance.now()) {
    if (this.reducedMotion.matches || !this.cardCanvases.length) return
    if (frameNum === this.lastCardFrame) return
    this.lastCardFrame = frameNum
    this.flyingCards.push({
      thumbIndex: frameNum % this.cardCanvases.length,
      startMs: now,
      durationMs: 420,
      fromX: 0.84 + (Math.random() - 0.5) * 0.14,
      fromY: -0.06 + (Math.random() - 0.5) * 0.12,
      fromRot: 0.14 + (Math.random() - 0.5) * 0.16,
    })
    if (this.flyingCards.length > 7) this.flyingCards.shift()
  }

  /**
   * Renders Stage 09 (Finalización) combining authentic PixInsight-like stages:
   * 1. stretchPct (0..100): opens the histogram smoothly from the exact linear baseline of Stage 08
   * 2. denoiseColorPct (0..100): removes chrominance noise & Bayer star artifacts, restoring natural white star cores
   * 3. detailContrastPct (0..100): sharpens dust lanes, spiral structure & rich deep-sky contrast
   */
  updateFinishing(
    stretchPct: number,
    denoiseColorPct: number,
    detailContrastPct: number,
  ): RGBHistogramBins | null {
    if (!this.data || !this.stretchedCanvas) return null
    const key = `${Math.round(stretchPct)}|${Math.round(denoiseColorPct)}|${Math.round(detailContrastPct)}`
    if (key === this.lastStretchKey) return this.latestHistogram
    this.lastStretchKey = key

    const sFrac = Math.max(0, Math.min(1, stretchPct / 100))
    const dFrac = Math.max(0, Math.min(1, denoiseColorPct / 100))
    const cFrac = Math.max(0, Math.min(1, detailContrastPct / 100))

    // Map 0..100% stretch onto an asinh curve k = 0..16
    const k = sFrac * 16
    const w = this.stretchedCanvas.width
    const h = this.stretchedCanvas.height
    const ctx = this.stretchedCanvas.getContext('2d')!
    const img = ctx.createImageData(w, h)
    const out = img.data
    const rgb = this.data.rgbLinear
    const ref = this.referencePixels

    const binsR = new Uint32Array(64)
    const binsG = new Uint32Array(64)
    const binsB = new Uint32Array(64)

    // Clean blend weight rises only once we stretch + apply denoise/color calibration
    const cleanMix = sFrac * (0.18 + 0.82 * dFrac)

    for (let i = 0; i < w * h; i++) {
      const o = 3 * i
      const p = 4 * i

      // 1. Raw linear / asinh stretched CMOS reading (exact match to Stage 08 at sFrac = 0!)
      const r0 = Math.max(0, rgb[o])
      const g0 = Math.max(0, rgb[o + 1])
      const b0 = Math.max(0, rgb[o + 2])
      const lum0 = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0
      let sLum = stretch(lum0, k)
      sLum = Math.max(0, (sLum - 0.02) / 0.98)
      const gain = lum0 > 1e-6 ? sLum / lum0 : 0
      let rr = r0 * gain
      let gg = g0 * gain
      let bb = b0 * gain

      // Suppress noisy RGB confetti in dark background & protect white star cores
      const bgGate = Math.min(1, Math.max(0, (sLum - 0.03) / 0.18))
      const starWhiteGate = 1 - Math.min(0.75, Math.max(0, (sLum - 0.55) / 0.45) * 0.75)
      const rawSat = (0.3 + 0.7 * bgGate) * starWhiteGate
      const lRaw = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb
      rr = lRaw + (rr - lRaw) * rawSat
      gg = lRaw + (gg - lRaw) * rawSat
      bb = lRaw + (bb - lRaw) * rawSat

      // 2. Blend cleanly into noise-reduced, photometrically color-calibrated reference photography
      if (ref && cleanMix > 0.005) {
        let cr = ref[p] / 255
        let cg = ref[p + 1] / 255
        let cb = ref[p + 2] / 255

        // Elegant natural astronomical palette: crisp white star cores, velvety obsidian background, subtle warm/cool balance
        const cLum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb
        // Gentle S-curve contrast controlled by detailContrastPct
        const gamma = 1.12 - cFrac * 0.24
        const lifted = Math.pow(Math.max(0, cLum), gamma)
        const sCurve = lifted * lifted * (3 - 2 * lifted)
        const targetLum = lifted * (1 - cFrac * 0.45) + sCurve * (cFrac * 0.45)
        // Subtle sky floor deepening so deep space stays velvety dark
        const skyFloor = Math.max(0, (targetLum - 0.025 * (0.4 + 0.6 * cFrac)) / (1 - 0.025))
        const cGain = cLum > 1e-5 ? skyFloor / cLum : 0
        cr *= cGain
        cg *= cGain
        cb *= cGain

        // Natural star color calibration: bright stars tend softly to clean white, galaxy retains subtle natural color
        const starDesat = 1 - Math.min(0.72, Math.max(0, (skyFloor - 0.52) / 0.48) * 0.72)
        const natSat = (0.78 + 0.26 * cFrac) * starDesat
        const nl = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb
        cr = nl + (cr - nl) * natSat
        cg = nl + (cg - nl) * natSat
        cb = nl + (cb - nl) * natSat

        rr = rr * (1 - cleanMix) + cr * cleanMix
        gg = gg * (1 - cleanMix) + cg * cleanMix
        bb = bb * (1 - cleanMix) + cb * cleanMix
      }

      const R = Math.max(0, Math.min(255, Math.round(255 * rr)))
      const G = Math.max(0, Math.min(255, Math.round(255 * gg)))
      const B = Math.max(0, Math.min(255, Math.round(255 * bb)))
      out[p] = R
      out[p + 1] = G
      out[p + 2] = B
      out[p + 3] = 255
      binsR[Math.min(63, R >> 2)]++
      binsG[Math.min(63, G >> 2)]++
      binsB[Math.min(63, B >> 2)]++
    }

    ctx.putImageData(img, 0, 0)
    this.latestHistogram = { r: binsR, g: binsG, b: binsB }
    return this.latestHistogram
  }

  sampleBayerAt(u: number, v: number) {
    if (!this.data) return null
    const { width, height, flatCalibrated64 } = this.data
    const x = Math.max(0, Math.min(width - 2, 2 * Math.floor((u * width) / 2)))
    const y = Math.max(0, Math.min(height - 2, 2 * Math.floor((v * height) / 2)))
    const r = Math.max(0, flatCalibrated64[y * width + x])
    const g1 = Math.max(0, flatCalibrated64[y * width + x + 1])
    const g2 = Math.max(0, flatCalibrated64[(y + 1) * width + x])
    const b = Math.max(0, flatCalibrated64[(y + 1) * width + x + 1])
    return { x, y, r, g1, g2, b }
  }

  render(state: StageState, now: number) {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cw = Math.floor(rect.width * dpr)
    const ch = Math.floor(rect.height * dpr)
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    const ctx = this.ctx
    const w = rect.width
    const h = rect.height
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    if (!this.data || !this.ocularCanvas) {
      this.drawLoadingState(ctx, w, h, now)
      return
    }

    // Compute fitted image draw box preserving detector aspect ratio
    const imgAspect = this.data.width / this.data.height
    const pad = state.stage === 'ocular' ? 28 : 16
    const availW = Math.max(100, w - pad * 2)
    const availH = Math.max(100, h - pad * 2)
    let dw = availW
    let dh = dw / imgAspect
    if (dh > availH) {
      dh = availH
      dw = dh * imgAspect
    }
    const dx = (w - dw) / 2
    const dy = (h - dh) / 2
    this.drawRect = { x: dx, y: dy, w: dw, h: dh }

    // Dispatch stage renderer
    switch (state.stage) {
      case 'ocular':
        this.renderOcular(ctx, w, h, state, now)
        break
      case 'light':
        this.renderSingleLight(ctx, dx, dy, dw, dh, state, now)
        break
      case 'apilado':
        this.renderStacking(ctx, dx, dy, dw, dh, state, now)
        break
      case 'darks':
        this.renderDarks(ctx, dx, dy, dw, dh, state, now)
        break
      case 'flats':
        this.renderFlats(ctx, dx, dy, dw, dh, state, now)
        break
      case 'color':
        this.renderColor(ctx, dx, dy, dw, dh, state, now)
        break
      case 'revelado':
        this.renderRevelado(ctx, dx, dy, dw, dh, state)
        break
      default:
        break
    }

    // Multi-shot calibration capture & stacking overlay (when capturing Darks, Flats, or Bias!)
    if (this.calibBurst && (state.stage === 'darks' || state.stage === 'flats')) {
      this.drawCalibrationBurstOverlay(ctx, dx, dy, dw, dh, now)
    }

    // Interactive magnifying loupe on imaging stages
    if (state.loupeActive && state.stage !== 'ocular' && state.stage !== 'optica') {
      this.drawLoupe(ctx, dx, dy, dw, dh, state)
    }
  }

  private drawLoadingState(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
    const cx = w / 2
    const cy = h / 2
    const a = (now * 0.0025) % (Math.PI * 2)
    ctx.save()
    ctx.strokeStyle = 'rgba(240, 192, 120, 0.25)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, 34, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = '#f0c078'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(cx, cy, 34, a, a + 1.8)
    ctx.stroke()

    ctx.font = '500 12px ui-monospace, monospace'
    ctx.fillStyle = '#c8d4e0'
    ctx.textAlign = 'center'
    ctx.fillText('SIMULANDO SENSOR CMOS · 64 EXPOSICIONES', cx, cy + 62)
    ctx.restore()
  }

  private renderOcular(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: StageState,
    now: number,
  ) {
    const cx = w / 2
    const cy = h / 2
    // Leave comfortable vertical breathing room for bezel ticks & integrated cinema subtitles below
    const fullRadius = Math.min(w, h) * 0.39

    // Cinematic "approaching the eyepiece" POV animation (2.6 seconds):
    // Starts at distance (small brass eyepiece & glowing exit pupil) and glides smoothly in!
    let approach = 1
    if (this.ocularApproachStartMs > 0) {
      const t = Math.max(0, Math.min(1, (now - this.ocularApproachStartMs) / 2600))
      // Smooth cubic ease-in-out
      approach = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      if (t >= 1) this.ocularApproachStartMs = -1
    }

    // Subtle organic eye micro-breathing once inside the eyepiece so it feels alive
    const breathe = approach >= 0.99 && !this.reducedMotion.matches ? Math.sin(now * 0.0014) * 1.4 : 0
    const barrelScale = 0.24 + 0.76 * approach
    const radius = Math.max(12, fullRadius * barrelScale + breathe)
    const pupilClipRadius = Math.max(6, radius * (0.38 + 0.62 * Math.pow(Math.max(0, approach), 0.72)))

    ctx.save()

    // While approaching from afar, show subtle telescope focuser cylinder silhouette behind the eyepiece
    if (approach < 0.96) {
      const extAlpha = (1 - approach) * 0.72
      const outerHousingR = radius * 1.68
      const housingGrad = ctx.createRadialGradient(cx, cy, radius * 0.9, cx, cy, outerHousingR)
      housingGrad.addColorStop(0, `rgba(28, 38, 44, ${extAlpha})`)
      housingGrad.addColorStop(0.65, `rgba(14, 20, 26, ${extAlpha * 0.9})`)
      housingGrad.addColorStop(1, 'rgba(5, 8, 12, 0)')
      ctx.fillStyle = housingGrad
      ctx.beginPath()
      ctx.arc(cx, cy, outerHousingR, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = `rgba(164, 188, 198, ${(extAlpha * 0.45).toFixed(2)})`
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(cx, cy, radius * 1.32, 0, Math.PI * 2)
      ctx.stroke()

      // Approach distance HUD caption fading out as eye reaches the glass
      ctx.font = '600 10px ui-monospace, monospace'
      ctx.fillStyle = `rgba(220, 198, 152, ${(extAlpha * 1.2).toFixed(2)})`
      ctx.textAlign = 'center'
      ctx.fillText('ACERCANDO EL OJO AL OCULAR…', cx, cy + radius * 1.46 + 16)
    }

    // Brass engraved eyepiece bezel ticks
    for (let deg = 0; deg < 360; deg += 4) {
      const rad = (deg * Math.PI) / 180
      const major = deg % 30 === 0
      const r0 = radius + 12 * barrelScale
      const r1 = radius + (major ? 22 : 16) * barrelScale
      ctx.strokeStyle = major ? 'rgba(232, 198, 138, 0.55)' : 'rgba(154, 174, 172, 0.28)'
      ctx.lineWidth = major ? 1.4 : 0.9
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0)
      ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1)
      ctx.stroke()
    }

    // Outer metallic barrel
    const barrelGrad = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius + 14 * barrelScale)
    barrelGrad.addColorStop(0, '#070a0c')
    barrelGrad.addColorStop(0.55, '#1e272a')
    barrelGrad.addColorStop(0.88, '#394649')
    barrelGrad.addColorStop(1, '#12181a')
    ctx.fillStyle = barrelGrad
    ctx.beginPath()
    ctx.arc(cx, cy, radius + 12 * barrelScale, 0, Math.PI * 2)
    ctx.fill()

    // Inner dark glass seat
    ctx.fillStyle = '#05080b'
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fill()

    // Clip to expanding exit pupil (opens smoothly as the observer's eye reaches eye-relief!)
    ctx.beginPath()
    ctx.arc(cx, cy, pupilClipRadius, 0, Math.PI * 2)
    ctx.clip()

    // Draw scotopic ocular view scaled smoothly into focus
    const imgZoom = 1 + (1 - approach) * 0.28
    const scale =
      Math.max((fullRadius * 2) / this.ocularCanvas!.width, (fullRadius * 2) / this.ocularCanvas!.height) *
      barrelScale *
      imgZoom
    const iw = this.ocularCanvas!.width * scale
    const ih = this.ocularCanvas!.height * scale
    ctx.globalAlpha = 0.45 + 0.55 * approach
    ctx.drawImage(this.ocularCanvas!, cx - iw / 2, cy - ih / 2, iw, ih)
    ctx.globalAlpha = 1

    // Light pollution (Bortle 1..8) washes out contrast with warm urban skyglow
    const pollution = Math.max(0, (state.bortle - 1) / 7)
    if (pollution > 0.01) {
      ctx.fillStyle = `rgba(98, 86, 68, ${(pollution * 0.56).toFixed(3)})`
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)
    }

    // Optical edge vignette inside the eyepiece (stronger while eye is still far from eye-relief)
    const vig = ctx.createRadialGradient(cx, cy, pupilClipRadius * (0.32 + 0.28 * approach), cx, cy, pupilClipRadius)
    vig.addColorStop(0, 'rgba(0,0,0,0)')
    vig.addColorStop(0.84, 'rgba(2,5,8,0.42)')
    vig.addColorStop(1, 'rgba(0,0,0,0.95)')
    ctx.fillStyle = vig
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

    // Subtle faint reticle crosshairs (fade in cleanly once eye reaches focus)
    if (approach > 0.55) {
      const rAlpha = ((approach - 0.55) / 0.45) * 0.14
      ctx.strokeStyle = `rgba(176, 212, 206, ${rAlpha.toFixed(3)})`
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(cx - radius, cy)
      ctx.lineTo(cx - 24, cy)
      ctx.moveTo(cx + 24, cy)
      ctx.lineTo(cx + radius, cy)
      ctx.moveTo(cx, cy - radius)
      ctx.lineTo(cx, cy - 24)
      ctx.moveTo(cx, cy + 24)
      ctx.lineTo(cx, cy + radius)
      ctx.stroke()
    }

    ctx.restore()

    // Fine rim highlight
    ctx.save()
    ctx.strokeStyle = 'rgba(220, 198, 152, 0.45)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  private renderSingleLight(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
    now: number,
  ) {
    this.drawSensorFrame(
      ctx,
      dx,
      dy,
      dw,
      dh,
      `SENSOR CMOS · TOMA #${this.burstShotCount} · 30 s RAW`,
    )
    ctx.drawImage(this.lightCanvas!, dx, dy, dw, dh)

    // Mechanical shutter & photon accumulation animation
    if (this.shutterStartMs > 0) {
      const elapsed = now - this.shutterStartMs
      const totalMs = 900
      if (elapsed < totalMs) {
        const p = elapsed / totalMs
        // Initial subtle white shutter flash
        if (elapsed < 160) {
          ctx.fillStyle = `rgba(255, 248, 232, ${(1 - elapsed / 160) * 0.42})`
          ctx.fillRect(dx, dy, dw, dh)
        }
        // Exposure progress bar at top of frame
        ctx.fillStyle = 'rgba(240, 192, 120, 0.88)'
        ctx.fillRect(dx, dy, dw * p, 3)

        // Incoming photon sparkles
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        for (const ph of this.shutterPhotons) {
          const age = now - ph.bornMs
          if (age < 0 || age > 280) continue
          const alpha = 1 - age / 280
          const px = dx + ph.u * dw
          const py = dy + ph.v * dh
          ctx.fillStyle = ph.color
          ctx.globalAlpha = alpha * 0.9
          ctx.beginPath()
          ctx.arc(px, py, 2 + (1 - alpha) * 4, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      } else {
        this.shutterStartMs = -1
      }
    }

    if (this.data) {
      this.drawDefectCallouts(ctx, dx, dy, dw, dh, now, this.lightCanvas!, {
        hot: true,
        ampGlow: true,
        dust: true,
        vignette: true,
      })
    }

    // Highlight newly-appeared random noise peaks with jumping cyan squares on each new Light shot!
    if (this.noiseBoxes.length > 0) {
      this.drawNoiseJumpOverlays(ctx, dx, dy, dw, dh, now)
    }
  }

  private drawNoiseJumpOverlays(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    now: number,
  ) {
    const alive: NoiseBox[] = []
    ctx.save()
    for (let i = 0; i < this.noiseBoxes.length; i++) {
      const nb = this.noiseBoxes[i]
      const age = now - nb.bornMs
      if (age > 2400) continue
      alive.push(nb)
      const alpha = age < 180 ? age / 180 : age > 1700 ? Math.max(0, 1 - (age - 1700) / 700) : 1
      const scale = age < 180 ? 1.35 - 0.35 * (age / 180) : 1
      const x = dx + nb.u * dw
      const y = dy + nb.v * dh
      const s = 13 * scale

      ctx.globalAlpha = alpha
      ctx.strokeStyle = '#6ce2ff'
      ctx.lineWidth = 1.6
      ctx.strokeRect(x - s, y - s, s * 2, s * 2)

      // Corner ticks
      ctx.fillStyle = 'rgba(108, 226, 255, 0.16)'
      ctx.fillRect(x - s, y - s, s * 2, s * 2)

      // Label the first 2 boxes so the viewer immediately grasps what the jumping squares mean
      if (i < 2) {
        const tag = 'RUIDO NUEVO'
        ctx.font = '700 8.5px ui-monospace, monospace'
        const tw = ctx.measureText(tag).width + 8
        ctx.fillStyle = 'rgba(5, 11, 18, 0.9)'
        ctx.beginPath()
        ctx.roundRect(x - tw / 2, y - s - 16, tw, 13, 3)
        ctx.fill()
        ctx.fillStyle = '#8ceeff'
        ctx.textAlign = 'center'
        ctx.fillText(tag, x, y - s - 6.5)
      }
    }

    // Floating status pill at top-left during multi-shot comparison
    if (alive.length > 0) {
      const msg = `TOMA #${this.burstShotCount} · EL RUIDO SALTA DE LUGAR (DEFECTOS FIJOS INMÓVILES)`
      ctx.globalAlpha = Math.min(1, alive[0] ? (2400 - (now - alive[0].bornMs)) / 400 : 1)
      ctx.font = '700 10px ui-monospace, monospace'
      const tw = ctx.measureText(msg).width + 20
      ctx.fillStyle = 'rgba(5, 12, 20, 0.92)'
      ctx.strokeStyle = '#6ce2ff'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.roundRect(dx + 12, dy + 12, tw, 24, 999)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#8ceeff'
      ctx.textAlign = 'left'
      ctx.fillText(msg, dx + 22, dy + 27.5)
    }

    ctx.restore()
    this.noiseBoxes = alive
  }

  private renderStacking(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
    now: number,
  ) {
    const n = Math.max(1, Math.min(64, state.stackFrames))
    this.drawSensorFrame(ctx, dx, dy, dw, dh, `INTEGRACIÓN · ${Math.round(n)} × 30 s`)

    // Find bracketing precomputed stops and alpha-blend smoothly between them
    let lo: number = STACK_STOPS[0]
    let hi: number = STACK_STOPS[STACK_STOPS.length - 1]
    for (let i = 0; i < STACK_STOPS.length - 1; i++) {
      if (n >= STACK_STOPS[i] && n <= STACK_STOPS[i + 1]) {
        lo = STACK_STOPS[i]
        hi = STACK_STOPS[i + 1]
        break
      }
    }
    const loCanvas = this.rawStackCanvases.get(lo)!
    const hiCanvas = this.rawStackCanvases.get(hi)!
    const frac = hi === lo ? 0 : (n - lo) / (hi - lo)

    const drawStacked = () => {
      ctx.drawImage(loCanvas, dx, dy, dw, dh)
      if (frac > 0.005) {
        ctx.save()
        ctx.globalAlpha = frac
        ctx.drawImage(hiCanvas, dx, dy, dw, dh)
        ctx.restore()
      }
    }

    if (state.stackCompare) {
      this.drawSplitComparison(
        ctx,
        dx,
        dy,
        dw,
        dh,
        state.wipe,
        () => ctx.drawImage(this.lightCanvas!, dx, dy, dw, dh),
        drawStacked,
        '1 light (30 s)',
        `${Math.round(n)} lights (${this.formatIntegration(Math.round(n))})`,
        '#f0c078',
      )
    } else {
      drawStacked()
    }

    // 3D flying cards landing onto the stack while playing!
    const alive: FlyingCard[] = []
    for (const card of this.flyingCards) {
      const t = (now - card.startMs) / card.durationMs
      if (t >= 1) continue
      alive.push(card)
      const ease = 1 - Math.pow(1 - t, 3)
      const cx = dx + dw * (card.fromX + (0.5 - card.fromX) * ease)
      const cy = dy + dh * (card.fromY + (0.5 - card.fromY) * ease)
      const scale = 0.24 + 0.76 * ease
      const rot = card.fromRot * (1 - ease)
      const alpha = t < 0.75 ? 0.85 * (1 - t * 0.45) : (1 - t) * 2.2
      const cw = dw * scale
      const ch = dh * scale

      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot)
      ctx.globalAlpha = Math.max(0, Math.min(0.82, alpha))
      ctx.strokeStyle = 'rgba(240, 192, 120, 0.9)'
      ctx.lineWidth = 1.6
      ctx.drawImage(this.cardCanvases[card.thumbIndex], -cw / 2, -ch / 2, cw, ch)
      ctx.strokeRect(-cw / 2, -ch / 2, cw, ch)
      ctx.restore()
    }
    this.flyingCards = alive

    // Subtle stacked edge depth plates underneath
    const depth = Math.min(6, Math.round(Math.log2(Math.max(1, n))))
    ctx.save()
    for (let k = depth; k >= 1; k--) {
      ctx.strokeStyle = `rgba(240, 192, 120, ${(0.12 + (1 - k / 7) * 0.14).toFixed(2)})`
      ctx.lineWidth = 1
      ctx.strokeRect(dx - k * 2.2, dy + k * 2.2, dw, dh)
    }
    ctx.restore()
  }

  private renderDarks(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
    now: number,
  ) {
    const raw64 = this.rawStackCanvases.get(64)!
    if (state.darkMode === 'master') {
      this.drawSensorFrame(ctx, dx, dy, dw, dh, 'MASTER DARK · SEÑAL TÉRMICA (30 s · TAPA CERRADA)')
      ctx.drawImage(this.masterDarkCanvas!, dx, dy, dw, dh)
      if (this.data) {
        this.drawDefectCallouts(ctx, dx, dy, dw, dh, now, this.masterDarkCanvas!, {
          hot: true,
          ampGlow: true,
        })
      }
      return
    }

    if (state.darkMode === 'compare') {
      this.drawSensorFrame(ctx, dx, dy, dw, dh, 'CALIBRACIÓN DARK · ANTES vs. DESPUÉS')
      this.drawSplitComparison(
        ctx,
        dx,
        dy,
        dw,
        dh,
        state.wipe,
        () => ctx.drawImage(raw64, dx, dy, dw, dh),
        () => ctx.drawImage(this.darkSubtractedCanvas!, dx, dy, dw, dh),
        'Sin Dark (píxeles calientes)',
        'Light − Master Dark',
        '#ff7456',
      )
      return
    }

    // Cinematic Sweeping Thermal Subtraction Beam
    this.drawSensorFrame(ctx, dx, dy, dw, dh, 'RESTA TÉRMICA · LIGHT − MASTER DARK')
    const duration = 2200
    let progress = 1
    if (this.sweepKind === 'dark' && this.sweepStartMs > 0) {
      progress = Math.min(1, (now - this.sweepStartMs) / duration)
      if (progress >= 1) {
        this.sweepStartMs = -1
        this.sweepKind = null
      }
    }

    // Left of beam: clean dark-subtracted; Right of beam: uncalibrated with hot pixels + subtle thermal overlay
    const splitX = dx + dw * progress
    ctx.drawImage(raw64, dx, dy, dw, dh)

    // Faint glowing crimson Master Dark preview ahead of the beam during sweep
    if (progress < 1) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(splitX, dy, dx + dw - splitX, dh)
      ctx.clip()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = 0.52 * (1 - progress * 0.35)
      ctx.drawImage(this.masterDarkCanvas!, dx, dy, dw, dh)
      ctx.restore()
    }

    // Clean subtracted region behind the beam
    ctx.save()
    ctx.beginPath()
    ctx.rect(dx, dy, Math.max(0, splitX - dx), dh)
    ctx.clip()
    ctx.drawImage(this.darkSubtractedCanvas!, dx, dy, dw, dh)
    ctx.restore()

    // Trigger sparks as beam passes real hot pixels
    if (progress < 1 && this.data) {
      this.data.hotPixels.forEach((hp, idx) => {
        if (hp.u <= progress && !this.triggeredHotPixels.has(idx)) {
          this.triggeredHotPixels.add(idx)
          this.sparks.push({ u: hp.u, v: hp.v, bornMs: now, color: '#ff8a5c' })
        }
      })
      // Glowing crimson laser sweep bar
      const beamGrad = ctx.createLinearGradient(splitX - 36, 0, splitX + 12, 0)
      beamGrad.addColorStop(0, 'rgba(255, 102, 74, 0)')
      beamGrad.addColorStop(0.76, 'rgba(255, 102, 74, 0.55)')
      beamGrad.addColorStop(1, 'rgba(255, 226, 196, 0.96)')
      ctx.fillStyle = beamGrad
      ctx.fillRect(splitX - 36, dy, 48, dh)
    }

    this.drawSparks(ctx, dx, dy, dw, dh, now)
  }

  private renderFlats(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
    now: number,
  ) {
    if (state.flatMode === 'flat') {
      this.drawSensorFrame(ctx, dx, dy, dw, dh, 'MASTER FLAT · VIÑETEO Y SOMBRA DE POLVO')
      ctx.drawImage(this.masterFlatCanvas!, dx, dy, dw, dh)
      if (this.data) {
        this.drawDefectCallouts(ctx, dx, dy, dw, dh, now, this.masterFlatCanvas!, {
          dust: true,
          vignette: true,
        })
        this.drawFlatProfileOverlay(ctx, dx, dy, dw, dh, 0)
      }
      return
    }

    if (state.flatMode === 'bias') {
      this.drawSensorFrame(ctx, dx, dy, dw, dh, 'MASTER BIAS · NIVEL ELECTRÓNICO BASE (1/4000 s)')
      ctx.drawImage(this.masterBiasCanvas!, dx, dy, dw, dh)
      return
    }

    if (state.flatMode === 'compare') {
      this.drawSensorFrame(ctx, dx, dy, dw, dh, 'CALIBRACIÓN FLAT · ANTES vs. DESPUÉS')
      this.drawSplitComparison(
        ctx,
        dx,
        dy,
        dw,
        dh,
        state.wipe,
        () => ctx.drawImage(this.darkSubtractedCanvas!, dx, dy, dw, dh),
        () => ctx.drawImage(this.flatCalibratedCanvas!, dx, dy, dw, dh),
        'Sin Flat (viñeteo y mota)',
        '÷ Master Flat normalizado',
        '#64d2ff',
      )
      if (this.data) this.drawFlatProfileOverlay(ctx, dx, dy, dw, dh, 1 - state.wipe)
      return
    }

    // Sweeping Cyan Optical Flattening Wave
    this.drawSensorFrame(ctx, dx, dy, dw, dh, 'CORRECCIÓN ÓPTICA · (LIGHT − DARK) ÷ MASTER FLAT')
    const duration = 2200
    let progress = 1
    if (this.sweepKind === 'flat' && this.sweepStartMs > 0) {
      progress = Math.min(1, (now - this.sweepStartMs) / duration)
      if (progress >= 1) {
        this.sweepStartMs = -1
        this.sweepKind = null
      }
    }

    const splitX = dx + dw * progress
    ctx.drawImage(this.darkSubtractedCanvas!, dx, dy, dw, dh)

    if (progress < 1) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(splitX, dy, dx + dw - splitX, dh)
      ctx.clip()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = 0.24
      ctx.drawImage(this.masterFlatCanvas!, dx, dy, dw, dh)
      ctx.restore()
    }

    ctx.save()
    ctx.beginPath()
    ctx.rect(dx, dy, Math.max(0, splitX - dx), dh)
    ctx.clip()
    ctx.drawImage(this.flatCalibratedCanvas!, dx, dy, dw, dh)
    ctx.restore()

    if (progress < 1) {
      if (this.data && progress >= this.data.dustMote.u && !this.triggeredHotPixels.has(999)) {
        this.triggeredHotPixels.add(999)
        this.sparks.push({
          u: this.data.dustMote.u,
          v: this.data.dustMote.v,
          bornMs: now,
          color: '#6ce2ff',
        })
      }
      const beamGrad = ctx.createLinearGradient(splitX - 42, 0, splitX + 12, 0)
      beamGrad.addColorStop(0, 'rgba(100, 210, 255, 0)')
      beamGrad.addColorStop(0.75, 'rgba(100, 210, 255, 0.5)')
      beamGrad.addColorStop(1, 'rgba(220, 248, 255, 0.96)')
      ctx.fillStyle = beamGrad
      ctx.fillRect(splitX - 42, dy, 54, dh)
    }

    this.drawSparks(ctx, dx, dy, dw, dh, now)
    if (this.data) this.drawFlatProfileOverlay(ctx, dx, dy, dw, dh, progress)
  }

  private renderColor(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
    now: number,
  ) {
    const label =
      state.colorChannel === 'split3'
        ? 'TRES FILTROS SEPARADOS · ROJO (R) | VERDE (G) | AZUL (B)'
        : state.colorChannel === 'RGB'
          ? 'CANALES COMBINADOS · COLOR REAL RGB'
          : `FILTRO AISLADO · CANAL ${state.colorChannel}`
    this.drawSensorFrame(ctx, dx, dy, dw, dh, label)

    // Smooth 2D transition between 3 vertical R|G|B strips and full combined RGB color!
    let mergeFactor = state.colorChannel === 'RGB' ? 1 : 0
    if (
      (state.colorChannel === 'RGB' || state.colorChannel === 'split3') &&
      this.rgbMergeStartMs > 0
    ) {
      const t = Math.max(0, Math.min(1, (now - this.rgbMergeStartMs) / 1450))
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      mergeFactor = this.rgbMergeDirection === 'merge' ? ease : 1 - ease
      if (t >= 1) this.rgbMergeStartMs = -1
    }

    if (state.colorChannel === 'split3' || (state.colorChannel === 'RGB' && mergeFactor < 0.999)) {
      // Draw 3 equal vertical bands (R | G | B) that smoothly expand across the full frame & fuse additively into RGB!
      const colW = dw / 3
      ctx.save()
      ctx.fillStyle = '#05070c'
      ctx.fillRect(dx, dy, dw, dh)

      const bands: {
        ch: 'R' | 'G' | 'B'
        colIdx: number
        title: string
        color: string
        canvas: HTMLCanvasElement
      }[] = [
        { ch: 'R', colIdx: 0, title: 'FILTRO ROJO · R', color: '#ff647c', canvas: this.channelTintedCanvases.R! },
        { ch: 'G', colIdx: 1, title: 'FILTRO VERDE · G', color: '#42ea9e', canvas: this.channelTintedCanvases.G! },
        { ch: 'B', colIdx: 2, title: 'FILTRO AZUL · B', color: '#58b0ff', canvas: this.channelTintedCanvases.B! },
      ]

      // When mergeFactor = 0 -> each channel is clipped strictly to its vertical third.
      // As mergeFactor -> 1 -> each channel's clip expands to cover [dx, dx + dw] and blends additively!
      ctx.globalCompositeOperation = 'lighter'
      for (const band of bands) {
        const startLeft = dx + band.colIdx * colW
        const startRight = startLeft + colW
        const clipLeft = startLeft * (1 - mergeFactor) + dx * mergeFactor
        const clipRight = startRight * (1 - mergeFactor) + (dx + dw) * mergeFactor

        ctx.save()
        ctx.beginPath()
        ctx.rect(clipLeft, dy, Math.max(0, clipRight - clipLeft), dh)
        ctx.clip()
        ctx.drawImage(band.canvas, dx, dy, dw, dh)
        ctx.restore()
      }

      // Crossfade gently into the exact balanced rgbBaseCanvas near the end of the merge
      if (mergeFactor > 0.55) {
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = (mergeFactor - 0.55) / 0.45
        ctx.drawImage(this.rgbBaseCanvas!, dx, dy, dw, dh)
        ctx.globalAlpha = 1
      }

      // Vertical divider lines & top channel badges (fade out smoothly as channels merge)
      const chromeAlpha = Math.max(0, 1 - mergeFactor * 1.65)
      if (chromeAlpha > 0.02) {
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = chromeAlpha

        // Optional sequential pulse sweep across R -> G -> B when Rodrigo says "separar esas tres capas"
        let activeHighlight = -1
        if (this.rgbHighlightStartMs > 0) {
          const age = now - this.rgbHighlightStartMs
          if (age < 2400) activeHighlight = Math.floor(age / 800)
          else this.rgbHighlightStartMs = -1
        }

        for (const band of bands) {
          const bx = dx + band.colIdx * colW
          // Subtle glowing top bar for each filter column
          ctx.fillStyle = band.color
          ctx.fillRect(bx + 1, dy, colW - 2, activeHighlight === band.colIdx ? 4.5 : 2.5)

          if (activeHighlight === band.colIdx) {
            ctx.strokeStyle = band.color
            ctx.lineWidth = 2.2
            ctx.strokeRect(bx + 2, dy + 2, colW - 4, dh - 4)
          }

          // Clean pill badge centered at the top of each vertical column
          ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace'
          const tw = ctx.measureText(band.title).width + 18
          const px = bx + (colW - tw) / 2
          const py = dy + 14
          ctx.fillStyle = 'rgba(5, 9, 16, 0.88)'
          ctx.strokeStyle = band.color
          ctx.lineWidth = 1.1
          ctx.beginPath()
          ctx.roundRect(px, py, tw, 23, 999)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = band.color
          ctx.textAlign = 'center'
          ctx.fillText(band.title, bx + colW / 2, py + 15)
        }

        // Crisp vertical separators between the 3 columns
        ctx.strokeStyle = 'rgba(220, 232, 245, 0.42)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(dx + colW, dy)
        ctx.lineTo(dx + colW, dy + dh)
        ctx.moveTo(dx + colW * 2, dy)
        ctx.lineTo(dx + colW * 2, dy + dh)
        ctx.stroke()
      }

      ctx.restore()
    } else if (state.colorChannel === 'RGB') {
      ctx.drawImage(this.rgbBaseCanvas!, dx, dy, dw, dh)
    } else {
      ctx.drawImage(this.channelTintedCanvases[state.colorChannel]!, dx, dy, dw, dh)
    }

    // Draw Bayer probe reticle (only when in merged RGB or single isolated channel)
    if (state.colorChannel !== 'split3') {
      const px = dx + state.probeU * dw
      const py = dy + state.probeV * dh
      ctx.save()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(px, py, 12, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(240, 192, 120, 0.85)'
      ctx.beginPath()
      ctx.moveTo(px - 19, py)
      ctx.lineTo(px - 7, py)
      ctx.moveTo(px + 7, py)
      ctx.lineTo(px + 19, py)
      ctx.moveTo(px, py - 19)
      ctx.lineTo(px, py - 7)
      ctx.moveTo(px, py + 7)
      ctx.lineTo(px, py + 19)
      ctx.stroke()
      ctx.restore()
    }
  }

  private renderRevelado(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
  ) {
    this.updateFinishing(state.stretchStrength, state.denoiseColor, state.detailContrast)

    // For maximum crispness on Retina displays when high-res finishing is active,
    // blend the full-resolution reference image smoothly at full detail!
    const drawFinal = () => {
      ctx.drawImage(this.stretchedCanvas!, dx, dy, dw, dh)
      if (this.referenceImage && state.stretchStrength > 35 && state.denoiseColor > 35 && state.detailContrast > 20) {
        const hiResAlpha =
          Math.min(1, (state.stretchStrength - 35) / 55) *
          Math.min(1, (state.denoiseColor - 35) / 55) *
          Math.min(1, (state.detailContrast - 20) / 70) *
          0.78
        if (hiResAlpha > 0.02) {
          ctx.save()
          ctx.globalAlpha = hiResAlpha
          // Slight natural luminance balance so high-res photo looks rich, crisp & stars stay elegant white
          ctx.filter = `contrast(${(1.04 + (state.detailContrast / 100) * 0.08).toFixed(2)}) saturate(0.92)`
          ctx.drawImage(this.referenceImage, dx, dy, dw, dh)
          ctx.restore()
        }
      }
    }

    this.drawSensorFrame(
      ctx,
      dx,
      dy,
      dw,
      dh,
      `FINALIZACIÓN · HISTOGRAMA ${Math.round(state.stretchStrength)}% · LIMPIEZA ${Math.round(state.denoiseColor)}% · DETALLE ${Math.round(state.detailContrast)}%`,
    )

    if (state.finalCompare === 'none') {
      drawFinal()
      return
    }

    const leftMap: Record<Exclude<FinalCompareMode, 'none'>, { canvas: HTMLCanvasElement; label: string }> = {
      ocular: { canvas: this.ocularCanvas!, label: 'Vista por el ocular' },
      light: { canvas: this.lightCanvas!, label: '1 light sin calibrar' },
      linear: { canvas: this.rgbLinearCanvas!, label: 'Imagen sin procesar' },
    }
    const leftEntry = leftMap[state.finalCompare]
    this.drawSplitComparison(
      ctx,
      dx,
      dy,
      dw,
      dh,
      state.wipe,
      () => ctx.drawImage(leftEntry.canvas, dx, dy, dw, dh),
      drawFinal,
      leftEntry.label,
      'Resultado final',
      '#f0c078',
    )
  }

  private drawSensorFrame(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    tag: string,
  ) {
    ctx.save()
    ctx.fillStyle = '#06090e'
    ctx.fillRect(dx, dy, dw, dh)
    // Corner technical brackets
    const L = 14
    ctx.strokeStyle = 'rgba(240, 192, 120, 0.55)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(dx - 4, dy + L)
    ctx.lineTo(dx - 4, dy - 4)
    ctx.lineTo(dx + L, dy - 4)
    ctx.moveTo(dx + dw - L, dy - 4)
    ctx.lineTo(dx + dw + 4, dy - 4)
    ctx.lineTo(dx + dw + 4, dy + L)
    ctx.moveTo(dx - 4, dy + dh - L)
    ctx.lineTo(dx - 4, dy + dh + 4)
    ctx.lineTo(dx + L, dy + dh + 4)
    ctx.moveTo(dx + dw - L, dy + dh + 4)
    ctx.lineTo(dx + dw + 4, dy + dh + 4)
    ctx.lineTo(dx + dw + 4, dy + dh - L)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(150, 178, 206, 0.22)'
    ctx.lineWidth = 1
    ctx.strokeRect(dx, dy, dw, dh)

    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = 'rgba(220, 200, 162, 0.86)'
    ctx.textAlign = 'left'
    ctx.fillText(tag, dx + 2, dy - 9)
    ctx.restore()
  }

  private drawSplitComparison(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    wipe: number,
    drawLeft: () => void,
    drawRight: () => void,
    leftLabel: string,
    rightLabel: string,
    accent: string,
  ) {
    const splitX = dx + dw * wipe

    // Right image full
    drawRight()

    // Left image clipped
    ctx.save()
    ctx.beginPath()
    ctx.rect(dx, dy, Math.max(0, splitX - dx), dh)
    ctx.clip()
    drawLeft()
    ctx.restore()

    // Luminous vertical divider
    ctx.save()
    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.shadowColor = accent
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.moveTo(splitX, dy)
    ctx.lineTo(splitX, dy + dh)
    ctx.stroke()
    ctx.shadowBlur = 0

    // Center drag knob
    const ky = dy + dh / 2
    ctx.fillStyle = '#0d131c'
    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(splitX, ky, 15, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    // Left/Right chevrons inside knob
    ctx.strokeStyle = '#fff5e4'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(splitX - 3, ky - 4)
    ctx.lineTo(splitX - 7, ky)
    ctx.lineTo(splitX - 3, ky + 4)
    ctx.moveTo(splitX + 3, ky - 4)
    ctx.lineTo(splitX + 7, ky)
    ctx.lineTo(splitX + 3, ky + 4)
    ctx.stroke()

    // Pill badges
    const drawPill = (text: string, x: number, align: 'left' | 'right') => {
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace'
      const tw = ctx.measureText(text).width + 18
      const px = align === 'left' ? x : x - tw
      const py = dy + 12
      ctx.fillStyle = 'rgba(7, 11, 18, 0.82)'
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(px, py, tw, 24, 999)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#eef4fa'
      ctx.textAlign = 'left'
      ctx.fillText(text, px + 9, py + 15.5)
    }

    if (wipe > 0.12) drawPill(leftLabel, dx + 12, 'left')
    if (wipe < 0.88) drawPill(rightLabel, dx + dw - 12, 'right')
    ctx.restore()
  }

  private drawFlatProfileOverlay(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    correctedBlend: number,
  ) {
    if (!this.data) return
    const { flatProfileBefore, flatProfileAfter, dustMote } = this.data
    const bins = flatProfileBefore.length
    const dustY = dy + dustMote.v * dh

    ctx.save()
    // Dashed scanline across the dust mote row
    ctx.strokeStyle = 'rgba(100, 210, 255, 0.35)'
    ctx.setLineDash([4, 5])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(dx, dustY)
    ctx.lineTo(dx + dw, dustY)
    ctx.stroke()
    ctx.setLineDash([])

    // Compact profile strip at bottom of viewport
    const boxH = 54
    const boxY = dy + dh - boxH - 10
    const boxX = dx + 12
    const boxW = dw - 24

    ctx.fillStyle = 'rgba(6, 11, 18, 0.78)'
    ctx.strokeStyle = 'rgba(100, 210, 255, 0.3)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(boxX, boxY, boxW, boxH, 8)
    ctx.fill()
    ctx.stroke()

    // Ideal flat 100% line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(boxX + 8, boxY + 14)
    ctx.lineTo(boxX + boxW - 8, boxY + 14)
    ctx.stroke()
    ctx.setLineDash([])

    // Draw interpolated 1D profile curve
    ctx.strokeStyle = correctedBlend > 0.5 ? '#7cf2d0' : '#64d2ff'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i < bins; i++) {
      const val =
        flatProfileBefore[i] * (1 - correctedBlend) + flatProfileAfter[i] * correctedBlend
      const px = boxX + 8 + (i / (bins - 1)) * (boxW - 16)
      const py = boxY + boxH - 8 - Math.max(0, Math.min(1.12, val)) * (boxH - 22)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()

    ctx.font = '600 9.5px ui-monospace, monospace'
    ctx.fillStyle = '#a8e6ff'
    ctx.textAlign = 'left'
    ctx.fillText(
      correctedBlend > 0.5
        ? 'PERFIL ÓPTICO CORREGIDO (ILUMINACIÓN UNIFORME)'
        : 'PERFIL DE LUZ DEL FLAT · CAÍDA EN ESQUINAS Y MOTA DE POLVO',
      boxX + 10,
      boxY + 11,
    )
    ctx.restore()
  }

  private drawDefectCallouts(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    now: number,
    sourceCanvas: HTMLCanvasElement,
    flags: { hot?: boolean; ampGlow?: boolean; dust?: boolean; vignette?: boolean },
  ) {
    if (!this.data) return
    const pulse = 1 + 0.12 * Math.sin(now * 0.0045)
    ctx.save()

    /** Draws a target reticle connected to an unmistakable zoomed-in circular inset loupe + title & subtitle */
    const zoomPin = (
      u: number,
      v: number,
      loupeOffsetX: number,
      loupeOffsetY: number,
      zoomFactor: number,
      title: string,
      subtitle: string,
      color: string,
      ringRadius = 11,
    ) => {
      const tx = dx + u * dw
      const ty = dy + v * dh
      const lr = 30
      const lx = Math.max(dx + lr + 14, Math.min(dx + dw - lr - 14, tx + loupeOffsetX))
      const ly = Math.max(dy + lr + 22, Math.min(dy + dh - lr - 34, ty + loupeOffsetY))

      // Target highlight ring on actual defect
      ctx.strokeStyle = color
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(tx, ty, ringRadius * pulse, 0, Math.PI * 2)
      ctx.stroke()

      // Connector line from target ring edge to zoomed loupe edge
      const ang = Math.atan2(ly - ty, lx - tx)
      ctx.strokeStyle = color
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(tx + Math.cos(ang) * (ringRadius + 2), ty + Math.sin(ang) * (ringRadius + 2))
      ctx.lineTo(lx - Math.cos(ang) * (lr + 2), ly - Math.sin(ang) * (lr + 2))
      ctx.stroke()

      // Zoomed circular inset showing the defect clearly at high magnification
      ctx.save()
      ctx.beginPath()
      ctx.arc(lx, ly, lr, 0, Math.PI * 2)
      ctx.clip()
      const srcW = (lr * 2) / zoomFactor * (sourceCanvas.width / dw)
      const srcH = (lr * 2) / zoomFactor * (sourceCanvas.height / dh)
      const srcX = u * sourceCanvas.width - srcW / 2
      const srcY = v * sourceCanvas.height - srcH / 2
      ctx.imageSmoothingEnabled = zoomFactor < 4
      ctx.drawImage(sourceCanvas, srcX, srcY, srcW, srcH, lx - lr, ly - lr, lr * 2, lr * 2)
      // Subtle center crosshair inside inset
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(lx - 8, ly)
      ctx.lineTo(lx - 3, ly)
      ctx.moveTo(lx + 3, ly)
      ctx.lineTo(lx + 8, ly)
      ctx.moveTo(lx, ly - 8)
      ctx.lineTo(lx, ly - 3)
      ctx.moveTo(lx, ly + 3)
      ctx.lineTo(lx, ly + 8)
      ctx.stroke()
      ctx.restore()

      // Glowing loupe border
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.shadowColor = 'rgba(0,0,0,0.8)'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(lx, ly, lr, 0, Math.PI * 2)
      ctx.stroke()
      ctx.shadowBlur = 0

      // Zoom factor badge on top edge of loupe
      const zTag = `${zoomFactor}×`
      ctx.font = '700 9px ui-monospace, monospace'
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.roundRect(lx - 13, ly - lr - 8, 26, 14, 7)
      ctx.fill()
      ctx.fillStyle = '#090d14'
      ctx.textAlign = 'center'
      ctx.fillText(zTag, lx, ly - lr + 2)

      // Label pill below loupe
      ctx.font = '700 10.5px ui-monospace, monospace'
      const w1 = ctx.measureText(title).width
      ctx.font = '500 10px DM Sans, system-ui, sans-serif'
      const w2 = ctx.measureText(subtitle).width
      const bw = Math.max(w1, w2) + 18
      const bx = Math.max(dx + 8, Math.min(dx + dw - bw - 8, lx - bw / 2))
      const by = ly + lr + 7

      ctx.fillStyle = 'rgba(6, 10, 17, 0.92)'
      ctx.strokeStyle = color
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.roundRect(bx, by, bw, 32, 6)
      ctx.fill()
      ctx.stroke()

      ctx.font = '700 10px ui-monospace, monospace'
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.fillText(title, bx + bw / 2, by + 13)
      ctx.font = '500 10px DM Sans, system-ui, sans-serif'
      ctx.fillStyle = '#d7e2ee'
      ctx.fillText(subtitle, bx + bw / 2, by + 25.5)
    }

    if (flags.hot && this.data.hotPixels.length > 0) {
      const hp = this.data.hotPixels[0]
      zoomPin(hp.u, hp.v, -95, -52, 6, 'PÍXEL CALIENTE', 'Calor del sensor · se borra con Dark', '#ff7659', 10)
    }

    if (flags.ampGlow) {
      // Curved bracket around the glowing right-edge CMOS amp glow
      const gx = dx + dw * 0.95
      const gy = dy + this.data.ampGlowCenter.v * dh
      ctx.strokeStyle = 'rgba(255, 118, 89, 0.85)'
      ctx.lineWidth = 1.6
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.arc(dx + dw, gy, dw * 0.14, Math.PI * 0.62, Math.PI * 1.38)
      ctx.stroke()
      ctx.setLineDash([])

      const title = 'RESPLANDOR TÉRMICO (AMP GLOW)'
      const sub = 'Calor electrónico · desaparece con Dark'
      ctx.font = '700 9.5px ui-monospace, monospace'
      const bw = Math.max(ctx.measureText(title).width, 190) + 18
      const bx = gx - bw - 44
      const by = gy + dh * 0.16
      ctx.strokeStyle = '#ff7659'
      ctx.beginPath()
      ctx.moveTo(dx + dw * 0.87, gy + dh * 0.05)
      ctx.lineTo(bx + bw / 2, by)
      ctx.stroke()

      ctx.fillStyle = 'rgba(6, 10, 17, 0.92)'
      ctx.beginPath()
      ctx.roundRect(bx, by, bw, 32, 6)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#ff8e74'
      ctx.textAlign = 'center'
      ctx.fillText(title, bx + bw / 2, by + 13)
      ctx.font = '500 10px DM Sans, system-ui, sans-serif'
      ctx.fillStyle = '#d7e2ee'
      ctx.fillText(sub, bx + bw / 2, by + 25.5)
    }

    if (flags.dust) {
      zoomPin(
        this.data.dustMote.u,
        this.data.dustMote.v,
        96,
        -68,
        3,
        'MOTA DE POLVO',
        'Sombra circular · se borra con Flat',
        '#64d2ff',
        18,
      )
    }

    if (flags.vignette) {
      // Bold curved corner vignette contour in the bottom-left darkened corner
      const cx = dx + dw * 0.02
      const cy = dy + dh * 0.98
      ctx.strokeStyle = 'rgba(240, 192, 120, 0.82)'
      ctx.lineWidth = 1.8
      ctx.setLineDash([5, 4])
      ctx.beginPath()
      ctx.arc(cx, cy, dw * 0.16, -Math.PI * 0.48, -0.04)
      ctx.stroke()
      ctx.setLineDash([])

      const title = 'VIÑETEO ÓPTICO'
      const sub = 'Esquinas oscuras · se corrige con Flat'
      const bw = 204
      const bx = dx + dw * 0.13
      const by = dy + dh * 0.84
      ctx.fillStyle = 'rgba(6, 10, 17, 0.92)'
      ctx.strokeStyle = '#f0c078'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.roundRect(bx, by, bw, 32, 6)
      ctx.fill()
      ctx.stroke()
      ctx.font = '700 10px ui-monospace, monospace'
      ctx.fillStyle = '#f0c078'
      ctx.textAlign = 'center'
      ctx.fillText(title, bx + bw / 2, by + 13)
      ctx.font = '500 10px DM Sans, system-ui, sans-serif'
      ctx.fillStyle = '#d7e2ee'
      ctx.fillText(sub, bx + bw / 2, by + 25.5)
    }

    ctx.restore()
  }

  private drawCalibrationBurstOverlay(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    now: number,
  ) {
    const burst = this.calibBurst
    if (!burst) return
    const elapsed = Math.max(0, now - burst.startMs)
    const holdAfter = 900
    if (elapsed > burst.durationMs + holdAfter) {
      this.calibBurst = null
      return
    }

    const p = Math.min(1, elapsed / burst.durationMs)
    const fadeOut = elapsed > burst.durationMs ? 1 - (elapsed - burst.durationMs) / holdAfter : 1
    const shotNum = Math.max(1, Math.min(burst.totalShots, Math.ceil(p * burst.totalShots)))

    const srcCanvas =
      burst.kind === 'dark'
        ? this.masterDarkCanvas
        : burst.kind === 'flat'
          ? this.masterFlatCanvas
          : this.masterBiasCanvas
    if (!srcCanvas) return

    const accent =
      burst.kind === 'dark' ? '#ff7659' : burst.kind === 'flat' ? '#64d2ff' : '#b794ff'
    const labelName =
      burst.kind === 'dark' ? 'DARK' : burst.kind === 'flat' ? 'FLAT' : 'BIAS'

    // Show a crisp fanned stack of captured frames flying into a Master Deck in upper-right!
    const deckW = Math.min(176, dw * 0.28)
    const deckH = deckW * (srcCanvas.height / srcCanvas.width)
    const deckX = dx + dw - deckW - 22
    const deckY = dy + 22

    ctx.save()
    ctx.globalAlpha = fadeOut

    // Draw accumulated stack thickness cards underneath
    const visibleLayers = Math.min(6, Math.ceil(p * 6))
    for (let k = visibleLayers; k >= 1; k--) {
      ctx.fillStyle = '#090e16'
      ctx.strokeStyle = accent
      ctx.globalAlpha = fadeOut * (0.28 + (1 - k / 7) * 0.45)
      ctx.lineWidth = 1.2
      ctx.fillRect(deckX - k * 3.5, deckY + k * 3.5, deckW, deckH)
      ctx.strokeRect(deckX - k * 3.5, deckY + k * 3.5, deckW, deckH)
    }

    // Current accumulated deck top preview
    ctx.globalAlpha = fadeOut * 0.96
    ctx.drawImage(srcCanvas, deckX, deckY, deckW, deckH)
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.8
    ctx.strokeRect(deckX, deckY, deckW, deckH)

    // Animated incoming frame flying in every ~360ms while capturing!
    if (p < 1) {
      const cycleMs = burst.kind === 'bias' ? 240 : 380
      const localT = (elapsed % cycleMs) / cycleMs
      const ease = 1 - Math.pow(1 - localT, 3)
      const flyX = deckX + (1 - ease) * 68
      const flyY = deckY - (1 - ease) * 44
      const flyRot = (1 - ease) * 0.16
      ctx.save()
      ctx.translate(flyX + deckW / 2, flyY + deckH / 2)
      ctx.rotate(flyRot)
      ctx.globalAlpha = fadeOut * (0.85 * (1 - localT * 0.3))
      ctx.drawImage(srcCanvas, -deckW / 2, -deckH / 2, deckW, deckH)
      // Subtle shutter flash on arrival
      if (localT < 0.25) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(1 - localT / 0.25) * 0.45})`
        ctx.fillRect(-deckW / 2, -deckH / 2, deckW, deckH)
      }
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.4
      ctx.strokeRect(-deckW / 2, -deckH / 2, deckW, deckH)
      ctx.restore()
    }

    // Telemetry pill right underneath the flying stack deck
    const statusText =
      p >= 1
        ? `✓ MASTER ${labelName} (${burst.totalShots} TOMAS)`
        : `📷 CAPTURANDO ${labelName} ${shotNum} / ${burst.totalShots}`
    ctx.font = '700 10px ui-monospace, monospace'
    const pillW = Math.max(deckW, ctx.measureText(statusText).width + 18)
    const pillX = deckX + deckW - pillW
    const pillY = deckY + deckH + 12

    ctx.globalAlpha = fadeOut
    ctx.fillStyle = 'rgba(6, 11, 19, 0.94)'
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.roundRect(pillX, pillY, pillW, 24, 6)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#f5f9ff'
    ctx.textAlign = 'center'
    ctx.fillText(statusText, pillX + pillW / 2, pillY + 15.5)

    // Mini progress bar inside pill
    ctx.fillStyle = accent
    ctx.fillRect(pillX + 3, pillY + 21, (pillW - 6) * p, 2)
    ctx.restore()
  }

  private drawSparks(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    now: number,
  ) {
    const alive: Spark[] = []
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const s of this.sparks) {
      const age = now - s.bornMs
      if (age > 600) continue
      alive.push(s)
      const p = age / 600
      const x = dx + s.u * dw
      const y = dy + s.v * dh
      ctx.strokeStyle = s.color
      ctx.globalAlpha = 1 - p
      ctx.lineWidth = 2 * (1 - p)
      ctx.beginPath()
      ctx.arc(x, y, 4 + p * 22, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
    this.sparks = alive
  }

  private drawLoupe(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    state: StageState,
  ) {
    if (!this.data) return
    const radius = 64
    const cx = dx + state.loupeU * dw
    const cy = dy + state.loupeV * dh

    // Clamp display position slightly inside canvas so loupe stays readable
    const drawX = Math.max(dx + radius + 8, Math.min(dx + dw - radius - 8, cx))
    const drawY = Math.max(dy + radius + 8, Math.min(dy + dh - radius - 8, cy - 18))

    ctx.save()
    ctx.beginPath()
    ctx.arc(drawX, drawY, radius, 0, Math.PI * 2)
    ctx.clip()

    if (state.stage === 'color') {
      // Render true magnified 6x6 Bayer RGGB micro-mosaic grid!
      const gridN = 6
      const cellPx = (radius * 2) / gridN
      const baseX = Math.max(0, Math.min(this.data.width - gridN, 2 * Math.floor((state.loupeU * this.data.width - gridN / 2) / 2)))
      const baseY = Math.max(0, Math.min(this.data.height - gridN, 2 * Math.floor((state.loupeV * this.data.height - gridN / 2) / 2)))
      for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
          const sx = baseX + gx
          const sy = baseY + gy
          const v = this.data.flatCalibrated64[sy * this.data.width + sx]
          const norm = stretch(v, 9)
          const fi = (sx % 2) + (sy % 2) // 0=R, 1=G, 2=B
          const r = fi === 0 ? Math.round(40 + 215 * norm) : 12
          const g = fi === 1 ? Math.round(40 + 215 * norm) : 12
          const b = fi === 2 ? Math.round(40 + 215 * norm) : 16
          const px = drawX - radius + gx * cellPx
          const py = drawY - radius + gy * cellPx
          ctx.fillStyle = `rgb(${r},${g},${b})`
          ctx.fillRect(px, py, cellPx, cellPx)
          ctx.strokeStyle = 'rgba(0,0,0,0.55)'
          ctx.lineWidth = 1
          ctx.strokeRect(px, py, cellPx, cellPx)
          ctx.font = '700 8px ui-monospace, monospace'
          ctx.fillStyle = 'rgba(255,255,255,0.72)'
          ctx.textAlign = 'center'
          ctx.fillText(fi === 0 ? 'R' : fi === 1 ? 'G' : 'B', px + cellPx / 2, py + cellPx / 2 + 3)
        }
      }
    } else {
      // 4× optical magnifier of active stage canvas
      let source: HTMLCanvasElement = this.lightCanvas!
      if (state.stage === 'apilado') source = this.rawStackCanvases.get(64)!
      else if (state.stage === 'darks') source = state.darkMode === 'master' ? this.masterDarkCanvas! : this.darkSubtractedCanvas!
      else if (state.stage === 'flats') source = state.flatMode === 'flat' ? this.masterFlatCanvas! : this.flatCalibratedCanvas!
      else if (state.stage === 'revelado') source = this.stretchedCanvas!

      const zoom = 4
      const srcW = (radius * 2) / zoom * (source.width / dw)
      const srcH = (radius * 2) / zoom * (source.height / dh)
      const srcX = state.loupeU * source.width - srcW / 2
      const srcY = state.loupeV * source.height - srcH / 2
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(source, srcX, srcY, srcW, srcH, drawX - radius, drawY - radius, radius * 2, radius * 2)
    }
    ctx.restore()

    // Loupe ring & label
    ctx.save()
    ctx.strokeStyle = state.stage === 'color' ? '#ffffff' : '#f0c078'
    ctx.lineWidth = 2.2
    ctx.shadowColor = 'rgba(0,0,0,0.75)'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(drawX, drawY, radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.shadowBlur = 0

    ctx.font = '600 9.5px ui-monospace, monospace'
    const tag = state.stage === 'color' ? 'LUPA BAYER RGGB' : 'LUPA 4×'
    const tw = ctx.measureText(tag).width + 12
    ctx.fillStyle = 'rgba(7, 11, 18, 0.88)'
    ctx.beginPath()
    ctx.roundRect(drawX - tw / 2, drawY + radius - 10, tw, 18, 9)
    ctx.fill()
    ctx.fillStyle = '#f0c078'
    ctx.textAlign = 'center'
    ctx.fillText(tag, drawX, drawY + radius + 2)
    ctx.restore()
  }

  private formatIntegration(frames: number): string {
    const sec = frames * 30
    const min = Math.floor(sec / 60)
    const rem = sec % 60
    if (min && rem) return `${min} min 30 s`
    if (min) return `${min} min`
    return `${rem} s`
  }
}

export { FLAT_LEVEL }
