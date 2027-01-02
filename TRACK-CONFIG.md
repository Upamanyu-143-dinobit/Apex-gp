# Track configuration (version 1)
File: assets/tracks/<id>/track-config.json

{ "version": 1, "track": "<id>", "drs": { "zones": [
  { "name": "DRS 1", "enabled": true, "detect": 0.21, "start": 0.23, "end": 0.30 } ] } }

detect / start (activation) / end are fractions of a lap from the start line, 0 to below 1.
Up to 6 zones; enabled zones must not overlap; detection sits before activation.
Extra fields are kept, so later features can be added beside "drs".

## Editing DRS
Track editor > DRS zones > pick a circuit > choose what a map click places, or type metres > Save.
Save applies to this browser only and overrides the file; reload the game to drive it.
To ship it: Export, then replace the circuit's track-config.json. "Reset to file" drops the browser copy.

Not yet configurable here: vegetation, barriers, boards, buildings, lighting, LOD.

## Grandstands
`"grandstands": { "items": [ ... ] }` sits beside `"drs"`. When present it replaces automatic placement;
delete the block to go back to it. An empty list means no stands. Up to 80 items.

| Field | Meaning |
|---|---|
| id | unique text |
| model | "tiered" (crowd stand, js/crowd) or "pavilion" (covered stand, js/scene/props.js). Both are built in code |
| position | [x, y, z] metres, front-edge centre |
| rotation | degrees; direction the seats face (0 = +Z) |
| scale | 0.5 to 2. Tiered stands gain size but spectators stay human-sized |
| length, rows | 8 to 220 m; 1 to 10 rows (rows applies to tiered only) |
| density | 0 to 1 share of occupied seats |
| enabled | true / false |
| visibility | metres from the camera; 0 = no extra limit |
| quality | any of "performance", "high", "ultra" (Default engine: Performance and Low count as performance, Medium and High as high) |
| engines | any of "default", "realx" |
| color, roofColor | "#rrggbb" or ""; roofColor is pavilion only |
| seed, mirror, auto | keep migrated stands looking as before; leave as they are |

Limiting visibility, quality or engines, or colouring a tiered stand, costs extra draw calls.
Limited tiered stands carry no flags. Each pavilion has its own meshes, so add them sparingly.

### Example
```json
{ "id": "stand-1", "model": "tiered", "position": [120, 2.4, -80], "rotation": 90, "scale": 1,
  "length": 30, "rows": 5, "density": 0.7, "enabled": true, "visibility": 600,
  "quality": ["high", "ultra"], "engines": ["default", "realx"], "color": "#8a8f99",
  "roofColor": "", "seed": 7, "mirror": false }
```

### Editing
Track editor > Grandstands > pick a circuit. Drag a stand to move it, drag empty space to pan, scroll to zoom.
Add stand > move the preview > click to hold > Confirm. Red means the spot is refused.
Save keeps a copy in this browser (separate from the DRS copy); reload the game to see it.
Export downloads the full track-config.json. Import reads only the grandstands from a file.
Reset to original drops the browser grandstands.

Placement checks: road surface, barriers, other stands, floodlights, and the pit/paddock area on the two
built-in layouts. Not checked: the sea at Monaco, trackside boards, gantries. Trees and Monaco buildings make room for crowd stands.
