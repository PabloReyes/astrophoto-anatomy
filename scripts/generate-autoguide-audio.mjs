#!/usr/bin/env node
/**
 * Generates Spanish and/or English narration MP3 clips + millisecond-accurate
 * word/phrase timestamps for the Observatory Autoguide via ElevenLabs `/with-timestamps`.
 *
 * Usage:
 *   npm run audio:autoguide -- --lang=en --force
 *   npm run audio:autoguide -- --lang=es --only=01,02 --force
 *   npm run audio:autoguide -- --lang=all
 *   npm run audio:autoguide -- --list-voices
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'

const OUT_DIR = resolve('public/audio')
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2'
const VOICE_SPEED = Number(process.env.ELEVENLABS_SPEED || 0.95)

const LANG_CONFIG = {
  es: {
    timingsPath: resolve('src/observatory/autoguide-timings.json'),
    voiceIdEnv: 'ELEVENLABS_VOICE_ID',
    voiceNameEnv: 'ELEVENLABS_VOICE_NAME',
    defaultVoiceNames: ['Rodrigo'],
    languageCode: 'es',
    chapters: [
      {
        num: '01',
        id: 'optica',
        file: 'autoguia-01-optica.mp3',
        text: 'Bienvenido. En este recorrido vamos a descubrir cómo se crean las astrofotografías de cielo profundo —nebulosas y galaxias, muy distintas a la fotografía planetaria— desde el primer fotón hasta la imagen final. Todo empieza por el telescopio, que no solo sirve para ampliar: es un embudo de luz diseñado para atrapar fotones que llevan miles o millones de años viajando por el espacio. Existen distintos tipos de telescopio, como los de lentes, llamados refractores, y los de espejos, como los newtonianos. Todos comparten el mismo objetivo: concentrar esos rayos paralelos en el plano focal, justo donde colocaremos primero el ocular para observar, y después nuestra cámara para fotografiar.',
        triggers: ['Todo empieza por el telescopio', 'embudo de luz', 'refractores', 'newtonianos', 'plano focal', 'ocular para observar'],
      },
      {
        num: '02',
        id: 'ocular',
        file: 'autoguia-02-ocular.mp3',
        text: 'Cuando acercas el ojo al ocular, la vista es mucho más sutil de lo que solemos imaginar. Nuestra retina solo acumula luz durante unas seis centésimas de segundo antes de reiniciarse, y apenas percibe el rojo tenue del hidrógeno; por eso, incluso una nebulosa enorme como la Roseta aparece apenas como un cúmulo de estrellas envuelto en un velo grisáceo y difuso. Y si observamos desde una ciudad, o desde cualquier zona con contaminación lumínica, el brillo del cielo apaga casi por completo esa luz tan tenue.',
        triggers: ['seis centésimas', 'desde una ciudad', 'apaga casi por completo'],
      },
      {
        num: '03',
        id: 'seguimiento',
        file: 'autoguia-03-montura.mp3',
        speed: 0.98,
        text: 'Antes de empezar a fotografiar, tenemos un gran obstáculo: la Tierra no deja de girar. Si dejamos la cámara sobre un trípode tradicional, quieto y de dos ejes, el movimiento del planeta arrastra las estrellas y las convierte en trazos borrosos. Por eso usamos una montura ecuatorial motorizada, alineada con la estrella polar, que gira al mismo ritmo que la Tierra pero en sentido contrario. Aun así, en exposiciones largas aparecen pequeños fallos mecánicos en los engranajes. Para corregirlos, añadimos un segundo tubo con una cámara guía que vigila una estrella cada segundo y corrige los motores al instante. Así logramos estrellas perfectamente redondas.',
        triggers: ['trípode tradicional', 'montura ecuatorial', 'segundo tubo con una cámara guía'],
      },
      {
        num: '04',
        id: 'light',
        file: 'autoguia-04-light.mp3',
        text: 'Con la montura siguiendo el cielo con precisión, acoplamos la cámara y dejamos el obturador abierto durante bastante tiempo: aquí son treinta segundos, aunque en astrofotografía muchas tomas duran varios minutos. A cada fotografía del cielo la llamamos light. Ya se adivina el objeto, pero la toma arrastra varios artefactos —como ruido, calor del sensor, polvo o esquinas oscuras— que pronto corregiremos. Fíjate en lo que ocurre si disparamos varios lights seguidos: el ruido salta de lugar en cada foto, pero los defectos del equipo se quedan siempre en el mismo sitio.',
        triggers: ['durante bastante tiempo', 'disparamos varios lights'],
      },
      {
        num: '05',
        id: 'apilado',
        file: 'autoguia-05-apilado.mp3',
        text: 'Para vencer al ruido aleatorio necesitamos paciencia: en lugar de quedarnos con una sola foto, disparamos decenas de lights iguales —aquí sesenta y cuatro tomas, más de media hora de luz— y los alineamos para promediarlos. Como el objeto que fotografiamos está siempre en el mismo lugar y el ruido cambia en cada disparo, al apilar las tomas el ruido se va desvaneciendo y emergen con suavidad los detalles más tenues. Al comparar una sola toma con el apilado completo la diferencia es enorme, pero fíjate bien: el resplandor térmico, los píxeles calientes, el viñeteo y las motas de polvo siguen ahí, porque se repiten en todas las fotos.',
        triggers: ['apilar las tomas', 'comparar una sola toma'],
      },
      {
        num: '06',
        id: 'darks',
        file: 'autoguia-06-darks.mp3',
        text: 'Para eliminar los defectos producidos por el calor del sensor, ponemos la tapa opaca al telescopio para que no entre ni un solo fotón del cielo, y disparamos varias tomas con exactamente la misma duración, la misma ganancia y la misma temperatura que nuestros lights. A esas fotos en completa oscuridad las llamamos darks. Al promediarlas obtenemos un master dark: un mapa puro del resplandor térmico lateral y de todos los píxeles calientes. Cuando restamos el master dark a nuestros lights, toda esa huella térmica desaparece limpiamente.',
        triggers: ['disparamos varias tomas', 'obtenemos un master dark', 'restamos el master dark'],
      },
      {
        num: '07',
        id: 'flats',
        file: 'autoguia-07-flats.mp3',
        text: 'Ahora corregimos la óptica: las esquinas oscuras del viñeteo y las sombras de polvo. Sin tocar el enfoque ni girar la cámara, colocamos un panel de luz blanca uniforme frente al telescopio y hacemos varias fotos cortas. Eso son los flats: al iluminar todo por igual, delatan al instante dónde oscurecen las esquinas y dónde cae cada sombra de polvo. Antes de aplicarlos les restamos el bias: unas tomas rapidísimas con la tapa puesta que miden el suelo electrónico base de la cámara. Por fin, dividimos nuestros lights por el flat normalizado: la luz queda uniforme de esquina a esquina y las motas de polvo desaparecen.',
        triggers: ['hacemos varias fotos cortas', 'Eso son los flats', 'unas tomas rapidísimas', 'dividimos nuestros lights'],
      },
      {
        num: '08',
        id: 'color',
        file: 'autoguia-08-color.mp3',
        text: 'Mucha gente piensa que los colores del espacio se inventan o se pintan después con Photoshop, pero no es así: el color existe en la luz real que llega de las estrellas y nebulosas. Para captarlo, tanto las cámaras réflex normales como muchas cámaras astronómicas llevan diminutos filtros sobre su sensor que separan la luz en tres colores básicos: rojo, verde y azul. Al separar esas tres capas vemos cuánta luz captó cada color por separado; y cuando las volvemos a juntar, aparecen los colores reales que siempre estuvieron ahí.',
        triggers: ['cámaras réflex normales', 'separar esas tres capas', 'las volvemos a juntar'],
      },
      {
        num: '09',
        id: 'revelado',
        file: 'autoguia-09-finalizacion.mp3',
        speed: 0.96,
        text: 'Aunque ya tenemos datos limpios y en color, la imagen original sigue siendo muy oscura y apagada, con gran parte del detalle escondido en las sombras. Llegamos a la fase de finalización: recuerda a la edición fotográfica tradicional, pero es mucho más compleja y suele llevar horas en programas especializados como PixInsight. Aquí lo hemos simplificado en tres controles para verlo en acción, aunque un flujo real incluye decenas de pasos más, como extraer gradientes del cielo, calibrar el color estrella por estrella o separar las estrellas de la galaxia para tratarlas aparte. Primero levantamos la luz oculta en el histograma; después limpiamos el ruido y devolvemos a las estrellas sus tonos blancos naturales; y por último realzamos el contraste y el polvo. Compara ahora el resultado con la vista por el ocular: así es como millones de fotones casi invisibles se convierten en una astrofotografía.',
        triggers: ['levantamos la luz oculta', 'limpiamos el ruido', 'realzamos el contraste', 'con la vista por el ocular'],
      },
    ],
  },
  en: {
    timingsPath: resolve('src/observatory/autoguide-timings-en.json'),
    voiceIdEnv: 'ELEVENLABS_VOICE_ID_EN',
    voiceNameEnv: 'ELEVENLABS_VOICE_NAME_EN',
    defaultVoiceNames: ['Bella', 'Brian', 'Eric', 'George'],
    languageCode: 'en',
    chapters: [
      {
        num: '01',
        id: 'optica',
        file: 'en/autoguide-01-optics.mp3',
        text: 'Welcome. On this journey, we will discover how deep-sky astrophotographs — nebulae and galaxies, quite different from planetary imaging — are created, from the very first photon to the final image. It all starts with the telescope, which is not just for magnification: it is a light funnel designed to catch photons that have been traveling through space for thousands or millions of years. There are different types of telescopes, such as lens telescopes, called refractors, and mirror telescopes, like Newtonians. They all share the same goal: focusing those parallel rays onto the focal plane, right where we will place the eyepiece to observe first, and then our camera to photograph.',
        triggers: ['It all starts with the telescope', 'light funnel', 'refractors', 'Newtonians', 'focal plane', 'eyepiece to observe'],
      },
      {
        num: '02',
        id: 'ocular',
        file: 'en/autoguide-02-eyepiece.mp3',
        text: 'When you bring your eye to the eyepiece, the view is far subtler than most people imagine. Our retina only collects light for about six hundredths of a second before resetting, and barely detects the deep red glow of hydrogen; that is why even a vast nebula like the Rosette appears mostly as a star cluster wrapped in a faint, grayish veil. And if we observe from a city, or anywhere with light pollution, the bright sky washes out almost all of that delicate light.',
        triggers: ['six hundredths', 'from a city', 'washes out almost all'],
      },
      {
        num: '03',
        id: 'seguimiento',
        file: 'en/autoguide-03-mount.mp3',
        speed: 0.98,
        text: 'Before we start photographing, we face a major obstacle: the Earth never stops spinning. If we leave the camera on a standard tripod, stationary on two axes, our planet’s rotation drags the stars into blurry streaks. That is why we use a motorized equatorial mount, aligned with the North Star, rotating at the same rate as the Earth, only in the opposite direction. Even so, during long exposures, tiny mechanical imperfections appear in the gears. To correct them, we add a second scope with a guide camera that watches a star every second and nudges the motors instantly. That is how we achieve perfectly round stars.',
        triggers: ['standard tripod', 'equatorial mount', 'second scope with a guide camera'],
      },
      {
        num: '04',
        id: 'light',
        file: 'en/autoguide-04-light.mp3',
        text: 'With the mount tracking the sky accurately, we attach the camera and leave the shutter open for a long exposure: thirty seconds here, though in astrophotography many exposures last several minutes. Each photograph of the sky is called a light frame. You can already make out the object, but the exposure carries several artifacts — like noise, sensor heat, dust, and dark corners — that we will soon fix. Watch what happens when we capture several light frames in a row: random noise jumps around in every shot, while the equipment’s defects stay locked in the exact same spot.',
        triggers: ['long exposure', 'capture several light frames'],
      },
      {
        num: '05',
        id: 'apilado',
        file: 'en/autoguide-05-stacking.mp3',
        text: 'To overcome random noise, we need patience: instead of settling for a single photo, we capture dozens of identical light frames — sixty-four exposures here, over half an hour of light — and align them to average them together. Because our target stays in the exact same place while noise changes from shot to shot, as we stack the frames, the noise smoothly fades away and the faintest details begin to emerge. When we compare a single exposure to the full stack, the difference is huge, yet look closely: the thermal glow, hot pixels, vignetting, and dust motes are still there, because they repeat in every single frame.',
        triggers: ['stack the frames', 'compare a single exposure'],
      },
      {
        num: '06',
        id: 'darks',
        file: 'en/autoguide-06-darks.mp3',
        text: 'To eliminate the defects caused by sensor heat, we put the opaque cap on the telescope so not a single photon from the sky can get in, and we shoot several frames with the exact same duration, gain, and temperature as our lights. These pitch-black exposures are called darks. By averaging them, we create a master dark: a pure map of the thermal amp glow along the edge and every single hot pixel. When we subtract the master dark from our lights, that entire thermal signature disappears cleanly.',
        triggers: ['shoot several frames', 'create a master dark', 'subtract the master dark'],
      },
      {
        num: '07',
        id: 'flats',
        file: 'en/autoguide-07-flats.mp3',
        text: 'Now we correct the optics: the darkened corners from vignetting and the shadows cast by dust. Without touching the focus or rotating the camera, we place a uniform white light panel in front of the telescope and take several short exposures. Those are the flats: by illuminating everything evenly, they instantly reveal where the corners darken and where every dust shadow falls. Before applying them, we subtract the bias: ultra-fast exposures taken with the cap on that measure the camera’s electronic baseline. Finally, we divide our lights by the normalized flat: illumination becomes even from corner to corner, and the dust motes vanish.',
        triggers: ['take several short exposures', 'Those are the flats', 'ultra-fast exposures', 'divide our lights'],
      },
      {
        num: '08',
        id: 'color',
        file: 'en/autoguide-08-color.mp3',
        text: 'Many people think the colors of space are invented or painted on afterward in Photoshop, but that is not true: color already exists in the real light arriving from stars and nebulae. To capture it, both everyday DSLR cameras and many astronomy cameras have tiny filters over their sensor that split light into three primary colors: red, green, and blue. Separating those three layers shows how much light each color captured on its own; and when we combine them back together, the real colors that were always there appear.',
        triggers: ['everyday DSLR cameras', 'Separating those three layers', 'combine them back together'],
      },
      {
        num: '09',
        id: 'revelado',
        file: 'en/autoguide-09-finishing.mp3',
        speed: 0.96,
        text: 'Even though we now have clean, color data, the raw image is still very dark and muted, with most of its detail hidden in the shadows. Now we enter the finishing stage: it resembles traditional photo editing, yet it is far more complex and often takes hours in specialized software like PixInsight. Here we have simplified it into three controls to see it in action, though a real workflow involves dozens more steps, like extracting sky gradients, calibrating color star by star, or separating the stars from the object to process them independently. First, we lift the hidden light in the histogram; next, we clean up the noise and restore the stars’ natural white tones; and finally, we boost contrast and subtle structure. Now compare the result with the eyepiece view: that is how millions of nearly invisible photons become an astrophotograph.',
        triggers: ['lift the hidden light', 'clean up the noise', 'boost contrast', 'compare the result with the eyepiece view'],
      },
    ],
  },
}

function loadDotEnv(file) {
  if (!existsSync(file)) return
  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '')
    if (!process.env[key]) process.env[key] = val
  }
}

loadDotEnv(resolve('.env.local'))
loadDotEnv(resolve('.env'))

const apiKey = process.env.ELEVENLABS_API_KEY
if (!apiKey) {
  console.error('Missing ELEVENLABS_API_KEY in .env.local or environment.')
  process.exit(1)
}

const args = process.argv.slice(2)
const force = args.includes('--force')
const listVoicesOnly = args.includes('--list-voices')
const onlyArg = args.find((a) => a.startsWith('--only='))
const onlySet = onlyArg ? new Set(onlyArg.slice(7).split(',').map((s) => s.trim().padStart(2, '0'))) : null
const langArg = args.find((a) => a.startsWith('--lang='))?.slice(7) || 'es'

async function fetchAccountVoices() {
  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey },
  })
  if (!res.ok) throw new Error(`Error listing voices (${res.status}): ${await res.text()}`)
  const { voices } = await res.json()
  return voices
}

async function resolveVoiceId(cfg, cachedVoices) {
  const envId = process.env[cfg.voiceIdEnv]
  if (envId) return envId
  const voices = cachedVoices || (await fetchAccountVoices())
  const preferredNames = process.env[cfg.voiceNameEnv]
    ? [process.env[cfg.voiceNameEnv]]
    : cfg.defaultVoiceNames
  for (const pref of preferredNames) {
    const match = voices.find((v) => v.name.toLowerCase().includes(pref.toLowerCase()))
    if (match) {
      console.log(`Selected voice (${cfg.languageCode}): ${match.name} (${match.voice_id})`)
      return match.voice_id
    }
  }
  const names = voices.slice(0, 15).map((v) => `${v.name} (${v.voice_id})`).join(', ')
  throw new Error(`No matching voice for [${preferredNames.join(', ')}]. Available: ${names}. Set ${cfg.voiceIdEnv}.`)
}

function probeDuration(path) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', path],
      { encoding: 'utf8' },
    )
    return Number(out.trim())
  } catch {
    return 0
  }
}

/**
 * Extracts sentence-level subtitle cues and exact trigger phrase timestamps
 * from ElevenLabs character-level alignment arrays.
 */
