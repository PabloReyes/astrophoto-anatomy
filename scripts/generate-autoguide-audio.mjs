#!/usr/bin/env node
/**
 * Generates Spanish narration MP3 clips + millisecond-accurate word/phrase
 * timestamps for the Observatory Autoguía via ElevenLabs `/with-timestamps`.
 *
 * Usage:
 *   npm run audio:autoguide -- --only=01,02,03,04,05,06,07 --force
 *   npm run audio:autoguide
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const OUT_DIR = resolve('public/audio')
const TIMINGS_PATH = resolve('src/observatory/autoguide-timings.json')
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2'
const PREFERRED_VOICE_NAME = process.env.ELEVENLABS_VOICE_NAME || 'Rodrigo'
const VOICE_SPEED = Number(process.env.ELEVENLABS_SPEED || 0.95)

const CHAPTERS = [
  {
    num: '01',
    id: 'optica',
    file: 'autoguia-01-optica.mp3',
    text: 'Bienvenido. En este recorrido vamos a descubrir cómo se crean las astrofotografías desde el primer fotón hasta la imagen final. Todo empieza por el telescopio, que no solo sirve para ampliar: es un embudo de luz diseñado para atrapar fotones que llevan millones de años viajando por el espacio. Existen distintos tipos de telescopio, como los de lentes, llamados refractores, y los de espejos, como los newtonianos. Todos comparten el mismo objetivo: concentrar esos rayos paralelos en el plano focal, justo donde colocaremos primero el ocular para observar, y después nuestra cámara para fotografiar.',
    triggers: ['embudo de luz', 'refractores', 'newtonianos', 'plano focal', 'ocular para observar'],
  },
  {
    num: '02',
    id: 'ocular',
    file: 'autoguia-02-ocular.mp3',
    text: 'Cuando acercas el ojo al ocular, la vista es mucho más sutil de lo que solemos imaginar. Nuestra retina solo acumula luz durante unas seis centésimas de segundo antes de reiniciarse; por eso, incluso una galaxia gigantesca como Andrómeda aparece apenas como un resplandor grisáceo y difuso. Y si observamos desde una ciudad, o desde cualquier zona con contaminación lumínica, el brillo del cielo apaga casi por completo esa luz tan tenue.',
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
]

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
  console.error('Falta ELEVENLABS_API_KEY en .env.local o en el entorno.')
  process.exit(1)
}

const args = process.argv.slice(2)
const force = args.includes('--force')
const onlyArg = args.find((a) => a.startsWith('--only='))
const onlySet = onlyArg ? new Set(onlyArg.slice(7).split(',').map((s) => s.trim().padStart(2, '0'))) : null

async function resolveVoiceId() {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID
  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey },
  })
  if (!res.ok) throw new Error(`Error al listar voces (${res.status}): ${await res.text()}`)
  const { voices } = await res.json()
  const match = voices.find((v) => v.name.toLowerCase().includes(PREFERRED_VOICE_NAME.toLowerCase()))
  if (!match) {
    const names = voices.slice(0, 12).map((v) => `${v.name} (${v.voice_id})`).join(', ')
    throw new Error(`No se encontró la voz "${PREFERRED_VOICE_NAME}". Voces: ${names}. Define ELEVENLABS_VOICE_ID.`)
  }
  console.log(`Voz seleccionada: ${match.name} (${match.voice_id})`)
  return match.voice_id
}

function probeDuration(path) {
  try {
    const out = execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', path,
    ], { encoding: 'utf8' })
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

  // Locate exact millisecond start for every requested trigger phrase
  const triggerMap = {}
  for (const phrase of triggers) {
    const idx = lower.indexOf(phrase.toLowerCase())
    if (idx !== -1 && typeof starts[idx] === 'number') {
      triggerMap[phrase] = Number(starts[idx].toFixed(3))
    }
  }

  // Split into clean natural subtitle chunks (~sentence / semicolon boundaries)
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

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  const voiceId = await resolveVoiceId()

  let timings = {}
  if (existsSync(TIMINGS_PATH)) {
    try {
      timings = JSON.parse(readFileSync(TIMINGS_PATH, 'utf8'))
    } catch {
      timings = {}
    }
  }

  for (const ch of CHAPTERS) {
    if (onlySet && !onlySet.has(ch.num)) continue
    const outPath = resolve(OUT_DIR, ch.file)
    if (existsSync(outPath) && !force) {
      console.log(`↷ Omitido ${ch.file} (ya existe). Usa --force para regenerar.`)
      continue
    }

    const speed = ch.speed ?? VOICE_SPEED
    console.log(`🎙 Generando ${ch.file} (${ch.text.length} chars · speed=${speed} · ${MODEL_ID})...`)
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
          language_code: 'es',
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
      throw new Error(`Error generando ${ch.file} (${res.status}): ${await res.text()}`)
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

  writeFileSync(TIMINGS_PATH, JSON.stringify(timings, null, 2) + '\n')
  console.log(`\n✓ Timings guardados en ${TIMINGS_PATH}`)
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
