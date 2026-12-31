# Project Apex mods

## New car
1. Copy `assets/cars/prototype/` to `assets/cars/my-car/`; set `id` and `name` in `car.json`.
2. Add your own or licensed `model.glb` there and set `"model": "model.glb"`.
3. Fix size and direction with `transform` (scale, rotation in degrees, offset). Car faces +Z, Y is up, ground is y=0.
4. Name wheel nodes as listed in `wheels`, with each node's origin at its hub.
5. Optional camera nodes: `cam_eye`, `cam_halo`, `cam_nose`, `cam_rear`. A `helmet` node hides in eye view.
6. Add `"my-car"` to `cars` in `assets/registry.json`.

`physics`: acceleration, braking, steering, grip, drag are multipliers (1 = prototype).
power/mass scale acceleration. maxSpeed is relative to 320 and is not the exact top speed.
wheelbase is metres. trackWidth and suspension are stored but not used yet.
`visual.paint` recolours the fallback car only; GLB cars keep their own materials.

## New track
1. Copy `assets/tracks/test-road/`; set `id`, `name`, spawn and boundaries.
2. Optional `model.glb`: set `model`. Surface must be flat at y=0.
3. Add the id to `tracks` in `assets/registry.json`.

`width` sets the grippy strip, centred on x=0 along Z (also for GLB tracks).
Boundaries are one rectangle. `preview`, laps, checkpoints and startFinish are stored for later.

## Hybrid settings
`car.json` may add `"hybrid": {...}` with any key from `js/hybrid/config.js`.
`track.json` may add `"drs": [{"detect":0.95,"start":0.01,"end":0.14}]` (lap fractions). Without it, zones come from the longest straights.
