export type Telescope = 'refractor' | 'newtonian'
export type Point = readonly [x: number, y: number]

export interface OpticalModel {
  kind: Telescope
  aperture: number
  focalLength: number
  axis: number
  focus: Point
  rays: Point[][]
}

export function collectingArea(diameter: number) {
  return Math.PI * (diameter / 2) ** 2
}

export function fieldOfView(sensorWidth: number, focalLength: number) {
  return 2 * Math.atan(sensorWidth / (2 * focalLength)) * 180 / Math.PI
}

export function opticalModel(kind: Telescope): OpticalModel {
  const axis = 173
  if (kind === 'refractor') {
    const lens = 240
    const focalLength = 500
    const focus: Point = [lens + focalLength, axis]
    const rays: Point[][] = [-48, -32, -16, 0, 16, 32, 48].map(height =>
      [[35, axis + height], [lens, axis + height], focus])
    return { kind, axis, aperture: 100, focalLength, focus, rays }
  }

  const vertex = 805
  const focalLength = 600
  const primeFocus = vertex - focalLength
  const secondary = 333
  const focus: Point = [secondary, axis - (secondary - primeFocus)]
  // The reflecting face lies on y-axis = x-secondary. Its reflection of the
  // prime focus is the sensor position. Rays avoid its central obscuration.
  const rays: Point[][] = [-58, -43, -28, 28, 43, 58].map(height => {
    const primaryX = vertex - height ** 2 / (4 * focalLength)
    const slope = height / (primaryX - primeFocus)
    const interceptX = (secondary - slope * primeFocus) / (1 - slope)
    return [[35, axis + height], [primaryX, axis + height],
      [interceptX, axis + interceptX - secondary], focus]
  })
  return { kind, axis, aperture: 120, focalLength, focus, rays }
}
