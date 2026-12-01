# Scientific models

## Distances and the photographic plates

Andromeda (M31, NGC 224) is about 2.5 million light-years away. A light-year measures distance. We receive light today that left the galaxy roughly 2.5 million years ago. A galaxy’s optical image combines light from many sources, including stars and glowing gas. Other astronomical objects can also reflect incident light. [ESA’s Andromeda overview](https://www.esa.int/articles/about-us/directorates/science/cool-andromeda)

The opening is a processed color photograph. The view above La Silla depicts our own Milky Way. Their juxtaposition takes the visitor from deep space to an observatory. The synthetic spiral used for the detector experiment has its own known intensity field. [Photographic provenance](assets.md)

## On-axis optics

Coordinates in the optical model use millimetres. A distant point on the optical axis supplies a parallel bundle. A thin positive lens with focal length f sends each paraxial ray through the axial focus at distance f. Different sky directions form images at different locations across the focal plane. [NASA’s introduction to telescopes](https://science.nasa.gov/universe/telescopes-101/)

The reflector uses a 120 mm circular aperture and a 600 mm parabolic primary. At height h relative to the axis, its surface is x = v − h²/(4f), where v is the vertex position. A horizontal ray reflects toward the prime focus at x = v − f. We intersect that converging segment with the flat secondary plane, then reflect the remainder across the plane. With a 45° secondary, the chief-ray direction turns through 90°. The sensor sits at the reflected prime focus, outside the tube. Incoming sample rays clear the secondary’s projected shadow. Its obstruction reduces the effective collecting area. [NASA’s telescope design guide](https://science.nasa.gov/wp-content/uploads/2024/03/scopeitout-transcript.pdf)

The refractor uses a 100 mm clear aperture and a 500 mm focal length. Both designs therefore have focal ratio f/D = 5. Lens thickness, tube walls, camera housings and ray widths are illustrative. Refraction takes place at an ideal thin-lens plane. Pulse speed makes ray direction visible and has no physical time calibration. The diagram omits off-axis aberrations, detector sampling and diffraction.

## Aperture, sampling and tracking assumptions

An unobstructed circular aperture has geometric area πD²/4. Doubling diameter quadruples the incident photon rate for the same point source, given equal transmission and exposure. For a uniform resolved extended source, electrons per pixel also depend on detector pixel area, focal ratio, throughput and exposure. The rectilinear field of view along a sensor dimension w is 2 atan(w/(2f)). The ideal Rayleigh separation for a circular aperture is approximately 1.22λ/D radians. Seeing and pixel sampling can dominate practical resolution. [NASA’s telescope guide](https://science.nasa.gov/wp-content/uploads/2024/08/ngsttelescope-guide.pdf)

A future star-trail view needs a sky direction as well as an exposure duration. Earth’s rotation fixes the angular rate about the celestial pole. Latitude sets the pole’s altitude, and declination and framing determine the arc seen on the detector. An ideally polar-aligned equatorial mount cancels sidereal rotation for a stellar field.

## Detector and mean stack

A procedural disk, two spiral arms, a central bulge and seeded Gaussian star profiles provide the expected source level S at each pixel. This monochrome educational scene uses electrons per 30-second exposure, with quantum efficiency folded into S. Object positions, optics and pointing remain fixed between frames.

For every pixel in exposure i we generate

```text
Pᵢ ~ Poisson(S + B)
Rᵢ ~ Normal(0, σᵣ²)
Xᵢ = Pᵢ − B + Rᵢ
```

The expected background B is 2.4 electrons per pixel and σᵣ is 2 electrons per read. Subtracting a perfectly known background removes its expectation while preserving its shot noise. Negative calibrated samples are valid and retained during summation. The program uses a deterministic integer PRNG, Knuth’s low-count Poisson sampler and Box–Muller Gaussian pairs. Each exposure has a distinct seed.

A worker accumulates 320 × 186 single-channel images in a Float64 sum. For N ∈ {1, 2, 4, 8, 16, 32, 64} it sends a Float32 mean image back to the UI. Thus every stack includes the same first N frames and an adjustment can be reversed exactly. The reference always shows the first exposure.

```text
E[mean]   = S
Var(mean) = (S + B + σᵣ²) / N
S/N       = √N · S / √(S + B + σᵣ²)
```

The displayed gain is the ideal ratio to one equivalent exposure. The tests independently measure RMS residuals relative to a known scene. Going from 1 to 64 frames also increases integration time by 64. Splitting a *fixed* total time incurs multiple read-noise terms. Correlated noise, registration errors, saturation and calibration residuals can limit real-world gains. [STScI’s exposure-time and S/N equation](https://hst-docs.stsci.edu/acsihb/chapter-9-exposure-time-calculations/9-3-computing-exposure-times)

A common asinh display transfer maps electrons into a bounded screen brightness. It clips negatives only for display and uses the same fixed white point for both panels, so the images can be compared directly. In the full exhibition, stacking will operate on linear samples before the nonlinear stretch, contrast adjustments and final color composition.
