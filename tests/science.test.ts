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
