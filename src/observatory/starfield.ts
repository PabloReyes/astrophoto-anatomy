/**
 * Deep-space parallax starfield with gentle stage-reactive nebula glow.
 * Runs at low overhead and respects prefers-reduced-motion.
 */

interface Star {
  x: number
  y: number
  z: number
  r: number
  hue: string
  phase: number
  speed: number
}

const STAGE_TINTS: readonly [string, string][] = [
  ['rgba(68, 178, 224, 0.13)', 'rgba(235, 182, 102, 0.08)'], // 0: Óptica
  ['rgba(110, 148, 142, 0.11)', 'rgba(54, 82, 92, 0.08)'],   // 1: Ocular
  ['rgba(59, 232, 152, 0.12)', 'rgba(72, 168, 224, 0.09)'],  // 2: Montura y Guiado
  ['rgba(230, 178, 96, 0.12)', 'rgba(92, 128, 168, 0.07)'],  // 3: 1 Light
  ['rgba(242, 194, 114, 0.14)', 'rgba(72, 148, 206, 0.09)'], // 4: Apilado
  ['rgba(228, 86, 62, 0.14)', 'rgba(182, 104, 52, 0.07)'],   // 5: Darks
  ['rgba(74, 198, 226, 0.14)', 'rgba(112, 142, 232, 0.08)'], // 6: Flats & Bias
  ['rgba(176, 98, 232, 0.12)', 'rgba(78, 182, 240, 0.10)'],  // 7: RGB Bayer
  ['rgba(242, 186, 112, 0.14)', 'rgba(128, 102, 224, 0.11)'],// 8: Revelado
]

export class StarfieldBackdrop {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private stars: Star[] = []
  private raf = 0
  private width = 0
  private height = 0
  private pointerX = 0.5
  private pointerY = 0.5
  private smoothX = 0.5
  private smoothY = 0.5
  private stageIndex = 0
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.resize()
    this.seedStars()
    window.addEventListener('resize', () => this.resize())
    window.addEventListener(
      'pointermove',
      (e) => {
        this.pointerX = e.clientX / Math.max(1, window.innerWidth)
        this.pointerY = e.clientY / Math.max(1, window.innerHeight)
      },
      { passive: true },
    )
    this.start()
  }

  setStage(index: number) {
    this.stageIndex = Math.max(0, Math.min(STAGE_TINTS.length - 1, index))
    if (this.reducedMotion.matches) this.render(0)
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.canvas.width = Math.floor(this.width * dpr)
    this.canvas.height = Math.floor(this.height * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  private seedStars() {
    const palette = ['#fff7e8', '#e6f0ff', '#cfe3ff', '#ffe2ba', '#ffffff']
    this.stars = []
    let seed = 918273
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    const count = 170
    for (let i = 0; i < count; i++) {
      const z = 0.25 + rnd() * 0.85
      this.stars.push({
        x: rnd(),
        y: rnd(),
        z,
        r: 0.45 + rnd() * 1.45 * z,
        hue: palette[Math.floor(rnd() * palette.length)],
        phase: rnd() * Math.PI * 2,
        speed: 0.4 + rnd() * 1.6,
      })
    }
  }

  private render(time: number) {
    const { ctx, width, height } = this
    ctx.clearRect(0, 0, width, height)

    // Smooth parallax interpolation
    this.smoothX += (this.pointerX - this.smoothX) * 0.04
    this.smoothY += (this.pointerY - this.smoothY) * 0.04

    const [c1, c2] = STAGE_TINTS[this.stageIndex]
    const g1 = ctx.createRadialGradient(
      width * (0.28 + (this.smoothX - 0.5) * 0.06),
      height * (0.34 + (this.smoothY - 0.5) * 0.06),
      20,
      width * 0.34,
      height * 0.4,
      Math.max(width, height) * 0.72,
    )
    g1.addColorStop(0, c1)
    g1.addColorStop(1, 'rgba(5, 7, 12, 0)')
    ctx.fillStyle = g1
    ctx.fillRect(0, 0, width, height)

    const g2 = ctx.createRadialGradient(
      width * (0.82 - (this.smoothX - 0.5) * 0.04),
      height * (0.76 - (this.smoothY - 0.5) * 0.04),
      10,
      width * 0.78,
      height * 0.74,
      Math.max(width, height) * 0.56,
    )
    g2.addColorStop(0, c2)
    g2.addColorStop(1, 'rgba(5, 7, 12, 0)')
    ctx.fillStyle = g2
    ctx.fillRect(0, 0, width, height)

    const t = time * 0.001
    for (const s of this.stars) {
      const ox = (this.smoothX - 0.5) * 26 * s.z
      const oy = (this.smoothY - 0.5) * 20 * s.z
      const x = ((s.x * width + ox) % width + width) % width
      const y = ((s.y * height + oy) % height + height) % height
      const twinkle = this.reducedMotion.matches ? 0.75 : 0.48 + 0.52 * Math.sin(t * s.speed + s.phase)
      ctx.globalAlpha = (0.24 + 0.58 * s.z) * twinkle
      ctx.fillStyle = s.hue
      ctx.beginPath()
      ctx.arc(x, y, s.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private start() {
    if (this.reducedMotion.matches) {
      this.render(0)
      return
    }
    const loop = (now: number) => {
      this.render(now)
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
  }
}
