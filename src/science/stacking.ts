// The expected scene and all per-frame noise are in photoelectrons per pixel.
export const SKY = 2.4
export const READ_NOISE = 2.0
export const EXPOSURE_SECONDS = 30
export const FRAME_COUNTS = [1, 2, 4, 8, 16, 32, 64] as const

export function randomGenerator(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let bits = Math.imul(state ^ (state >>> 15), state | 1)
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61)
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296
  }
}

export function poisson(mean: number, random: () => number) {
  // The modeled scene has low counts, so Knuth's exact sampler stays cheap.
  const threshold = Math.exp(-mean)
  let product = 1, count = 0
  do { product *= random(); count++ } while (product > threshold)
  return count - 1
}

function normalPair(random: () => number): [number, number] {
  const radius = Math.sqrt(-2 * Math.log(1 - random()))
  const phase = 2 * Math.PI * random()
  return [radius * Math.cos(phase), radius * Math.sin(phase)]
}

export function signalToNoise(source: number, frames: number) {
  return source * Math.sqrt(frames) / Math.sqrt(source + SKY + READ_NOISE ** 2)
}

// Analytic inclined disk, two spiral arms, central bulge and Gaussian stars.
// This synthetic object supplies known ground truth for comparing noise levels.
export function makeScene(width: number, height: number) {
  const scene = new Float32Array(width * height)
  const angle = -0.46, c = Math.cos(angle), s = Math.sin(angle)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x - width * .50) / width, dy = (y - height * .51) / width
      const u = dx*c + dy*s, v = (-dx*s + dy*c) / .35
      const r = Math.hypot(u, v), a = Math.atan2(v, u)
      const arms = .5 + .5*Math.cos(2*a - 7*Math.log(r + .018))
      scene[y*width+x] = 18*Math.exp(-r*36) + 7*Math.exp(-r*6.8)*(.48 + .52*arms**3)
    }
  }
  const random = randomGenerator(5317)
  const stars = Math.round(width * height / 145)
  for (let i=0; i<stars; i++) {
    const sx = random()*width, sy = random()*height
    const amplitude = 2 + 23*random()**4, sigma = (.003 + .0013*random())*width
    const reach = Math.ceil(3*sigma)
    for (let y=Math.max(0, Math.floor(sy)-reach); y<Math.min(height, Math.ceil(sy)+reach); y++) {
      for (let x=Math.max(0, Math.floor(sx)-reach); x<Math.min(width, Math.ceil(sx)+reach); x++) {
        const d2 = (x-sx)**2 + (y-sy)**2
        scene[y*width+x] += amplitude * Math.exp(-d2 / (2*sigma**2))
      }
    }
  }
  return scene
}

export function exposure(scene: Float32Array, index: number) {
  const random = randomGenerator(Math.imul(index + 1, 0x9e3779b1))
  const frame = new Float32Array(scene.length)
  for (let i=0; i<frame.length; i+=2) {
    const noise = normalPair(random)
    for (let j=0; j<2 && i+j<frame.length; j++) {
      frame[i+j] = poisson(scene[i+j] + SKY, random) - SKY + READ_NOISE*noise[j]
    }
  }
  return frame
}

export function meanImage(sum: Float64Array, count: number) {
  return Float32Array.from(sum, value => value / count)
}

export function displayValue(electrons: number) {
  return Math.min(1, Math.asinh(Math.max(0, electrons) / 1.8) / Math.asinh(23 / 1.8))
}
