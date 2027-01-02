# Stage 2 test report
Headless Chromium with software rendering (SwiftShader). No real GPU or hands-on play.

## Passed
- Default engine, all 6 circuits: stand and crowd instance counts and positions match Stage 1 (within rounding); same mesh and material counts.
- AA RealX: Monaco, Collina, Monza-inspired match. Spa, Silverstone, Monza: same instance counts, small position differences in corner stands (likely mirrored spectators; not confirmed).
- Editor (Monza): preview/confirm, add, rotate, scale, move (typed and dragged), duplicate, delete, disable, undo, redo, save, reload, export, import, reset.
- Invalid scale and on-barrier placement rejected.
- Exported DRS block identical to Stage 1. DRS rename, undo, redo, save, export still work; DRS save leaves grandstands alone.
- Monza > Spa > Monza: same mesh, material and texture counts.
- Engine switching Default/AA RealX: corner stands return (can take about 10 s in the test browser), same counts.
- Covered-stand visibility distance and preset filtering.

## Not tested
- Frame rate, GPU draw calls, driving a lap or race, touch devices, other browsers.
- Visibility limits on tiered crowd stands; custom user tracks; colour changes.
- Import of a malformed file.

## Known issues (positions preserved from the original game)
- AA RealX corner stands overlap crowd stands on Monza, Monza-inspired, Spa, Silverstone.
- Monza main stand clips a floodlight mast.
- Editor map is small because it sits in the existing side panel; use zoom.
