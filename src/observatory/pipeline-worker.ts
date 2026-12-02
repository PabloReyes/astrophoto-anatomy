import {
  demosaic,
  FLAT_LEVEL,
  READ,
  stretch,
  WHITE,
  filterIndex,
  type Detector,
  type FrameType,
} from '../science/darkroom.ts'
import { poisson, randomGenerator } from '../science/stacking.ts'
import type { TargetKind } from './targets.ts'

export const STACK_STOPS = [1, 2, 4, 8, 16, 32, 64] as const
export type StackStop = (typeof STACK_STOPS)[number]

/** Realistic night-sky glow so optical vignetting & dust donuts are clearly visible before flat calibration */
export const OBS_SKY_BG = 7.2

export interface HotPixel {
  x: number
  y: number
  u: number
  v: number
  value: number
}

export interface PipelineInitMessage {
  width: number
  height: number
  pixels: Uint8ClampedArray
  shotSeed: number
  targetKind?: TargetKind
}

export interface PipelineProgressMessage {
  type: 'progress'
  framesDone: number
  totalFrames: number
}

export interface PipelineReadyMessage {
  type: 'ready'
  width: number
  height: number
  ocular: Uint8ClampedArray
  singleLight: Float32Array
  /** 6 distinct individual noisy 30s lights for instant shot-to-shot noise inspection */
  lightBurst: Float32Array[]
  rawStacks: Record<number, Float32Array>
  cardThumbs: Uint8ClampedArray[]
  cardWidth: number
  cardHeight: number
  darkSingle: Float32Array
  masterDark: Float32Array
  flatSingle: Float32Array
  masterFlat: Float32Array
  biasSingle: Float32Array
  masterBias: Float32Array
  /** 64-frame mean after subtracting Master Dark (still has F*(S+B) vignetting + dust!) */
  darkSubtracted64: Float32Array
  /** 64-frame mean after dividing by Master Flat (still has S+B uniform sky for seamless Flat sweep!) */
  flatLeveled64: Float32Array
  /** 64-frame fully calibrated S = (raw - dark)/flat - B (for RGB & stretch) */
  flatCalibrated64: Float32Array
  calibratedSingle: Float32Array
  rgbLinear: Float32Array
  flatProfileBefore: Float32Array
  flatProfileAfter: Float32Array
  dustMote: { u: number; v: number }
  dustMoteSecondary: { u: number; v: number }
  ampGlowCenter: { u: number; v: number }
  hotPixels: HotPixel[]
}

/**
 * Out-of-focus optical dust donut profile (dark ring + darkened core,
 * just like a dust speck sitting on a filter or sensor cover glass).
 */
function dustDonutAttenuation(
  u: number,
  v: number,
  du: number,
  dv: number,
  radius: number,
  depth: number,
  aspect: number,
  elongation = 1.0,
) {
  const dx = (u - du) * elongation
  const dy = (v - dv) * aspect
  const r = Math.hypot(dx, dy) / radius
  if (r > 2.0) return 1
  // Realistic diffraction-softened out-of-focus dust shadow (darker outer ring + soft core)
  const disk = Math.exp(-Math.pow(r, 3.2) * 1.35)
  const ring = Math.exp(-Math.pow((r - 0.74) / 0.28, 2))
  const shadow = Math.min(1, 0.50 * disk + 0.52 * ring)
  return 1 - depth * shadow
}

/**
 * Builds an observatory CMOS detector with physically authentic, beginner-legible
 * optical & thermal artifacts:
 * - Strong optical vignetting at the corners
 * - Two classic out-of-focus dust donuts (main near upper nebula field + secondary)
 * - CMOS amplifier glow (amp glow) radiating from the right edge
 * - Crisp, unmistakably visible hot pixels (including slight blooming on the hottest sites)
 * - Realistic subtle horizontal CMOS bias readout pattern (no artificial jail-bar stripes)
 */
