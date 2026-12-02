<div align="center">
  <img src="public/mark.svg" alt="Anatomy of an Astrophotograph emblem" width="56" height="56" />
  <h1>Anatomy of an Astrophotograph</h1>
  <p>
    <strong>An interactive 9-stage visual observatory explaining how deep-sky photographs are built</strong><br />
    from incoming photons and telescope optics to equatorial autoguiding, stacking, thermal &amp; flat calibration, Bayer RGB reconstruction, and post-processing.
  </p>

  <p>
    <a href="https://pabloreyes.github.io/astrophoto-anatomy/"><strong>Explore the live observatory →</strong></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Runtime_Dependencies-0-10B981?style=flat-square" alt="Zero runtime dependencies" />
    <img src="https://img.shields.io/badge/Languages-EN_%2F_ES_(UI_%2B_Audio)-F0C078?style=flat-square" alt="English and Spanish UI and Narration" />
    <img src="https://img.shields.io/badge/License-MIT_%2F_CC--BY--4.0-64D2FF?style=flat-square" alt="MIT and CC BY 4.0 License" />
  </p>

  <br />

  <img src="docs/previews/showcase.gif" alt="Interactive walkthrough of Anatomy of an Astrophotograph" width="100%" />
</div>

---

## About the project

Deep-sky astrophotographs often spark the same two misconceptions: that they come straight out of a single camera click, or that their colors are painted afterward in Photoshop.

**Anatomy of an Astrophotograph** (*Anatomía de una astrofotografía*) is a self-contained, interactive web observatory built around my own December 2022 photograph of the **Rosette Nebula (NGC 2237)**. Instead of relying on static diagrams or pre-baked mockups, the browser runs real-time optical, tracking, and CMOS detector physics simulations in a dedicated Web Worker so visitors can manipulate every stage of the imaging pipeline themselves.

- **Bilingual experience (English & Spanish)** — automatically detects the visitor's browser language (defaulting to English) with live `EN | ES` switching across every label, schematic, subtitle, and voiceover chapter.
- **Narrated cinema tour** — a 9-chapter guided voiceover in both English and Spanish, synchronized via character-level alignment timestamps to subtitles, a luminous ghost cursor, automated slider sweeps, and calibration frame bursts.
- **Zero runtime dependencies & zero backend** — built with vanilla TypeScript, Canvas 2D, inline SVG schematics, Web Workers, and locally bundled fonts and audio.
- **Verified offline & self-contained** — automated Playwright tests enforce zero external network requests, keyboard navigation, reduced-motion support, and responsive layouts across desktop and mobile.

---

## The 9-stage observatory pipeline

Each stage answers one concrete question about astronomical imaging and can be opened directly via `?step=<slug>`:

| # | Stage | Deep link | What it simulates & teaches |
| :---: | :--- | :--- | :--- |
| **01** | **Photons & optics** | `?step=optics` | Real-time paraxial ray tracer comparing refractor lenses and parabolic Newtonian mirrors; adjust aperture (60–200 mm) and focal length (350–850 mm) to inspect light-gathering gain vs. the 7 mm human pupil, focal ratio (`f/D`), and APS-C field of view. |
| **02** | **Eyepiece view** | `?step=eyepiece` | Why the dark-adapted human eye (~0.06 s retinal integration, low sensitivity to deep-red Hα) sees NGC 2237 mostly as the central star cluster (NGC 2244) in a faint gray veil, plus a live Bortle 1–8 light-pollution slider. |
| **03** | **Mount & autoguiding** | `?step=mount` | 60 FPS starfield simulation contrasting a stationary tripod (15.04″/s Earth drift), a motorized equatorial mount with periodic worm-gear error, and closed-loop autoguiding with live RA/DEC correction pulses. |
| **04** | **First Light (RAW)** | `?step=light` | Synthesizes a noisy 30 s RAW exposure (`light`) with Poisson photon shot noise, readout noise, amp glow, hot pixels, vignetting, and out-of-focus dust donuts. Shoot consecutive frames to see random noise jump while fixed defects stay put. |
| **05** | **Stacking (64 × 30 s)** | `?step=stacking` | Averages up to 64 aligned exposures (32 min) with a live `√N` SNR curve and a draggable split comparator showing random grain dropping by `8×` while fixed thermal and optical defects persist. |
| **06** | **Dark calibration** | `?step=darks` | Inspects the pure Master Dark (amp glow + fixed hot pixels captured with the lens cap on) and animates subtracting it cleanly from the 64-frame stack. |
| **07** | **Flats & Bias** | `?step=flats` | Inspects the bias electronic floor and flat-field illumination map (corner vignetting + dust shadows), with a live horizontal intensity profile leveling out as the stack is divided by the normalized Master Flat. |
| **08** | **RGB Color (Bayer)** | `?step=color` | Explains why space color is physically measured, not invented: inspect separated R (Hα), G, and B filter bands, sample four neighboring RGGB photosites with the interactive probe, and merge them via Bayer demosaicing. |
| **09** | **Finishing** | `?step=finishing` | Applies an `asinh(kx) / asinh(k)` nonlinear histogram stretch, noise/star-color balancing, and local contrast with a live 64-bin RGB histogram and instant split comparators (`vs. Eyepiece`, `vs. 1 Light`, `vs. Unprocessed`). |

