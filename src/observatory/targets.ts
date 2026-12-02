import type { Lang } from './i18n.ts'

export type TargetId = 'roseta'
export type TargetKind = 'nebula'

export interface TargetSpec {
  id: TargetId
  kind: TargetKind
  code: string
  shortName: string
  fullName: string
  coordsBadge: string
  preludeLabel: string
  preludeDistance: string
  src: string
  defaultProbe: { u: number; v: number }
  finaleLead: string
  heroCreditHtml: string
  footerCreditHtml: string
  statusCreditHtml: string
  consoleCreditHtml: string
}

const ROSETTE_BY_LANG: Record<Lang, TargetSpec> = {
  es: {
    id: 'roseta',
    kind: 'nebula',
    code: 'NGC 2237',
    shortName: 'Roseta',
    fullName: 'Nebulosa Roseta',
    coordsBadge: 'NGC 2237 · NEBULOSA ROSETA · 5.200 AÑOS LUZ',
    preludeLabel: 'NGC 2237 · ROSETA',
    preludeDistance: '5.200 AÑOS LUZ',
    src: './images/roseta.webp',
    defaultProbe: { u: 0.43, v: 0.62 },
    finaleLead:
      'Lo que ves no se ha inventado en un ordenador: son fotones emitidos por el hidrógeno de la Nebulosa Roseta hace 5.200 años que atravesaron nuestra galaxia hasta chocar contra un sensor. La astrofotografía no crea la belleza del universo; solo nos enseña a revelarla con paciencia.',
    heroCreditHtml:
      'Sitio y fotografía: <a href="https://pabloreyes.es" target="_blank" rel="noreferrer">Pablo Reyes</a>',
    footerCreditHtml:
      'Sitio y fotografía: <a href="https://pabloreyes.es" target="_blank" rel="noreferrer">Pablo Reyes</a>',
    statusCreditHtml:
      'NGC 2237 · Nebulosa Roseta · Sitio y fotografía: <a class="credit-link" href="https://pabloreyes.es" target="_blank" rel="noreferrer">Pablo Reyes</a>',
    consoleCreditHtml:
      'Sitio y fotografía de NGC 2237 (Nebulosa Roseta): <strong>Pablo Reyes</strong> · <a href="https://pabloreyes.es" target="_blank" rel="noreferrer">pabloreyes.es</a>',
  },
  en: {
    id: 'roseta',
    kind: 'nebula',
    code: 'NGC 2237',
    shortName: 'Rosette',
    fullName: 'Rosette Nebula',
    coordsBadge: 'NGC 2237 · ROSETTE NEBULA · 5,200 LIGHT-YEARS',
    preludeLabel: 'NGC 2237 · ROSETTE',
    preludeDistance: '5,200 LIGHT-YEARS',
    src: './images/roseta.webp',
    defaultProbe: { u: 0.43, v: 0.62 },
    finaleLead:
      'What you are seeing was never invented by a computer: these are photons emitted by hydrogen in the Rosette Nebula 5,200 years ago, crossing our galaxy until they struck a camera sensor. Astrophotography does not invent the beauty of the universe; it simply teaches us to reveal it with patience.',
    heroCreditHtml:
      'Site & photography: <a href="https://pabloreyes.es" target="_blank" rel="noreferrer">Pablo Reyes</a>',
    footerCreditHtml:
      'Site & photography: <a href="https://pabloreyes.es" target="_blank" rel="noreferrer">Pablo Reyes</a>',
    statusCreditHtml:
      'NGC 2237 · Rosette Nebula · Site & photography: <a class="credit-link" href="https://pabloreyes.es" target="_blank" rel="noreferrer">Pablo Reyes</a>',
    consoleCreditHtml:
      'Site & photography of NGC 2237 (Rosette Nebula): <strong>Pablo Reyes</strong> · <a href="https://pabloreyes.es" target="_blank" rel="noreferrer">pabloreyes.es</a>',
  },
}

export function getTarget(lang: Lang): TargetSpec {
  return ROSETTE_BY_LANG[lang]
}