function buildObservatoryDetector(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  targetKind: TargetKind = 'nebula',
): { camera: Detector; hotPixels: HotPixel[]; dustMote: { u: number; v: number }; dustMoteSecondary: { u: number; v: number }; ampGlowCenter: { u: number; v: number } } {
  const size = width * height
  const source = new Float32Array(size)
  const bias = new Float32Array(size)
  const dark = new Float32Array(size)
  const flat = new Float32Array(size)
  const aspect = height / width

  const dustMote = { u: 0.63, v: 0.36 }
  const dustMoteSecondary = { u: 0.27, v: 0.67 }
  const ampGlowCenter = { u: 0.99, v: 0.45 }

  // Row-wise subtle CMOS readout bias pattern + pixel-to-pixel PRNU micro-texture
  const biasRnd = randomGenerator(90421)
  const prnuRnd = randomGenerator(55109)
  const rowBias = new Float32Array(height)
  for (let y = 0; y < height; y++) {
    rowBias[y] = (biasRnd() - 0.5) * 1.6 + 0.55 * Math.sin(y * 0.23)
  }

  for (let i = 0; i < size; i++) {
    const x = i % width
    const y = Math.floor(i / width)
    const u = x / width
    const v = y / height
    const channel = filterIndex(x, y)

    source[i] = WHITE * (pixels[4 * i + channel] / 255) ** 1.55

    // 1. Realistic optical vignetting (slight off-center optical axis tilt, smooth falloff to corners)
    const rx = (u - 0.485) / 0.55
    const ry = (v - 0.515) / 0.54
    const r2 = rx * rx + ry * ry
    const vig = Math.max(0.24, 1 - 0.54 * Math.pow(Math.min(1.42, r2), 1.22))

    // 2. Realistic set of dust motes at different optical depths (main + secondary + 3 faint specks)
    const d1 = dustDonutAttenuation(u, v, dustMote.u, dustMote.v, 0.055, 0.54, aspect, 1.04)
    const d2 = dustDonutAttenuation(u, v, dustMoteSecondary.u, dustMoteSecondary.v, 0.042, 0.44, aspect, 0.96)
    const d3 = dustDonutAttenuation(u, v, 0.21, 0.29, 0.028, 0.26, aspect, 1.02)
    const d4 = dustDonutAttenuation(u, v, 0.79, 0.68, 0.036, 0.30, aspect, 0.98)
    const d5 = dustDonutAttenuation(u, v, 0.44, 0.79, 0.022, 0.22, aspect, 1.05)

    // Subtle real CMOS pixel-response non-uniformity (PRNU ±1.2%) so Master Flat looks photographic
    const prnu = 1 + (prnuRnd() - 0.5) * 0.024
    flat[i] = Math.max(0.12, vig * d1 * d2 * d3 * d4 * d5 * prnu)

    // 3. Realistic CMOS bias offset
    bias[i] = 8.5 + rowBias[y] + 0.28 * Math.cos(x * 0.07)

    // 4. Thermal dark current + iconic right-edge CMOS amp glow starburst
    const agDx = (u - ampGlowCenter.u) / 0.22
    const agDy = ((v - ampGlowCenter.v) * aspect) / 0.26
    const agR = Math.hypot(agDx, agDy)
    const agAngle = Math.atan2(agDy, -agDx)
    const rays = 0.78 + 0.22 * Math.cos(agAngle * 7) * Math.cos(agAngle * 3)
    const ampGlow = 17.5 * Math.exp(-agR * 1.95) * rays
    dark[i] = 0.55 + ampGlow
  }

  // 5. Place unmistakable hot pixels (including a few prominent saturated thermal defects)
  const hotRnd = randomGenerator(202699)
  const hotPixels: HotPixel[] = []

  // Guaranteed clear hero hot pixel in dark sky for unambiguous educational callout
  const heroCoords: [number, number, number][] = [
    targetKind === 'nebula' ? [0.2, 0.58, 74] : [0.34, 0.6, 74],
    [0.22, 0.30, 68],
    [0.74, 0.72, 66],
    [0.44, 0.24, 62],
    [0.78, 0.26, 64],
    [0.19, 0.52, 60],
    [0.60, 0.77, 58],
    [0.84, 0.62, 60],
  ]

  const stampHotPixel = (cx: number, cy: number, amp: number, bloom: boolean) => {
    const idx = cy * width + cx
    dark[idx] += amp
    if (bloom) {
      // Realistic charge spillover into immediate 4-neighbors makes the hot pixel legible at 1x zoom
      const bleed = amp * 0.46
      if (cx > 0) dark[idx - 1] += bleed
      if (cx < width - 1) dark[idx + 1] += bleed
      if (cy > 0) dark[idx - width] += bleed
      if (cy < height - 1) dark[idx + width] += bleed
      const diag = amp * 0.18
      if (cx > 0 && cy > 0) dark[idx - width - 1] += diag
      if (cx < width - 1 && cy > 0) dark[idx - width + 1] += diag
      if (cx > 0 && cy < height - 1) dark[idx + width - 1] += diag
      if (cx < width - 1 && cy < height - 1) dark[idx + width + 1] += diag
    }
  }

  for (const [hu, hv, amp] of heroCoords) {
    const cx = Math.round(hu * width)
    const cy = Math.round(hv * height)
    stampHotPixel(cx, cy, amp, true)
    hotPixels.push({ x: cx, y: cy, u: cx / width, v: cy / height, value: amp })
  }

  // Plus ~160 scattered single-pixel warm/hot pixels across the CMOS chip
  for (let k = 0; k < 160; k++) {
    const cx = 8 + Math.floor(hotRnd() * (width - 16))
    const cy = 8 + Math.floor(hotRnd() * (height - 16))
    const amp = 24 + 40 * hotRnd()
    stampHotPixel(cx, cy, amp, k < 22)
    if (k < 18) {
      hotPixels.push({ x: cx, y: cy, u: cx / width, v: cy / height, value: amp })
    }
  }

  return {
    camera: { width, height, source, bias, dark, flat },
    hotPixels,
    dustMote,
    dustMoteSecondary,
    ampGlowCenter,
  }
}

