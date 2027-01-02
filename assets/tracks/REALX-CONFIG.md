# AA RealX circuit config: `assets/tracks/<id>/realx.json`
Used by circuits whose `track.json` has `"generator": "circuit"`. No file means the original surface. Reload after editing.

```json
{ "circuit": "<id>",
  "asphalt": { "environmentIntensity": 0.8 },
  "kerbs": {
    "default": { "primaryColor": "#D71920", "secondaryColor": "#FFFFFF", "pattern": "alternating",
      "stripeLength": 4, "stripeSpacing": 0, "stripeWidth": 1, "roughness": 0.82, "paintWear": 0.18,
      "scuffColor": "#1E1C1A", "bumpStrength": 0.5, "environmentIntensity": 0.7 },
    "sections": { "ascari": { "from": 2695, "to": 2895, "primaryColor": "#00A651" } } },
  "markings": { "gridSlotAtSpawn": true } }
```
`asphalt` (textured road) and `markings` are optional. The colours above are examples, not facts about a circuit.

| Key | Values | Notes |
|---|---|---|
| `primaryColor`, `secondaryColor` | `#RRGGBB` | secondary not needed for solid, full-width kerbs |
| `pattern` | `alternating`, `solid` | |
| `stripeLength` | metres, at least 0.25 | resolution limits fine detail (about 0.5 to 1 m) |
| `stripeSpacing` | metres, 0 or more | extra length of each secondary stripe |
| `stripeWidth` | above 0, up to 1 | share of kerb width from the road edge; the rest is secondary |
| `roughness`, `paintWear` | 0 to 1 | |
| `scuffColor` | `#RRGGBB` | without it no scuffs are drawn |
| `bumpStrength`, `environmentIntensity` | 0 to 1 | `kerbs.default` only |
| `from`, `to` | game lap metres | sections only: `0 <= from < to <= lap length` |

Sections inherit every default they don't set. Where sections overlap, the later one wins.
Invalid values log `AA RealX [circuit] field: reason` and fall back: a field to its default, a section with bad distances is ignored,
and a default without valid colours (or unreadable JSON) keeps the original kerbs.

## Asphalt (all circuits)
`assets/tracks/realx-defaults.json` holds the shared `asphalt` block; a circuit's `asphalt` overrides any key.
`enabled`, `baseColor` (#RRGGBB), `grain.intensity` 0-1, `grain.scale` 0.5-2, `grain.roughness` 0-1, `surfaceVariation` 0-1,
`patches` 0-1, `rubber.{enabled,intensity}`, `brakingMarks.{enabled,intensity}`, `paintWear` 0-1 (circuit edge lines), `environmentIntensity` 0-1.
Rubber and braking positions are estimated from track curvature, not surveyed data.

Surface interface for a track builder: set `roadMesh.metadata = { rxId, rxRoad: { samples: [{s, curve}], length, half, tile } }`.