function parseAlignment(alignment, fullText, triggers, fallbackDuration) {
  if (!alignment || !Array.isArray(alignment.characters) || !alignment.characters.length) {
    return {
      duration: fallbackDuration,
      cues: [{ start: 0, end: fallbackDuration, text: fullText }],
      triggers: {},
    }
  }

  const chars = alignment.characters
  const starts = alignment.character_start_times_seconds
  const ends = alignment.character_end_times_seconds
  const joined = chars.join('')
  const lower = joined.toLowerCase()
  const duration = Math.max(fallbackDuration, ends[ends.length - 1] || 0)

  const triggerMap = {}
  for (const phrase of triggers) {
    const idx = lower.indexOf(phrase.toLowerCase())
    if (idx !== -1 && typeof starts[idx] === 'number') {
      triggerMap[phrase] = Number(starts[idx].toFixed(3))
    } else {
      console.warn(`  ⚠ Trigger phrase not found in alignment: "${phrase}"`)
    }
  }

  const cues = []
  const regex = /[^.;?!]+[.;?!]+/g
  let match
  while ((match = regex.exec(joined)) !== null) {
    const seg = match[0].trim()
    if (!seg) continue
    const startIdx = match.index + match[0].indexOf(seg)
    const endIdx = Math.min(chars.length - 1, startIdx + seg.length - 1)
    cues.push({
      start: Number((starts[startIdx] ?? 0).toFixed(3)),
      end: Number((ends[endIdx] ?? duration).toFixed(3)),
      text: seg,
    })
  }
  if (!cues.length) {
    cues.push({ start: 0, end: Number(duration.toFixed(3)), text: fullText })
  }

  return {
    duration: Number(duration.toFixed(3)),
    cues,
    triggers: triggerMap,
  }
}

