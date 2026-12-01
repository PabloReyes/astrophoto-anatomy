import './style.css'
import { opticalModel, type Telescope } from './science/optics.ts'
import { displayValue, exposure, EXPOSURE_SECONDS, FRAME_COUNTS, makeScene } from './science/stacking.ts'
import { telescopeDrawing } from './rendering/telescope.ts'

function element<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T
}

const notes = element<HTMLDialogElement>('notes')
const closeNotes = element<HTMLButtonElement>('close-notes')
const menu = element('mobile-menu')
const menuButton = document.querySelector<HTMLButtonElement>('.menu-trigger')!

function showMenu(open: boolean) {
  menu.hidden = !open
  menuButton.setAttribute('aria-expanded', String(open))
  menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation')
}

menuButton.addEventListener('click', () => showMenu(menu.hidden))
menu.addEventListener('click', () => showMenu(false))
document.addEventListener('click', event => {
  if (!menu.hidden && !(event.target as Element).closest('.masthead')) showMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !menu.hidden) { showMenu(false); menuButton.focus() }
})

let notesOpener: HTMLElement | null = null
document.querySelectorAll<HTMLButtonElement>('.notes-trigger').forEach(button => {
  button.addEventListener('click', () => {
    notesOpener = button.closest('#mobile-menu') ? menuButton : button
    showMenu(false)
    notes.showModal()
    closeNotes.focus({ preventScroll: true })
    notes.scrollTop = button.dataset.note === 'noise' ? element('noise-note').offsetTop - 15 : 0
  })
})
closeNotes.addEventListener('click', () => notes.close())
notes.addEventListener('click', event => {
  if (event.target !== notes) return
  const box = notes.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) notes.close()
})
notes.addEventListener('close', () => notesOpener?.focus({ preventScroll: true }))

const heroObserver = new IntersectionObserver(([entry]) => {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-nav]')) {
    const current = link.dataset.nav === (entry.isIntersecting ? 'exhibition' : 'chapters')
    link.classList.toggle('current', current)
    if (current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}, { threshold: .12 })
heroObserver.observe(element('exhibition'))

const drawing = element('optical-drawing')
const typeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-kind]')]
const portraitDrawing = matchMedia('(max-width: 650px)')
let selectedTelescope: Telescope = 'refractor'
function selectTelescope(kind: Telescope) {
  selectedTelescope = kind
  const model = opticalModel(kind)
  drawing.innerHTML = telescopeDrawing(kind, portraitDrawing.matches)
  typeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.kind === kind)))
  element('aperture').textContent = model.aperture + ' mm'
  element('focal-length').textContent = model.focalLength + ' mm'
  element('f-ratio').textContent = 'ƒ/' + model.focalLength/model.aperture
  element('optics-explanation').textContent = kind === 'refractor'
    ? 'The objective bends parallel rays toward a single point on the sensor. The sensor surface sits in the focal plane.'
    : 'The primary mirror starts the rays converging. A flat secondary folds the final part of the path upward to the sensor.'
}
typeButtons.forEach(button => button.addEventListener('click', () => selectTelescope(button.dataset.kind as Telescope)))
selectTelescope('refractor')
portraitDrawing.addEventListener('change', () => selectTelescope(selectedTelescope))
const labels = element<HTMLButtonElement>('labels')
labels.addEventListener('click', () => {
  const hidden = drawing.classList.toggle('hide-labels')
  labels.setAttribute('aria-pressed', String(!hidden))
})
const motion = element<HTMLButtonElement>('motion')
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
let paused = false
function updateMotion() {
  const stopped = paused || motionPreference.matches
  drawing.classList.toggle('paused', stopped)
  motion.hidden = motionPreference.matches
  motion.style.display = motion.hidden ? 'none' : ''
  motion.setAttribute('aria-label', stopped ? 'Play ray motion' : 'Pause ray motion')
  motion.querySelector('use')!.setAttribute('href', stopped ? '#i-play' : '#i-pause')
}
motion.addEventListener('click', () => { paused = !paused; updateMotion() })
motionPreference.addEventListener('change', updateMotion)
updateMotion()

function paint(canvas: HTMLCanvasElement, electrons: Float32Array, warmPlate = false) {
  const context = canvas.getContext('2d')!
  const pixels = context.createImageData(canvas.width, canvas.height)
  for (let i=0; i<electrons.length; i++) {
    const brightness = displayValue(electrons[i])
    const offset = i*4
    pixels.data[offset] = 8 + (warmPlate ? 244 : 235)*brightness
    pixels.data[offset+1] = 11 + (warmPlate ? 205 : 233)*brightness
    pixels.data[offset+2] = 17 + (warmPlate ? 178 : 230)*brightness
    pixels.data[offset+3] = 255
  }
  context.putImageData(pixels, 0, 0)
}
const plate = element<HTMLCanvasElement>('plate-canvas')
const plateScene = makeScene(plate.width, plate.height)
paint(plate, plateScene, true)
paint(element<HTMLCanvasElement>('back-canvas'), exposure(plateScene, 0), true)
paint(element<HTMLCanvasElement>('middle-canvas'), exposure(plateScene, 1), true)

const single = element<HTMLCanvasElement>('single')
const stack = element<HTMLCanvasElement>('stack')
const range = element<HTMLInputElement>('frame-count')
const meanImages = new Map<number, Float32Array>()
function updateStack() {
  const count = FRAME_COUNTS[Number(range.value)]
  const mean = meanImages.get(count)
  element('count-output').textContent = String(count)
  element('gain').textContent = Math.sqrt(count).toFixed(2) + '×'
  range.setAttribute('aria-valuetext', count + (count === 1 ? ' exposure' : ' exposures'))
  if (!mean) {
    element('stack-status').textContent = 'Generating simulated exposures…'
    element('stack-metadata').textContent = 'Computing…'
    return
  }
  paint(stack, mean)
  element('stack-metadata').textContent = count + ' × ' + EXPOSURE_SECONDS + ' s'
  element('stack-status').textContent = 'Simulated detector data · ' + (count*EXPOSURE_SECONDS).toLocaleString('en-US') + ' s total integration'
}
range.addEventListener('input', updateStack)
updateStack()

const stackObserver = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return
  stackObserver.disconnect()
  const worker = new Worker(new URL('./rendering/stack-worker.ts', import.meta.url), { type: 'module' })
  worker.addEventListener('message', ({ data }: MessageEvent<{ count: number, mean: Float32Array }>) => {
    meanImages.set(data.count, data.mean)
    if (data.count === 1) paint(single, data.mean)
    if (data.count === FRAME_COUNTS[Number(range.value)]) updateStack()
  })
  worker.addEventListener('error', () => {
    element('stack-status').textContent = 'The exposure simulation could not load. Reload the page to try again.'
  })
  worker.postMessage({ width: single.width, height: single.height })
}, { rootMargin: '700px' })
stackObserver.observe(element('stacking'))
