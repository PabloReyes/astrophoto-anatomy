import { stretch } from '../science/darkroom.ts'
import type { Lang } from './i18n.ts'
import type { TrackingMode } from './tracking-stage.ts'
import type { TargetKind } from './targets.ts'

/**
 * Animated visual schematics explaining how each astronomical frame
 * (Ocular, Tracking/Mount, Light, Dark, Flat, Bias, Bayer RGGB, Stretch) is physically captured.
 */

export function trackingSchematic(mode: TrackingMode, lang: Lang = 'es'): string {
  const isEq = mode === 'eq-motor' || mode === 'eq-guided'
  const isGuided = mode === 'eq-guided'
  const theme = isGuided ? 'emerald-theme' : isEq ? '' : 'dark-theme'
  const badgeClass = isGuided ? 'emerald' : isEq ? 'amber' : 'crimson'
  const en = lang === 'en'

  const badgeText =
    mode === 'tripod'
      ? en
        ? 'STANDARD TRIPOD · EARTH ROTATES'
        : 'TRÍPODE TRADICIONAL · LA TIERRA GIRA'
      : mode === 'altaz'
        ? en
          ? 'ALTAZIMUTH · NO POLAR AXIS'
          : 'ALTAZIMUTAL · SIN EJE POLAR'
        : mode === 'eq-motor'
          ? en
            ? 'EQUATORIAL MOUNT · RA MOTOR'
            : 'MONTURA ECUATORIAL · MOTOR AR'
          : en
            ? 'EQUATORIAL + AUTOGUIDING (2ND SCOPE)'
            : 'ECUATORIAL + AUTOGUIADO (2.º TUBO)'

  const subText =
    mode === 'tripod'
      ? en
        ? '15″/s of sky drift'
        : '15″/s de arrastre celeste'
      : mode === 'altaz'
        ? en
          ? 'Tracks center, field rotates'
          : 'Sigue el centro, rota el campo'
        : mode === 'eq-motor'
          ? en
            ? 'Polar aligned · mechanical error'
            : 'Alineada a Polaris · error mecánico'
          : en
            ? '2nd camera corrects every 1–2 s'
            : '2.ª cámara corrige cada 1–2 s'

  const ariaLabel = en
    ? 'Schematic of an equatorial mount aligned to Polaris with a main telescope, second guide scope, and guide camera sending corrections to the motors'
    : 'Esquema de una montura ecuatorial apuntando a Polaris con telescopio principal, segundo tubo guía y cámara guía enviando correcciones a los motores'

  const polarisLabel = en ? 'POLARIS (NORTH POLE)' : 'POLARIS (POLO NORTE)'
  const mainTubeLabel = en ? 'MAIN SCOPE' : 'TUBO PRINCIPAL'
  const guideTitle = en ? 'AUTOGUIDING (PHD2)' : 'AUTOGUIADO (PHD2)'
  const guideSub = en ? 'RA / DEC micro-pulses' : 'Micropulsos AR / DEC'
  const guideScopeCallout = en ? '2ND SCOPE + GUIDE CAM' : '2.º TUBO + CÁMARA GUÍA'
  const counterweightLabel = en ? 'COUNTERWEIGHT' : 'CONTRAPESO'
  const bottomCaption = isGuided
    ? en
      ? 'The guide camera corrects the motors in real time'
      : 'La cámara guía corrige los motores en tiempo real'
    : isEq
      ? en
        ? 'Polar axis rotates at 15.04″/s against Earth’s spin'
        : 'El eje polar gira a 15,04″/s contra la rotación terrestre'
      : en
        ? 'Without a polar axis, stars streak or rotate'
        : 'Sin eje polar, las estrellas se alargan o rotan'

  const pills = en
    ? [
        ['1. Polar axis', 'Aligned to Polaris to cancel Earth’s rotation.'],
        ['2. Sidereal motor', 'Turns at 15″/s without causing field rotation.'],
        ['3. 2nd guide scope', 'Watches a star every 1–2 s and nudges the motors.'],
      ]
    : [
        ['1. Eje polar', 'Alineado a Polaris para anular la rotación de la Tierra.'],
        ['2. Motor sidéreo', 'Gira a 15″/s sin provocar rotación de campo.'],
        ['3. 2.º tubo guía', 'Vigila una estrella cada 1–2 s y corrige los motores.'],
      ]

  return `
  <div class="schematic-card ${theme}">
    <div class="schematic-head">
      <span class="schematic-badge ${badgeClass}">${badgeText}</span>
      <span class="schematic-sub">${subText}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 392 160" role="img" aria-label="${ariaLabel}">
      <!-- Polaris star & polar axis line -->
      <g opacity="${isEq ? '1' : '0.32'}">
        <circle cx="348" cy="18" r="3.4" fill="#fff5d6"/>
        <path d="M348 9v18M339 18h18" stroke="#ffe5a3" stroke-width="1"/>
        <text x="334" y="16" text-anchor="end" class="svg-micro" fill="#ffe0a0">${polarisLabel}</text>
        <line x1="168" y1="116" x2="348" y2="18" stroke="#f0c078" stroke-width="1.2" stroke-dasharray="4 4"/>
      </g>

      <!-- Tripod & Pier base -->
      <g stroke="#5d7288" stroke-width="2" fill="none">
        <line x1="176" y1="114" x2="146" y2="140"/>
        <line x1="176" y1="114" x2="206" y2="140"/>
        <line x1="176" y1="114" x2="176" y2="140"/>
      </g>
      <rect x="160" y="104" width="32" height="12" rx="3" fill="#182230" stroke="#768da4" stroke-width="1.3"/>

      <!-- Equatorial Head + RA Motor + Counterweight -->
      <g transform="translate(176, 94) rotate(${isEq ? '-28' : '0'})">
        <rect x="-24" y="-12" width="48" height="22" rx="5" fill="#1b2636" stroke="${isEq ? '#f0c078' : '#657b92'}" stroke-width="1.6"/>
        <circle cx="-12" cy="-1" r="6" fill="#0d1520" stroke="${isEq ? '#64d2ff' : '#5b6f84'}" stroke-width="1.4"/>
        <text x="7" y="2" text-anchor="middle" class="svg-micro" fill="${isEq ? '#ffe2a8' : '#859bb0'}">MOTOR</text>
        <line x1="0" y1="10" x2="0" y2="34" stroke="#7e94aa" stroke-width="2.2"/>
        <rect x="-11" y="22" width="22" height="11" rx="2" fill="#2a3644" stroke="#9ab0c4" stroke-width="1.2"/>
      </g>

      <!-- Main Telescope Tube + Main Camera -->
      <g transform="translate(166, 60) rotate(-18)">
        <rect x="-66" y="-12" width="122" height="24" rx="4" fill="#162232" stroke="#9ec4e2" stroke-width="1.5"/>
        <rect x="-74" y="-13" width="10" height="26" rx="2" fill="#26384d" stroke="#a6d6f6" stroke-width="1.2"/>
        <rect x="56" y="-9" width="24" height="18" rx="3" fill="#2b1e1c" stroke="#f0c078" stroke-width="1.5"/>
        <text x="-8" y="3" text-anchor="middle" class="svg-micro" fill="#dcebf8">${mainTubeLabel}</text>

        <!-- 2nd Guide Scope + Guide Camera piggybacked on top! -->
        <g opacity="${isGuided ? '1' : '0.35'}">
          <line x1="-26" y1="-12" x2="-26" y2="-20" stroke="#7ceec2" stroke-width="2"/>
          <line x1="14" y1="-12" x2="14" y2="-20" stroke="#7ceec2" stroke-width="2"/>
          <rect x="-42" y="-30" width="72" height="11" rx="3" fill="#0f2826" stroke="${isGuided ? '#3be898' : '#5d7c78'}" stroke-width="1.5"/>
          <rect x="30" y="-29" width="16" height="9" rx="2" fill="#163834" stroke="${isGuided ? '#7cf7c0' : '#5d7c78'}" stroke-width="1.4"/>
        </g>
      </g>

      <!-- Animated Feedback Correction Loop from Guide Camera -> Motors -->
      <g opacity="${isGuided ? '1' : '0.18'}">
        <path d="M 206 24 C 266 16, 286 58, 260 88 C 244 106, 218 106, 198 96"
              fill="none" stroke="#3be898" stroke-width="1.8" stroke-dasharray="6 5"
              class="${isGuided ? 'anim-stream' : ''}"/>
        <rect x="242" y="54" width="136" height="28" rx="6" fill="rgba(7, 22, 20, 0.92)" stroke="#3be898" stroke-width="1.2"/>
        <text x="310" y="66" text-anchor="middle" class="svg-micro" fill="#8df9c8">${guideTitle}</text>
        <text x="310" y="77" text-anchor="middle" class="svg-micro" fill="#cdeee0">${guideSub}</text>
      </g>

      <!-- Callout labels -->
      <text x="88" y="18" text-anchor="middle" class="svg-micro" fill="${isGuided ? '#7cf7c0' : '#7f93a6'}">${guideScopeCallout}</text>
      <text x="64" y="114" text-anchor="middle" class="svg-micro" fill="#f0c078">${counterweightLabel}</text>
      <text x="196" y="154" text-anchor="middle" class="svg-sub" fill="#b4c6d8">${bottomCaption}</text>
    </svg>
    <div class="recipe-grid">
      ${pills.map(([title, desc]) => `<div class="recipe-pill"><strong>${title}</strong><span>${desc}</span></div>`).join('')}
    </div>
  </div>`
}