function captureObs(camera: Detector, frame: FrameType, index = 0) {
  const typeSeed = { light: 37, dark: 83, flat: 101, bias: 117 }[frame]
  const random = randomGenerator(Math.imul(index + typeSeed, 0x9e3779b1))
  const result = new Float32Array(camera.source.length)
  for (let i = 0; i < result.length; i += 2) {
    const radius = Math.sqrt(-2 * Math.log(Math.max(1e-7, 1 - random())))
    const angle = Math.PI * 2 * random()
    const noise = [Math.cos(angle) * radius, Math.sin(angle) * radius]
    for (let k = 0; k < 2 && i + k < result.length; k++) {
      const j = i + k
      let electrons = 0
      if (frame === 'light') electrons = camera.flat[j] * (camera.source[j] + OBS_SKY_BG) + camera.dark[j]
      if (frame === 'dark') electrons = camera.dark[j]
      if (frame === 'flat') electrons = camera.flat[j] * FLAT_LEVEL
      result[j] = camera.bias[j] + poisson(electrons, random) + READ * noise[k]
    }
  }
  return result
}

function boxBlur(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const size = width * height
  const tmp = new Float32Array(size)
  const out = new Float32Array(size)
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      let s = 0
      let c = 0
      for (let k = -radius; k <= radius; k++) {
        const xx = x + k
        if (xx >= 0 && xx < width) {
          s += src[row + xx]
          c++
        }
      }
      tmp[row + x] = s / c
    }
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let s = 0
      let c = 0
      for (let k = -radius; k <= radius; k++) {
        const yy = y + k
        if (yy >= 0 && yy < height) {
          s += tmp[yy * width + x]
          c++
        }
      }
      out[y * width + x] = s / c
    }
  }
  return out
}