---

## Visual gallery

<table>
  <tr>
    <td width="50%">
      <img src="docs/previews/01-optics.jpg" alt="Stage 01 — Interactive telescope optical bench" />
      <br />
      <strong>01 · Interactive Optical Bench</strong> — Live photon streams converging through refractor and Newtonian optics with real-time aperture, focal ratio, and light-gain telemetry.
    </td>
    <td width="50%">
      <img src="docs/previews/03-tracking.jpg" alt="Stage 03 — Equatorial mount and autoguiding simulator" />
      <br />
      <strong>03 · Equatorial Mount &amp; Autoguiding</strong> — 60 FPS star-tracking simulation with guide-star lock-on box, pixel coordinates, and real-time RA/DEC motor-correction pulses.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/previews/05-stacking.jpg" alt="Stage 05 — 64-frame stacking split comparator" />
      <br />
      <strong>05 · Multi-Frame Stacking</strong> — Draggable 1 vs. 64 frame comparator and live <code>√N</code> SNR curve illustrating how integration suppresses random noise while fixed defects survive.
    </td>
    <td width="50%">
      <img src="docs/previews/07-calibration.jpg" alt="Stage 07 — Flat and bias calibration with intensity profile" />
      <br />
      <strong>07 · Flat &amp; Bias Calibration</strong> — Before/after flat-field division with a live cross-section brightness graph showing vignetting and dust-donut dips flattening out.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/previews/08-color.jpg" alt="Stage 08 — RGB filter band split and Bayer probe" />
      <br />
      <strong>08 · Real Color &amp; Bayer Matrix</strong> — Separated R (Hα), G, and B filter channels paired with an interactive RGGB 4-photosite electron readout.
    </td>
    <td width="50%">
      <img src="docs/previews/09-processing.jpg" alt="Stage 09 — Final post-processing vs. eyepiece view" />
      <br />
      <strong>09 · Final Processing vs. Eyepiece</strong> — Live RGB histogram, nonlinear transfer curve, and split comparison against what the naked eye sees through the eyepiece.
    </td>
  </tr>
</table>

<details>
  <summary><strong>View cinematic hero &amp; mobile responsive previews</strong></summary>
  <br />
  <table>
    <tr>
      <td width="72%">
        <img src="docs/previews/hero.jpg" alt="Full-viewport cinematic hero screen" />
        <br />
        <em>Full-viewport cinematic hero featuring NGC 2237 (Rosette Nebula).</em>
      </td>
      <td width="28%">
        <img src="docs/previews/mobile.jpg" alt="Mobile responsive observatory layout" />
        <br />
        <em>Mobile layout (390 × 844).</em>
      </td>
    </tr>
  </table>
</details>

---

## Engineering & physics highlights

### Client-side CMOS detector simulation
When the page loads, a dedicated Web Worker reads the Rosette Nebula plate and synthesizes a deterministic virtual RGGB CMOS observation off the main thread so canvas animations stay smooth at 60 FPS:

```text
light = O + Poisson(F × (S + B) + D) + Gaussian(0, σ²)
dark  = O + Poisson(D) + Gaussian(0, σ²)
flat  = O + Poisson(F × L) + Gaussian(0, σ²)
bias  = O + Gaussian(0, σ²)
```

