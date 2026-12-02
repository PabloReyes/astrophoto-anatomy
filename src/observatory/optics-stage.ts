import { collectingArea, fieldOfView, type Telescope } from '../science/optics.ts'
import { MESSAGES, type Lang } from './i18n.ts'
import type { TargetKind } from './targets.ts'

export interface OpticsState {
  kind: Telescope
  apertureMm: number // 60..200
  focalMm: number    // 350..850
  paused: boolean
  targetName: string
  targetKind: TargetKind
  targetLabel: string
  distanceLabel: string
  lang: Lang
}

interface PhotonParticle {
  rayFrac: number // -1..1 across aperture
  t: number       // 0..1 progress along path
  speed: number
  color: string
  size: number
}

type Pt = [number, number]

export class OpticsBenchRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private photons: PhotonParticle[] = []
  private state: OpticsState = {
    kind: 'refractor',
    apertureMm: 120,
    focalMm: 600,
    paused: false,
    targetName: 'NGC 2237',
    targetKind: 'nebula',
    targetLabel: 'NGC 2237 · ROSETA',
    distanceLabel: '5.200 AÑOS LUZ',
    lang: 'es',
  }
  private lastTime = 0
  private introHold = false
  private revealStartMs = -1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.seedPhotons()
  }

  /** Holds the optics canvas on a poetic deep-space photon journey until the telescope is revealed */
  setIntroHold(hold: boolean) {
    this.introHold = hold
    this.revealStartMs = -1
  }

  isHoldingIntro(): boolean {
    return this.introHold
  }

  /** Smoothly materializes the telescope & optical labels right into the incoming parallel photon stream */
  revealTelescope(now = performance.now()) {
    this.introHold = false
    this.revealStartMs = now
  }

  setState(partial: Partial<OpticsState>) {
    const prevAperture = this.state.apertureMm
    this.state = { ...this.state, ...partial }
    if (Math.abs(this.state.apertureMm - prevAperture) > 10) {
      this.seedPhotons()
    }
  }

  getMetrics() {
    const { apertureMm, focalMm, kind } = this.state
    const fRatio = focalMm / apertureMm
    const rawArea = collectingArea(apertureMm)
    // Secondary obstruction ~25% diameter in Newtonian -> ~6.25% area
    const effectiveArea = kind === 'newtonian' ? rawArea * 0.92 : rawArea
    const eyeArea = collectingArea(7) // 7 mm dark-adapted human pupil
    const lightGain = Math.round(effectiveArea / eyeArea)
    // Full-frame-ish APS-C 23.5 mm sensor width
    const fovDeg = fieldOfView(23.5, focalMm)
    return { fRatio, lightGain, fovDeg, effectiveArea }
  }

  private seedPhotons() {
    const count = Math.round(28 + ((this.state.apertureMm - 60) / 140) * 56)
    const colors = ['#ffe5a8', '#8ae2ff', '#fff4d6', '#b8d8ff', '#ffd185']
    this.photons = []
    let seed = 4242
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < count; i++) {
      let rayFrac = (rnd() * 2 - 1) * 0.92
      if (Math.abs(rayFrac) < 0.04) rayFrac = 0.08 * (i % 2 === 0 ? 1 : -1)
      this.photons.push({
        rayFrac,
        t: rnd(),
        speed: 0.24 + rnd() * 0.16,
        color: colors[i % colors.length],
        size: 1.8 + rnd() * 1.6,
      })
    }
  }

  private buildRayPath(rayFrac: number, w: number, h: number): Pt[] | null {
    const axisY = h * 0.52
    const halfAp = (this.state.apertureMm / 200) * Math.min(h * 0.27, 128)
    const offset = rayFrac * halfAp
    const focalNorm = (this.state.focalMm - 350) / 500 // 0..1

    if (this.state.kind === 'refractor') {
      const lensX = w * 0.27
      const focusX = w * (0.62 + focalNorm * 0.24)
      return [
        [w * 0.03, axisY + offset],
        [lensX, axisY + offset],
        [focusX, axisY],
      ]
    }

    // Newtonian parabolic mirror + 45° secondary
    const secondaryHalf = Math.max(14, halfAp * 0.24)
    if (Math.abs(offset) < secondaryHalf * 0.92) return null // blocked by secondary
    const vertexX = w * 0.84
    const fPx = w * (0.42 + focalNorm * 0.18)
    const primeFocusX = vertexX - fPx
    const secX = w * 0.34
    const focusY = axisY - (secX - primeFocusX) * 0.72
    const primaryX = vertexX - (offset * offset) / (4 * fPx * 0.75)
    // Intersect converging ray with 45° secondary line: y - axisY = (x - secX)
    const dx = primeFocusX - primaryX
    const dy = -offset
    const slope = dy / dx
    // y - axisY = offset + slope*(x - primaryX) = x - secX
    const intX = (offset - slope * primaryX + secX) / (1 - slope)
    const intY = axisY + (intX - secX)
    return [
      [w * 0.03, axisY + offset],
      [primaryX, axisY + offset],
      [intX, intY],
      [secX, Math.max(h * 0.13, focusY)],
    ]
  }

  private pointAlong(path: Pt[], t: number): { x: number; y: number; dx: number; dy: number } {
    const segLengths: number[] = []
    let total = 0
    for (let i = 0; i < path.length - 1; i++) {
      const len = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1])
      segLengths.push(len)
      total += len
    }
    let dist = t * total
    for (let i = 0; i < segLengths.length; i++) {
      if (dist <= segLengths[i] || i === segLengths.length - 1) {
        const u = segLengths[i] ? Math.max(0, Math.min(1, dist / segLengths[i])) : 0
        const [x0, y0] = path[i]
        const [x1, y1] = path[i + 1]
        const len = segLengths[i] || 1
        return {
          x: x0 + (x1 - x0) * u,
          y: y0 + (y1 - y0) * u,
          dx: (x1 - x0) / len,
          dy: (y1 - y0) / len,
        }
      }
      dist -= segLengths[i]
    }
    const last = path[path.length - 1]
    return { x: last[0], y: last[1], dx: 1, dy: 0 }
  }

  render(now: number) {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cw = Math.floor(rect.width * dpr)
    const ch = Math.floor(rect.height * dpr)
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    const dt = this.lastTime ? Math.min(0.05, (now - this.lastTime) * 0.001) : 0.016
    this.lastTime = now

    const ctx = this.ctx
    const w = rect.width
    const h = rect.height
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    // Blueprint grid
    this.drawGrid(ctx, w, h)

    // Compute smooth reveal factor: 0 during intro prelude ("Bienvenido..."), 0 -> 1 over 1.5s when telescope enters!
    let reveal = 1
    if (this.introHold) {
      reveal = 0
    } else if (this.revealStartMs > 0) {
      const t = Math.max(0, Math.min(1, (now - this.revealStartMs) / 1500))
      reveal = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      if (t >= 1) this.revealStartMs = -1
    }

    const axisY = h * 0.52
    const halfAp = (this.state.apertureMm / 200) * Math.min(h * 0.27, 128)
    const focalNorm = (this.state.focalMm - 350) / 500

    // During prelude (and fading out during reveal), show poetic NGC 2237 -> deep-space parallel photon voyage!
    if (reveal < 0.99) {
      this.drawPreludeSpace(ctx, w, h, axisY, dt, now, 1 - reveal)
    }

    if (reveal <= 0.01) return

    ctx.save()
    ctx.globalAlpha = reveal
    // Gentle scale-in settle as the telescope materializes
    const s = 0.94 + 0.06 * reveal
    ctx.translate(w / 2, h / 2)
    ctx.scale(s, s)
    ctx.translate(-w / 2, -h / 2)

    // Optical axis dashed line
    ctx.save()
    ctx.strokeStyle = 'rgba(130, 175, 200, 0.24)'
    ctx.setLineDash([6, 8])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(w * 0.03, axisY)
    ctx.lineTo(w * 0.94, axisY)
    ctx.stroke()
    ctx.restore()

    // Distant nebula badge on the far left
    this.drawIncomingLightHint(ctx, w, axisY, halfAp)

    // Draw telescope body & optical elements
    const focusPt =
      this.state.kind === 'refractor'
        ? this.drawRefractor(ctx, w, h, axisY, halfAp, focalNorm)
        : this.drawNewtonian(ctx, w, h, axisY, halfAp, focalNorm)

    // Draw guide rays
    const sampleFracs =
      this.state.kind === 'refractor'
        ? [-0.88, -0.58, -0.28, 0, 0.28, 0.58, 0.88]
        : [-0.88, -0.64, -0.4, 0.4, 0.64, 0.88]

    ctx.save()
    for (const frac of sampleFracs) {
      const path = this.buildRayPath(frac, w, h)
      if (!path) continue
      const grad = ctx.createLinearGradient(path[0][0], path[0][1], focusPt[0], focusPt[1])
      grad.addColorStop(0, 'rgba(122, 205, 255, 0.12)')
      grad.addColorStop(0.55, 'rgba(246, 206, 134, 0.34)')
      grad.addColorStop(1, 'rgba(255, 224, 152, 0.65)')
      ctx.strokeStyle = grad
      ctx.lineWidth = 1.25
      ctx.beginPath()
      ctx.moveTo(path[0][0], path[0][1])
      for (let i = 1; i < path.length; i++) ctx.lineTo(path[i][0], path[i][1])
      ctx.stroke()
    }
    ctx.restore()

    // Animate & draw photon packets
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.photons) {
      if (!this.state.paused) {
        p.t = (p.t + p.speed * dt) % 1
      }
      const path = this.buildRayPath(p.rayFrac, w, h)
      if (!path) continue
      const pos = this.pointAlong(path, p.t)
      // Trail
      const tailLen = 20
      const tailGrad = ctx.createLinearGradient(
        pos.x - pos.dx * tailLen,
        pos.y - pos.dy * tailLen,
        pos.x,
        pos.y,
      )
      tailGrad.addColorStop(0, 'rgba(255,220,150,0)')
      tailGrad.addColorStop(1, p.color)
      ctx.strokeStyle = tailGrad
      ctx.lineWidth = p.size
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(pos.x - pos.dx * tailLen, pos.y - pos.dy * tailLen)
      ctx.lineTo(pos.x, pos.y)
      ctx.stroke()

      // Glowing head
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, p.size * 0.72, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // Glowing focus burst (brightens with aperture^2!)
    const glowScale = 0.65 + (this.state.apertureMm / 200) * 1.15
    const pulse = 1 + 0.1 * Math.sin(now * 0.004)
    const r = 24 * glowScale * pulse
    const burst = ctx.createRadialGradient(focusPt[0], focusPt[1], 1, focusPt[0], focusPt[1], r)
    burst.addColorStop(0, 'rgba(255, 250, 232, 0.98)')
    burst.addColorStop(0.28, 'rgba(247, 200, 118, 0.65)')
    burst.addColorStop(0.65, 'rgba(116, 196, 255, 0.22)')
    burst.addColorStop(1, 'rgba(116, 196, 255, 0)')
    ctx.fillStyle = burst
    ctx.beginPath()
    ctx.arc(focusPt[0], focusPt[1], r, 0, Math.PI * 2)
    ctx.fill()

    // Dimension lines & labels
    this.drawAnnotations(ctx, w, h, axisY, halfAp, focusPt)
    ctx.restore()
  }

  /** Poetic deep-space prelude shown during welcome narration before the telescope appears */
  private drawPreludeSpace(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    axisY: number,
    dt: number,
    now: number,
    alpha: number,
  ) {
    ctx.save()
    ctx.globalAlpha = alpha

    // Distant glowing Rosette Nebula miniature on the left
    const gx = w * 0.14
    const gy = axisY
    const rBase = Math.min(w, h) * 0.18
    ctx.save()
    ctx.translate(gx, gy)
    // Outer diffuse crimson-rose H-alpha emission cloud
    const outerGlow = ctx.createRadialGradient(0, 0, rBase * 0.18, 0, 0, rBase * 1.15)
    outerGlow.addColorStop(0, 'rgba(30, 14, 20, 0.25)')
    outerGlow.addColorStop(0.28, 'rgba(235, 92, 108, 0.72)')
    outerGlow.addColorStop(0.54, 'rgba(210, 56, 74, 0.46)')
    outerGlow.addColorStop(0.82, 'rgba(140, 28, 48, 0.16)')
    outerGlow.addColorStop(1, 'rgba(10, 16, 28, 0)')
    ctx.fillStyle = outerGlow
    ctx.beginPath()
    ctx.arc(0, 0, rBase * 1.15, 0, Math.PI * 2)
    ctx.fill()

    // Soft rosy petal lobes around the central cavity
    const lobes: [number, number, number][] = [
      [-0.36, -0.18, 0.46],
      [0.34, -0.24, 0.44],
      [0.38, 0.24, 0.48],
      [-0.28, 0.34, 0.46],
      [0.02, -0.4, 0.4],
    ]
    for (const [lx, ly, lr] of lobes) {
      const lg = ctx.createRadialGradient(lx * rBase, ly * rBase, 1, lx * rBase, ly * rBase, lr * rBase)
      lg.addColorStop(0, 'rgba(255, 132, 144, 0.42)')
      lg.addColorStop(0.6, 'rgba(214, 58, 76, 0.18)')
      lg.addColorStop(1, 'rgba(214, 58, 76, 0)')
      ctx.fillStyle = lg
      ctx.beginPath()
      ctx.arc(lx * rBase, ly * rBase, lr * rBase, 0, Math.PI * 2)
      ctx.fill()
    }

    // Central hollow cavity + twinkling NGC 2244 open star cluster
    const cavity = ctx.createRadialGradient(0, 0, 0, 0, 0, rBase * 0.34)
    cavity.addColorStop(0, 'rgba(6, 10, 18, 0.72)')
    cavity.addColorStop(1, 'rgba(6, 10, 18, 0)')
    ctx.fillStyle = cavity
    ctx.beginPath()
    ctx.arc(0, 0, rBase * 0.34, 0, Math.PI * 2)
    ctx.fill()

    const cluster: [number, number, number][] = [
      [-5, -4, 1.8],
      [4, -7, 2.2],
      [7, 2, 1.5],
      [-3, 6, 1.6],
      [1, 1, 1.9],
      [-8, 3, 1.2],
      [0, -11, 1.3],
    ]
    ctx.fillStyle = '#fff6e8'
    for (const [sx, sy, sr] of cluster) {
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // Subtle distance trajectory line from the Rosette Nebula toward Earth
    const ex = w * 0.87
    const lineGrad = ctx.createLinearGradient(gx + 34, axisY, ex - 22, axisY)
    lineGrad.addColorStop(0, 'rgba(240, 192, 120, 0.38)')
    lineGrad.addColorStop(0.5, 'rgba(120, 200, 255, 0.24)')
    lineGrad.addColorStop(1, 'rgba(100, 210, 255, 0.45)')
    ctx.strokeStyle = lineGrad
    ctx.setLineDash([5, 7])
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(gx + 34, axisY)
    ctx.lineTo(ex - 22, axisY)
    ctx.stroke()
    ctx.setLineDash([])

    // Distant blue Earth dot on the right receiving the ancient light
    const pulse = 1 + 0.12 * Math.sin(now * 0.003)
    const earthGlow = ctx.createRadialGradient(ex, axisY, 2, ex, axisY, 28 * pulse)
    earthGlow.addColorStop(0, 'rgba(165, 232, 255, 0.95)')
    earthGlow.addColorStop(0.32, 'rgba(84, 176, 246, 0.48)')
    earthGlow.addColorStop(1, 'rgba(84, 176, 246, 0)')
    ctx.fillStyle = earthGlow
    ctx.beginPath()
    ctx.arc(ex, axisY, 28 * pulse, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#d4f3ff'
    ctx.beginPath()
    ctx.arc(ex, axisY, 5.5, 0, Math.PI * 2)
    ctx.fill()

    // Parallel photon packets streaming freely through deep space from the Rosette Nebula toward Earth!
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.photons) {
      if (!this.state.paused) {
        p.t = (p.t + p.speed * 0.85 * dt) % 1
      }
      const px = gx + 18 + p.t * (ex - gx - 32)
      const py = axisY + p.rayFrac * Math.min(h * 0.24, 110) * (0.28 + 0.72 * p.t)
      const tail = 26
      const tg = ctx.createLinearGradient(px - tail, py, px, py)
      tg.addColorStop(0, 'rgba(255, 224, 160, 0)')
      tg.addColorStop(1, p.color)
      ctx.strokeStyle = tg
      ctx.lineWidth = p.size
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(px - tail, py)
      ctx.lineTo(px, py)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(px, py, p.size * 0.65, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // Minimalist poetic astronomical annotations
    const copy = MESSAGES[this.state.lang].opticsCanvas
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = this.state.targetKind === 'nebula' ? '#ff9ba6' : '#f0c078'
    ctx.textAlign = 'center'
    ctx.fillText(this.state.targetLabel, gx, axisY + Math.min(h * 0.19, 92))
    ctx.fillStyle = '#8ae2ff'
    ctx.fillText(copy.earth, ex, axisY + 46)
    ctx.fillStyle = 'rgba(204, 222, 240, 0.72)'
    ctx.fillText(copy.photonVoyage(this.state.distanceLabel), (gx + ex) / 2, axisY - Math.min(h * 0.26, 122))
    ctx.restore()
  }

  private drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.save()
    const step = 36
    ctx.strokeStyle = 'rgba(116, 168, 206, 0.065)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
    }
    ctx.stroke()
    ctx.restore()
  }

  private drawIncomingLightHint(ctx: CanvasRenderingContext2D, w: number, axisY: number, halfAp: number) {
    ctx.save()
    const x = w * 0.055
    ctx.strokeStyle = 'rgba(154, 214, 255, 0.42)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, axisY - halfAp)
    ctx.lineTo(x, axisY + halfAp)
    ctx.stroke()

    // Small glowing stars on the left border
    const stars = [
      [w * 0.03, axisY - halfAp * 0.72, 2.2],
      [w * 0.05, axisY - halfAp * 0.15, 1.5],
      [w * 0.025, axisY + halfAp * 0.45, 1.9],
      [w * 0.065, axisY + halfAp * 0.85, 1.3],
    ]
    for (const [sx, sy, sr] of stars) {
      ctx.fillStyle = 'rgba(255, 240, 206, 0.85)'
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  private drawRefractor(
    ctx: CanvasRenderingContext2D,
    w: number,
    _h: number,
    axisY: number,
    halfAp: number,
    focalNorm: number,
  ): Pt {
    const lensX = w * 0.27
    const focusX = w * (0.62 + focalNorm * 0.24)
    const tubeFront = lensX - 58
    const tubeBack = focusX - 42
    const wall = 9

    ctx.save()
    // Outer optical tube silhouette (tapered refractor)
    const backHalf = Math.max(24, halfAp * 0.46)
    ctx.fillStyle = 'rgba(20, 30, 44, 0.76)'
    ctx.strokeStyle = 'rgba(146, 178, 206, 0.55)'
    ctx.lineWidth = 1.5

    // Upper wall
    ctx.beginPath()
    ctx.moveTo(tubeFront, axisY - halfAp - wall)
    ctx.lineTo(lensX + 12, axisY - halfAp - wall)
    ctx.lineTo(tubeBack, axisY - backHalf - wall * 0.75)
    ctx.lineTo(tubeBack, axisY - backHalf)
    ctx.lineTo(lensX + 10, axisY - halfAp)
    ctx.lineTo(tubeFront, axisY - halfAp)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // Lower wall
    ctx.beginPath()
    ctx.moveTo(tubeFront, axisY + halfAp + wall)
    ctx.lineTo(lensX + 12, axisY + halfAp + wall)
    ctx.lineTo(tubeBack, axisY + backHalf + wall * 0.75)
    ctx.lineTo(tubeBack, axisY + backHalf)
    ctx.lineTo(lensX + 10, axisY + halfAp)
    ctx.lineTo(tubeFront, axisY + halfAp)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // Focuser & camera housing at focal plane
    const camX = focusX - 18
    ctx.fillStyle = 'rgba(28, 38, 52, 0.92)'
    ctx.strokeStyle = 'rgba(218, 188, 134, 0.55)'
    ctx.fillRect(tubeBack, axisY - backHalf * 0.8, camX - tubeBack + 4, backHalf * 1.6)
    ctx.strokeRect(tubeBack, axisY - backHalf * 0.8, camX - tubeBack + 4, backHalf * 1.6)

    // Camera body
    ctx.fillStyle = '#182230'
    ctx.strokeStyle = '#d9b87e'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.roundRect(focusX - 8, axisY - 30, 36, 60, 5)
    ctx.fill()
    ctx.stroke()

    // Sensor chip line at exact focal plane
    ctx.strokeStyle = '#68dcff'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(focusX, axisY - 19)
    ctx.lineTo(focusX, axisY + 19)
    ctx.stroke()

    // Objective doublet glass lens (biconvex glowing glass)
    const lensGrad = ctx.createLinearGradient(lensX - 14, axisY - halfAp, lensX + 14, axisY + halfAp)
    lensGrad.addColorStop(0, 'rgba(116, 218, 248, 0.55)')
    lensGrad.addColorStop(0.5, 'rgba(176, 236, 255, 0.22)')
    lensGrad.addColorStop(1, 'rgba(104, 206, 240, 0.62)')
    ctx.fillStyle = lensGrad
    ctx.strokeStyle = '#a5e5ff'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(lensX, axisY - halfAp)
    ctx.quadraticCurveTo(lensX - 20, axisY, lensX, axisY + halfAp)
    ctx.quadraticCurveTo(lensX + 20, axisY, lensX, axisY - halfAp)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // Focal plane hairline
    ctx.strokeStyle = 'rgba(246, 206, 134, 0.45)'
    ctx.setLineDash([3, 4])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(focusX, axisY - halfAp * 0.72)
    ctx.lineTo(focusX, axisY + halfAp * 0.72)
    ctx.stroke()
    ctx.restore()

    return [focusX, axisY]
  }

  private drawNewtonian(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    axisY: number,
    halfAp: number,
    focalNorm: number,
  ): Pt {
    const vertexX = w * 0.84
    const fPx = w * (0.42 + focalNorm * 0.18)
    const primeFocusX = vertexX - fPx
    const secX = w * 0.34
    const focusY = Math.max(h * 0.13, axisY - (secX - primeFocusX) * 0.72)
    const tubeLeft = w * 0.22
    const tubeRight = vertexX + 16
    const wall = 9
    const focuserHalf = 22

    ctx.save()
    ctx.fillStyle = 'rgba(20, 30, 44, 0.78)'
    ctx.strokeStyle = 'rgba(146, 178, 206, 0.55)'
    ctx.lineWidth = 1.5

    // Upper wall left & right of side focuser
    ctx.fillRect(tubeLeft, axisY - halfAp - wall, secX - focuserHalf - tubeLeft, wall)
    ctx.strokeRect(tubeLeft, axisY - halfAp - wall, secX - focuserHalf - tubeLeft, wall)
    ctx.fillRect(secX + focuserHalf, axisY - halfAp - wall, tubeRight - (secX + focuserHalf), wall)
    ctx.strokeRect(secX + focuserHalf, axisY - halfAp - wall, tubeRight - (secX + focuserHalf), wall)

    // Lower wall
    ctx.fillRect(tubeLeft, axisY + halfAp, tubeRight - tubeLeft, wall)
    ctx.strokeRect(tubeLeft, axisY + halfAp, tubeRight - tubeLeft, wall)

    // Rear mirror cell cap
    ctx.fillRect(tubeRight, axisY - halfAp - wall, 10, (halfAp + wall) * 2)
    ctx.strokeRect(tubeRight, axisY - halfAp - wall, 10, (halfAp + wall) * 2)

    // Parabolic primary mirror
    const edgeX = vertexX - (halfAp * halfAp) / (4 * fPx * 0.75)
    ctx.fillStyle = 'rgba(116, 198, 224, 0.26)'
    ctx.strokeStyle = '#bceeff'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(edgeX, axisY - halfAp)
    ctx.quadraticCurveTo(vertexX + (vertexX - edgeX), axisY, edgeX, axisY + halfAp)
    ctx.lineTo(vertexX + 9, axisY + halfAp)
    ctx.lineTo(vertexX + 9, axisY - halfAp)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(edgeX, axisY - halfAp)
    ctx.quadraticCurveTo(vertexX + (vertexX - edgeX), axisY, edgeX, axisY + halfAp)
    ctx.stroke()

    // 45° secondary mirror + spider stalk
    const secHalf = Math.max(14, halfAp * 0.24)
    ctx.strokeStyle = 'rgba(134, 152, 170, 0.65)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(secX + 6, axisY + halfAp)
    ctx.lineTo(secX + 6, axisY + 6)
    ctx.stroke()

    ctx.strokeStyle = '#c8f2ff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(secX - secHalf, axisY - secHalf)
    ctx.lineTo(secX + secHalf, axisY + secHalf)
    ctx.stroke()

    // Side focuser & camera housing above secondary
    ctx.fillStyle = '#182230'
    ctx.strokeStyle = '#d9b87e'
    ctx.lineWidth = 1.5
    ctx.fillRect(secX - focuserHalf, focusY, focuserHalf * 2, axisY - halfAp - wall - focusY)
    ctx.strokeRect(secX - focuserHalf, focusY, focuserHalf * 2, axisY - halfAp - wall - focusY)

    ctx.beginPath()
    ctx.roundRect(secX - 28, focusY - 26, 56, 28, 5)
    ctx.fill()
    ctx.stroke()

    // Sensor chip horizontal at side focus
    ctx.strokeStyle = '#68dcff'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(secX - 18, focusY)
    ctx.lineTo(secX + 18, focusY)
    ctx.stroke()
    ctx.restore()

    return [secX, focusY]
  }

  private drawAnnotations(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    axisY: number,
    halfAp: number,
    focusPt: Pt,
  ) {
    ctx.save()
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.letterSpacing = '0.08em'

    const drawTag = (text: string, x: number, y: number, align: CanvasTextAlign = 'left', color = '#d8e4ef') => {
      ctx.fillStyle = color
      ctx.textAlign = align
      ctx.fillText(text, x, y)
    }

    const copy = MESSAGES[this.state.lang].opticsCanvas
    const fRatioStr = (this.state.focalMm / this.state.apertureMm).toFixed(1)

    // Aperture bracket on left
    const dimX = w * 0.145
    ctx.strokeStyle = 'rgba(240, 192, 120, 0.65)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(dimX - 5, axisY - halfAp)
    ctx.lineTo(dimX + 5, axisY - halfAp)
    ctx.moveTo(dimX, axisY - halfAp)
    ctx.lineTo(dimX, axisY + halfAp)
    ctx.moveTo(dimX - 5, axisY + halfAp)
    ctx.lineTo(dimX + 5, axisY + halfAp)
    ctx.stroke()
    drawTag(copy.aperture(this.state.apertureMm), dimX, axisY - halfAp - 12, 'center', '#f0c078')

    // Incoming light label
    drawTag(copy.lightFrom(this.state.targetName), w * 0.035, h * 0.12, 'left', '#8ae2ff')
    drawTag(copy.parallelRays, w * 0.035, h * 0.12 + 15, 'left', 'rgba(186, 214, 236, 0.72)')

    if (this.state.kind === 'refractor') {
      drawTag(copy.objectiveLens, w * 0.27, axisY + halfAp + 30, 'center', '#a5e5ff')
      drawTag(copy.focalPlaneSensor, focusPt[0], focusPt[1] - 46, 'center', '#f0c078')

      // Focal length ruler at bottom
      const rulerY = Math.min(h - 28, axisY + halfAp + 56)
      ctx.strokeStyle = 'rgba(148, 184, 212, 0.45)'
      ctx.beginPath()
      ctx.moveTo(w * 0.27, rulerY - 5)
      ctx.lineTo(w * 0.27, rulerY + 5)
      ctx.moveTo(w * 0.27, rulerY)
      ctx.lineTo(focusPt[0], rulerY)
      ctx.moveTo(focusPt[0], rulerY - 5)
      ctx.lineTo(focusPt[0], rulerY + 5)
      ctx.stroke()
      drawTag(
        copy.focalLength(this.state.focalMm, fRatioStr),
        (w * 0.27 + focusPt[0]) / 2,
        rulerY - 8,
        'center',
        '#c9dae8',
      )
    } else {
      drawTag(copy.primaryMirror, w * 0.8, axisY + halfAp + 32, 'center', '#a5e5ff')
      drawTag(copy.secondaryMirror, w * 0.34, axisY + halfAp + 32, 'center', '#c8f2ff')
      drawTag(copy.sensorEyepiece, focusPt[0] + 44, focusPt[1] - 6, 'left', '#f0c078')
      drawTag(
        copy.focalShort(this.state.focalMm, fRatioStr),
        w * 0.57,
        Math.min(h - 20, axisY + halfAp + 54),
        'center',
        '#c9dae8',
      )
    }

    ctx.restore()
  }
}
