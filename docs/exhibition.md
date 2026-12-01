# Exhibition brief and milestone

## Vision

From Photon to Picture is a digital science exhibition about the journey from incident starlight to an astronomical image. Every interaction should help a visitor answer a physical question by observing what changes. Its audience includes a first-time telescope user and an engineer interested in how the drawing or simulation works.

## Art direction

A photographic plate establishes the scale of the sky. Instrument Serif gives titles the character of printed astronomical atlases. DM Sans carries the explanation, and monospace annotations identify measurements and instruments. Near-black grounds, warm ivory type and a copper accent connect the sections. Pale blue identifies optical surfaces. Copper traces the direction of light.

The opening pairs a real M31 plate with its catalog designation. The next view brings the visitor down to a terrestrial observatory. A longitudinal cutaway then replaces photography with geometry. The final comparison replaces geometry with measurements on a pixel grid. The same photograph, schematic and photographic-plate motifs return in the chapter index.

## Narrative

| Chapter | Question | Exhibition treatment |
| --- | --- | --- |
| 01 · Light | Where does the light begin? | M31 and the Milky Way above La Silla establish the change in scale. |
| 02 · Inside a telescope | How do incoming rays reach a sensor? | Switch optical designs and follow their rays to the focal plane. |
| 03 · Collecting light | What does a larger aperture change? | Planned comparison of area, angular resolution and field of view. |
| 04 · A moving sky | Why do stars trail? | Planned comparison of fixed and equatorially tracked exposures. |
| 05 · Capturing photons | How does a pixel count light? | Planned detector view linking photons, electrons and a digital value. |
| 06 · Stacking | How can a faint galaxy emerge from noisy exposures? | Compare a single frame with a numerical mean of up to 64 frames. |
| 07 · Revealing the invisible | What is hidden in a linear image? | Planned shared histogram and adjustable display stretch. |
| 08 · The final photograph | What did it take to make this image? | Planned full-frame plate with its provenance and processing history. |

The initial milestone presents 01, 02 and 06. Stable chapter numbers preserve the intended sequence as future exhibits open.

## Engineering boundaries

Semantic HTML carries the narrative. TypeScript handles the controls and pure models, Vite builds relative static assets, SVG draws vector optics, and Canvas displays pixel arrays. A dedicated worker creates exposures and mean stacks when the visitor approaches the experiment. The application has zero runtime package dependencies.

All required images, scripts, fonts and styles ship with the site. Source links are user-initiated navigation. The project requires no server application, account, database, external data service or analytics. Build and CI dependencies are locked in npm. The site supports ordinary static hosting under a subdirectory and direct links to chapters.

Use the system’s reduced-motion preference. Keep measurements and ray geometry visible when motion stops. Each control must have a name, a visible focus treatment, and a useful keyboard interaction. A portrait cutaway reuses the same physical coordinates as the desktop section.

## Independently verifiable implementation plan

| Task | Acceptance check |
| --- | --- |
| Establish the photographic opening and type system | At 1440 × 980 and 390 × 844 the title, object identification, credits route and journey control are legible. Review both screenshots. |
| Bundle and document visual material | Each third-party plate has a source, photographer, license and recorded modifications. Both font license texts ship in the build. |
| Trace the two optical designs | Each ray starts parallel and terminates on the sensor. Newtonian segments satisfy specular reflection at both mirrors and clear the secondary on entry. Unit tests check each ray. |
| Connect the optical controls | Switching design updates glass, rays, sensor and measurements. Hiding labels and pausing motion preserve the light path. The whole diagram fits its phone viewport. |
| Implement and exercise the detector model | Fixed seeds reproduce a frame byte-for-byte. Independent samples have the specified mean and variance. The measured RMS gain over 16 equal exposures is within 5% of four. |
| Connect the comparison | At one frame both canvases have identical pixels. At 64 the mean changes, the reference stays fixed and the expected gain reads 8.00×. Keyboard input can select both endpoints. |
| Validate navigation and motion | Both viewport profiles reach all three chapters and the notes dialog. Escape returns focus to the opener. Reduced motion disables ray pulses and smooth scrolling. |
| Build and inspect the release | Serve the built site under /telescope/. Both browser profiles report zero page errors, failed assets, runtime external requests or horizontal page overflow. Inspect the opening, both optical designs, stacking and the mobile layout. |
| Package for publication | The validated dist directory is the Pages artifact. The README, MIT license, references, attribution, previews and CI workflow accompany the source. |