export function ocularSchematic(_targetKind: TargetKind = 'nebula', lang: Lang = 'es'): string {
  const en = lang === 'en'
  const badge = en ? 'PHYSIOLOGY vs. SENSOR' : 'FISIOLOGÍA vs. SENSOR'
  const question = en ? 'Why can’t the eye see the nebula?' : '¿Por qué el ojo no ve la nebulosa?'
  const aria = en
    ? 'Comparison between the human retina resetting every 0.06 seconds and a camera sensor accumulating light for 30 seconds'
    : 'Comparación entre la retina del ojo que reinicia cada 0.06 segundos y un sensor que acumula luz 30 segundos'

  return `
  <div class="schematic-card">
    <div class="schematic-head">
      <span class="schematic-badge">${badge}</span>
      <span class="schematic-sub">${question}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 360 116" role="img" aria-label="${aria}">
      <defs>
        <linearGradient id="eyeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#6fa8a2" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="#8de2d8" stop-opacity="0.9"/>
        </linearGradient>
        <linearGradient id="cmosGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#d8a254" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#ffd995" stop-opacity="0.95"/>
        </linearGradient>
      </defs>
      <!-- Row 1: Human Eye -->
      <g transform="translate(12, 14)">
        <circle cx="16" cy="18" r="13" fill="#132026" stroke="#7ec7bf" stroke-width="1.4"/>
        <circle cx="16" cy="18" r="6" fill="#2c5358" stroke="#a6ece4" stroke-width="1"/>
        <circle cx="16" cy="18" r="2.2" fill="#e6fffc"/>
        <text x="40" y="13" class="svg-title" fill="#d9ece8">${en ? 'HUMAN EYE · ~0.06 s' : 'OJO HUMANO · ~0,06 s'}</text>
        <text x="40" y="27" class="svg-sub" fill="#8ca6a4">${en ? 'Resets the image 15 times per second' : 'Vacía la imagen 15 veces por segundo'}</text>
        <rect x="40" y="34" width="290" height="8" rx="4" fill="#131c24" stroke="#2c3e48"/>
        <rect x="40" y="34" width="24" height="8" rx="4" fill="url(#eyeGrad)" class="anim-eye-reset"/>
      </g>
      <!-- Row 2: Camera Sensor -->
      <g transform="translate(12, 64)">
        <rect x="3" y="5" width="26" height="26" rx="4" fill="#1b1815" stroke="#eab870" stroke-width="1.4"/>
        <rect x="9" y="11" width="14" height="14" rx="1.5" fill="#3a2d1b" stroke="#ffd899" stroke-width="1"/>
        <text x="40" y="13" class="svg-title" fill="#f7e3c0">${en ? 'CMOS SENSOR · 30 s (500× longer)' : 'SENSOR CMOS · 30 s (500× más)'}</text>
        <text x="40" y="27" class="svg-sub" fill="#b4a38a">${en ? 'Each pixel acts as a bucket collecting photons' : 'Cada píxel es un cubo que guarda fotones'}</text>
        <rect x="40" y="34" width="290" height="8" rx="4" fill="#131c24" stroke="#3c3428"/>
        <rect x="40" y="34" width="290" height="8" rx="4" fill="url(#cmosGrad)" class="anim-sensor-fill"/>
      </g>
    </svg>
  </div>`
}

