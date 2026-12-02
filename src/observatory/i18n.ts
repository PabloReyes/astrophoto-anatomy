import type { StageId } from './stage-renderer.ts'
import type { TargetKind } from './targets.ts'

export type Lang = 'es' | 'en'

const STORAGE_KEY = 'observatory-lang'

function normalizeLang(raw: string | null | undefined): Lang | null {
  if (!raw) return null
  const lower = raw.toLowerCase().trim()
  if (lower === 'es' || lower.startsWith('es-') || lower.startsWith('es_')) return 'es'
  if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) return 'en'
  return null
}

/**
 * Resolves the visitor's initial language:
 * 1. Explicit URL param (?lang=en|es or ?idioma=en|es)
 * 2. Saved preference in localStorage
 * 3. Browser navigator.languages / navigator.language (first match of es/en, fallback to en)
 */
export function detectInitialLang(): Lang {
  try {
    const params = new URLSearchParams(location.search)
    const fromUrl = normalizeLang(params.get('lang') ?? params.get('idioma'))
    if (fromUrl) return fromUrl
  } catch {
    // ignore restricted location contexts
  }

  try {
    const saved = normalizeLang(localStorage.getItem(STORAGE_KEY))
    if (saved) return saved
  } catch {
    // ignore storage errors
  }

  const navLangs: readonly string[] =
    typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : []

  for (const candidate of navLangs) {
    const norm = normalizeLang(candidate)
    if (norm) return norm
  }

  return 'en'
}

export function persistLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // ignore storage errors
  }

  try {
    const url = new URL(location.href)
    url.searchParams.delete('idioma')
    url.searchParams.set('lang', lang)
    history.replaceState(null, '', url.toString())
  } catch {
    // ignore restricted history contexts
  }
}

export interface UIMessages {
  meta: {
    title: string
    description: string
    ogLocale: string
    ogTitle: string
    ogDescription: string
    ogImageAlt: string
    twitterTitle: string
    twitterDescription: string
  }
  brand: {
    title: string
  }
  langSwitchAria: string
  hero: {
    ariaLabel: string
    titleHtml: string
    lead: string
    startGuided: string
    enter: string
    scrollCue: string
  }
  header: {
    toolsAria: string
    autoguideStart: string
    autoguideStop: string
  }
  workspace: {
    stagePanelAria: string
    loupeBtn: string
    opticsCanvasAria: string
    trackingCanvasAria: string
    stageCanvasAria: string
    loadingHint: string
    initializingStatus: string
    simulatingStatus: (targetName: string) => string
    integratingStatus: (done: number, total: number) => string
  }
  autoguide: {
    dockAria: string
    prevLabel: string
    pauseLabel: string
    resumeLabel: string
    playPauseTitle: string
    nextLabel: string
    stopLabel: string
    chapters: Record<StageId, string>
  }
  console: {
    ariaLabel: string
    prevBtn: string
    pipelineAria: string
    optics: {
      viewGroupAria: string
      voyageBtn: string
      telescopeBtn: string
      kindGroupAria: string
      refractorBtn: string
      newtonianBtn: string
      apertureLabel: string
      focalLabel: string
      lightVsEye: string
      focalRatio: string
      fovApsc: string
      resumeFlow: string
      pauseRays: string
    }
    ocular: {
      skyDarkness: string
      bortle: Record<number, string>
    }
    tracking: {
      groupAria: string
      tripodBtn: string
      eqBtn: string
      eqGuidedBtn: string
      exposureLabel: string
      earthDrift: string
      guidingError: string
      stars: string
      replayBtn: (sec: number) => string
    }
    light: {
      shootBtn: string
      exposure: string
      frameNum: string
      cap: string
      capOpen: string
    }
    stacking: {
      averagedLights: string
      pauseStack: string
      replayStack: string
      playStack: string
      compareBtn: (n: number) => string
    }
    darks: {
      groupAria: string
      sweepBtn: string
      masterBtn: string
      compareBtn: string
    }
    flats: {
      groupAria: string
      sweepBtn: string
      flatBtn: string
      biasBtn: string
      compareBtn: string
    }
    color: {
      splitBtn: string
      mergeBtn: string
      groupAria: string
      bands: {
        split3: string
        R: string
        G: string
        B: string
        RGB: string
      }
      bayerTitleDefault: string
      bayerSubtitle: string
      bayerDominant: (channelLabel: string) => string
      bayerChannelLabels: Record<TargetKind, [string, string, string]>
    }
    finishing: {
      toneCurveTitle: string
      toneCurveAria: string
      histogramTitle: string
      histogramAria: string
      simplifyTitle: string
      simplifySub: string
      simplifyTags: readonly string[]
      stretchLabel: string
      denoiseLabel: string
      detailLabel: (kind: TargetKind) => string
      compareGroupAria: string
      compareNone: string
      compareOcular: string
      compareLight: string
      compareLinear: string
    }
  }
  finale: {
    ariaLabel: string
    titleHtml: string
    replayBtn: string
    exploreBtn: string
  }
  mobileHint: {
    text: string
    closeLabel: string
  }
  opticsCanvas: {
    earth: string
    photonVoyage: (distance: string) => string
    aperture: (mm: number) => string
    lightFrom: (targetName: string) => string
    parallelRays: string
    objectiveLens: string
    focalPlaneSensor: string
    focalLength: (mm: number, fRatio: string) => string
    primaryMirror: string
    secondaryMirror: string
    sensorEyepiece: string
    focalShort: (mm: number, fRatio: string) => string
  }
  trackingCanvas: {
    metrics: {
      tripodStars: string
      altazDrift: (deg: string) => string
      altazRms: (arcsec: string) => string
      altazStars: string
      eqDriftCancelled: string
      eqRms: (pe: string) => string
      eqStarsOval: string
      eqStarsNearlyRound: string
      guidedRms: string
      guidedStars: string
    }
    pulseRa: (sign: string, ms: number) => string
    pulseDec: (sign: string, ms: number) => string
    modeTags: {
      tripodReady: string
      tripodActive: (sec: number) => string
      altazActive: (sec: number) => string
      eqMotorActive: (sec: number) => string
      eqGuidedActive: (sec: number) => string
    }
    guideCard: {
      locked: string
      drifting: string
      correctingSuffix: string
      unguidedTarget: string
    }
    skyVectors: {
      ready: string
      tripod: (driftArcsec: number) => string
      altaz: string
      eqMotor: string
      eqGuided: string
    }
    hud: {
      titleGuided: string
      titleUnguided: string
      raLegend: string
      decLegend: string
      pulsesOk: string
      drift4: string
      guideStar: string
    }
    starInset: {
      ready: string
      tripod: string
      altaz: string
      eqMotor: string
      eqGuided: string
    }
  }
  stageCanvas: {
    loadingSensor: string
    ocularApproach: string
    singleLightFrame: (shotNum: number) => string
    newNoiseTag: string
    noiseJumpBanner: (shotNum: number) => string
    integrationTag: (n: number) => string
    oneLightLabel: string
    multiLightsLabel: (n: number, timeStr: string) => string
    masterDarkTag: string
    darkCompareTag: string
    noDarkLabel: string
    darkSubtractedLabel: string
    darkSweepTag: string
    masterFlatTag: string
    masterBiasTag: string
    flatCompareTag: string
    noFlatLabel: string
    divMasterFlatLabel: string
    flatSweepTag: string
    flatProfileCorrected: string
    flatProfileRaw: string
    colorSplitTag: string
    colorRgbTag: string
    colorIsoTag: (ch: string) => string
    redFilter: string
    greenFilter: string
    blueFilter: string
    finishingTag: (stretch: number, denoise: number, detail: number) => string
    compareOcular: string
    compareLight: string
    compareLinear: string
    compareFinal: string
    defects: {
      hotTitle: string
      hotSub: string
      ampTitle: string
      ampSub: string
      dustTitle: string
      dustSub: string
      vigTitle: string
      vigSub: string
    }
    burstMaster: (name: string, total: number) => string
    burstCapturing: (name: string, cur: number, total: number) => string
    loupeBayer: string
    loupe4x: string
  }
}

