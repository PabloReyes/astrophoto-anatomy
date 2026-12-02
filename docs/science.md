# Scientific models

## The Andromeda observation

The light table uses one published color photograph as the visual template for a virtual 448-pixel-wide RGGB camera with the same aspect ratio. Each site samples one display band and maps it to an expected electron count for a 30-second exposure. The template supplies recognizable spatial structure. Simulated readings have arbitrary scale and cannot recover the photographer’s original raw exposures. [Photographic provenance](assets.md)

## Four ways to expose the detector

For a pixel with source signal S, sky background B, optical response F, thermal signal D and electronic offset O, the model samples a light as follows.

```text
light = O + Poisson(F × (S + B) + D) + Gaussian(0, σ²)
dark  = O + Poisson(D) + Gaussian(0, σ²)
flat  = O + Poisson(F × L) + Gaussian(0, σ²)
bias  = O + Gaussian(0, σ²)
```

B is 1.4 electrons per pixel and σ is 1.45 electrons per read. L is uniform illumination for a short flat. Thermal signal for that short exposure is assumed negligible. Vignetting and a dust shadow attenuate the light. The offset varies across the detector, and a sparse fixed population of hot pixels accumulates excess dark current. Each shutter release has its own deterministic noise sample.

The calibration tab displays individual noisy frames. The correction uses ideal master expectations, equivalent to accurately measuring these patterns with many exposures. A matching master dark already includes the bias. A short master flat with its bias removed and its central response normalized to one supplies F. The calibrated sample is (light − masterDark) / F − B. This retains fluctuations from photon arrivals, dark current and readout. Negative background-subtracted samples remain in the linear calculation. [Astropy calibration guide](https://www.astropy.org/ccd-reduction-and-photometry-guide/v/2.0.0/notebooks/01-05-Calibration-overview.html)

## Exposure time and independent noise

A worker averages the same first N frames for N in {1, 4, 16, 64, 120}. Capturing another light changes the first frame and invalidates the previous stack. The field is perfectly registered and the detector configuration is fixed, so the stack can be calculated in the original CFA coordinates. This arrangement omits dithering, resampling, saturation and finite-master errors.

Averaging preserves the mean signal while reducing independent RMS noise by √N. The numeric gain is the ideal ratio to one equivalent exposure. The unit test measures actual RMS residuals relative to the known input. The 120-frame experiment integrates for one hour. Splitting a fixed total exposure time into more reads increases the read-noise contribution. [STScI exposure-time calculation](https://hst-docs.stsci.edu/acsihb/chapter-9-exposure-time-calculations/9-3-computing-exposure-times)

## Bands, color and display

A Bayer cell has one red, two green and one blue site. Local measurements remain unchanged during demosaicing. Missing channels are estimated from neighboring sites behind the relevant filters. The probe reports four actual calibrated readings from the selected stack, in mean electrons per exposure. Selecting an individual band displays its intensity in grayscale. Combining the three produces the RGB rendering.

M31 contains different stellar populations and dust lanes. Broadband filters integrate light over a range of wavelengths. The source photograph includes H-alpha observations. The RGB camera exercise does not reconstruct the original spectral data. [NASA on M31](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/)

For a normalized positive luminance x and a stretch strength k, the display uses asinh(kx)/asinh(k), with the linear limit at k = 0. Applying the same gain to R, G and B preserves their ratios until clipping at the display bounds. The histogram counts rendered luminance in 64 bins with square-root vertical scaling.

## On-axis optics

Coordinates in the optical model use millimetres. A distant point on the optical axis supplies a parallel bundle. A thin positive lens with focal length f sends each paraxial ray through the axial focus at distance f. Different sky directions form images at different locations across the focal plane. [NASA’s introduction to telescopes](https://science.nasa.gov/universe/telescopes-101/)

The reflector uses a 120 mm circular aperture and a 600 mm parabolic primary. At height h relative to the axis, its surface is x = v − h²/(4f), where v is the vertex position. A horizontal ray reflects toward the prime focus at x = v − f. We intersect that converging segment with the flat secondary plane, then reflect the remainder across the plane. With a 45° secondary, the chief-ray direction turns through 90°. The sensor sits at the reflected prime focus, outside the tube. Incoming sample rays clear the secondary’s projected shadow. Its obstruction reduces the effective collecting area. [NASA’s telescope design guide](https://science.nasa.gov/wp-content/uploads/2024/03/scopeitout-transcript.pdf)

The refractor uses a 100 mm clear aperture and a 500 mm focal length. Both designs therefore have focal ratio f/D = 5. Lens thickness, tube walls, camera housings and ray widths are illustrative. Refraction takes place at an ideal thin-lens plane. Pulse speed makes ray direction visible and has no physical time calibration. The diagram omits off-axis aberrations, detector sampling and diffraction.

## Design studies and the eyepiece

The visual observing plate is an artistic estimate for a dark-adapted observer, a dark site and a modest telescope at low power. It shows a concentrated core and a diffuse oval with a subset of bright field stars. The real impression depends on sky brightness, magnification, pupil size, observer and display. [Observing M31 through a small telescope](https://skyandtelescope.org/stargazing-and-observing/celestial-objects-to-watch/fuzzies-in-your-futurean-introduction-to-deep-sky-objects/)

The static design studies reuse a deterministic camera sequence. Each calibrated exposure uses the matched dark and normalized flat before averaging. A parallel uncorrected average illustrates which fixed patterns survive stacking. In El ocular, frame N of the animation shows the mean of the first N simulated lights with a fixed display curve. The small plate shows the Nth individual exposure. Each light represents 30 seconds, for 32 minutes at N = 64. The flat preview is a corrected image of M31; its label identifies the correction applied. Rebuild the plates and animation with Node, ImageMagick and FFmpeg using `node --experimental-strip-types scripts/design-plates.mjs`.