- **Fixed-pattern realism:** Models off-center optical vignetting, five diffraction-softened out-of-focus dust donuts, pixel-response non-uniformity (PRNU), lateral CMOS amplifier glow, sparse hot pixels with slight blooming, and subtle row-wise bias banding.
- **Exact calibration math:** Performs master dark subtraction (`raw − masterDark`) and normalized flat-field division (`(raw − masterDark) / masterFlat − B`), followed by bilinear RGGB Bayer demosaicing and `asinh(kx) / asinh(k)` display stretching.
- **Scientific unit tests:** `tests/science.test.ts` verifies optical scaling laws, specular Newtonian ray reflection, Poisson mean/variance statistics, `√N` noise reduction, calibration independence, and monotonic tone mapping.

For the full mathematical specification and references, see [`docs/science.md`](docs/science.md).

### Synchronized bilingual narrated tour
Clicking **▶ Start narrated tour** (or **▶ Narrated tour** in the top HUD) starts a choreographed 9-chapter walkthrough in the active language (and supports switching live between English and Spanish mid-tour):
- Pre-rendered English and Spanish narration clips (`public/audio/en/` and `public/audio/`) are paired with millisecond-level phrase timestamps generated via ElevenLabs `/with-timestamps`.
- As each trigger phrase is spoken, the controller smoothly glides a luminous pointer onto the exact UI control, emits a sonar click ripple, animates sliders or calibration bursts in sync with the voiceover, and advances chapters cleanly (with silent-timer fallback if audio playback is blocked).

---

## Running locally

Requires **Node.js 22.18+** and `npm`.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite (defaults to `http://127.0.0.1:5173/`). Once dependencies are installed, the app runs completely offline with zero external API calls.

### Deep-link URL parameters

- `?lang=en` *(default for non-Spanish browsers)* or `?lang=es` — force English or Spanish on load.
- `?step=optics|eyepiece|mount|light|stacking|darks|flats|color|finishing` — jump directly into a specific stage (Spanish `?paso=...` aliases are also supported).

### Validation, build & media regeneration

```sh
npm test                  # Scientific & numerical model unit tests
npm run build             # Type-check + static production build in dist/
npm run test:browser      # Playwright E2E suite (EN + ES, desktop + mobile)
npm run screenshots       # Regenerate docs/previews/*, showcase.gif, and public/og-cover.jpg
```

> On a fresh machine, run `npx playwright install chromium` (or `npx playwright install --with-deps chromium` on Linux CI), or point `CHROMIUM_PATH` to an existing Chromium binary. Generating `showcase.gif` via `npm run screenshots` also uses `ffmpeg`.

### Regenerating narration audio *(optional)*

The bundled English and Spanish MP3 narrations and alignment timestamps are already committed under `public/audio/` and `src/observatory/`. To re-synthesize chapters with ElevenLabs, copy `.env.example` to `.env.local`, add `ELEVENLABS_API_KEY`, and run:

```sh
npm run audio:autoguide
```

---

## Deployment (GitHub Pages)

The repository includes a ready-to-use GitHub Actions workflow at [`.github/workflows/exhibition.yml`](.github/workflows/exhibition.yml):

1. In your GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main` (or trigger the workflow manually).
3. The workflow runs `npm test`, `npm run build`, and `npm run test:browser` against the built bundle served under `/astrophoto-anatomy/`, then deploys `dist/` to GitHub Pages. Relative asset paths (`--base=./`) ensure it works seamlessly both on project Pages (`/<repo>/`) and custom domains.

---

## Licensing & attribution

This repository is published as an open-source portfolio showcase and educational reference — feel free to explore, fork, or learn from the code.

- **Source code, simulations & technical diagrams:** [MIT License](LICENSE) — Copyright © 2026 [Pablo Reyes](https://pabloreyes.es).
- **NGC 2237 (Rosette Nebula) photograph:** Original astrophotograph by [Pablo Reyes](https://pabloreyes.es) (December 2022), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Bundled typefaces:** Instrument Serif & DM Sans under the [SIL Open Font License 1.1](public/licenses/instrument-serif.txt).

Full asset provenance and license details are documented in [`docs/assets.md`](docs/assets.md).