async function generateForLang(langKey, cachedVoices) {
  const cfg = LANG_CONFIG[langKey]
  if (!cfg) throw new Error(`Unknown --lang=${langKey}. Use es, en, or all.`)

  const voiceId = await resolveVoiceId(cfg, cachedVoices)

  let timings = {}
  if (existsSync(cfg.timingsPath)) {
    try {
      timings = JSON.parse(readFileSync(cfg.timingsPath, 'utf8'))
    } catch {
      timings = {}
    }
  }

  for (const ch of cfg.chapters) {
    if (onlySet && !onlySet.has(ch.num)) continue
    const outPath = resolve(OUT_DIR, ch.file)
    mkdirSync(dirname(outPath), { recursive: true })
    if (existsSync(outPath) && !force) {
      console.log(`↷ Skipped ${ch.file} (exists). Use --force to regenerate.`)
      continue
    }

    const speed = ch.speed ?? VOICE_SPEED
    console.log(`🎙 Generating ${ch.file} (${ch.text.length} chars · speed=${speed} · ${MODEL_ID} · lang=${cfg.languageCode})...`)
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          text: ch.text,
          model_id: MODEL_ID,
          language_code: cfg.languageCode,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.16,
            use_speaker_boost: true,
            speed,
          },
        }),
      },
    )

    if (!res.ok) {
      throw new Error(`Error generating ${ch.file} (${res.status}): ${await res.text()}`)
    }

    const payload = await res.json()
    const buf = Buffer.from(payload.audio_base64, 'base64')
    writeFileSync(outPath, buf)
    const duration = probeDuration(outPath)
    const parsed = parseAlignment(payload.alignment || payload.normalized_alignment, ch.text, ch.triggers, duration)

    timings[ch.id] = {
      file: ch.file,
      duration: parsed.duration,
      cues: parsed.cues,
      triggers: parsed.triggers,
    }

    console.log(`✓ ${ch.file} (${(buf.length / 1024).toFixed(1)} KB · ${parsed.duration}s)`)
    console.log(`  Triggers:`, parsed.triggers)
  }

  writeFileSync(cfg.timingsPath, JSON.stringify(timings, null, 2) + '\n')
  console.log(`\n✓ Timings saved to ${cfg.timingsPath}`)
}

async function main() {
  const voices = await fetchAccountVoices()
  if (listVoicesOnly) {
    for (const v of voices) {
      const labels = v.labels ? Object.entries(v.labels).map(([k, val]) => `${k}=${val}`).join(', ') : ''
      console.log(`${v.name} | ${v.voice_id} | ${v.category || ''} | ${labels}`)
    }
    return
  }

  const langs = langArg === 'all' ? ['es', 'en'] : [langArg]
  for (const lang of langs) {
    await generateForLang(lang, voices)
  }
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
