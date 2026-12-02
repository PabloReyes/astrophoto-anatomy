# Photograph, audio, fonts, and reuse

All assets below are bundled directly with the observatory so the site runs completely offline without external requests.

## NGC 2237 — The Rosette Nebula

- **Author:** Pablo Reyes ([pabloreyes.es](https://pabloreyes.es)), captured in December 2022.
- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Bundled file:** `public/images/roseta.webp` (1800 × 1183) — cropped, web-optimized WebP derivative centered on the nebula and matched to the observatory viewport aspect ratio.

This processed astrophotograph's display RGB values serve as the spatial brightness template for the client-side virtual CMOS detector simulation.

## Narration audio (`public/audio/`)

The 9 English narration clips (`public/audio/en/autoguide-01-optics.mp3` through `09-finishing.mp3`), 9 Spanish narration clips (`public/audio/autoguia-01-optica.mp3` through `09-finalizacion.mp3`), and their character-level alignment timestamps (`src/observatory/autoguide-timings-en.json` and `src/observatory/autoguide-timings.json`) were generated from the project's original scripts using ElevenLabs (`eleven_multilingual_v2`) via `scripts/generate-autoguide-audio.mjs`.

## Fonts and original artwork

- **Instrument Serif** and **DM Sans** are bundled locally at build time via Fontsource under the SIL Open Font License 1.1: [Instrument Serif license](../public/licenses/instrument-serif.txt) · [DM Sans license](../public/licenses/dm-sans.txt).
- The observatory emblem (`public/mark.svg`), all Canvas 2D simulations, and all inline SVG technical schematics are original project artwork licensed under the [MIT License](../LICENSE).
- Repository preview images (`docs/previews/*`) and the Open Graph cover (`public/og-cover.jpg`) are rendered directly from the live application and include the Rosette Nebula photograph above.
