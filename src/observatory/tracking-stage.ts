/**
 * Interactive 60 FPS Canvas Simulation for Stage 03:
 * Equatorial Mount, Earth Rotation, Field Rotation, Periodic Error & Autoguiding.
 *
 * Renders an authentic monochrome pre-capture starfield (without spoiling the final
 * stretched color galaxy!), plus a live Guide Star lock-on overlay box displaying
 * real sensor pixel coordinates (e.g., X: 199 px, Y: 227 px) and animated
 * motor-correction pulse alerts whenever micro-drift is detected.
 */

export type TrackingMode = 'tripod' | 'altaz' | 'eq-motor' | 'eq-guided'

export interface TrackingState {
  mode: TrackingMode
  exposureSec: number // 15..180
  targetName: string
}

interface GuideSample {
  ra: number    // arcsec
  dec: number   // arcsec
  pulseRa: number
  pulseDec: number
}

interface FieldStar {
  u: number
  v: number
  mag: number // radius 0.65..2.6
  alpha: number
  hero?: boolean
}

const SENSOR_W = 560
const SENSOR_H = 368
const HERO_PX_X = 199
const HERO_PX_Y = 227

export class TrackingStageRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private stars: FieldStar[] = []
  private state: TrackingState = {
    mode: 'tripod',
    exposureSec: 90,
    targetName: 'M 31',
  }

  private simStartMs = performance.now()
  private holdClear = false
  private lastSampleMs = 0
  private guideHistory: GuideSample[] = []
  private guidePhase = 0
  private pulseFlashMs = -1
  private lastPulseText = ''
  private lastPulseDirX = 0
  private lastPulseDirY = 0
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.seedStarfield()
    this.seedGuideHistory()
  }

  setImage(_img: HTMLImageElement, targetName: string) {
    this.state.targetName = targetName
  }

  setState(partial: Partial<TrackingState>) {
    const modeChanged = partial.mode && partial.mode !== this.state.mode
    this.state = { ...this.state, ...partial }
    if (modeChanged) {
      this.replayExposure()
      this.seedGuideHistory()
    }
  }

  holdAtZero() {
    this.holdClear = true
    this.simStartMs = performance.now()
  }

  replayExposure(now = performance.now()) {
    this.holdClear = false
    this.simStartMs = now
  }

  getMetrics() {
    const { mode, exposureSec } = this.state
    const earthDriftArcsec = Math.round(exposureSec * 15.04)
    if (mode === 'tripod') {
      return {
        driftText: `${earthDriftArcsec.toLocaleString('es-ES')}″`,
        rmsText: `${Math.round(earthDriftArcsec * 0.4)}″`,
        starsText: 'Trazos largos',
        statusColor: '#ff7659',
      }
    }
    if (mode === 'altaz') {
      const rotDeg = (exposureSec * 0.015).toFixed(1)
      return {
        driftText: `Giro ${rotDeg}°`,
        rmsText: `${(exposureSec * 0.09).toFixed(1)}″ borde`,
        starsText: 'Rotadas en bordes',
        statusColor: '#f0c078',
      }
    }
    if (mode === 'eq-motor') {
      const peRms = (1.6 + (exposureSec / 180) * 3.4).toFixed(1)
      return {
        driftText: '0″ (cancelada)',
        rmsText: `±${peRms}″ error mec.`,
        starsText: exposureSec >= 45 ? 'Ovaladas' : 'Casi redondas',
        statusColor: '#f0c078',
      }
    }
    return {
      driftText: '0″ (cancelada)',
      rmsText: '0,48″ RMS',
      starsText: 'Puntuales ✓',
      statusColor: '#3be898',
    }
  }

  private seedStarfield() {
    let seed = 884217
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    this.stars = []
    // Dedicated Guide Star at exact pixel (199, 227) on the 560x368 sensor!
    const heroU = HERO_PX_X / SENSOR_W
    const heroV = HERO_PX_Y / SENSOR_H
    this.stars.push({ u: heroU, v: heroV, mag: 2.55, alpha: 1.0, hero: true })

    // Realistic field of ~230 monochrome stars across magnitudes
    for (let i = 0; i < 235; i++) {
      const u = 0.02 + rnd() * 0.96
      const v = 0.03 + rnd() * 0.94
      // Keep a clean margin around the hero guide star so its lock box is unmistakable
      if (Math.hypot(u - heroU, v - heroV) < 0.045) continue
      const brightRoll = rnd()
      const mag =
        brightRoll > 0.94
          ? 2.1 + rnd() * 0.85
          : brightRoll > 0.72
            ? 1.25 + rnd() * 0.65
            : 0.65 + rnd() * 0.5
      const alpha = brightRoll > 0.94 ? 0.95 : brightRoll > 0.72 ? 0.72 : 0.32 + rnd() * 0.35
      this.stars.push({ u, v, mag, alpha })
    }
  }

  private seedGuideHistory() {
    this.guideHistory = []
    for (let i = 0; i < 48; i++) {
      this.pushGuideSample(i * 0.25, performance.now(), false)
    }
  }

  private pushGuideSample(phase: number, now: number, emitPulse = true) {
    const guided = this.state.mode === 'eq-guided'
    const seeingRa = Math.sin(phase * 3.1) * 0.36 + Math.cos(phase * 6.7) * 0.24
    const seeingDec = Math.cos(phase * 2.5) * 0.30 + Math.sin(phase * 5.9) * 0.20

    if (guided) {
      // Micro-drift triggers visible ST-4 / USB correction pulse back to (199, 227)
      const ra = seeingRa * 0.88
      const dec = seeingDec * 0.76
      const needRa = Math.abs(ra) > 0.28
      const needDec = Math.abs(dec) > 0.26
      const pulseRa = needRa ? -ra * 1.45 : 0
      const pulseDec = needDec ? -dec * 1.35 : 0
      this.guideHistory.push({ ra, dec, pulseRa, pulseDec })

      if (emitPulse && (needRa || needDec) && now - this.pulseFlashMs > 780) {
        this.pulseFlashMs = now
        const ms = Math.round((needRa ? Math.abs(ra) : Math.abs(dec)) * 120)
        if (needRa) {
          this.lastPulseText = `⚡ PULSO AR ${pulseRa > 0 ? '+' : '−'}${ms} ms`
          this.lastPulseDirX = Math.sign(pulseRa)
          this.lastPulseDirY = 0
        } else {
          this.lastPulseText = `⚡ PULSO DEC ${pulseDec > 0 ? '+' : '−'}${ms} ms`
          this.lastPulseDirX = 0
          this.lastPulseDirY = Math.sign(pulseDec)
        }
      }
    } else {
      const pe = Math.sin(phase * 0.42) * 3.5 + Math.cos(phase * 0.95) * 1.1
      const decDrift = Math.sin(phase * 0.18) * 1.5
      this.guideHistory.push({
        ra: pe + seeingRa,
        dec: decDrift + seeingDec,
        pulseRa: 0,
        pulseDec: 0,
      })
    }
    if (this.guideHistory.length > 56) this.guideHistory.shift()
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

    const ctx = this.ctx
    const w = rect.width
    const h = rect.height
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    // Advance guide camera telemetry ~5 times/sec
    if (!this.reducedMotion.matches && now - this.lastSampleMs > 200) {
      this.lastSampleMs = now
      this.guidePhase += 0.25
      this.pushGuideSample(this.guidePhase, now, true)
    }

    // Exposure unfolds smoothly over 7.5 s so star drift & rotation are clearly visible
    const animDur = 7500
    const progress = this.holdClear
      ? 0
      : this.reducedMotion.matches
        ? 1
        : Math.max(0, Math.min(1, (now - this.simStartMs) / animDur))
    const activeSec = this.holdClear ? 0 : Math.max(0.5, this.state.exposureSec * progress)

    const pad = 18
    const imgAspect = SENSOR_W / SENSOR_H
    const availW = Math.max(120, w - pad * 2)
    const availH = Math.max(120, h - pad * 2)
    let dw = availW
    let dh = dw / imgAspect
    if (dh > availH) {
      dh = availH
      dw = dh * imgAspect
    }
    const dx = (w - dw) / 2
    const dy = (h - dh) / 2

    const modeTag: Record<TrackingMode, string> = {
      tripod: this.holdClear
        ? 'CAMPO ESTELAR EN VIVO · OBTURADOR LISTO (0 s)'
        : `TRÍPODE TRADICIONAL · EXPOSICIÓN ${Math.round(activeSec)} s · SIN SEGUIMIENTO`,
      altaz: `MONTURA ALTAZIMUTAL · EXPOSICIÓN ${Math.round(activeSec)} s · ROTACIÓN DE CAMPO`,
      'eq-motor': `MONTURA ECUATORIAL (SOLO MOTOR AR) · ${Math.round(activeSec)} s · ERROR PERIÓDICO`,
      'eq-guided': `ECUATORIAL + AUTOGUIADO (2.º TUBO Y CÁMARA) · ${Math.round(activeSec)} s · BLOQUEO ACTIVO`,
    }
    this.drawFrameChrome(ctx, dx, dy, dw, dh, modeTag[this.state.mode])

    ctx.save()
    ctx.beginPath()
    ctx.rect(dx, dy, dw, dh)
    ctx.clip()

    // Deep raw dark-sky sensor background (NO final revealed color Andromeda!)
    const bgGrad = ctx.createRadialGradient(
      dx + dw * 0.5,
      dy + dh * 0.5,
      10,
      dx + dw * 0.5,
      dy + dh * 0.5,
      dw * 0.65,
    )
    bgGrad.addColorStop(0, '#0c1118')
    bgGrad.addColorStop(1, '#04060a')
    ctx.fillStyle = bgGrad
    ctx.fillRect(dx, dy, dw, dh)

    // Subtle sensor coordinate grid (barely visible astronomical framing lines)
    ctx.strokeStyle = 'rgba(130, 165, 195, 0.055)'
    ctx.lineWidth = 1
    for (let g = 1; g < 6; g++) {
      ctx.beginPath()
      ctx.moveTo(dx + (dw * g) / 6, dy)
      ctx.lineTo(dx + (dw * g) / 6, dy + dh)
      ctx.stroke()
    }
    for (let g = 1; g < 4; g++) {
      ctx.beginPath()
      ctx.moveTo(dx, dy + (dh * g) / 4)
      ctx.lineTo(dx + dw, dy + (dh * g) / 4)
      ctx.stroke()
    }

    // Barely perceptible faint monochrome core smudge (authentic pre-stretch framing preview!)
    this.drawFaintTargetHint(ctx, dx, dy, dw, dh, activeSec)

    // Draw the full realistic monochrome starfield reacting to mount tracking physics
    this.drawStarfield(ctx, dx, dy, dw, dh, activeSec)

    // Exposure progress hairline at top
    if (!this.holdClear && progress < 1) {
      ctx.fillStyle = this.state.mode === 'eq-guided' ? '#3be898' : '#f0c078'
      ctx.fillRect(dx, dy, dw * progress, 3)
    }

    this.drawSkyVectorOverlay(ctx, dx, dy, dw, dh, activeSec)

    // Live Guide Star Lock-On Overlay Box at pixel (199, 227) in Equatorial modes!
    if (this.state.mode === 'eq-guided' || this.state.mode === 'eq-motor') {
      this.drawGuideStarOverlay(ctx, dx, dy, dw, dh, activeSec, now)
      this.drawAutoguiderHUD(ctx, dx, dy, dw, dh, now)
    }

    this.drawStarShapeInset(ctx, dx, dy, dw, dh, activeSec)
    ctx.restore()
  }

  /** Very faint monochrome smudge at center so the viewer knows the target is framed without spoiling the final photo */
  private drawFaintTargetHint(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    sec: number,
  ) {
    const cx = dx + dw * 0.52
    const cy = dy + dh * 0.48
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(-0.56)
    // Slight smear if tripod drifting
    const stretchX = this.state.mode === 'tripod' && sec > 0.1 ? 1 + (sec / 180) * 0.55 : 1
    ctx.scale(stretchX, 0.36)
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, dw * 0.14)
    g.addColorStop(0, 'rgba(215, 226, 236, 0.16)')
    g.addColorStop(0.42, 'rgba(180, 198, 214, 0.06)')
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, dw * 0.14, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  private drawStarfield(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    sec: number,
  ) {
    const { mode } = this.state
    const cx = dx + dw / 2
    const cy = dy + dh / 2
    const latest = this.guideHistory[this.guideHistory.length - 1] ?? { ra: 0, dec: 0 }

    ctx.save()
    ctx.lineCap = 'round'

    for (const s of this.stars) {
      let sx = dx + s.u * dw
      let sy = dy + s.v * dh

      if (sec <= 0.1 || mode === 'eq-guided') {
        // Live sub-pixel micro-jitter on hero star during active autoguiding
        if (mode === 'eq-guided' && s.hero) {
          sx += latest.ra * 1.4
          sy += latest.dec * 1.4
        }
        const r = s.mag
        if (r > 1.4) {
          const g = ctx.createRadialGradient(sx, sy, 0.2, sx, sy, r * 2.8)
          g.addColorStop(0, `rgba(255,255,255,${s.alpha})`)
          g.addColorStop(0.35, `rgba(215,232,248,${s.alpha * 0.65})`)
          g.addColorStop(1, 'rgba(215,232,248,0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(sx, sy, r * 2.8, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillStyle = `rgba(232, 240, 248, ${s.alpha})`
          ctx.beginPath()
          ctx.arc(sx, sy, r, 0, Math.PI * 2)
          ctx.fill()
        }
      } else if (mode === 'tripod') {
        // Diurnal Earth rotation: crisp straight parallel star trails growing smoothly from 0
        const driftPx = Math.min(dw * 0.23, (sec / 180) * dw * 0.22)
        const vx = driftPx * 0.91 * 0.5
        const vy = -driftPx * 0.41 * 0.5
        ctx.strokeStyle = `rgba(236, 242, 248, ${s.alpha * 0.9})`
        ctx.lineWidth = Math.max(0.9, s.mag * 1.15)
        ctx.beginPath()
        ctx.moveTo(sx - vx, sy - vy)
        ctx.lineTo(sx + vx, sy + vy)
        ctx.stroke()
      } else if (mode === 'altaz') {
        // Field rotation: stars near center barely move, stars near edges trace concentric arcs!
        const r = Math.hypot(sx - cx, sy - cy)
        const a0 = Math.atan2(sy - cy, sx - cx)
        const span = (sec / 180) * 0.28
        ctx.strokeStyle = `rgba(236, 242, 248, ${s.alpha * 0.92})`
        ctx.lineWidth = Math.max(0.9, s.mag * 1.15)
        ctx.beginPath()
        ctx.arc(cx, cy, r, a0 - span / 2, a0 + span / 2)
        ctx.stroke()
      } else {
        // eq-motor: slight worm-gear periodic-error elongation
        const pePx = (sec / 180) * 12
        ctx.strokeStyle = `rgba(236, 242, 248, ${s.alpha * 0.92})`
        ctx.lineWidth = Math.max(1, s.mag * 1.2)
        ctx.beginPath()
        ctx.moveTo(sx - pePx * 0.5, sy - pePx * 0.12)
        ctx.lineTo(sx + pePx * 0.5, sy + pePx * 0.12)
        ctx.stroke()
      }
    }

    ctx.restore()
  }

  /**
   * Draws a real-time tracking square around the Hero Guide Star at pixel (199, 227)
   * displaying live horizontal/vertical pixel coordinates and flashing motor correction pulses!
   */
  private drawGuideStarOverlay(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    sec: number,
    now: number,
  ) {
    const guided = this.state.mode === 'eq-guided'
    const latest = this.guideHistory[this.guideHistory.length - 1] ?? { ra: 0, dec: 0, pulseRa: 0, pulseDec: 0 }
    const heroX = dx + (HERO_PX_X / SENSOR_W) * dw
    const heroY = dy + (HERO_PX_Y / SENSOR_H) * dh

    // Live measured pixel coordinates (199 horizontal, 227 vertical + micro-drift!)
    const driftPxX = guided ? latest.ra * 0.45 : (sec / 180) * 4.2 + latest.ra * 0.35
    const driftPxY = guided ? latest.dec * 0.45 : (sec / 180) * 1.1 + latest.dec * 0.25
    const curX = (HERO_PX_X + driftPxX).toFixed(1)
    const curY = (HERO_PX_Y + driftPxY).toFixed(1)

    const pulseAge = now - this.pulseFlashMs
    const pulseActive = guided && this.pulseFlashMs > 0 && pulseAge < 680
    const accent = guided ? (pulseActive ? '#64d2ff' : '#3be898') : '#f0c078'
    const boxHalf = 17

    ctx.save()
    // Target lock square (corner brackets like PHD2 / ASIAIR!)
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.8
    const b = 7
    ctx.beginPath()
    // Top-left
    ctx.moveTo(heroX - boxHalf, heroY - boxHalf + b)
    ctx.lineTo(heroX - boxHalf, heroY - boxHalf)
    ctx.lineTo(heroX - boxHalf + b, heroY - boxHalf)
    // Top-right
    ctx.moveTo(heroX + boxHalf - b, heroY - boxHalf)
    ctx.lineTo(heroX + boxHalf, heroY - boxHalf)
    ctx.lineTo(heroX + boxHalf, heroY - boxHalf + b)
    // Bottom-left
    ctx.moveTo(heroX - boxHalf, heroY + boxHalf - b)
    ctx.lineTo(heroX - boxHalf, heroY + boxHalf)
    ctx.lineTo(heroX - boxHalf + b, heroY + boxHalf)
    // Bottom-right
    ctx.moveTo(heroX + boxHalf - b, heroY + boxHalf)
    ctx.lineTo(heroX + boxHalf, heroY + boxHalf)
    ctx.lineTo(heroX + boxHalf, heroY + boxHalf - b)
    ctx.stroke()

    // Subtle center tick crosshairs
    ctx.strokeStyle = guided ? 'rgba(59, 232, 152, 0.35)' : 'rgba(240, 192, 120, 0.35)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(heroX - boxHalf - 5, heroY)
    ctx.lineTo(heroX - 6, heroY)
    ctx.moveTo(heroX + 6, heroY)
    ctx.lineTo(heroX + boxHalf + 5, heroY)
    ctx.moveTo(heroX, heroY - boxHalf - 5)
    ctx.lineTo(heroX, heroY - 6)
    ctx.moveTo(heroX, heroY + 6)
    ctx.lineTo(heroX, heroY + boxHalf + 5)
    ctx.stroke()

    // Expanding sonar ring + directional correction arrow when a correction pulse fires!
    if (pulseActive) {
      const p = pulseAge / 680
      ctx.strokeStyle = `rgba(100, 210, 255, ${(1 - p).toFixed(2)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(heroX, heroY, boxHalf + p * 20, 0, Math.PI * 2)
      ctx.stroke()

      if (this.lastPulseDirX !== 0 || this.lastPulseDirY !== 0) {
        const ax = heroX + this.lastPulseDirX * 28
        const ay = heroY + this.lastPulseDirY * 28
        ctx.strokeStyle = '#64d2ff'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.moveTo(heroX + this.lastPulseDirX * 10, heroY + this.lastPulseDirY * 10)
        ctx.lineTo(ax, ay)
        ctx.stroke()
      }
    }

    // Floating HUD Telemetry Card connected to the lock square
    const cardW = 196
    const cardH = pulseActive ? 64 : 46
    const cardX = heroX + boxHalf + 20
    const cardY = heroY - cardH / 2 - 14

    ctx.strokeStyle = accent
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(heroX + boxHalf + 2, heroY - 4)
    ctx.lineTo(cardX, cardY + 20)
    ctx.stroke()

    ctx.fillStyle = 'rgba(5, 10, 18, 0.92)'
    ctx.beginPath()
    ctx.roundRect(cardX, cardY, cardW, cardH, 8)
    ctx.fill()
    ctx.stroke()

    ctx.font = '700 9.5px ui-monospace, monospace'
    ctx.fillStyle = accent
    ctx.textAlign = 'left'
    ctx.fillText(
      guided ? 'ESTRELLA GUÍA · BLOQUEADA' : 'ESTRELLA REFERENCIA · DERIVA',
      cardX + 10,
      cardY + 15,
    )

    ctx.font = '600 10.5px ui-monospace, monospace'
    ctx.fillStyle = '#eef6ff'
    ctx.fillText(`X: ${curX} px   Y: ${curY} px`, cardX + 10, cardY + 32)

    if (pulseActive) {
      ctx.fillStyle = 'rgba(100, 210, 255, 0.18)'
      ctx.beginPath()
      ctx.roundRect(cardX + 8, cardY + 40, cardW - 16, 18, 4)
      ctx.fill()
      ctx.font = '700 9.5px ui-monospace, monospace'
      ctx.fillStyle = '#8ee4ff'
      ctx.fillText(`${this.lastPulseText} · CORRIGIENDO`, cardX + 13, cardY + 52)
    } else if (!guided) {
      ctx.font = '500 9px ui-monospace, monospace'
      ctx.fillStyle = '#f0c078'
      ctx.fillText('Objetivo: 199,0 · 227,0 (sin ajuste)', cardX + 10, cardY + 42)
    }

    ctx.restore()
  }

  private drawSkyVectorOverlay(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
    sec: number,
  ) {
    ctx.save()
    const { mode } = this.state
    const badgeX = dx + 14
    const badgeY = dy + 14
    const title = this.holdClear
      ? 'VISTA PREVIA DEL CAMPO ESTELAR · ANTES DE ABRIR EL OBTURADOR'
      : mode === 'tripod'
        ? `ROTACIÓN TERRESTRE · 15″/s (${Math.round(sec * 15.04)}″ de arrastre)`
        : mode === 'altaz'
          ? 'ALTAZIMUTAL · SIGUE EL CENTRO, PERO EL CAMPO GIRA'
          : mode === 'eq-motor'
            ? 'EJE POLAR → POLARIS · SIN ROTACIÓN DE CAMPO (CON ERROR MECÁNICO)'
            : 'EJE POLAR + 2.º TUBO GUÍA · CORRECCIÓN EN TIEMPO REAL ACTIVA'

    const accent = this.holdClear
      ? '#64d2ff'
      : mode === 'tripod'
        ? '#ff7659'
        : mode === 'eq-guided'
          ? '#3be898'
          : '#f0c078'

    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace'
    const tw = Math.min(dw - 28, ctx.measureText(title).width + 20)
    ctx.fillStyle = 'rgba(6, 10, 18, 0.88)'
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.roundRect(badgeX, badgeY, tw, 24, 999)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = accent
    ctx.textAlign = 'left'
    ctx.fillText(title, badgeX + 10, badgeY + 15.5)
    ctx.restore()
  }

  private drawAutoguiderHUD(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    now: number,
  ) {
    const guided = this.state.mode === 'eq-guided'
    const boxW = Math.min(246, dw * 0.39)
    const boxH = 128
    const bx = dx + dw - boxW - 12
    const by = dy + dh - boxH - 12

    ctx.save()
    ctx.fillStyle = 'rgba(5, 10, 17, 0.90)'
    ctx.strokeStyle = guided ? 'rgba(59, 232, 152, 0.55)' : 'rgba(240, 192, 120, 0.45)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.roundRect(bx, by, boxW, boxH, 10)
    ctx.fill()
    ctx.stroke()

    ctx.font = '700 9.5px ui-monospace, monospace'
    ctx.fillStyle = guided ? '#7cf7c0' : '#f0c078'
    ctx.textAlign = 'left'
    ctx.fillText(
      guided ? 'CÁMARA GUÍA · AUTOGUIADO ACTIVO' : 'ERROR PERIÓDICO (SIN AUTOGUIADO)',
      bx + 10,
      by + 15,
    )

    const retSize = 54
    const rx = bx + 10
    const ry = by + 24
    ctx.fillStyle = '#03060c'
    ctx.strokeStyle = 'rgba(130, 175, 205, 0.3)'
    ctx.fillRect(rx, ry, retSize, retSize)
    ctx.strokeRect(rx, ry, retSize, retSize)

    const rcx = rx + retSize / 2
    const rcy = ry + retSize / 2
    ctx.strokeStyle = guided ? 'rgba(59, 232, 152, 0.55)' : 'rgba(255, 118, 89, 0.45)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(rx, rcy)
    ctx.lineTo(rx + retSize, rcy)
    ctx.moveTo(rcx, ry)
    ctx.lineTo(rcx, ry + retSize)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(rcx, rcy, 11, 0, Math.PI * 2)
    ctx.stroke()

    const latest = this.guideHistory[this.guideHistory.length - 1] ?? { ra: 0, dec: 0, pulseRa: 0, pulseDec: 0 }
    const starX = rcx + Math.max(-21, Math.min(21, latest.ra * 4.2))
    const starY = rcy + Math.max(-21, Math.min(21, latest.dec * 4.2))
    const sg = ctx.createRadialGradient(starX, starY, 0.5, starX, starY, 6)
    sg.addColorStop(0, '#ffffff')
    sg.addColorStop(0.45, guided ? '#9cfcd0' : '#ffaa82')
    sg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sg
    ctx.beginPath()
    ctx.arc(starX, starY, 6, 0, Math.PI * 2)
    ctx.fill()

    const gx = rx + retSize + 10
    const gy = ry
    const gw = boxW - retSize - 30
    const gh = 68

    ctx.fillStyle = '#040810'
    ctx.fillRect(gx, gy, gw, gh)
    ctx.strokeStyle = 'rgba(130, 175, 205, 0.25)'
    ctx.strokeRect(gx, gy, gw, gh)

    const midY = gy + gh / 2
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'
    ctx.beginPath()
    ctx.moveTo(gx, midY)
    ctx.lineTo(gx + gw, midY)
    ctx.stroke()

    const scaleY = (gh / 2 - 4) / 5

    if (guided) {
      for (let i = 0; i < this.guideHistory.length; i++) {
        const s = this.guideHistory[i]
        const px = gx + (i / Math.max(1, this.guideHistory.length - 1)) * gw
        if (Math.abs(s.pulseRa) > 0.05) {
          ctx.fillStyle = 'rgba(100, 210, 255, 0.55)'
          const hBar = Math.min(gh * 0.4, Math.abs(s.pulseRa) * 14)
          ctx.fillRect(px - 1, s.pulseRa > 0 ? midY - hBar : midY, 2, hBar)
        }
      }
    }

    const drawLine = (key: 'ra' | 'dec', color: string) => {
      ctx.strokeStyle = color
      ctx.lineWidth = 1.5
      ctx.beginPath()
      for (let i = 0; i < this.guideHistory.length; i++) {
        const px = gx + (i / Math.max(1, this.guideHistory.length - 1)) * gw
        const py = midY - Math.max(-5, Math.min(5, this.guideHistory[i][key])) * scaleY
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    drawLine('ra', '#64d2ff')
    drawLine('dec', '#ff7c6e')

    ctx.font = '600 9px ui-monospace, monospace'
    ctx.fillStyle = '#64d2ff'
    ctx.fillText('— AR', gx, by + boxH - 12)
    ctx.fillStyle = '#ff7c6e'
    ctx.fillText('— DEC', gx + 36, by + boxH - 12)
    if (guided) {
      const blink = Math.sin(now * 0.008) > 0
      ctx.fillStyle = blink ? '#7cf7c0' : '#4a9e7a'
      ctx.fillText('● PULSOS OK', gx + 78, by + boxH - 12)
    } else {
      ctx.fillStyle = '#f0c078'
      ctx.fillText('DERIVA ±4″', gx + 78, by + boxH - 12)
    }

    ctx.fillStyle = '#9bb0c4'
    ctx.fillText('ESTRELLA GUÍA', rx, by + boxH - 12)
    ctx.restore()
  }

  private drawStarShapeInset(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    _dw: number,
    dh: number,
    sec: number,
  ) {
    const { mode } = this.state
    const lr = 34
    const lx = dx + 14 + lr
    const ly = dy + dh - 14 - lr - 18
    const accent =
      sec <= 0.1
        ? '#64d2ff'
        : mode === 'tripod'
          ? '#ff7659'
          : mode === 'eq-guided'
            ? '#3be898'
            : '#f0c078'

    ctx.save()
    ctx.fillStyle = '#050911'
    ctx.beginPath()
    ctx.arc(lx, ly, lr, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.beginPath()
    ctx.arc(lx, ly, lr - 1, 0, Math.PI * 2)
    ctx.clip()

    ctx.strokeStyle = 'rgba(130, 175, 205, 0.12)'
    ctx.lineWidth = 0.8
    for (let g = -30; g <= 30; g += 10) {
      ctx.beginPath()
      ctx.moveTo(lx + g, ly - lr)
      ctx.lineTo(lx + g, ly + lr)
      ctx.moveTo(lx - lr, ly + g)
      ctx.lineTo(lx + lr, ly + g)
      ctx.stroke()
    }

    ctx.lineCap = 'round'
    if (sec <= 0.1 || mode === 'eq-guided') {
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 11)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.45, '#d6f4ff')
      g.addColorStop(1, 'rgba(130,220,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(lx, ly, 11, 0, Math.PI * 2)
      ctx.fill()
    } else if (mode === 'tripod') {
      const len = Math.min(54, (sec / 180) * 56)
      ctx.strokeStyle = '#ffe9bd'
      ctx.lineWidth = 5
      ctx.shadowColor = '#ffd285'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.moveTo(lx - len * 0.45, ly + len * 0.2)
      ctx.lineTo(lx + len * 0.45, ly - len * 0.2)
      ctx.stroke()
    } else if (mode === 'altaz') {
      const span = (sec / 180) * 1.15
      ctx.strokeStyle = '#ffe9bd'
      ctx.lineWidth = 5
      ctx.shadowColor = '#ffd285'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(lx - 20, ly + 22, 30, -Math.PI * 0.35 - span / 2, -Math.PI * 0.35 + span / 2)
      ctx.stroke()
    } else {
      const len = (sec / 180) * 16
      ctx.strokeStyle = '#fff3d6'
      ctx.lineWidth = 6.5
      ctx.shadowColor = '#ffd898'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.moveTo(lx - len * 0.5, ly - len * 0.12)
      ctx.lineTo(lx + len * 0.5, ly + len * 0.12)
      ctx.stroke()
    }
    ctx.restore()

    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(lx, ly, lr, 0, Math.PI * 2)
    ctx.stroke()

    const label =
      sec <= 0.1
        ? '0 s · LISTO'
        : mode === 'tripod'
          ? 'ESTRELLA MOVIDA'
          : mode === 'altaz'
            ? 'ROTACIÓN BORDE'
            : mode === 'eq-motor'
              ? 'ESTRELLA OVALADA'
              : 'ESTRELLA REDONDA ✓'
    ctx.font = '700 9px ui-monospace, monospace'
    const bw = ctx.measureText(label).width + 12
    ctx.fillStyle = 'rgba(6, 10, 17, 0.92)'
    ctx.strokeStyle = accent
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(lx - bw / 2, ly + lr + 4, bw, 17, 5)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.textAlign = 'center'
    ctx.fillText(label, lx, ly + lr + 15.5)
    ctx.restore()
  }

  private drawFrameChrome(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    tag: string,
  ) {
    ctx.save()
    ctx.strokeStyle = 'rgba(150, 178, 206, 0.25)'
    ctx.lineWidth = 1
    ctx.strokeRect(dx, dy, dw, dh)
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = 'rgba(220, 200, 162, 0.88)'
    ctx.textAlign = 'left'
    ctx.fillText(tag, dx + 2, dy - 9)
    ctx.restore()
  }
}
