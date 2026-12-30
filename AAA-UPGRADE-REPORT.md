# Project Apex — Visual & Audio Upgrade Report

## Implemented in this build

1. **Audio:** Added a gesture-unlocked Web Audio subsystem with RPM/speed-responsive synthesized engine layers, intake/ambience noise, gear-shift transients, braking/skid noise, collision transients, HRTF vehicle panning and a persisted master-volume slider. No recorded audio files were present in the source archive, so the sound sources are synthesized rather than sample recordings.
2. **Geometry:** Extended the procedural Formula car with sidepod louvres, exhaust details, brake calipers and suspension pushrod/damper/coil-spring geometry. Added raised thin-instance kerbs, stacked tyre barriers and layered guard rails. Existing material merging and thin-instance batching are retained.
3. **PBR:** Added cached procedural gloss/roughness, metallic and AO maps for both Babylon PBR material families. Existing road albedo and normal maps remain in use. Added mipmapped trilinear sampling and quality-tier anisotropy. Wet weather increases road gloss response.
4. **Planar reflections:** Added a track-plane ReflectionTexture for the road and puddles. Low disables it; Medium uses 256 px and High uses 512 px, with reduced refresh rates. Reflective surfaces are excluded from their own render list.
5. **Emissive/atmosphere:** Added vehicle headlamp and brake/rain-light emission, player spotlights, emissive track-lamp heads and a small number of track point lights. Added Babylon volumetric light-scattering passes for headlamps and track lamps, with quality-tier controls. The existing exponential fog supplies distance-based atmospheric perspective.
6. **Color grading:** Added ACES tone mapping, exposure, contrast, brightness, white-balance tint, saturation, midtone vibrance, lift, gamma and gain controls. Settings persist. Optional `assets/color-grade.3dl` or 256×16 `assets/color-grade.png` LUT loading is supported.

## Validation performed

- All JavaScript modules passed Node ES-module syntax checks.
- Mocked Web Audio smoke test passed for unlock, graph construction, listener/panner updates, throttle, gear changes, braking, skidding and collisions.
- Mocked Babylon PBR test passed for both `PBRMaterial` and `PBRMetallicRoughnessMaterial`, map caching, disposed-cache invalidation and anisotropy updates.
- Mocked reflection test passed for quality allocation, render-list filtering and Low-tier cleanup.
- Mocked atmosphere test passed for headlight emitters, spotlights, track-source discovery and quality toggling/disposal.
- Mocked color-grading test passed for all exposed grading parameters.
- Static settings check confirmed all persisted settings IDs have matching HTML controls.

## Not yet verified

A live WebGL/browser test could not be completed in the build environment: the project loads Babylon.js 7.54.0 from jsDelivr, and DNS resolution for `cdn.jsdelivr.net` was unavailable. Consequently, actual visual appearance, audio playback on a physical device, GPU cost, frame rate, reflection alignment and gameplay regression testing still need to be checked in a browser with network access (or with Babylon.js hosted locally).

The atmospheric implementation combines Babylon's volumetric light-scattering post-process with exponential depth fog; it is not a full ray-marched 3D participating-media renderer. The PBR maps are procedural material-detail maps, not scans of real-world surfaces. No claim of production AAA asset fidelity is made.
