import './style.css'
import { frames, steps } from './lessons.ts'
import { BACKGROUND, calibrate, capture, COUNTS, demosaic, detector, FLAT_LEVEL, stretch, WHITE, type Channel, type Detector, type FrameType } from './science/darkroom.ts'
import { paintColor, paintMono } from './rendering/darkroom.ts'
import { telescopeDrawing } from './rendering/telescope.ts'
import type { Telescope } from './science/optics.ts'

function el<T extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as T }
const reference = el<HTMLImageElement>('reference')
const screen = el('screen')
const left = el<HTMLCanvasElement>('left-image'), right = el<HTMLCanvasElement>('right-image')
const wipe = el<HTMLInputElement>('wipe')
const controls = el('controls')
const stationLinks = [...document.querySelectorAll<HTMLAnchorElement>('[data-step]')]
const fraction = (value: number) => value.toLocaleString('es-ES', { maximumFractionDigits: 1 })
const icon = (id: string) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`

let step = 0, shot = 0, countIndex = 2, strength = 15, split = 34
let frame: FrameType = 'light', channel: Channel = 'RGB', effect = false
let camera: Detector | undefined
let light: Float32Array, calibratedSingle: Float32Array
const calibrationSamples = new Map<FrameType, Float32Array>()
const stacks = new Map<number, Float32Array>()
let cachedRgb: Float32Array | undefined, cachedCount = 0
let probeX = .58, probeY = .49
let eyeComparison = false
let comparing = true
let simulationFailed = false
let worker: Worker | null = null

function updateSplit(value: number) {
  split = Math.max(0, Math.min(100, Math.round(value)))
  wipe.value = String(split)
  wipe.setAttribute('aria-valuetext', split + ' % de la vista izquierda')
  screen.style.setProperty('--split', split+'%')
}
wipe.addEventListener('input', () => updateSplit(Number(wipe.value)))
function positionWipe(event: PointerEvent) {
  const box = screen.getBoundingClientRect()
  updateSplit(100*(event.clientX-box.left)/box.width)
}
wipe.addEventListener('pointerdown', event => {
  event.preventDefault()
  wipe.focus({ preventScroll: true })
  wipe.setPointerCapture(event.pointerId)
  positionWipe(event)
})
wipe.addEventListener('pointermove', event => { if (wipe.hasPointerCapture(event.pointerId)) positionWipe(event) })
updateSplit(split)

function setView(leftName: string | null, rightName: string, hint: string, showPhoto = false) {
  comparing = leftName !== null
  for (const id of ['left-layer','left-label','divider','wipe']) el(id).hidden = !comparing
  el('eye-plate').hidden = !(step === 0 && eyeComparison)
  left.hidden = step === 0 && eyeComparison
  el('left-label').textContent = leftName
  el('right-label').textContent = rightName
  el('view-hint').textContent = hint
  el('view-mode').textContent = comparing ? 'Comparador' : step === 3 ? 'Lectura de color' : 'Sensor simulado'
  el('hint-icon').querySelector('use')!.setAttribute('href', comparing ? '#move' : step === 3 ? '#target' : '#sensor')
  reference.hidden = !showPhoto
  right.hidden = showPhoto
  left.setAttribute('aria-label',leftName || 'Lectura simulada')
  right.setAttribute('aria-label',rightName)
  screen.classList.toggle('probing',step === 3)
  el('probe').hidden = step !== 3
}

function paintCalibration(data: Detector) {
  const sample = frame === 'light' ? light : calibrationSamples.get(frame)!
  const settings = frames[frame]
  if (!effect) {
    setView(null, settings.name+' simulado', frame === 'flat' ? 'Luz uniforme sobre el mismo sensor.' : 'Contraste ampliado para ver el patrón del sensor.')
    paintMono(right,sample,value => {
      if (frame === 'flat') return (value-7)/(FLAT_LEVEL*1.14)
      if (frame === 'bias') return (value-3)/12
      if (frame === 'dark') return (value-7)/15
      return stretch(value-7,5)
    })
    return
  }
  const cue = 'Desliza la línea para ver la corrección.'
  if (frame === 'bias') {
    const flat = calibrationSamples.get('flat')!
    setView('Flat con bias','Flat sin bias',cue)
    paintMono(left,flat,value => value/55)
    paintMono(right,flat,(value,i) => (value-data.bias[i])/55)
  } else if (frame === 'flat') {
    setView('Sin corregir el flat','Con flat normalizado',cue)
    paintMono(left,light,(v,i) => stretch(v-data.bias[i]-data.dark[i]-BACKGROUND,8))
    paintMono(right,light,(v,i) => stretch(calibrate(v,data.bias[i],data.dark[i],data.flat[i]),8))
  } else {
    setView('Light sin calibrar',frame === 'dark' ? 'Dark sustraído' : 'Light calibrado',cue)
    paintMono(left,light,v => stretch(v-8.5,6))
    paintMono(right,light,(v,i) => stretch(frame === 'dark' ? v-data.bias[i]-data.dark[i] : calibrate(v,data.bias[i],data.dark[i],data.flat[i]),6))
  }
}

function sensorPosition(data: Detector) {
  return [Math.min(data.width-2,2*Math.floor(probeX*data.width/2)),Math.min(data.height-2,2*Math.floor(probeY*data.height/2))]
}

function updateProbe(data: Detector, mean: Float32Array) {
  const [x,y] = sensorPosition(data)
  const grid = el('bayer-grid')
  const tags = ['R','G','G','B']
  for (let i=0; i<4; i++) {
    const cell = grid.children[i]
    cell.querySelector('b')!.textContent = fraction(mean[(y+Math.floor(i/2))*data.width+x+i%2])
    cell.setAttribute('aria-label',tags[i]+' '+cell.querySelector('b')!.textContent+' electrones')
  }
  const counts = [mean[y*data.width+x], (mean[y*data.width+x+1]+mean[(y+1)*data.width+x])/2, mean[(y+1)*data.width+x+1]]
  const strongest = counts.indexOf(Math.max(...counts))
  el('dominant').textContent = 'En esta muestra domina el '+['rojo','verde','azul'][strongest]+'.'
  const box = screen.getBoundingClientRect()
  const scale = Math.max(box.width/data.width,box.height/data.height)
  el('probe').style.left = (box.width/2 + (probeX-.5)*data.width*scale)+'px'
  el('probe').style.top = (box.height/2 + (probeY-.5)*data.height*scale)+'px'
}

function histogram(bins: Uint32Array) {
  const chart = el<SVGElement & HTMLElement>('histogram')
  // Square-root vertical scaling keeps the sparse bright tail legible.
  const peak = Math.sqrt(Math.max(...bins,1))
  const points = Array.from(bins,(n,i) => `${i*4},${48-46*Math.sqrt(n)/peak}`).join(' ')
  chart.querySelector('polygon')!.setAttribute('points','0,48 '+points+' 252,48')
}

function draw() {
  if (!camera) return
  const count = COUNTS[countIndex]
  const mean = stacks.get(count)
  const cue = 'Desliza la línea para comparar.'
  if (step === 0) {
    if (eyeComparison) {
      setView('Ocular · aproximación','Light simulado · 30 s',cue)
    } else {
      setView('Light simulado','Fotografía de referencia',cue,true)
    }
    paintMono(eyeComparison ? right : left,light,v => Math.max(0,(v-7)/WHITE))
  } else if (step === 1) {
    paintCalibration(camera)
  } else if (!mean) {
    prepareStack()
    setView(null, 'Preparando el apilado', 'Calculando las exposiciones de esta observación.')
    right.getContext('2d')!.clearRect(0,0,right.width,right.height)
  } else if (step === 2) {
    setView('1 light',count+' × 30 s',cue)
    paintMono(left,calibratedSingle,v => stretch(v,9))
    paintMono(right,mean,v => stretch(v,9))
  } else {
    if (cachedCount !== count || !cachedRgb) {
      cachedRgb = demosaic(mean,camera.width,camera.height)
      cachedCount = count
    }
    if (step === 3) {
      setView(null,channel === 'RGB' ? 'Reconstrucción RGB' : 'Intensidad · '+channel,'Toca la galaxia para medir otro punto.')
      paintColor(right,cachedRgb,channel,12)
      updateProbe(camera,mean)
    } else {
      setView('Escala lineal','Estirado de brillo',cue)
      paintColor(left,cachedRgb,'RGB',0)
      histogram(paintColor(right,cachedRgb,'RGB',strength))
    }
  }
}

new ResizeObserver(() => {
  const mean = stacks.get(COUNTS[countIndex])
  if (step === 3 && camera && mean) updateProbe(camera,mean)
}).observe(screen)
screen.addEventListener('click', event => {
  if (step !== 3 || !camera) return
  const box = screen.getBoundingClientRect()
  const scale = Math.max(box.width/camera.width,box.height/camera.height)
  probeX = .5+(event.clientX-box.left-box.width/2)/(camera.width*scale)
  probeY = .5+(event.clientY-box.top-box.height/2)/(camera.height*scale)
  draw()
})

function controlsForStep() {
  if (step === 0) return `<div class="segments compare-mode" role="group" aria-label="Vistas que comparar"><button data-compare="eye" aria-pressed="${eyeComparison}">Ocular / light</button><button data-compare="photo" aria-pressed="${!eyeComparison}">Light / fotografía</button></div><div class="exposure"><span class="micro">Exposición individual</span><strong>30 <em>s</em></strong></div>
    <button class="minor action" data-action="shoot">${icon('camera')} Disparar otro light</button><p class="feedback" aria-live="polite" id="shot-note">${shot ? 'Toma '+(shot+1)+'. El grano cambia de lugar.' : 'Observa el grano entre las estrellas.'}</p>`
  if (step === 1) return `<div class="segments frame-options" aria-label="Tipo de toma">${Object.entries(frames).map(([key,f])=>`<button data-frame="${key}" aria-pressed="${frame === key}"><small>${f.name}</small>${f.action}</button>`).join('')}</div>
    <p class="detail">${effect ? frames[frame].effect : frames[frame].note}</p><button class="minor action" data-action="effect" aria-pressed="${effect}">${icon('layers')} ${effect ? 'Ver la toma' : 'Ver su efecto'}</button>`
  if (step === 2) return `<label class="range-head" for="count-range">Exposiciones <output id="count-readout">${COUNTS[countIndex]}</output></label>
    <input class="slider" id="count-range" type="range" min="0" max="4" value="${countIndex}" aria-valuetext="${COUNTS[countIndex]} exposiciones"><div class="tick-row">${COUNTS.map(n=>`<span>${n}</span>`).join('')}</div>
    <div class="readouts"><div><span>Tiempo de luz</span><strong id="integration"></strong></div><div><span>Ganancia S/R ideal</span><strong id="gain"></strong></div></div><p class="detail">Cuadruplicar el tiempo duplica la relación señal/ruido si las fluctuaciones son independientes.</p>`
  if (step === 3) return `<div class="segments channel-opts" aria-label="Banda mostrada">${(['R','G','B','RGB'] as const).map(c=>`<button data-channel="${c}" aria-pressed="${channel===c}">${c}</button>`).join('')}</div>
    <div class="probe-panel"><div id="bayer-grid" class="bayer-grid">${['R','G','G','B'].map(c=>`<span class="cell-${c}"><small>${c}</small><b>–</b></span>`).join('')}</div><div><b>Mosaico RGGB</b><p>Electrones medios en cuatro píxeles vecinos.</p><button class="inline" data-action="sample">Muestrear otro punto</button></div></div><p class="detail"><span id="dominant"></span> El revelado estima las bandas que faltan con los píxeles vecinos.</p>`
  return `<label class="range-head" for="stretch-range">Estirado <output id="stretch-readout">${strength}</output></label><input id="stretch-range" class="slider" type="range" min="0" max="48" step="1" value="${strength}"><div class="tick-row"><span>Lineal</span><span>Intenso</span></div>
    <div class="hist-head"><span class="micro">Histograma de pantalla</span></div><svg id="histogram" viewBox="0 0 252 50" role="img" aria-label="Distribución de brillo después del estirado"><polygon/></svg><p class="detail">A la izquierda están los píxeles oscuros. El estirado separa sus tonos para que el ojo pueda distinguirlos.</p>`
}

function metrics() {
  if (step === 2) {
    const count = COUNTS[countIndex]
    el('integration').textContent = count === 1 ? '30 s' : fraction(count/2)+' min'
    el('gain').textContent = fraction(Math.sqrt(count))+'×'
    el('count-readout').textContent = String(count)
    el('count-range').setAttribute('aria-valuetext',count+' exposiciones')
  }
  if (step === 4) el('stretch-readout').textContent = String(strength)
}

function renderControls(restoreSelector?: string) {
  controls.innerHTML = controlsForStep()
  metrics()
  draw()
  if (restoreSelector) controls.querySelector<HTMLElement>(restoreSelector)?.focus({ preventScroll: true })
}
controls.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button')
  if (!button) return
  if (button.dataset.compare) {
    eyeComparison = button.dataset.compare === 'eye'
    renderControls(`[data-compare="${button.dataset.compare}"]`)
  } else if (button.dataset.frame) {
    frame = button.dataset.frame as FrameType; effect = false
    renderControls(`[data-frame="${frame}"]`)
  } else if (button.dataset.channel) {
    channel = button.dataset.channel as Channel
    renderControls(`[data-channel="${channel}"]`)
  } else if (button.dataset.action === 'effect') {
    effect = !effect; renderControls('[data-action="effect"]')
  } else if (button.dataset.action === 'shoot' && camera) {
    shot++
    resetLight(camera)
    el('shot-note').textContent = 'Toma '+(shot+1)+'. El grano cambia de lugar.'
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      (eyeComparison ? right : left).animate([{ opacity: .15 },{ opacity: 1 }],{ duration: 230 })
    draw()
  } else if (button.dataset.action === 'sample') {
    probeX = probeX > .6 ? .34 : probeX+.14
    probeY = probeY > .59 ? .41 : probeY+.075
    draw()
  }
})
controls.addEventListener('input', event => {
  const input = event.target as HTMLInputElement
  if (input.id === 'count-range') countIndex = Number(input.value)
  if (input.id === 'stretch-range') strength = Number(input.value)
  metrics(); draw()
})

function showStep() {
  step = Math.max(0,steps.findIndex(s => s.id === location.hash.slice(1)))
  document.querySelector<HTMLElement>('.lesson-body')!.scrollTop = 0
  const lesson = steps[step]
  const progress = '0'+(step+1)+' / 05'
  el('step-num').textContent = el('progress').textContent = progress
  el('step-name').textContent = lesson.label
  el('question').innerHTML = lesson.question
  el('description').innerHTML = lesson.description
  el('next').querySelector('span')!.textContent = lesson.next
  stationLinks.forEach((a,i) => {
    if (i===step) a.setAttribute('aria-current','step')
    else a.removeAttribute('aria-current')
  })
  if ((split < 3 || split > 97) && comparing) updateSplit(42)
  renderControls()
  if (screen.getBoundingClientRect().bottom < innerHeight*.55) window.scrollTo({ top: 0, behavior: 'instant' })
}
window.addEventListener('hashchange',showStep)
el('next').addEventListener('click',() => {
  location.hash = steps[(step+1)%steps.length].id
  el('question').focus({ preventScroll: true })
})
showStep()

async function loadObservation() {
  await reference.decode()
  const width = 448
  const height = 2*Math.round(width*reference.naturalHeight/reference.naturalWidth/2)
  const scratch = document.createElement('canvas')
  scratch.width = left.width = right.width = width
  scratch.height = left.height = right.height = height
  const ctx = scratch.getContext('2d')!
  ctx.drawImage(reference,0,0,width,height)
  camera = detector(ctx.getImageData(0,0,width,height).data,width,height)
  for (const type of ['dark','flat','bias'] as const) calibrationSamples.set(type,capture(camera,type))
  resetLight(camera)
  draw()
}

function resetLight(data: Detector) {
  worker?.terminate()
  worker = null
  light = capture(data,'light',shot)
  calibratedSingle = Float32Array.from(light,(v,i) => calibrate(v,data.bias[i],data.dark[i],data.flat[i]))
  stacks.clear()
  stacks.set(1,calibratedSingle)
  cachedRgb = undefined
  cachedCount = 0
}

function prepareStack() {
  if (worker || !camera) return
  const active = new Worker(new URL('./rendering/stack-worker.ts',import.meta.url),{ type: 'module' })
  worker = active
  active.onmessage = ({ data }: MessageEvent<{ count: number, mean: Float32Array }>) => {
    if (worker !== active) return
    stacks.set(data.count,data.mean)
    if (step >= 2 && COUNTS[countIndex] === data.count) draw()
  }
  active.onerror = showError
  active.postMessage({ camera, first: shot })
}

function showError() {
  if (simulationFailed) return
  simulationFailed = true
  el('load-status').textContent = 'La simulación no se ha podido cargar. Recarga la mesa para volver a intentarlo.'
}
loadObservation().catch(showError)

const viewer = document.querySelector<HTMLElement>('.viewer')!
function toggleExpanded(expand: boolean) {
  viewer.classList.toggle('expanded',expand)
  document.body.classList.toggle('viewer-open',expand)
  el('expand').setAttribute('aria-label',expand?'Reducir el visor':'Ampliar el visor')
  if (expand) {
    viewer.setAttribute('role','dialog'); viewer.setAttribute('aria-modal','true')
    viewer.setAttribute('aria-label','Visor ampliado')
  } else {
    viewer.removeAttribute('role'); viewer.removeAttribute('aria-modal'); viewer.removeAttribute('aria-label')
  }
  for (const other of document.querySelectorAll<HTMLElement>('.mast,.room-head,.lesson,.process')) other.inert = expand
}
el('expand').addEventListener('click',() => toggleExpanded(!viewer.classList.contains('expanded')))
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && viewer.classList.contains('expanded')) { toggleExpanded(false); el('expand').focus() }
})

for (const [trigger,id] of [['open-notes','notebook'],['open-optics','optics']]) {
  const dialog = el<HTMLDialogElement>(id)
  const close = dialog.querySelector<HTMLButtonElement>('.dismiss')!
  el(trigger).addEventListener('click',() => { dialog.showModal(); close.focus(); dialog.scrollTop = 0 })
  close.addEventListener('click',() => dialog.close())
  dialog.addEventListener('close',() => el(trigger).focus())
  dialog.addEventListener('click',event => {
    if (event.target !== dialog) return
    const box = dialog.getBoundingClientRect()
    if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close()
  })
}
let kind: Telescope = 'refractor'
const portrait = matchMedia('(max-width: 650px)'), reduced = matchMedia('(prefers-reduced-motion: reduce)')
let paused = false
function updateOptics() {
  el('optical-drawing').innerHTML = telescopeDrawing(kind,portrait.matches)
  el('optical-drawing').classList.toggle('paused',paused || reduced.matches)
  el('ray-motion').hidden = reduced.matches
  el('ray-motion').textContent = paused ? 'Animar rayos' : 'Pausar rayos'
  el('optics-caption').textContent = kind === 'refractor' ? 'La lente curva los rayos hasta reunirlos en el plano del sensor.' : 'El espejo principal concentra la luz. El secundario pliega el haz hacia la cámara lateral.'
  document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind === kind)))
}
document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(b=>b.addEventListener('click',()=>{ kind = b.dataset.kind as Telescope; updateOptics() }))
el('ray-motion').addEventListener('click',()=>{ paused = !paused; updateOptics() })
portrait.addEventListener('change',updateOptics); reduced.addEventListener('change',updateOptics)
updateOptics()