export function lightSchematic(_targetKind: TargetKind = 'nebula', lang: Lang = 'es'): string {
  const en = lang === 'en'
  const objLabel = en ? 'Nebula' : 'Nebulosa'
  const objLower = en ? 'the nebula' : 'la nebulosa'

  return `
  <div class="schematic-card">
    <div class="schematic-head">
      <span class="schematic-badge amber">${en ? 'HOW A LIGHT FRAME IS CAPTURED' : 'CÓMO SE CAPTURA UN LIGHT'}</span>
      <span class="schematic-sub">${en ? 'Cap open · 30 s on the sky' : 'Tapa abierta · 30 s al cielo'}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 392 128" role="img" aria-label="${en ? 'Diagram of capturing a light frame: open telescope pointed at the stars collecting celestial signal, dust shadows, and sensor heat' : 'Diagrama de captura de un light: telescopio abierto hacia las estrellas con señal del objeto celeste, polvo y calor del sensor'}">
      <g fill="#ffe8b8">
        <circle cx="20" cy="24" r="2.2"/><circle cx="34" cy="48" r="1.4"/><circle cx="16" cy="76" r="1.9"/><circle cx="38" cy="96" r="1.3"/>
      </g>
      <rect x="78" y="32" width="166" height="60" rx="4" fill="#121c28" stroke="#6b859e" stroke-width="1.5"/>
      <line x1="78" y1="32" x2="78" y2="92" stroke="#7cd8ff" stroke-width="2" stroke-dasharray="3 3"/>
      <g stroke="#8be2ff" stroke-width="1.6" fill="none" class="anim-stream">
        <path d="M 38 44 L 244 57" stroke-dasharray="8 8"/>
        <path d="M 38 62 L 244 62" stroke-dasharray="8 8"/>
        <path d="M 38 80 L 244 67" stroke-dasharray="8 8"/>
      </g>
      <ellipse cx="94" cy="62" rx="5" ry="26" fill="rgba(122,216,255,0.28)" stroke="#9ae6ff" stroke-width="1.4"/>
      <circle cx="194" cy="52" r="4" fill="#2c2420" stroke="#e2a866" stroke-width="1.1"/>
      <text x="194" y="24" text-anchor="middle" class="svg-micro" fill="#e2a866">${en ? 'DUST' : 'MOTA'}</text>
      <rect x="234" y="40" width="38" height="44" rx="4" fill="#1d2430" stroke="#eab870" stroke-width="1.5"/>
      <line x1="242" y1="48" x2="242" y2="76" stroke="#68dcff" stroke-width="3"/>
      <circle cx="248" cy="52" r="2" fill="#ff6448" class="anim-ember"/>
      <circle cx="251" cy="71" r="2" fill="#ff6448" class="anim-ember-delay"/>
      <g transform="translate(280, 34)" class="svg-micro">
        <text y="6" fill="#8be2ff">+ ${objLabel}</text>
        <text y="22" fill="#a8b4c4">${en ? '+ Sky/Noise' : '+ Cielo/Ruido'}</text>
        <text y="38" fill="#ff7659">${en ? '+ Heat (Dark)' : '+ Calor (Dark)'}</text>
        <text y="54" fill="#eab870">${en ? '× Dust (Flat)' : '× Polvo (Flat)'}</text>
      </g>
      <text x="160" y="114" text-anchor="middle" class="svg-sub" fill="#b4c4d4">${en ? `A Light mixes ${objLower} with all equipment defects` : `Un Light mezcla ${objLower} con todos los defectos del equipo`}</text>
    </svg>
  </div>`
}

