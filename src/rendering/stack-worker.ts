import { exposure, FRAME_COUNTS, makeScene, meanImage } from '../science/stacking.ts'

// Send only the seven selectable mean images. Frames are sampled once and
// discarded, preserving the exact same first N exposures in every comparison.
self.onmessage = ({ data }: MessageEvent<{ width: number, height: number }>) => {
  const scene = makeScene(data.width, data.height)
  const sum = new Float64Array(scene.length)
  for (let n=1; n<=FRAME_COUNTS[FRAME_COUNTS.length-1]; n++) {
    const sample = exposure(scene, n-1)
    for (let i=0; i<sum.length; i++) sum[i] += sample[i]
    if (FRAME_COUNTS.some(count => count === n)) {
      const mean = meanImage(sum, n)
      self.postMessage({ count: n, mean }, { transfer: [mean.buffer] })
    }
  }
  self.close()
}
