# Scientific models and simulation notes

This document summarizes the optical, tracking, and detector physics models implemented in `src/science/` and `src/observatory/`.

## 1. On-axis telescope optics (`src/science/optics.ts`, `src/observatory/optics-stage.ts`)

Coordinates in the optical model use millimetres. A distant deep-sky object on the optical axis delivers a parallel bundle of rays:

- **Collecting area and light gain:** A circular aperture of diameter $D$ collects area $A = \pi (D/2)^2$. For the Newtonian reflector, the secondary mirror obstruction reduces effective area (~8% area loss in the interactive observatory readout). Light-gathering gain is reported relative to a dark-adapted 7 mm human pupil.
- **Refractor:** Incoming parallel rays bend at an ideal thin-lens plane of focal length $f$ and converge at the axial focal plane at distance $f$ (focal ratio $N = f/D$).
- **Newtonian reflector:** The primary mirror follows the parabola $x = v - h^2 / (4f)$ at radial height $h$ from the optical axis. Parallel rays reflect specularly toward the prime focus at $x = v - f$, intersect a 45° flat secondary mirror, and exit at 90° to the external focal plane while clearing the secondary's projected shadow.
- **Field of view:** For an APS-C sensor width $s = 23.5\text{ mm}$, the angular field of view is $2 \arctan(s / (2f))$.
- **Simplifications:** Lens thickness, tube walls, and animated photon pulse speed are illustrative; off-axis aberrations and diffraction Airy disks are omitted.

References: [NASA's introduction to telescopes](https://science.nasa.gov/universe/telescopes-101/) · [NASA's telescope design guide](https://science.nasa.gov/wp-content/uploads/2024/03/scopeitout-transcript.pdf).

## 2. Eyepiece perception & sky darkness (Stage 02)

The eyepiece preview estimates a dark-adapted visual impression at low magnification: human retinal integration resets roughly every ~0.06 s and scotopic (rod) vision has very low sensitivity to deep red H-alpha (656.3 nm) emission. Increasing the Bortle light-pollution slider raises the sky background floor and washes out faint outer structure.

## 3. Earth rotation, equatorial tracking & autoguiding (`src/observatory/tracking-stage.ts`)

Earth rotates sidereally at approximately **15.04 arcseconds per second**:

- **Stationary tripod:** Stars trail proportionally to exposure duration ($15.04''/\text{s} \times t$).
- **Motorized equatorial mount:** Aligning the Right Ascension (RA) axis with the celestial pole cancels sidereal drift and field rotation, leaving residual mechanical periodic error in the worm gear (±1.6″ to ±5.0″ RMS over longer exposures).
- **Equatorial mount + autoguiding:** A secondary guide scope and guide camera monitor a locked guide star every 1–2 seconds and issue micro-correction pulses in RA and DEC, holding tracking error below ~0.5″ RMS for pinpoint stars.

## 4. Virtual RGGB CMOS detector (`src/science/darkroom.ts`, `src/observatory/pipeline-worker.ts`)

The Web Worker samples the Rosette Nebula photograph (`roseta.webp`) onto a virtual RGGB Bayer mosaic (each photosite reads one color band, converted to an expected electron count $S$ for a 30-second exposure). Simulated counts have illustrative scale and do not recover the original raw camera files.

For a pixel with source signal $S$, sky background $B$, optical transmission $F$, thermal dark signal $D$, and electronic bias offset $O$, each synthetic frame is sampled deterministically as:

```text
light = O + Poisson(F × (S + B) + D) + Gaussian(0, σ²)
dark  = O + Poisson(D) + Gaussian(0, σ²)
flat  = O + Poisson(F × L) + Gaussian(0, σ²)
bias  = O + Gaussian(0, σ²)
```

The observatory detector model includes:
- **Optical flat response $F$:** Smooth off-axis vignetting toward the corners, five diffraction-softened out-of-focus dust donuts (dark outer ring + attenuated core), and subtle pixel-response non-uniformity (PRNU ±1.2%).
- **Thermal dark signal $D$:** Lateral CMOS amplifier glow (amp glow) radiating from the sensor edge plus a fixed population of hot pixels.
- **Electronic bias $O$:** Subtle row-wise CMOS readout pattern plus Gaussian read noise ($\sigma = 1.45\text{ e}^-$).

## 5. Multi-frame stacking & calibration (Stages 05–07)

- **Stacking:** Averaging $N \in \{1, 2, 4, 8, 16, 32, 64\}$ aligned 30-second lights preserves mean signal while reducing independent random noise (photon shot + read noise) by $\sqrt{N}$ — an $8\times$ RMS noise reduction at $N = 64$ (32 min total integration). Fixed patterns ($O$, $D$, and $F$) do not average out.
- **Dark subtraction:** Subtracting the matched Master Dark removes both the electronic bias $O$ and thermal signal $D$ (amp glow and hot pixels).
- **Flat-field division:** Subtracting the Master Bias from the short Master Flat and normalizing to unity recovers $F$. Dividing the dark-subtracted stack by $F$ levels corner vignetting and removes dust shadows:

```text
calibrated = (light − masterDark) / masterFlat − B
```

References: [Astropy CCD Reduction and Photometry Guide](https://www.astropy.org/ccd-reduction-and-photometry-guide/v/2.0.0/notebooks/01-05-Calibration-overview.html) · [STScI exposure-time calculation](https://hst-docs.stsci.edu/acsihb/chapter-9-exposure-time-calculations/9-3-computing-exposure-times).

## 6. Bayer demosaicing & nonlinear display stretch (Stages 08–09)

- **Demosaicing:** Each $2 \times 2$ Bayer cell measures one R, two G, and one B photosite. Local measurements are preserved verbatim while the two missing channels at each site are interpolated from neighboring photosites behind the corresponding filters.
- **Nonlinear stretch:** Linear astronomical data keeps faint nebulosity compressed near zero. For normalized positive luminance $x$ and stretch strength $k$, the display transfer function applies:

$$y = \frac{\operatorname{asinh}(kx)}{\operatorname{asinh}(k)}$$

with the linear identity limit at $k \to 0$. Scaling R, G, and B by the same luminance factor preserves chromaticity ratios until clipping. The live histogram bins rendered R, G, and B intensities across 64 buckets with square-root vertical scaling.