export const MESSAGES: Record<Lang, UIMessages> = {
  es: {
    meta: {
      title: 'Anatomía de una astrofotografía',
      description:
        'Anatomía de una astrofotografía de cielo profundo: guía visual interactiva sobre nebulosas y galaxias, desde la óptica y el seguimiento hasta el apilado, calibración y procesado.',
      ogLocale: 'es_ES',
      ogTitle: 'Anatomía de una astrofotografía',
      ogDescription:
        'Guía visual interactiva de astrofotografía de cielo profundo (nebulosas y galaxias) con narración y simulaciones físicas en tiempo real: de los fotones y la óptica al apilado, calibración y revelado final.',
      ogImageAlt: 'Anatomía de una astrofotografía — Nebulosa Roseta (NGC 2237)',
      twitterTitle: 'Anatomía de una astrofotografía',
      twitterDescription:
        'Descubre paso a paso cómo se construye una astrofotografía de cielo profundo (nebulosas y galaxias) con simulaciones ópticas, de seguimiento, calibración y procesado.',
    },
    brand: {
      title: 'Anatomía de una astrofotografía',
    },
    langSwitchAria: 'Selector de idioma',
    hero: {
      ariaLabel: 'Introducción a Anatomía de una astrofotografía',
      titleHtml: '¿Cómo se construye<br>una <em>astrofotografía</em>?',
      lead: 'La astrofotografía de cielo profundo (nebulosas y galaxias, muy distinta a la planetaria o lunar) no nace de un solo disparo ni se inventa con ordenador. Descubre cómo atrapamos fotones casi invisibles y los transformamos hasta llegar aquí.',
      startGuided: '▶ Iniciar recorrido narrado',
      enter: 'Explorar por mi cuenta',
      scrollCue: 'Desliza hacia abajo o pulsa para entrar',
    },
    header: {
      toolsAria: 'Herramientas',
      autoguideStart: '▶ Autoguía narrada',
      autoguideStop: '■ Detener autoguía',
    },
    workspace: {
      stagePanelAria: 'Visor astronómico interactivo',
      loupeBtn: '🔍 Lupa 4× (L)',
      opticsCanvasAria: 'Banco óptico animado del telescopio',
      trackingCanvasAria: 'Simulación de montura ecuatorial, rotación terrestre y autoguiado',
      stageCanvasAria: 'Simulación física del sensor astronómico',
      loadingHint: 'Cargando simulación…',
      initializingStatus: 'Inicializando sensor…',
      simulatingStatus: (name) => `Simulando ${name}…`,
      integratingStatus: (done, total) => `Integrando ${done}/${total} lights…`,
    },
    autoguide: {
      dockAria: 'Modo Autoguía narrado',
      prevLabel: 'Capítulo anterior',
      pauseLabel: 'Pausar autoguía',
      resumeLabel: 'Reanudar autoguía',
      playPauseTitle: 'Pausar / Reanudar',
      nextLabel: 'Siguiente capítulo',
      stopLabel: 'Cerrar autoguía',
      chapters: {
        optica: '01 · Fotones y óptica',
        ocular: '02 · Visión por el ocular',
        seguimiento: '03 · Montura ecuatorial y autoguiado',
        light: '04 · Primer Light (larga exposición)',
        apilado: '05 · Apilado de 64 lights',
        darks: '06 · Calibración Dark',
        flats: '07 · Calibración Flat y Bias',
        color: '08 · Color RGB',
        revelado: '09 · Finalización',
      },
    },
    console: {
      ariaLabel: 'Consola de explicación y controles',
      prevBtn: '← Anterior',
      pipelineAria: 'Fases de creación de una astrofotografía',
      optics: {
        viewGroupAria: 'Vista de la fase Fotones',
        voyageBtn: '✦ Viaje de fotones',
        telescopeBtn: '◎ Telescopio',
        kindGroupAria: 'Tipo de telescopio',
        refractorBtn: 'Refractor (lente)',
        newtonianBtn: 'Newtoniano (espejos)',
        apertureLabel: 'Abertura (diámetro)',
        focalLabel: 'Distancia focal',
        lightVsEye: 'Luz vs. ojo',
        focalRatio: 'Relación focal',
        fovApsc: 'Campo APS-C',
        resumeFlow: '▶ Reanudar flujo de fotones',
        pauseRays: '⏸ Pausar rayos',
      },
      ocular: {
        skyDarkness: 'Oscuridad del cielo',
        bortle: {
          1: 'Bortle 1 · Cielo prístino',
          2: 'Bortle 2 · Parque astronómico',
          3: 'Bortle 3 · Rural',
          4: 'Bortle 4 · Transición rural',
          5: 'Bortle 5 · Suburbio',
          6: 'Bortle 6 · Periferia',
          7: 'Bortle 7 · Ciudad',
          8: 'Bortle 8 · Centro urbano',
        },
      },
      tracking: {
        groupAria: 'Sistema de seguimiento',
        tripodBtn: 'Trípode tradicional',
        eqBtn: 'Ecuatorial',
        eqGuidedBtn: 'Ecuatorial + Autoguiado',
        exposureLabel: 'Duración de la toma',
        earthDrift: 'Deriva terrestre',
        guidingError: 'Error guiado',
        stars: 'Estrellas',
        replayBtn: (sec) => `↻ Repetir exposición (${sec} s)`,
      },
      light: {
        shootBtn: '📷 Disparar otro Light (30 s)',
        exposure: 'Exposición',
        frameNum: 'Toma n.º',
        cap: 'Tapa',
        capOpen: 'Abierta',
      },
      stacking: {
        averagedLights: 'Lights promediados',
        pauseStack: '⏸ Pausar apilado',
        replayStack: '↻ Repetir apilado 1→64',
        playStack: '▶ Apilar tomas',
        compareBtn: (n) => `Comparar 1 vs ${n}`,
      },
      darks: {
        groupAria: 'Modo de visualización de Darks',
        sweepBtn: '⚡ Animar resta',
        masterBtn: '🔥 Ver Master Dark',
        compareBtn: '⇆ Antes / Después',
      },
      flats: {
        groupAria: 'Modo de visualización de Flats y Bias',
        sweepBtn: '⚡ Animar ÷ Flat',
        flatBtn: '☀ Ver Master Flat',
        biasBtn: '〰 Ver Bias',
        compareBtn: '⇆ Comparador',
      },
      color: {
        splitBtn: '▦ Separar en 3 bandas (R | G | B)',
        mergeBtn: '✦ Combinar R + G + B en color',
        groupAria: 'Banda de color',
        bands: {
          split3: '3 bandas',
          R: 'Rojo (R)',
          G: 'Verde (G)',
          B: 'Azul (B)',
          RGB: 'Color RGB',
        },
        bayerTitleDefault: 'Lectura en 4 píxeles vecinos',
        bayerSubtitle: 'Cantidad de luz medida en rojo, verde y azul en el punto seleccionado.',
        bayerDominant: (label) => `Domina el canal ${label}`,
        bayerChannelLabels: {
          nebula: [
            'rojo (emisión Hα de hidrógeno)',
            'verde (estrellas y gas ionizado)',
            'azul (estrellas jóvenes del cúmulo)',
          ],
        },
      },
      finishing: {
        toneCurveTitle: 'Curva de luz',
        toneCurveAria: 'Curva de ajuste de luz',
        histogramTitle: 'Histograma RGB en vivo',
        histogramAria: 'Histograma de brillo en canales R, G y B',
        simplifyTitle: 'Resumen simplificado · 3 de las decenas de pasos reales',
        simplifySub: 'En PixInsight un flujo completo también incluye:',
        simplifyTags: [
          'Extracción de gradientes',
          'Calibración fotométrica',
          'Separación de estrellas',
          'Deconvolución',
          'Máscaras y curvas HDR',
        ],
        stretchLabel: 'Estirado del histograma',
        denoiseLabel: 'Reducción de ruido y color estelar',
        detailLabel: () => 'Contraste y detalle de la nebulosa',
        compareGroupAria: 'Comparar resultado final',
        compareNone: 'Imagen final',
        compareOcular: 'vs. Ocular',
        compareLight: 'vs. 1 Light',
        compareLinear: 'vs. Sin procesar',
      },
    },
    finale: {
      ariaLabel: 'Cierre del recorrido',
      titleHtml: 'Técnica, paciencia<br><em>y luz real.</em>',
      replayBtn: '↺ Repetir recorrido narrado',
      exploreBtn: 'Explorar libremente',
    },
    mobileHint: {
      text: 'Esta guía se ve mejor en ordenador',
      closeLabel: 'Cerrar aviso',
    },
    opticsCanvas: {
      earth: 'LA TIERRA',
      photonVoyage: (dist) => `VIAJE DE LOS FOTONES · ${dist}`,
      aperture: (mm) => `ABERTURA ${mm} MM`,
      lightFrom: (name) => `LUZ DE ${name}`,
      parallelRays: 'RAYOS PARALELOS',
      objectiveLens: 'LENTE OBJETIVO',
      focalPlaneSensor: 'PLANO FOCAL · SENSOR',
      focalLength: (mm, fRatio) => `DISTANCIA FOCAL · ${mm} MM (f/${fRatio})`,
      primaryMirror: 'ESPEJO PARABÓLICO PRIMARIO',
      secondaryMirror: 'ESPEJO SECUNDARIO 45°',
      sensorEyepiece: 'SENSOR / OCULAR',
      focalShort: (mm, fRatio) => `FOCAL ${mm} MM · f/${fRatio}`,
    },
    trackingCanvas: {
      metrics: {
        tripodStars: 'Trazos largos',
        altazDrift: (deg) => `Giro ${deg}°`,
        altazRms: (arcsec) => `${arcsec}″ borde`,
        altazStars: 'Rotadas en bordes',
        eqDriftCancelled: '0″ (cancelada)',
        eqRms: (pe) => `±${pe}″ error mec.`,
        eqStarsOval: 'Ovaladas',
        eqStarsNearlyRound: 'Casi redondas',
        guidedRms: '0,48″ RMS',
        guidedStars: 'Puntuales ✓',
      },
      pulseRa: (sign, ms) => `⚡ PULSO AR ${sign}${ms} ms`,
      pulseDec: (sign, ms) => `⚡ PULSO DEC ${sign}${ms} ms`,
      modeTags: {
        tripodReady: 'CAMPO ESTELAR EN VIVO · OBTURADOR LISTO (0 s)',
        tripodActive: (sec) => `TRÍPODE TRADICIONAL · EXPOSICIÓN ${sec} s · SIN SEGUIMIENTO`,
        altazActive: (sec) => `MONTURA ALTAZIMUTAL · EXPOSICIÓN ${sec} s · ROTACIÓN DE CAMPO`,
        eqMotorActive: (sec) => `MONTURA ECUATORIAL (SOLO MOTOR AR) · ${sec} s · ERROR PERIÓDICO`,
        eqGuidedActive: (sec) => `ECUATORIAL + AUTOGUIADO (2.º TUBO Y CÁMARA) · ${sec} s · BLOQUEO ACTIVO`,
      },
      guideCard: {
        locked: 'ESTRELLA GUÍA · BLOQUEADA',
        drifting: 'ESTRELLA REFERENCIA · DERIVA',
        correctingSuffix: '· CORRIGIENDO',
        unguidedTarget: 'Objetivo: 199,0 · 227,0 (sin ajuste)',
      },
      skyVectors: {
        ready: 'VISTA PREVIA DEL CAMPO ESTELAR · ANTES DE ABRIR EL OBTURADOR',
        tripod: (drift) => `ROTACIÓN TERRESTRE · 15″/s (${drift}″ de arrastre)`,
        altaz: 'ALTAZIMUTAL · SIGUE EL CENTRO, PERO EL CAMPO GIRA',
        eqMotor: 'EJE POLAR → POLARIS · SIN ROTACIÓN DE CAMPO (CON ERROR MECÁNICO)',
        eqGuided: 'EJE POLAR + 2.º TUBO GUÍA · CORRECCIÓN EN TIEMPO REAL ACTIVA',
      },
      hud: {
        titleGuided: 'CÁMARA GUÍA · AUTOGUIADO ACTIVO',
        titleUnguided: 'ERROR PERIÓDICO (SIN AUTOGUIADO)',
        raLegend: '— AR',
        decLegend: '— DEC',
        pulsesOk: '● PULSOS OK',
        drift4: 'DERIVA ±4″',
        guideStar: 'ESTRELLA GUÍA',
      },
      starInset: {
        ready: '0 s · LISTO',
        tripod: 'ESTRELLA MOVIDA',
        altaz: 'ROTACIÓN BORDE',
        eqMotor: 'ESTRELLA OVALADA',
        eqGuided: 'ESTRELLA REDONDA ✓',
      },
    },
    stageCanvas: {
      loadingSensor: 'SIMULANDO SENSOR CMOS · 64 EXPOSICIONES',
      ocularApproach: 'ACERCANDO EL OJO AL OCULAR…',
      singleLightFrame: (n) => `SENSOR CMOS · TOMA #${n} · 30 s RAW`,
      newNoiseTag: 'RUIDO NUEVO',
      noiseJumpBanner: (n) => `TOMA #${n} · EL RUIDO SALTA DE LUGAR (DEFECTOS FIJOS INMÓVILES)`,
      integrationTag: (n) => `INTEGRACIÓN · ${n} × 30 s`,
      oneLightLabel: '1 light (30 s)',
      multiLightsLabel: (n, time) => `${n} lights (${time})`,
      masterDarkTag: 'MASTER DARK · SEÑAL TÉRMICA (30 s · TAPA CERRADA)',
      darkCompareTag: 'CALIBRACIÓN DARK · ANTES vs. DESPUÉS',
      noDarkLabel: 'Sin Dark (píxeles calientes)',
      darkSubtractedLabel: 'Light − Master Dark',
      darkSweepTag: 'RESTA TÉRMICA · LIGHT − MASTER DARK',
      masterFlatTag: 'MASTER FLAT · VIÑETEO Y SOMBRA DE POLVO',
      masterBiasTag: 'MASTER BIAS · NIVEL ELECTRÓNICO BASE (1/4000 s)',
      flatCompareTag: 'CALIBRACIÓN FLAT · ANTES vs. DESPUÉS',
      noFlatLabel: 'Sin Flat (viñeteo y mota)',
      divMasterFlatLabel: '÷ Master Flat normalizado',
      flatSweepTag: 'CORRECCIÓN ÓPTICA · (LIGHT − DARK) ÷ MASTER FLAT',
      flatProfileCorrected: 'PERFIL ÓPTICO CORREGIDO (ILUMINACIÓN UNIFORME)',
      flatProfileRaw: 'PERFIL DE LUZ DEL FLAT · CAÍDA EN ESQUINAS Y MOTA DE POLVO',
      colorSplitTag: 'TRES FILTROS SEPARADOS · ROJO (R) | VERDE (G) | AZUL (B)',
      colorRgbTag: 'CANALES COMBINADOS · COLOR REAL RGB',
      colorIsoTag: (ch) => `FILTRO AISLADO · CANAL ${ch}`,
      redFilter: 'FILTRO ROJO · R',
      greenFilter: 'FILTRO VERDE · G',
      blueFilter: 'FILTRO AZUL · B',
      finishingTag: (s, d, c) => `FINALIZACIÓN · HISTOGRAMA ${s}% · LIMPIEZA ${d}% · DETALLE ${c}%`,
      compareOcular: 'Vista por el ocular',
      compareLight: '1 light sin calibrar',
      compareLinear: 'Imagen sin procesar',
      compareFinal: 'Resultado final',
      defects: {
        hotTitle: 'PÍXEL CALIENTE',
        hotSub: 'Calor del sensor · se borra con Dark',
        ampTitle: 'RESPLANDOR TÉRMICO (AMP GLOW)',
        ampSub: 'Calor electrónico · desaparece con Dark',
        dustTitle: 'MOTA DE POLVO',
        dustSub: 'Sombra circular · se borra con Flat',
        vigTitle: 'VIÑETEO ÓPTICO',
        vigSub: 'Esquinas oscuras · se corrige con Flat',
      },
      burstMaster: (name, total) => `✓ MASTER ${name} (${total} TOMAS)`,
      burstCapturing: (name, cur, total) => `📷 CAPTURANDO ${name} ${cur} / ${total}`,
      loupeBayer: 'LUPA BAYER RGGB',
      loupe4x: 'LUPA 4×',
    },
  },

  en: {
    meta: {
      title: 'Anatomy of an Astrophotograph',
      description:
        'Anatomy of a Deep-Sky Astrophotograph: interactive visual guide to nebulae and galaxies, from telescope optics and tracking to stacking, calibration, RGB color, and post-processing.',
      ogLocale: 'en_US',
      ogTitle: 'Anatomy of an Astrophotograph',
      ogDescription:
        'Interactive visual guide to deep-sky astrophotography (nebulae and galaxies) with narrated audio tour and real-time physics simulations: from optics and tracking to stacking, calibration, and finishing.',
      ogImageAlt: 'Anatomy of an Astrophotograph — Rosette Nebula (NGC 2237)',
      twitterTitle: 'Anatomy of an Astrophotograph',
      twitterDescription:
        'Discover step by step how a deep-sky astrophotograph (nebulae and galaxies) is built with live optical, tracking, calibration, and post-processing simulations.',
    },
    brand: {
      title: 'Anatomy of an Astrophotograph',
    },
    langSwitchAria: 'Language selector',
    hero: {
      ariaLabel: 'Introduction to Anatomy of an Astrophotograph',
      titleHtml: 'How is an<br><em>astrophotograph</em> built?',
      lead: 'Deep-sky astrophotography (nebulae and galaxies, quite different from planetary or lunar imaging) is neither captured in a single shot nor invented by a computer. Discover how we catch nearly invisible photons and turn them into this.',
      startGuided: '▶ Start narrated tour',
      enter: 'Explore on my own',
      scrollCue: 'Scroll down or click to enter',
    },
    header: {
      toolsAria: 'Tools',
      autoguideStart: '▶ Narrated tour',
      autoguideStop: '■ Stop tour',
    },
    workspace: {
      stagePanelAria: 'Interactive astronomical viewport',
      loupeBtn: '🔍 4× Loupe (L)',
      opticsCanvasAria: 'Animated telescope optical bench',
      trackingCanvasAria: 'Equatorial mount, Earth rotation, and autoguiding simulation',
      stageCanvasAria: 'Physical astronomical sensor simulation',
      loadingHint: 'Loading simulation…',
      initializingStatus: 'Initializing sensor…',
      simulatingStatus: (name) => `Simulating ${name}…`,
      integratingStatus: (done, total) => `Integrating ${done}/${total} lights…`,
    },
    autoguide: {
      dockAria: 'Narrated tour controls',
      prevLabel: 'Previous chapter',
      pauseLabel: 'Pause tour',
      resumeLabel: 'Resume tour',
      playPauseTitle: 'Pause / Resume',
      nextLabel: 'Next chapter',
      stopLabel: 'Close tour',
      chapters: {
        optica: '01 · Photons & optics',
        ocular: '02 · Eyepiece view',
        seguimiento: '03 · Equatorial mount & autoguiding',
        light: '04 · First Light (long exposure)',
        apilado: '05 · Stacking 64 lights',
        darks: '06 · Dark calibration',
        flats: '07 · Flat & Bias calibration',
        color: '08 · RGB Color',
        revelado: '09 · Finishing',
      },
    },
    console: {
      ariaLabel: 'Explanation and controls console',
      prevBtn: '← Previous',
      pipelineAria: 'Stages of creating an astrophotograph',
      optics: {
        viewGroupAria: 'Photons stage view',
        voyageBtn: '✦ Photon voyage',
        telescopeBtn: '◎ Telescope',
        kindGroupAria: 'Telescope type',
        refractorBtn: 'Refractor (lens)',
        newtonianBtn: 'Newtonian (mirrors)',
        apertureLabel: 'Aperture (diameter)',
        focalLabel: 'Focal length',
        lightVsEye: 'Light vs. eye',
        focalRatio: 'Focal ratio',
        fovApsc: 'APS-C field',
        resumeFlow: '▶ Resume photon flow',
        pauseRays: '⏸ Pause rays',
      },
      ocular: {
        skyDarkness: 'Sky darkness',
        bortle: {
          1: 'Bortle 1 · Pristine sky',
          2: 'Bortle 2 · Dark-sky park',
          3: 'Bortle 3 · Rural',
          4: 'Bortle 4 · Rural transition',
          5: 'Bortle 5 · Suburban',
          6: 'Bortle 6 · Bright suburban',
          7: 'Bortle 7 · City',
          8: 'Bortle 8 · Inner city',
        },
      },
      tracking: {
        groupAria: 'Tracking system',
        tripodBtn: 'Standard tripod',
        eqBtn: 'Equatorial',
        eqGuidedBtn: 'Equatorial + Autoguiding',
        exposureLabel: 'Exposure duration',
        earthDrift: 'Earth drift',
        guidingError: 'Guiding error',
        stars: 'Stars',
        replayBtn: (sec) => `↻ Replay exposure (${sec} s)`,
      },
      light: {
        shootBtn: '📷 Shoot another Light (30 s)',
        exposure: 'Exposure',
        frameNum: 'Frame #',
        cap: 'Dust cap',
        capOpen: 'Open',
      },
      stacking: {
        averagedLights: 'Averaged Lights',
        pauseStack: '⏸ Pause stacking',
        replayStack: '↻ Replay 1→64 stack',
        playStack: '▶ Stack frames',
        compareBtn: (n) => `Compare 1 vs ${n}`,
      },
      darks: {
        groupAria: 'Darks display mode',
        sweepBtn: '⚡ Animate subtraction',
        masterBtn: '🔥 View Master Dark',
        compareBtn: '⇆ Before / After',
      },
      flats: {
        groupAria: 'Flats and Bias display mode',
        sweepBtn: '⚡ Animate ÷ Flat',
        flatBtn: '☀ View Master Flat',
        biasBtn: '〰 View Bias',
        compareBtn: '⇆ Comparator',
      },
      color: {
        splitBtn: '▦ Split into 3 bands (R | G | B)',
        mergeBtn: '✦ Combine R + G + B into color',
        groupAria: 'Color channel',
        bands: {
          split3: '3 bands',
          R: 'Red (R)',
          G: 'Green (G)',
          B: 'Blue (B)',
          RGB: 'RGB Color',
        },
        bayerTitleDefault: 'Reading across 4 adjacent pixels',
        bayerSubtitle: 'Amount of light measured in red, green, and blue at the selected point.',
        bayerDominant: (label) => `Dominant channel: ${label}`,
        bayerChannelLabels: {
          nebula: [
            'red (hydrogen Hα emission)',
            'green (stars & ionized gas)',
            'blue (young cluster stars)',
          ],
        },
      },
      finishing: {
        toneCurveTitle: 'Tone curve',
        toneCurveAria: 'Light transfer curve',
        histogramTitle: 'Live RGB histogram',
        histogramAria: 'Brightness histogram across R, G, and B channels',
        simplifyTitle: 'Simplified summary · 3 of dozens of real steps',
        simplifySub: 'In PixInsight, a full workflow also includes:',
        simplifyTags: [
          'Gradient extraction',
          'Photometric calibration',
          'Star separation',
          'Deconvolution',
          'HDR masks & curves',
        ],
        stretchLabel: 'Histogram stretch',
        denoiseLabel: 'Noise reduction & star color',
        detailLabel: () => 'Nebula contrast & detail',
        compareGroupAria: 'Compare final result',
        compareNone: 'Final image',
        compareOcular: 'vs. Eyepiece',
        compareLight: 'vs. 1 Light',
        compareLinear: 'vs. Unprocessed',
      },
    },
    finale: {
      ariaLabel: 'Tour finale',
      titleHtml: 'Technique, patience,<br><em>and real light.</em>',
      replayBtn: '↺ Replay narrated tour',
      exploreBtn: 'Explore freely',
    },
    mobileHint: {
      text: 'This guide is best experienced on desktop',
      closeLabel: 'Dismiss notice',
    },
    opticsCanvas: {
      earth: 'EARTH',
      photonVoyage: (dist) => `PHOTON VOYAGE · ${dist}`,
      aperture: (mm) => `APERTURE ${mm} MM`,
      lightFrom: (name) => `LIGHT FROM ${name}`,
      parallelRays: 'PARALLEL RAYS',
      objectiveLens: 'OBJECTIVE LENS',
      focalPlaneSensor: 'FOCAL PLANE · SENSOR',
      focalLength: (mm, fRatio) => `FOCAL LENGTH · ${mm} MM (f/${fRatio})`,
      primaryMirror: 'PRIMARY PARABOLIC MIRROR',
      secondaryMirror: '45° SECONDARY MIRROR',
      sensorEyepiece: 'SENSOR / EYEPIECE',
      focalShort: (mm, fRatio) => `FOCAL ${mm} MM · f/${fRatio}`,
    },
    trackingCanvas: {
      metrics: {
        tripodStars: 'Long trails',
        altazDrift: (deg) => `Rot. ${deg}°`,
        altazRms: (arcsec) => `${arcsec}″ edge`,
        altazStars: 'Rotated at edges',
        eqDriftCancelled: '0″ (cancelled)',
        eqRms: (pe) => `±${pe}″ mech. err.`,
        eqStarsOval: 'Elongated',
        eqStarsNearlyRound: 'Nearly round',
        guidedRms: '0.48″ RMS',
        guidedStars: 'Pinpoint ✓',
      },
      pulseRa: (sign, ms) => `⚡ RA PULSE ${sign}${ms} ms`,
      pulseDec: (sign, ms) => `⚡ DEC PULSE ${sign}${ms} ms`,
      modeTags: {
        tripodReady: 'LIVE STARFIELD · SHUTTER READY (0 s)',
        tripodActive: (sec) => `STANDARD TRIPOD · EXPOSURE ${sec} s · NO TRACKING`,
        altazActive: (sec) => `ALTAZIMUTH MOUNT · EXPOSURE ${sec} s · FIELD ROTATION`,
        eqMotorActive: (sec) => `EQUATORIAL MOUNT (RA MOTOR ONLY) · ${sec} s · PERIODIC ERROR`,
        eqGuidedActive: (sec) => `EQUATORIAL + AUTOGUIDING (2ND SCOPE & CAM) · ${sec} s · LOCKED`,
      },
      guideCard: {
        locked: 'GUIDE STAR · LOCKED',
        drifting: 'REFERENCE STAR · DRIFT',
        correctingSuffix: '· CORRECTING',
        unguidedTarget: 'Target: 199.0 · 227.0 (unguided)',
      },
      skyVectors: {
        ready: 'STARFIELD PREVIEW · BEFORE OPENING THE SHUTTER',
        tripod: (drift) => `EARTH ROTATION · 15″/s (${drift}″ of drift)`,
        altaz: 'ALTAZIMUTH · TRACKS CENTER, BUT FIELD ROTATES',
        eqMotor: 'POLAR AXIS → POLARIS · NO FIELD ROTATION (MECHANICAL ERROR)',
        eqGuided: 'POLAR AXIS + 2ND GUIDE SCOPE · REAL-TIME CORRECTION ACTIVE',
      },
      hud: {
        titleGuided: 'GUIDE CAMERA · AUTOGUIDING ON',
        titleUnguided: 'PERIODIC ERROR (UNGUIDED)',
        raLegend: '— RA',
        decLegend: '— DEC',
        pulsesOk: '● PULSES OK',
        drift4: 'DRIFT ±4″',
        guideStar: 'GUIDE STAR',
      },
      starInset: {
        ready: '0 s · READY',
        tripod: 'STAR TRAILED',
        altaz: 'EDGE ROTATION',
        eqMotor: 'OVAL STAR',
        eqGuided: 'ROUND STAR ✓',
      },
    },
    stageCanvas: {
      loadingSensor: 'SIMULATING CMOS SENSOR · 64 EXPOSURES',
      ocularApproach: 'BRINGING EYE TO EYEPIECE…',
      singleLightFrame: (n) => `CMOS SENSOR · FRAME #${n} · 30 s RAW`,
      newNoiseTag: 'NEW NOISE',
      noiseJumpBanner: (n) => `FRAME #${n} · NOISE JUMPS AROUND (FIXED DEFECTS STAY PUT)`,
      integrationTag: (n) => `INTEGRATION · ${n} × 30 s`,
      oneLightLabel: '1 light (30 s)',
      multiLightsLabel: (n, time) => `${n} lights (${time})`,
      masterDarkTag: 'MASTER DARK · THERMAL SIGNAL (30 s · CAP ON)',
      darkCompareTag: 'DARK CALIBRATION · BEFORE vs. AFTER',
      noDarkLabel: 'No Dark (hot pixels)',
      darkSubtractedLabel: 'Light − Master Dark',
      darkSweepTag: 'THERMAL SUBTRACTION · LIGHT − MASTER DARK',
      masterFlatTag: 'MASTER FLAT · VIGNETTING & DUST SHADOW',
      masterBiasTag: 'MASTER BIAS · ELECTRONIC BASELINE (1/4000 s)',
      flatCompareTag: 'FLAT CALIBRATION · BEFORE vs. AFTER',
      noFlatLabel: 'No Flat (vignetting & dust)',
      divMasterFlatLabel: '÷ Normalized Master Flat',
      flatSweepTag: 'OPTICAL CORRECTION · (LIGHT − DARK) ÷ MASTER FLAT',
      flatProfileCorrected: 'OPTICAL PROFILE CORRECTED (EVEN ILLUMINATION)',
      flatProfileRaw: 'FLAT LIGHT PROFILE · CORNER FALLOFF & DUST MOTE',
      colorSplitTag: 'THREE SEPARATE FILTERS · RED (R) | GREEN (G) | BLUE (B)',
      colorRgbTag: 'COMBINED CHANNELS · REAL RGB COLOR',
      colorIsoTag: (ch) => `ISOLATED FILTER · CHANNEL ${ch}`,
      redFilter: 'RED FILTER · R',
      greenFilter: 'GREEN FILTER · G',
      blueFilter: 'BLUE FILTER · B',
      finishingTag: (s, d, c) => `FINISHING · HISTOGRAM ${s}% · CLEANUP ${d}% · DETAIL ${c}%`,
      compareOcular: 'Eyepiece view',
      compareLight: '1 uncalibrated light',
      compareLinear: 'Unprocessed image',
      compareFinal: 'Final result',
      defects: {
        hotTitle: 'HOT PIXEL',
        hotSub: 'Sensor heat · removed with Dark',
        ampTitle: 'THERMAL GLOW (AMP GLOW)',
        ampSub: 'Electronic heat · removed with Dark',
        dustTitle: 'DUST MOTE',
        dustSub: 'Circular shadow · removed with Flat',
        vigTitle: 'OPTICAL VIGNETTING',
        vigSub: 'Dark corners · corrected with Flat',
      },
      burstMaster: (name, total) => `✓ MASTER ${name} (${total} FRAMES)`,
      burstCapturing: (name, cur, total) => `📷 CAPTURING ${name} ${cur} / ${total}`,
      loupeBayer: 'BAYER RGGB LOUPE',
      loupe4x: '4× LOUPE',
    },
  },
}
