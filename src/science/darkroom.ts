import { poisson, randomGenerator } from './stacking.ts'

export const COUNTS = [1, 4, 16, 64, 120] as const
export const BACKGROUND = 1.4
export const READ = 1.45
export const FLAT_LEVEL = 36
export const WHITE = 65
export type FrameType = 'light' | 'dark' | 'flat' | 'bias'
export type Channel = 'RGB' | 'R' | 'G' | 'B'
export interface Detector {
  width: number
  height: number
  source: Float32Array
  bias: Float32Array
  dark: Float32Array
  flat: Float32Array
}

export function filterIndex(x: number, y: number) {
  return (x % 2) + (y % 2)
}

export function detector(pixels: Uint8ClampedArray, width: number, height: number): Detector {
  const size = width * height
  const source = new Float32Array(size), bias = new Float32Array(size)
  const dark = new Float32Array(size), flat = new Float32Array(size)
  const random = randomGenerator(202612)
  for (let i=0; i<size; i++) {
    const x = i % width, y = Math.floor(i / width)
    const u = x / width, v = y / height
    const channel = filterIndex(x, y)
    // An illustrative intensity template derived from a published display image.
    source[i] = WHITE * (pixels[4*i + channel] / 255) ** 1.55
    const radius = ((u-.5)/.71)**2 + ((v-.5)/.71)**2
    const dust = Math.exp(-(((u-.68)/.058)**2 + ((v-.34)/.065)**2))
    flat[i] = (1 - .53*radius) * (1 - .62*dust)
    bias[i] = 8.5 + 1.1*Math.sin(x*.16) + .75*Math.cos(y*.14)
    dark[i] = .45 + (random() < .003 ? 20 + 18*random() : .4*random())
  }
  return { width, height, source, bias, dark, flat }
}

export function calibrate(raw: number, bias: number, dark: number, flat: number) {
  return (raw - (bias + dark)) / flat - BACKGROUND
}

export function capture(camera: Detector, frame: FrameType, index = 0) {
  const typeSeed = { light: 37, dark: 83, flat: 101, bias: 117 }[frame]
  const random = randomGenerator(Math.imul(index + typeSeed, 0x9e3779b1))
  const result = new Float32Array(camera.source.length)
  for (let i=0; i<result.length; i+=2) {
    const radius = Math.sqrt(-2*Math.log(1-random())), angle = Math.PI*2*random()
    const noise = [Math.cos(angle)*radius, Math.sin(angle)*radius]
    for (let k=0; k<2 && i+k<result.length; k++) {
      const j = i+k
      let electrons = 0
      if (frame === 'light') electrons = camera.flat[j]*(camera.source[j]+BACKGROUND) + camera.dark[j]
      if (frame === 'dark') electrons = camera.dark[j]
      if (frame === 'flat') electrons = camera.flat[j]*FLAT_LEVEL
      result[j] = camera.bias[j] + poisson(electrons, random) + READ*noise[k]
    }
  }
  return result
}

// Each measured value is retained. Missing channels use the nearest samples of
// the relevant filter, including at the edges of the mosaic.
export function demosaic(mosaic: Float32Array, width: number, height: number) {
  const rgb = new Float32Array(3*mosaic.length)
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const i = y*width+x, own = filterIndex(x,y)
      const sum = [0,0,0], n = [0,0,0]
      for (let yy=Math.max(0,y-1); yy<=Math.min(height-1,y+1); yy++) {
        for (let xx=Math.max(0,x-1); xx<=Math.min(width-1,x+1); xx++) {
          const channel = filterIndex(xx,yy)
          sum[channel] += mosaic[yy*width+xx]
          n[channel]++
        }
      }
      for (let c=0; c<3; c++) rgb[3*i+c] = c === own ? mosaic[i] : sum[c]/n[c]
    }
  }
  return rgb
}

export function stretch(value: number, strength: number) {
  const linear = Math.max(0, value / WHITE)
  return Math.min(1, strength ? Math.asinh(linear*strength)/Math.asinh(strength) : linear)
}
