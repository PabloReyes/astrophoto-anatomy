import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectingArea, fieldOfView, opticalModel } from '../src/science/optics.ts'
import { displayValue, exposure, makeScene, meanImage, poisson, randomGenerator, signalToNoise } from '../src/science/stacking.ts'

test('collecting area and field of view obey the geometric scaling laws', () => {
  assert.equal(collectingArea(200), 4*collectingArea(100))
  assert.ok(fieldOfView(22, 400) > fieldOfView(22, 800))
  assert.equal(fieldOfView(0, 500), 0)
})

test('refractor bends incoming parallel rays at a common lens plane', () => {
  const model = opticalModel('refractor')
  for (const [incoming, lens, focus] of model.rays) {
    assert.equal(incoming[1], lens[1])
    assert.equal(lens[0], model.focus[0]-model.focalLength)
    assert.deepEqual(focus, model.focus)
    assert.ok(Math.abs(lens[1] - model.axis) <= model.aperture/2)
  }
})

test('Newtonian rays reflect specularly at the parabola and secondary, avoiding its shadow', () => {
  const model = opticalModel('newtonian')
  const unit = (x: number,y: number) => [x/Math.hypot(x,y),y/Math.hypot(x,y)]
  for (const [incoming, primary, flat, sensor] of model.rays) {
    assert.equal(incoming[1], primary[1])
    assert.ok(Math.abs(incoming[1]-model.axis) > 21)
    assert.ok(Math.abs(flat[1]-model.axis) <= 21)
    const h = primary[1]-model.axis
    const [nx,ny] = unit(1,h/(2*model.focalLength))
    const [dx,dy] = unit(flat[0]-primary[0],flat[1]-primary[1])
    assert.ok(Math.abs(1-2*nx*nx-dx) < 1e-10)
    assert.ok(Math.abs(-2*nx*ny-dy) < 1e-10)
    const [outX,outY] = unit(sensor[0]-flat[0],sensor[1]-flat[1])
    assert.ok(Math.abs(outX-dy)<1e-10 && Math.abs(outY-dx)<1e-10)
    assert.deepEqual(sensor, model.focus)
  }
})

test('scene and frames are reproducible, while adjacent exposures are distinct', () => {
  const scene = makeScene(24,18)
  assert.deepEqual(scene, makeScene(24,18))
  assert.deepEqual(exposure(scene, 8), exposure(scene, 8))
  assert.notDeepEqual(exposure(scene, 8), exposure(scene, 9))
})

test('Poisson sampling has the requested mean and variance', () => {
  const random = randomGenerator(8)
  const n = 40000, rate = 4
  let sum = 0, squares = 0
  for (let i=0; i<n; i++) {
    const count = poisson(rate, random)
    sum += count; squares += count*count
  }
  assert.ok(Math.abs(sum/n-rate) < .06)
  assert.ok(Math.abs(squares/n-(sum/n)**2-rate) < .13)
})

test('equivalent exposures preserve signal and reduce measured RMS error by sqrt(N)', () => {
  const scene = new Float32Array(4000).fill(3)
  const sum = new Float64Array(scene.length)
  const first = exposure(scene,0)
  for (let n=0; n<16; n++) {
    const sample = exposure(scene,n)
    sample.forEach((value,i) => { sum[i] += value })
  }
  const rms = (frame: Float32Array) => Math.sqrt(frame.reduce((acc,v) => acc+(v-3)**2,0)/frame.length)
  const stack = meanImage(sum,16)
  assert.ok(Math.abs(stack.reduce((acc,v) => acc+v,0)/stack.length-3) < .08)
  assert.ok(Math.abs(rms(first)/rms(stack)-4) < .2)
  assert.equal(signalToNoise(3,16), 4*signalToNoise(3,1))
})

test('the shared display stretch is finite, monotone and bounded', () => {
  const counts = [-200,-1,0,.001,1,5,23,1000,1e20]
  const values = counts.map(displayValue)
  assert.ok(values.every(x => Number.isFinite(x) && x >= 0 && x <= 1))
  assert.deepEqual(values, [...values].sort((a,b) => a-b))
  assert.equal(values[0],0)
  assert.equal(values.at(-1),1)
})

import { BACKGROUND, calibrate, capture, demosaic, detector, filterIndex, stretch, WHITE } from '../src/science/darkroom.ts'

test('a matched dark contains the bias and a normalized flat corrects the multiplicative response', () => {
  const pixels = new Uint8ClampedArray(128*96*4).fill(100)
  const d = detector(pixels,128,96)
  for (let i=0; i<d.source.length; i++) {
    const raw = d.bias[i] + d.dark[i] + d.flat[i]*(d.source[i]+BACKGROUND)
    assert.ok(Math.abs(calibrate(raw,d.bias[i],d.dark[i],d.flat[i])-d.source[i]) < 1e-10)
    assert.ok(d.flat[i]>0 && d.flat[i]<=1)
  }
})

test('dark, bias and flat samples are independent of the object in the telescope', () => {
  const size = 40*32*4
  const faint = detector(new Uint8ClampedArray(size),40,32)
  const bright = detector(new Uint8ClampedArray(size).fill(175),40,32)
  for (const kind of ['dark','flat','bias'] as const) {
    assert.deepEqual(capture(faint,kind,0),capture(bright,kind,0))
    assert.notDeepEqual(capture(faint,kind,0),capture(faint,kind,1))
  }
  assert.notDeepEqual(capture(faint,'light'),capture(bright,'light'))
  assert.deepEqual(capture(faint,'light',1),capture(faint,'light',1))
})

test('averaging independent calibrated RGGB exposures reduces the measured RMS noise', () => {
  const d = detector(new Uint8ClampedArray(80*72*4).fill(71),80,72)
  const sum = new Float64Array(d.source.length)
  let first = 0
  for (let frame=0; frame<16; frame++) {
    const light = capture(d,'light',frame)
    for (let i=0; i<sum.length; i++) {
      const error = calibrate(light[i],d.bias[i],d.dark[i],d.flat[i])-d.source[i]
      if (!frame) first += error**2
      sum[i] += error
    }
  }
  const last = sum.reduce((total,x) => total+(x/16)**2,0)
  assert.ok(Math.abs(Math.sqrt(first/last)-4)<.2)
})

test('Bayer demosaicing preserves each measurement and reconstructs a uniform color at the edges', () => {
  const bands = [8,4,2], w = 12, h = 10
  const mosaic = Float32Array.from({ length:w*h },(_,i)=>bands[filterIndex(i%w,Math.floor(i/w))])
  const rgb = demosaic(mosaic,w,h)
  for (let i=0; i<mosaic.length; i++) assert.deepEqual(Array.from(rgb.slice(i*3,i*3+3)),bands)
  mosaic[17] = 50
  assert.equal(demosaic(mosaic,w,h)[17*3+filterIndex(17%w,Math.floor(17/w))],50)
})

test('screen stretch keeps the linear endpoint and lifts faint values monotonically', () => {
  assert.equal(stretch(WHITE/5,0),.2)
  assert.ok(stretch(WHITE/5,20)>.2)
  for (const strength of [0,1,16,48]) {
    const values = [-20,0,.2,2,20,65,1000].map(x => stretch(x,strength))
    assert.ok(values.every(x=>Number.isFinite(x) && x>=0 && x<=1))
    assert.deepEqual(values,[...values].sort((a,b)=>a-b))
  }
})
