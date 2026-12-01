import { calibrate, capture, COUNTS, type Detector } from '../science/darkroom.ts'
import { meanImage } from '../science/stacking.ts'

self.onmessage = ({ data }: MessageEvent<{ camera: Detector, first: number }>) => {
  const { camera, first } = data
  const sum = new Float64Array(camera.source.length)
  for (let n=1; n<=COUNTS[COUNTS.length-1]; n++) {
    const raw = capture(camera, 'light', first+n-1)
    for (let i=0; i<raw.length; i++) {
      sum[i] += calibrate(raw[i], camera.bias[i], camera.dark[i], camera.flat[i])
    }
    if (COUNTS.some(count => count === n)) {
      const mean = meanImage(sum,n)
      self.postMessage({ count: n, mean }, { transfer: [mean.buffer] })
    }
  }
  self.close()
}
