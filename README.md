# From Photon to Picture

*The science of capturing the universe.*

The exhibition opens at **El ocular**, a low-power view of the Andromeda Galaxy. Attach the camera, capture one 30-second exposure, and watch 64 lights stack one by one. Pause or scrub through the running average to follow a dust lane as the grain subsides. Continue through dark and flat correction, color reconstruction and display stretching. The visitor interface is in Spanish.

![Andromeda through the eyepiece](docs/previews/ocular.jpg)

The light table at `mesa.html` lets visitors explore the same galaxy with a simulated camera, inspect calibration frames and sample individual color channels.

## Try the experiment

- Release the shutter twice. The galaxy holds its position while individual pixels fluctuate.
- Cover the telescope, illuminate its aperture evenly, or select the shortest exposure. Inspect the resulting dark, flat or bias frame, then compare its correction on the same field.
- Average up to 120 aligned, 30-second lights. A movable divider compares one exposure with the calculated stack.
- Sample a patch of Andromeda to read four neighboring RGGB sites. Isolate the red, green and blue intensities and combine them into a color image.
- Stretch the display brightness while watching the histogram. The linear measurements stay available for comparison.

The reference photograph is by Adam Evans. The detector model uses its published image as a visual template to synthesize a new observation. [Calibration preview](docs/previews/darks.jpg) · [RGB inspection](docs/previews/color.jpg) · [Mobile light table](docs/previews/mesa-movil.jpg)

## Run locally

Use Node.js 22.18 or later and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. All photographs, typefaces, models and rendering code are served locally. Installation requires network access. The running exhibition needs only its static host.

## Build and validate

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The production build lives in `dist/`. Playwright serves that build under `/telescope/` and checks navigation, controls, pixel comparisons, keyboard focus, portrait layout, reduced motion and resource requests. Set `CHROMIUM_PATH` to use an existing local Chromium executable. On a fresh Linux CI machine use `npx playwright install --with-deps chromium`.

Run `npm run dev -- --port 4173` in one terminal and `npm run screenshots` in another to regenerate the previews. Set `PREVIEW_URL` to capture a different local or staged build.

## Architecture

| Location | Responsibility |
| --- | --- |
| `index.html`, `src/ocular.html` | Main eyepiece experience and shared observing field |
| `mesa.html` | Light table, viewer, navigation and notebook |
| `src/style.css` | Editorial typography, instrument styling, responsive layout and motion |
| `src/main.ts` | Interaction state, accessibility and Canvas presentation |
| `src/science/` | Ray geometry, RGGB sampling, calibration, noise, demosaicing and display transfer |
| `src/rendering/` | SVG optical section and the numerical exposure worker |
| `public/` | Bundled photographs, technical artwork and third-party font licenses |
| `tests/` | Scientific invariants and Playwright acceptance checks |

The site uses Vite and TypeScript. The browser runs native modules, SVG, Canvas and a worker. There are no runtime library dependencies or external API calls.

## Publish with GitHub Pages

In the repository’s **Settings → Pages**, select **GitHub Actions** as the source. Pull requests run validation. Pushes to `main` and manual runs on `main` deploy the validated `dist/` artifact. Relative asset paths support project Pages and custom domains. [Validation and deployment workflow](.github/workflows/exhibition.yml)

## Design, science and licensing

The design notes describe the learning questions and gestures behind the current prototype. The science notes document the optical and detector models and their assumptions. [Exhibition brief](docs/exhibition.md) · [Scientific models and references](docs/science.md)

Original software and original illustrations use the MIT license. Photographs retain their individual Creative Commons licenses, and the fonts use the SIL Open Font License. Screenshots include those credited works. [MIT license](LICENSE) · [Asset attribution](docs/assets.md)
