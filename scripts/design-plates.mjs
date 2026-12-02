import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { BACKGROUND, detector, capture, demosaic, calibrate, stretch } from '../src/science/darkroom.ts'

// Frozen exposures make the design studies instant to switch on a phone.
// Run with Node 22.18+, ImageMagick and FFmpeg after changing the camera model.
const width = 704, height = 462, size = width * height
const output = 'public/ideas/placas'
mkdirSync(output,{ recursive: true })
const raw = execFileSync('magick',['public/images/andromeda.webp','-resize',width+'x'+height+'!','-depth','8','rgba:-'],{maxBuffer:4e6})
const camera = detector(new Uint8ClampedArray(raw),width,height)
const sumRaw = new Float64Array(size), sumCalibrated = new Float64Array(size)
const sumDark = new Float64Array(size)
const exposures = 64
const sequence = new Uint8ClampedArray(exposures * size)
const thumbWidth = 88, thumbHeight = 58, columns = 8
const sheetWidth = columns * thumbWidth
const sheet = new Uint8ClampedArray(sheetWidth * columns * thumbHeight)
const rawBrightness = electrons => 255 * stretch(electrons - 8.5, 4)
let first
for (let frame=0; frame<exposures; frame++) {
  const values = capture(camera,'light',frame)
  if (frame === 0) first = values
  for (let i=0; i<size; i++) {
    sumRaw[i] += values[i]
    sequence[frame * size + i] = rawBrightness(sumRaw[i] / (frame + 1))
    sumDark[i] += values[i] - camera.bias[i] - camera.dark[i]
    sumCalibrated[i] += calibrate(values[i],camera.bias[i],camera.dark[i],camera.flat[i])
  }
  // The small plate arriving on the pile is the incoming exposure, while
  // the large plate shows the running mean. Both use the same display curve.
  const left = frame % columns * thumbWidth
  const top = Math.floor(frame / columns) * thumbHeight
  for (let y = 0; y < thumbHeight; y++) {
    const row = Math.floor((y + 0.5) * height / thumbHeight) * width
    for (let x = 0; x < thumbWidth; x++) {
      const sample = row + Math.floor((x + 0.5) * width / thumbWidth)
      sheet[(top + y) * sheetWidth + left + x] = rawBrightness(values[sample])
    }
  }
}
execFileSync('ffmpeg', [
  '-v','error','-y','-f','rawvideo','-pixel_format','gray','-video_size',width+'x'+height,
  '-framerate','12','-i','pipe:0','-an','-c:v','libvpx-vp9','-pix_fmt','yuv420p',
  '-crf','19','-b:v','0','-g','12','-threads','2','-row-mt','1',output+'/apilado.webm'
], { input:sequence })
execFileSync('magick', ['-size',sheetWidth+'x'+columns*thumbHeight,'-depth','8','gray:-',
  '-quality','84',output+'/lights.webp'], { input:sheet })
function write(name, pixel) {
  const bytes = new Uint8ClampedArray(3*size)
  for (let i=0; i<size; i++) {
    const v = pixel(i)
    if (typeof v === 'number') bytes.fill(v,3*i,3*i+3)
    else bytes.set(v,3*i)
  }
  execFileSync('magick',['-size',width+'x'+height,'-depth','8','rgb:-','-quality','85',output+'/'+name+'.webp'],{input:bytes})
}
const gray = i => .2126*raw[4*i]+.7152*raw[4*i+1]+.0722*raw[4*i+2]
const surround = execFileSync('magick',['-size',width+'x'+height,'-depth','8','rgba:-','-colorspace','gray','-blur','0x4','-depth','8','gray:-'],{input:raw,maxBuffer:2e6})
write('ocular',i=>{
  const x = (i%width)/width-.507, y = (Math.floor(i/width)/height-.51)*height/width
  const u = .85*x+.527*y, v = -.527*x+.85*y
  const r = Math.hypot(u,v*2.7)
  const bulge = 67*Math.exp(-r*36)+20*Math.exp(-r*9)
  const star = Math.max(0,gray(i)-surround[i]-28)*.78
  return 12+bulge+star
})
// Single and mean share the same transfer. A common display pedestal is
// removed from raw views so the residual camera pattern remains visible.
write('light', i=>255*stretch(first[i]-8.5,4))
write('media', i=>255*stretch(sumRaw[i]/64-8.5,4))
write('dark', i=>255*stretch(sumDark[i]/64-BACKGROUND,4))
const mean = Float32Array.from(sumCalibrated,v=>v/64)
write('flat',i=>255*stretch(mean[i],4))
const rgb = demosaic(mean,width,height)
function color(i,strength) {
  const r = Math.max(0,rgb[i*3]), g = Math.max(0,rgb[i*3+1]), b = Math.max(0,rgb[i*3+2])
  const lum = .2126*r+.7152*g+.0722*b
  const gain = lum ? 255*stretch(lum,strength)/lum : 0
  return [gain*r,gain*g,gain*b]
}
write('rgb',i=>color(i,4))
write('revelado',i=>color(i,17))