function buildOcularView(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  _targetKind: TargetKind = 'nebula',
): Uint8ClampedArray {
  const size = width * height
  const gray = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    gray[i] = 0.2126 * pixels[4 * i] + 0.7152 * pixels[4 * i + 1] + 0.0722 * pixels[4 * i + 2]
  }
  const blur = boxBlur(gray, width, height, 3)

  const out = new Uint8ClampedArray(size)
  // Scotopic eyepiece view of an H-alpha emission nebula (Rosette NGC 2237 + NGC 2244):
  // Human rod cells clearly resolve the central open star cluster, while the red hydrogen wreath
  // appears only as an ultra-faint, ghostly smoky-gray cloud under dark skies.
  const nebSignal = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    const r = pixels[4 * i]
    const g = pixels[4 * i + 1]
    const b = pixels[4 * i + 2]
    // Subtract sharp star spikes so only extended nebulosity contributes to the diffuse veil
    const diffuse = Math.min(gray[i], blur[i])
    const ha = Math.max(0, r - 0.55 * (g + b) * 0.5)
    nebSignal[i] = Math.max(0, 0.55 * diffuse + 0.45 * ha - 8)
  }
  const softNeb = boxBlur(nebSignal, width, height, 10)
  for (let i = 0; i < size; i++) {
    const star = Math.max(0, gray[i] - blur[i] - 16) * 1.15
    const veil = 34 * Math.pow(Math.min(1, softNeb[i] / 95), 1.15)
    out[i] = Math.max(0, Math.min(255, Math.round(9 + veil + star)))
  }
  return out
}

function buildThumbnail(
  raw: Float32Array,
  width: number,
  height: number,
  tw: number,
  th: number,
): Uint8ClampedArray {
  const thumb = new Uint8ClampedArray(tw * th)
  for (let y = 0; y < th; y++) {
    const sy = Math.floor(((y + 0.5) * height) / th) * width
    for (let x = 0; x < tw; x++) {
      const sx = Math.floor(((x + 0.5) * width) / tw)
      const val = raw[sy + sx]
      thumb[y * tw + x] = Math.round(255 * stretch(val - 8.5, 4.6))
    }
  }
  return thumb
}

