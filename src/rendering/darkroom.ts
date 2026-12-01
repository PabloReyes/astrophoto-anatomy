import { stretch, type Channel } from '../science/darkroom.ts'

export function paintMono(canvas: HTMLCanvasElement, values: Float32Array, transfer: (v: number, i: number) => number) {
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(canvas.width, canvas.height)
  for (let i=0; i<values.length; i++) {
    const value = 255*transfer(values[i],i)
    image.data[4*i] = value
    image.data[4*i+1] = value
    image.data[4*i+2] = value
    image.data[4*i+3] = 255
  }
  ctx.putImageData(image,0,0)
}

export function paintColor(canvas: HTMLCanvasElement, rgb: Float32Array, channel: Channel, strength: number) {
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(canvas.width,canvas.height)
  const bins = new Uint32Array(64)
  for (let i=0; i<canvas.width*canvas.height; i++) {
    const offset = 3*i
    const r = Math.max(0,rgb[offset]), g = Math.max(0,rgb[offset+1]), b = Math.max(0,rgb[offset+2])
    if (channel === 'RGB') {
      // Stretch luminance and apply the same gain to all channels, preserving
      // their ratios until the display reaches its white limit.
      const lum = .2126*r + .7152*g + .0722*b
      const gain = lum ? 255*stretch(lum,strength)/lum : 0
      image.data[4*i] = gain*r; image.data[4*i+1] = gain*g; image.data[4*i+2] = gain*b
    } else {
      const level = 255*stretch(channel === 'R' ? r : channel === 'G' ? g : b,strength)
      image.data[4*i] = level; image.data[4*i+1] = level; image.data[4*i+2] = level
    }
    image.data[4*i+3] = 255
    const screenLum = .2126*image.data[4*i] + .7152*image.data[4*i+1] + .0722*image.data[4*i+2]
    bins[Math.min(63,Math.floor(screenLum/4))]++
  }
  ctx.putImageData(image,0,0)
  return bins
}
