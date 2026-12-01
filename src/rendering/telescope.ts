import { opticalModel, type Telescope } from '../science/optics.ts'

const ring = (x: number, y: number, height: number, width: number) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="2" fill="#28343d" stroke="#71808b"/>${Array.from({ length: Math.floor(width / 4) }, (_, i) => `<path d="M${x+2+i*4} ${y+2}v${height-4}" stroke="#0f1820"/>`).join('')}`

function leader(label: string, x: number, y: number, targetX: number, targetY: number, anchor = 'middle') {
  const elbowY = targetY > y ? y+13 : y-16
  return `<g class="label"><path d="M${targetX} ${targetY}L${x} ${elbowY}v${targetY > y ? -6 : 5}"/><text x="${x}" y="${y}" text-anchor="${anchor}">${label}</text></g>`
}

const definitions = `<defs>
<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#26353d" stroke-width=".7"/></pattern>
<pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0" stroke="#64727b" stroke-width=".8"/></pattern>
<linearGradient id="glass"><stop stop-color="#93d4df" stop-opacity=".5"/><stop offset=".45" stop-color="#6f9ca8" stop-opacity=".18"/><stop offset="1" stop-color="#b3d4d7" stop-opacity=".72"/></linearGradient>
</defs>`

const refractor = `<g class="tube" fill="#1e292f" stroke="#77848b">
<path d="M161 109H266L555 127H617L629 136H680V147H622L610 140H551L262 120H161Z"/>
<path d="M161 237H266L555 219H617L629 210H680V199H622L610 206H551L262 226H161Z"/>
<path d="M169 112H256L540 130L261 116H169Z M169 234H256L540 216L261 230H169Z" fill="url(#hatch)"/>
${[264,276,539,549].map(x => ring(x,x<300?109:126,x<300?12:13,7)+ring(x,x<300?225:207,x<300?12:13,7)).join('')}
${ring(226,104,16,25)}${ring(226,226,16,25)}
${ring(644,132,13,34)}${ring(644,201,13,34)}
<path d="M680 139H716V149H680Z M680 197H716V207H680Z M718 140H758V206H718V195H744V151H718Z" fill="#24313a"/>
<path d="M240 123Q218 173 240 223Q262 173 240 123Z" fill="url(#glass)" stroke="#a8d7e3"/>
<path d="M740 153V193" stroke="#bce2ef" stroke-width="4"/>
</g>`

const reflector = `<g class="tube" fill="#202c34" stroke="#7b8890">
<path d="M155 100H307V111H155Z M359 100H819V111H359Z M155 236H819V247H155Z"/>
<path d="M161 103H301 M366 104H810 M162 243H811" stroke="#afbbc1" stroke-dasharray="3 4"/>
<path d="M820 101H831V247H820Z M809 119H819V227H809Z"/>
<path d="M803.5 113Q806.5 173 803.5 233L811 235Q815 173 811 111Z" fill="url(#hatch)"/>
<path d="M803.5 113Q806.5 173 803.5 233" stroke="#b5dee5" stroke-width="3"/>
<path d="M312 152L354 194" stroke="#b7e0e7" stroke-width="5"/>
<path d="M307 110V70H317V111Z M350 110V70H360V111Z M305 68V34H362V68H354V43H313V68Z"/>
${ring(303,72,8,15)}${ring(349,72,8,15)}
<path d="M318 45H349" stroke="#c4e3ec" stroke-width="4"/>
</g>`

function portraitLabels(isLens: boolean) {
  const apertureY = 76
  const apertureLeft = isLens ? 130 : 124
  const apertureWidth = isLens ? 54 : 65
  const start = isLens ? 139 : 120, end = isLens ? 409 : 444
  const measurement = `<g class="dimension"><path d="M${apertureLeft} ${apertureY-3}v6m0-3h${apertureWidth}m0-3v6"/>
    <text x="202" y="79">Aperture</text><path d="M285 ${start}h8m-4 0V${end}m-4 0h8"/>
    <text text-anchor="middle" transform="translate(305 ${(start+end)/2}) rotate(-90)">${isLens?'Focal length · 500 mm':'Primary focal length · 600 mm (unfolded)'}</text></g>`
  const parts = isLens
    ? leader('Objective lens',68,136,157,139)+leader('Focal point',58,344,157,409)+leader('Camera sensor',88,455,149,411)
      +'<path class="plane" d="M108 409h107"/><text class="plane-label" x="222" y="426">Focal plane</text>'
    : leader('Secondary mirror',67,161,157,189)+leader('Primary mirror',65,460,157,444)+leader('Camera sensor',245,135,226,183)
      +leader('Focal point',231,239,226,189)+'<path class="plane" d="M226 165v46"/><text class="plane-label" x="217" y="217">Focal plane</text>'
  return measurement + leader('Parallel starlight',74,29,150,42) + parts
}

export function telescopeDrawing(kind: Telescope, portrait = false) {
  const model = opticalModel(kind)
  const isLens = kind === 'refractor'
  const rayPaths = model.rays.map(points => {
    const path = points.map(([x,y], i) => `${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
    return `<path class="beam" pathLength="1" d="${path}"/><path class="pulse" d="${path}"/>`
  }).join('')
  const annotations = isLens
    ? leader('Objective lens',268,57,242,119)+leader('Camera sensor',771,75,745,143)+leader('Focal point',764,244,740,173)
    : leader('Secondary mirror',443,66,340,178)+leader('Primary mirror',749,68,804,123)+leader('Camera sensor',240,37,316,44)+leader('Focal point',424,24,333,45)
  const apTop = model.axis-model.aperture/2, apBottom = model.axis+model.aperture/2
  const focalRule = isLens
    ? '<path d="M240 269v12m0-6H740m0-6v12"/><text x="490" y="299" text-anchor="middle">Focal length · 500 mm</text>'
    : '<path d="M205 269v12m0-6H805m0-6v12"/><text x="505" y="299" text-anchor="middle">Primary focal length · 600 mm (unfolded)</text>'
  const desktopLabels = `${annotations}
  ${leader('Parallel starlight',84,75,116,model.axis-32)}
  <g class="dimension"><path d="M140 ${apTop}h10m-5 0V${apBottom}m-5 0h10"/><text x="114" y="258" text-anchor="middle">Aperture</text><path d="M118 241l26 -14"/>
  ${focalRule}</g>
  ${isLens?'<path class="plane" d="M740 113v117"/><text class="plane-label" x="751" y="119">Focal plane</text>':'<path class="plane" d="M290 45h87"/><text class="plane-label" x="115" y="59">Focal plane</text><path class="plane" d="M204 55l86 -10"/>'}
  `
  const width = portrait ? 350 : 885, height = portrait ? 484 : 328
  return `<svg class="${portrait ? 'portrait' : 'landscape'}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="opt-title opt-desc" xmlns="http://www.w3.org/2000/svg">
  <title id="opt-title">${isLens?'Refracting':'Newtonian reflecting'} telescope optical cutaway</title>
  <desc id="opt-desc">${isLens?'Parallel rays bend at the objective and converge at the detector.':'Parallel rays reflect off a parabolic primary, then a flat diagonal redirects them to the side-mounted sensor.'}</desc>
  ${definitions}<rect width="${width}" height="${height}" fill="url(#grid)"/>
  <g transform="${portrait ? 'translate(250 9) scale(.54) rotate(90)' : ''}">
    <path d="M25 173H857" stroke="#56646d" stroke-dasharray="5 7"/>
    ${isLens?refractor:reflector}<g fill="none">${rayPaths}</g>
    <circle cx="${model.focus[0]}" cy="${model.focus[1]}" r="3" fill="#ffddab"/>
  </g><g class="annotations">${portrait ? portraitLabels(isLens) : desktopLabels}</g></svg>`
}