export function snrCurveSvg(n: number, lang: Lang = 'es'): string {
  const en = lang === 'en'
  const snr = Math.sqrt(n)
  const noisePct = Math.round((1 / snr) * 100)
  const pts: string[] = []
  for (let i = 0; i <= 32; i++) {
    const xVal = 1 + (63 * i) / 32
    const px = 34 + (i / 32) * 296
    const py = 84 - ((Math.sqrt(xVal) - 1) / 7) * 62
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`)
  }
  const curX = 34 + ((n - 1) / 63) * 296
  const curY = 84 - ((snr - 1) / 7) * 62
  const areaPts = `34,84 ${pts.join(' ')} 330,84`

  return `
  <div class="schematic-card">
    <div class="schematic-head">
      <span class="schematic-badge amber">${en ? 'SQUARE ROOT LAW · √N' : 'LEY DE LA RAÍZ CUADRADA · √N'}</span>
      <span class="schematic-sub">${en ? `SNR: <strong>${snr.toFixed(1)}×</strong> · Noise: <strong>${noisePct}%</strong>` : `S/R: <strong>${snr.toFixed(1)}×</strong> · Ruido: <strong>${noisePct}%</strong>`}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 360 108" role="img" aria-label="${en ? 'Signal-to-noise improvement chart proportional to the square root of N' : 'Gráfica de mejora señal/ruido proporcional a raíz cuadrada de N'}">
      <defs>
        <linearGradient id="snrFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f0c078" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#f0c078" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="34" y1="20" x2="34" y2="84" stroke="#354656" stroke-width="1"/>
      <line x1="34" y1="84" x2="334" y2="84" stroke="#354656" stroke-width="1"/>
      <line x1="34" y1="53" x2="334" y2="53" stroke="#23303d" stroke-dasharray="3 4"/>
      <line x1="34" y1="22" x2="334" y2="22" stroke="#23303d" stroke-dasharray="3 4"/>
      <text x="28" y="87" text-anchor="end" class="svg-micro" fill="#7c90a4">1×</text>
      <text x="28" y="56" text-anchor="end" class="svg-micro" fill="#7c90a4">4×</text>
      <text x="28" y="25" text-anchor="end" class="svg-micro" fill="#7c90a4">8×</text>
      <text x="34" y="99" class="svg-micro" fill="#7c90a4">1 light</text>
      <text x="148" y="99" class="svg-micro" fill="#7c90a4">16 lights (4×)</text>
      <text x="330" y="99" text-anchor="end" class="svg-micro" fill="#f0c078">64 lights (8×)</text>
      <polygon points="${areaPts}" fill="url(#snrFill)"/>
      <polyline points="${pts.join(' ')}" fill="none" stroke="#f0c078" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="${curX.toFixed(1)}" y1="${curY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="84" stroke="#f0c078" stroke-dasharray="2 3" opacity="0.7"/>
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="9" fill="rgba(240,192,120,0.22)"/>
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.2" fill="#fff5df" stroke="#f0c078" stroke-width="2"/>
    </svg>
  </div>`
}

export function darkSchematic(lang: Lang = 'es'): string {
  const en = lang === 'en'
  const pills = en
    ? [
        ['1. Cap the tube', 'Blocks 100% of external light.'],
        ['2. Match settings', 'Exact 30 s, same gain and sensor temperature.'],
        ['3. Subtract pattern', 'Removes hot pixels and already includes bias.'],
      ]
    : [
        ['1. Tapa el tubo', 'Bloquea el 100 % de la luz exterior.'],
        ['2. Clona ajustes', 'Exactamente 30 s, misma ganancia y temperatura.'],
        ['3. Resta el patrón', 'Borra píxeles calientes y ya incluye el bias.'],
      ]

  return `
  <div class="schematic-card dark-theme">
    <div class="schematic-head">
      <span class="schematic-badge crimson">${en ? 'HOW A DARK FRAME IS CAPTURED' : 'CÓMO SE CONSIGUE UN DARK'}</span>
      <span class="schematic-sub">${en ? 'Total darkness · Thermal signal only' : 'Oscuridad total · Solo señal térmica'}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 392 124" role="img" aria-label="${en ? 'Telescope with opaque cap closed blocking starlight while the sensor records thermal electrons and hot pixels' : 'Telescopio con la tapa opaca cerrada impidiendo la entrada de estrellas mientras el sensor registra electrones térmicos y píxeles calientes'}">
      <g stroke="#7ebce0" stroke-width="1.4" opacity="0.45">
        <line x1="16" y1="42" x2="72" y2="42"/>
        <line x1="16" y1="60" x2="72" y2="60"/>
        <line x1="16" y1="78" x2="72" y2="78"/>
      </g>
      <g stroke="#ff6c52" stroke-width="1.6">
        <path d="M62 37l8 10m0-10l-8 10 M62 55l8 10m0-10l-8 10 M62 73l8 10m0-10l-8 10"/>
      </g>
      <rect x="78" y="25" width="14" height="70" rx="3" fill="#b83828" stroke="#ff9580" stroke-width="1.6"/>
      <text x="85" y="18" text-anchor="middle" class="svg-micro" fill="#ff9580">${en ? 'OPAQUE CAP' : 'TAPA OPACA'}</text>
      <rect x="92" y="30" width="128" height="60" rx="3" fill="#0b0d12" stroke="#5b494a" stroke-width="1.4"/>
      <text x="156" y="64" text-anchor="middle" class="svg-micro" fill="#7a6c70">${en ? '0 SKY PHOTONS' : '0 FOTONES DEL CIELO'}</text>
      <rect x="220" y="36" width="46" height="48" rx="4" fill="#1e1214" stroke="#ff7659" stroke-width="1.6"/>
      <line x1="230" y1="44" x2="230" y2="76" stroke="#ff6b4a" stroke-width="3"/>
      <circle cx="242" cy="48" r="2.6" fill="#ffaa5c" class="anim-ember"/>
      <circle cx="250" cy="60" r="3.2" fill="#ff5238" class="anim-ember-delay"/>
      <circle cx="241" cy="70" r="2.2" fill="#ff8954" class="anim-ember"/>
      <circle cx="256" cy="50" r="2" fill="#ff6642" class="anim-ember-delay"/>
      <g transform="translate(274, 38)" class="svg-micro">
        <text y="6" fill="#ff9e85">${en ? '⏱ Exact 30 s' : '⏱ 30 s exactos'}</text>
        <text y="22" fill="#ff9e85">${en ? '🌡 Same temp' : '🌡 Misma Tª'}</text>
        <text y="38" fill="#ff9e85">${en ? '⚡ Same ISO' : '⚡ Mismo ISO'}</text>
        <text y="54" fill="#d8b6a8">${en ? '× 20–40 frames' : '× 20–40 tomas'}</text>
      </g>
      <text x="180" y="112" text-anchor="middle" class="svg-sub" fill="#d8b4aa">${en ? 'Averaged into a Master Dark and subtracted: Light − Master Dark' : 'Se promedian en un Master Dark y se resta: Light − Master Dark'}</text>
    </svg>
    <div class="recipe-grid">
      ${pills.map(([title, desc]) => `<div class="recipe-pill"><strong>${title}</strong><span>${desc}</span></div>`).join('')}
    </div>
  </div>`
}

export function flatBiasSchematic(mode: 'flat' | 'bias', lang: Lang = 'es'): string {
  const en = lang === 'en'
  if (mode === 'bias') {
    const pills = en
      ? [
          ['1. Cap closed', 'Complete darkness on the sensor.'],
          ['2. Fastest shutter', 'Fastest exposure possible (e.g. 1/4000 s).'],
          ['3. Calibrates Flat', 'Subtracted from short Flats before normalization.'],
        ]
      : [
          ['1. Tapa cerrada', 'Oscuridad absoluta en el sensor.'],
          ['2. Disparo mínimo', 'Velocidad más rápida posible (p. ej. 1/4000 s).'],
          ['3. Calibra el Flat', 'Se resta al Flat corto antes de normalizarlo.'],
        ]

    return `
    <div class="schematic-card cyan-theme">
      <div class="schematic-head">
        <span class="schematic-badge cyan">${en ? 'HOW A BIAS FRAME IS CAPTURED' : 'CÓMO SE CONSIGUE UN BIAS'}</span>
        <span class="schematic-sub">${en ? 'Cap closed · Minimum exposure (1/4000 s)' : 'Tapa cerrada · Exposición mínima (1/4000 s)'}</span>
      </div>
      <svg class="schematic-svg" viewBox="0 0 392 118" role="img" aria-label="${en ? 'Capturing a bias frame: cap closed and instantaneous exposure to measure the sensor electronic baseline' : 'Captura de un bias: tapa cerrada y disparo instantáneo para medir el piso electrónico del sensor'}">
        <rect x="52" y="24" width="14" height="66" rx="3" fill="#3a4c64" stroke="#9cc8ee" stroke-width="1.5"/>
        <text x="59" y="17" text-anchor="middle" class="svg-micro" fill="#9cc8ee">${en ? 'CAP' : 'TAPA'}</text>
        <rect x="66" y="29" width="134" height="56" rx="3" fill="#0b1018" stroke="#475b70" stroke-width="1.4"/>
        <text x="133" y="61" text-anchor="middle" class="svg-micro" fill="#6f879e">${en ? 'NO LIGHT · NO HEAT TIME' : 'SIN LUZ · SIN TIEMPO DE CALOR'}</text>
        <rect x="200" y="34" width="52" height="46" rx="4" fill="#111d2a" stroke="#64d2ff" stroke-width="1.6"/>
        <path d="M210 57 h6 l4-10 l5 20 l5-14 l4 4 h8" fill="none" stroke="#78e2ff" stroke-width="1.8" class="anim-pulse-wave"/>
        <g transform="translate(264, 38)" class="svg-micro">
          <text y="6" fill="#78e2ff">${en ? '⚡ 0.0001 s' : '⚡ 0,0001 s'}</text>
          <text y="22" fill="#b4d4ea">${en ? 'Electronics only' : 'Solo electrónica'}</text>
          <text y="38" fill="#b4d4ea">${en ? 'Base offset level' : 'Nivel base (offset)'}</text>
          <text y="54" fill="#8faec4">${en ? 'Subtracted from Flat' : 'Se resta al Flat'}</text>
        </g>
        <text x="180" y="106" text-anchor="middle" class="svg-sub" fill="#a8c9de">${en ? 'Measures the electronic floor the camera adds when reading each photo' : 'Mide el suelo electrónico que la cámara añade al leer cada foto'}</text>
      </svg>
      <div class="recipe-grid">
        ${pills.map(([title, desc]) => `<div class="recipe-pill"><strong>${title}</strong><span>${desc}</span></div>`).join('')}
      </div>
    </div>`
  }

  const pills = en
    ? [
        ['1. Uniform light', 'Even white LED panel placed over the telescope opening.'],
        ['2. Touch nothing', 'Same focus and camera angle so every dust mote aligns.'],
        ['3. Divide light', 'Evens out vignetting and erases dust shadows.'],
      ]
    : [
        ['1. Luz uniforme', 'Panel LED blanco uniforme frente a la abertura del tubo.'],
        ['2. No toques nada', 'Mismo enfoque y ángulo para que cada mota coincida.'],
        ['3. Divide la luz', 'Compensa el viñeteo y borra los aros de polvo.'],
      ]

  return `
  <div class="schematic-card cyan-theme">
    <div class="schematic-head">
      <span class="schematic-badge cyan">${en ? 'HOW A FLAT FRAME IS CAPTURED' : 'CÓMO SE CONSIGUE UN FLAT'}</span>
      <span class="schematic-sub">${en ? 'Uniform light panel · Same focus' : 'Panel de luz uniforme · Mismo enfoque'}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 392 124" role="img" aria-label="${en ? 'Uniform white LED light panel illuminating the telescope to reveal vignetting and a dust mote shadow' : 'Panel de luz LED blanco iluminando uniformemente el telescopio para revelar el viñeteo y la sombra de una mota de polvo'}">
      <defs>
        <linearGradient id="flatGlow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#e8f8ff" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#68d2ff" stop-opacity="0.1"/>
        </linearGradient>
      </defs>
      <rect x="44" y="20" width="16" height="80" rx="4" fill="#e8f9ff" stroke="#76dcff" stroke-width="1.8"/>
      <rect x="60" y="26" width="22" height="68" fill="url(#flatGlow)"/>
      <text x="52" y="13" text-anchor="middle" class="svg-micro" fill="#8ce4ff">${en ? 'LED PANEL' : 'PANEL LED'}</text>
      <rect x="72" y="30" width="148" height="60" rx="3" fill="#0f1b26" stroke="#5b8098" stroke-width="1.4"/>
      <g stroke="#aeeaff" stroke-width="1.3" opacity="0.65" class="anim-stream">
        <line x1="62" y1="36" x2="220" y2="41" stroke-dasharray="7 6" opacity="0.32"/>
        <line x1="62" y1="48" x2="176" y2="50" stroke-dasharray="7 6"/>
        <line x1="62" y1="60" x2="220" y2="60" stroke-dasharray="7 6"/>
        <line x1="62" y1="72" x2="220" y2="70" stroke-dasharray="7 6"/>
        <line x1="62" y1="84" x2="220" y2="79" stroke-dasharray="7 6" opacity="0.32"/>
      </g>
      <polygon points="176,46 230,42 230,56 176,54" fill="rgba(5,9,14,0.78)"/>
      <circle cx="176" cy="50" r="4.5" fill="#181b20" stroke="#ffd27d" stroke-width="1.4"/>
      <text x="176" y="22" text-anchor="middle" class="svg-micro" fill="#ffd27d">${en ? 'DUST MOTE' : 'MOTA DE POLVO'}</text>
      <rect x="220" y="36" width="40" height="48" rx="4" fill="#12212e" stroke="#64d2ff" stroke-width="1.5"/>
      <line x1="230" y1="42" x2="230" y2="78" stroke="#8ce4ff" stroke-width="3"/>
      <line x1="230" y1="46" x2="230" y2="53" stroke="#16212a" stroke-width="3.4"/>
      <g transform="translate(268, 36)" class="svg-micro">
        <text y="6" fill="#8ce4ff">${en ? '☀ Even light' : '☀ Luz pareja'}</text>
        <text y="22" fill="#ffd27d">${en ? '🔒 Lock focus' : '🔒 Sin enfocar'}</text>
        <text y="38" fill="#b4d4ea">📊 Hist. ~45%</text>
        <text y="54" fill="#8ce4ff">${en ? '÷ Divide Light' : '÷ Divide Light'}</text>
      </g>
      <text x="180" y="112" text-anchor="middle" class="svg-sub" fill="#a8c9de">${en ? 'Dividing by the Flat restores brightness to shadows and dark corners' : 'Al dividir por el Flat, las sombras y esquinas oscuras recuperan su luz'}</text>
    </svg>
    <div class="recipe-grid">
      ${pills.map(([title, desc]) => `<div class="recipe-pill"><strong>${title}</strong><span>${desc}</span></div>`).join('')}
    </div>
  </div>`
}

export function bayerSchematic(lang: Lang = 'es'): string {
  const en = lang === 'en'
  return `
  <div class="schematic-card prism-theme">
    <div class="schematic-head">
      <span class="schematic-badge prism">${en ? 'BAYER MATRIX · RGGB FILTERS' : 'MATRIZ BAYER · FILTROS RGGB'}</span>
      <span class="schematic-sub">${en ? 'The sensor counts photons · The filter picks color' : 'El sensor cuenta fotones · El filtro elige el color'}</span>
    </div>
    <svg class="schematic-svg" viewBox="0 0 360 112" role="img" aria-label="${en ? 'Red, green, and blue photons filtered through a Bayer RGGB matrix onto monochrome silicon pixels' : 'Fotones rojos, verdes y azules filtrados por una matriz Bayer RGGB hacia píxeles monocromos de silicio'}">
      <g stroke-width="2" class="anim-rain">
        <line x1="62" y1="6" x2="62" y2="42" stroke="#ff5c72" stroke-dasharray="5 5"/>
        <line x1="126" y1="6" x2="126" y2="42" stroke="#3be898" stroke-dasharray="5 5"/>
        <line x1="190" y1="6" x2="190" y2="42" stroke="#3be898" stroke-dasharray="5 5"/>
        <line x1="254" y1="6" x2="254" y2="42" stroke="#54a8ff" stroke-dasharray="5 5"/>
      </g>
      <g transform="translate(36, 42)">
        <rect x="0" y="0" width="52" height="14" rx="3" fill="#e63e56" stroke="#ff95a3"/>
        <text x="26" y="10.5" text-anchor="middle" class="svg-micro" fill="#fff">R</text>
        <rect x="64" y="0" width="52" height="14" rx="3" fill="#22b974" stroke="#85f7c1"/>
        <text x="90" y="10.5" text-anchor="middle" class="svg-micro" fill="#fff">G</text>
        <rect x="128" y="0" width="52" height="14" rx="3" fill="#22b974" stroke="#85f7c1"/>
        <text x="154" y="10.5" text-anchor="middle" class="svg-micro" fill="#fff">G</text>
        <rect x="192" y="0" width="52" height="14" rx="3" fill="#2f82e6" stroke="#99c8ff"/>
        <text x="218" y="10.5" text-anchor="middle" class="svg-micro" fill="#fff">B</text>
      </g>
      <g transform="translate(36, 62)">
        <rect x="0" y="0" width="52" height="26" rx="3" fill="#171f2a" stroke="#536578"/>
        <rect x="4" y="10" width="44" height="12" rx="2" fill="rgba(255,92,114,0.45)"/>
        <rect x="64" y="0" width="52" height="26" rx="3" fill="#171f2a" stroke="#536578"/>
        <rect x="68" y="8" width="44" height="14" rx="2" fill="rgba(59,232,152,0.42)"/>
        <rect x="128" y="0" width="52" height="26" rx="3" fill="#171f2a" stroke="#536578"/>
        <rect x="132" y="9" width="44" height="13" rx="2" fill="rgba(59,232,152,0.42)"/>
        <rect x="192" y="0" width="52" height="26" rx="3" fill="#171f2a" stroke="#536578"/>
        <rect x="196" y="12" width="44" height="10" rx="2" fill="rgba(84,168,255,0.45)"/>
      </g>
      <text x="320" y="53" text-anchor="middle" class="svg-micro" fill="#cbd8e6">${en ? 'FILTERS' : 'FILTROS'}</text>
      <text x="320" y="78" text-anchor="middle" class="svg-micro" fill="#90a4b8">${en ? 'SILICON' : 'SILICIO'}</text>
      <text x="180" y="104" text-anchor="middle" class="svg-sub" fill="#b7c6d6">${en ? 'Demosaicing interpolates the 2 missing channels from adjacent pixels' : 'El demosaicing interpola los 2 canales faltantes desde píxeles vecinos'}</text>
    </svg>
  </div>`
}

export function buildTransferCurvePath(strength: number): string {
  const pts: string[] = []
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const x = i / steps
    const y = stretch(x * 65, strength)
    const px = 28 + x * 296
    const py = 86 - y * 70
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`)
  }
  return pts.join(' ')
}

export function buildHistogramPoints(bins: Uint32Array): string {
  const peak = Math.sqrt(Math.max(...bins, 1))
  const pts = Array.from(bins, (n, i) => {
    const x = (i / (bins.length - 1)) * 320
    const y = 62 - (Math.sqrt(n) / peak) * 56
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return `0,62 ${pts.join(' ')} 320,62`
}
