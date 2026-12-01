# From Photon to Picture

*The science of capturing the universe.*

A self-contained interactive exhibition about how telescopes collect light and how a camera turns it into a photograph. The opening milestone follows a galaxy’s light to Earth, traces it through two telescope designs, and lets visitors recover a faint signal by averaging independent exposures.

![Opening plate and chapter index](docs/previews/opening.jpg)

Opening photograph by Adam Evans. La Silla photograph by ESO/José Francisco Salgado ([josefrancisco.org](https://josefrancisco.org/)). [Image sources, licenses and modifications](docs/assets.md)

## On view

- **01 · Light.** Explore a real Andromeda plate and the night sky above La Silla Observatory.
- **02 · Inside a telescope.** Switch between an ideal refractor and a Newtonian reflector. Follow incident rays to the focal plane, toggle annotations, or pause propagation. The drawing adapts to portrait screens.
- **06 · Stacking.** Compare one simulated 30-second exposure with a numerical mean of up to 64. The experiment samples photon and read noise for every frame and keeps a fixed display stretch.

[Desktop optics](docs/previews/newtonian.jpg) · [Mobile optics](docs/previews/mobile-optics.jpg) · [Stacking experiment](docs/previews/stacking.jpg) · [Mobile opening](docs/previews/mobile.jpg)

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
| `index.html` | Semantic chapters, navigation, controls and notes |
| `src/style.css` | Editorial typography, instrument styling, responsive layout and motion |
| `src/main.ts` | Interaction state, accessibility and Canvas presentation |
| `src/science/` | Pure TypeScript ray geometry, synthetic scene, noise sampling and stacking |
| `src/rendering/` | SVG optical section and the numerical exposure worker |
| `public/` | Bundled photographs, technical artwork and third-party font licenses |
| `tests/` | Scientific invariants and Playwright acceptance checks |

The site uses Vite and TypeScript. The browser runs native modules, SVG, Canvas and a worker. There are no runtime library dependencies or external API calls.

## Publish with GitHub Pages

In the repository’s **Settings → Pages**, select **GitHub Actions** as the source. Pull requests run validation. Pushes to `main` and manual runs on `main` deploy the validated `dist/` artifact. Relative asset paths support project Pages and custom domains. [Validation and deployment workflow](.github/workflows/exhibition.yml)

## Design, science and licensing

The exhibition brief records the eight-chapter sequence, art direction, engineering boundaries, implementation plan and measurable milestone checks. The science notes document the assumptions behind the optics, exposure model and noise comparison. [Exhibition brief](docs/exhibition.md) · [Scientific models and references](docs/science.md)

Original software and original illustrations use the MIT license. Photographs retain their individual Creative Commons licenses, and the fonts use the SIL Open Font License. Screenshots include those credited works. [MIT license](LICENSE) · [Asset attribution](docs/assets.md)