self.onmessage = ({ data }: MessageEvent<PipelineInitMessage>) => {
  const { width, height, pixels, shotSeed, targetKind = 'nebula' } = data
  const size = width * height
  const { camera, hotPixels, dustMote, dustMoteSecondary, ampGlowCenter } = buildObservatoryDetector(
    pixels,
    width,
    height,
    targetKind,
  )
  const ocular = buildOcularView(pixels, width, height, targetKind)

  const darkSingle = captureObs(camera, 'dark', 1)
  const flatSingle = captureObs(camera, 'flat', 1)
  const biasSingle = captureObs(camera, 'bias', 1)

  const masterDark = new Float32Array(size)
  const masterBias = new Float32Array(camera.bias)
  const masterFlat = new Float32Array(camera.flat)
  for (let i = 0; i < size; i++) {
    masterDark[i] = camera.bias[i] + camera.dark[i]
  }

  const sumRaw = new Float64Array(size)
  const sumDarkSub = new Float64Array(size)
  const sumFlatLeveled = new Float64Array(size)
  const sumCalib = new Float64Array(size)
  const rawStacks: Record<number, Float32Array> = {}
  const lightBurst: Float32Array[] = []
  const cardThumbs: Uint8ClampedArray[] = []
  const cardWidth = 96
  const cardHeight = 64

  let singleLight!: Float32Array
  let calibratedSingle!: Float32Array

  const totalFrames = 64
  for (let n = 1; n <= totalFrames; n++) {
    const frame = captureObs(camera, 'light', shotSeed + n - 1)
    if (n === 1) {
      singleLight = frame
      calibratedSingle = new Float32Array(size)
      for (let i = 0; i < size; i++) {
        calibratedSingle[i] = (frame[i] - masterDark[i]) / camera.flat[i] - OBS_SKY_BG
      }
    }
    if (n <= 6) {
      lightBurst.push(n === 1 ? new Float32Array(frame) : frame)
    }
    if (n <= 16) {
      cardThumbs.push(buildThumbnail(frame, width, height, cardWidth, cardHeight))
    }

    for (let i = 0; i < size; i++) {
      const v = frame[i]
      const minusDark = v - masterDark[i]
      const divFlat = minusDark / camera.flat[i]
      sumRaw[i] += v
      sumDarkSub[i] += minusDark
      sumFlatLeveled[i] += divFlat
      sumCalib[i] += divFlat - OBS_SKY_BG
    }

    if ((STACK_STOPS as readonly number[]).includes(n)) {
      const mean = new Float32Array(size)
      for (let i = 0; i < size; i++) mean[i] = sumRaw[i] / n
      rawStacks[n] = mean
    }

    if (n % 8 === 0) {
      const progress: PipelineProgressMessage = { type: 'progress', framesDone: n, totalFrames }
      self.postMessage(progress)
    }
  }

  const darkSubtracted64 = new Float32Array(size)
  const flatLeveled64 = new Float32Array(size)
  const flatCalibrated64 = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    darkSubtracted64[i] = sumDarkSub[i] / totalFrames
    flatLeveled64[i] = sumFlatLeveled[i] / totalFrames
    flatCalibrated64[i] = sumCalib[i] / totalFrames
  }

  const rgbLinear = demosaic(flatCalibrated64, width, height)

  // Sample 1D brightness profile across the primary dust mote row
  const profileBins = 96
  const dustRow = Math.floor(dustMote.v * height)
  const flatProfileBefore = new Float32Array(profileBins)
  const flatProfileAfter = new Float32Array(profileBins)
  for (let b = 0; b < profileBins; b++) {
    const x = Math.min(width - 1, Math.floor(((b + 0.5) * width) / profileBins))
    const idx = dustRow * width + x
    flatProfileBefore[b] = camera.flat[idx]
    const measured = (flatSingle[idx] - camera.bias[idx]) / FLAT_LEVEL
    flatProfileAfter[b] = Math.max(0.84, Math.min(1.16, measured / camera.flat[idx]))
  }

  const message: PipelineReadyMessage = {
    type: 'ready',
    width,
    height,
    ocular,
    singleLight,
    lightBurst,
    rawStacks,
    cardThumbs,
    cardWidth,
    cardHeight,
    darkSingle,
    masterDark,
    flatSingle,
    masterFlat,
    biasSingle,
    masterBias,
    darkSubtracted64,
    flatLeveled64,
    flatCalibrated64,
    calibratedSingle,
    rgbLinear,
    flatProfileBefore,
    flatProfileAfter,
    dustMote,
    dustMoteSecondary,
    ampGlowCenter,
    hotPixels,
  }

  const transferables: Transferable[] = [
    ocular.buffer,
    singleLight.buffer,
    darkSingle.buffer,
    masterDark.buffer,
    flatSingle.buffer,
    masterFlat.buffer,
    biasSingle.buffer,
    masterBias.buffer,
    darkSubtracted64.buffer,
    flatLeveled64.buffer,
    flatCalibrated64.buffer,
    calibratedSingle.buffer,
    rgbLinear.buffer,
    flatProfileBefore.buffer,
    flatProfileAfter.buffer,
    ...Object.values(rawStacks).map((a) => a.buffer),
    ...lightBurst.map((a) => a.buffer),
    ...cardThumbs.map((a) => a.buffer),
  ]

  self.postMessage(message, { transfer: transferables })
}
