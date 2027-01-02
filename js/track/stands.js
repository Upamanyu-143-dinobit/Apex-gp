// Grandstand model (no Babylon). Position is the front-centre; rotation is the yaw in degrees the seats face.
import { planStands as crowdPlan } from '../crowd/place.js';
import { planStands as cornerPlan } from '../rendering/trackPlan.js';
export const MODELS = { tiered: 'Tiered crowd stand', pavilion: 'Covered grandstand' };
export const PRESETS = ['performance', 'high', 'ultra'];
export const ENGINES = ['default', 'realx'];
const key = (id) => `apex-grandstands:${id}`;
const round = (v) => Math.round(v * 1000) / 1000;
const deg = (r) => round(((r * 180) / Math.PI + 360) % 360);
const make = (o) => ({ id: '', model: 'tiered', position: [0, 0, 0], rotation: 0, scale: 1, length: 24, rows: 4, density: 0.7, enabled: true,
  visibility: 0, quality: [...PRESETS], engines: [...ENGINES], color: '', roofColor: '', seed: 1, mirror: false, ...o });
export const create = make;

// What the game built before this stage, as editable items.
export function automatic(route, stands = 4) {
  const items = crowdPlan(route).map((s, i) => {
    const a = s.at(0, 0), b = s.at(0, 1);
    return make({ id: `crowd-${i + 1}`, position: [s.x, s.top, s.z].map(round), rotation: deg(s.heading), length: s.length, rows: s.rows,
      density: round(s.fill), seed: s.seed, mirror: (b[0] - a[0]) * Math.cos(s.heading) - (b[1] - a[1]) * Math.sin(s.heading) < 0 });
  });
  const main = (x, y, z, rotation, length) => items.push(make({ id: 'main', model: 'pavilion', position: [x, y, z].map(round), rotation, length, density: 0.82, auto: 'main' }));
  if (!route.custom) main(-24, 0, 40, 90, 200);
  else {
    const c = route.samples[0], edge = route.wall + 3;
    const room = [-30, 0, 30].every((w) => [2, 12].every((o) => route.nearest(c.x - c.nx * (edge + o) + c.tx * w, c.z - c.nz * (edge + o) + c.tz * w).distance > route.wall + 1));
    if (room) main(c.x - c.nx * edge, c.y, c.z - c.nz * edge, deg(Math.atan2(c.tx, c.tz) + Math.PI / 2), 60);
  }
  if (route.theme !== 'city') cornerPlan(route.samples, { margin: route.margin, terrain: route.terrain, distance: (x, z) => route.nearest(x, z).distance,
    blocked: (x, z) => !route.custom && Math.abs(x) < 80 && z > -200 && z < 300 }, Math.min(stands, 5)).forEach((s, i) => items.push(make({
    id: `corner-${i + 1}`, model: 'pavilion', position: [s.x, s.y, s.z].map(round), rotation: deg(s.heading - (s.side * Math.PI) / 2), length: s.length, density: 0.82,
    engines: ['realx'], quality: PRESETS.slice(i === 0 ? 0 : i < 3 ? 1 : 2), auto: 'corner' })));
  return items;
}

export const depth = (s) => (s.model === 'tiered' ? s.rows * 1.2 : 12.5) * s.scale;
export const span = (s) => s.length * s.scale;
// World point "deep" metres behind the front edge and "along" metres sideways.
export function at(s, deep, along) {
  const h = (s.rotation * Math.PI) / 180;
  return [s.position[0] - Math.sin(h) * deep + Math.cos(h) * along, s.position[2] - Math.cos(h) * deep - Math.sin(h) * along];
}
export const corners = (s) => [[0, -1], [0, 1], [1, 1], [1, -1]].map(([d, a]) => at(s, d * depth(s), (a * span(s)) / 2));
function footprint(s, step = 2) {
  const out = [], D = depth(s), L = span(s);
  const nd = Math.ceil(D / step), na = Math.ceil(L / step);
  for (let i = 0; i <= nd; i++) for (let j = 0; j <= na; j++) out.push(at(s, (D * i) / nd, -L / 2 + (L * j) / na));
  return out;
}
function inside(s, x, z, pad = 0) {
  const h = (s.rotation * Math.PI) / 180, dx = x - s.position[0], dz = z - s.position[2];
  const deep = -(dx * Math.sin(h) + dz * Math.cos(h)), along = dx * Math.cos(h) - dz * Math.sin(h);
  return deep > -pad && deep < depth(s) + pad && Math.abs(along) < span(s) / 2 + pad;
}
export const ground = (route, s) => round(Math.max(...footprint(s, 4).map(([x, z]) => route.terrain(x, z))) + 0.2);

// Why a stand cannot stand here ('' when it can).
export function blocker(route, s, others) {
  const points = footprint(s);
  if (points.some(([x, z]) => Math.abs(x) > 900 || Math.abs(z) > 900)) return 'Outside the circuit area.';
  for (const [x, z] of points) {
    const n = route.nearest(x, z);
    if (n.distance <= n.p.half + 0.5) return 'On the racing surface.';
    if (n.distance <= n.p.half + route.margin + 0.5) return 'Crosses the barrier / track boundary.';
    // pit building, garages and paddock exist only on the two built-in layouts
    if (!route.custom && x > 28 && x < 70 && z > -85 && z < 225) return 'Intersects the pit or paddock buildings.';
  }
  const lamp = route.samples.some((p, i) => {
    if (i % 24) return false;
    const off = ((i / 24) % 2 ? 1 : -1) * (route.wall + 2.5), x = p.x + p.nx * off, z = p.z + p.nz * off;
    return route.nearest(x, z).distance > route.wall + 1.5 && inside(s, x, z, 0.5);
  });
  if (lamp) return 'Hits a floodlight mast.';
  const hit = others.find((o) => o !== s && o.id !== s.id && o.enabled && o.engines.some((e) => s.engines.includes(e))
    && (points.some(([x, z]) => inside(o, x, z)) || footprint(o).some(([x, z]) => inside(s, x, z))));
  return hit ? `Overlaps ${hit.id}.` : '';
}

export function validate(list) {
  if (!Array.isArray(list) || list.length > 80) return ['"grandstands.items" must be a list of up to 80 stands.'];
  const seen = new Set(), errors = [];
  const between = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
  const subset = (v, all) => Array.isArray(v) && v.every((x) => all.includes(x));
  list.forEach((s, i) => {
    const name = s?.id || `Stand ${i + 1}`, bad = (text) => errors.push(`${name}: ${text}`);
    if (!s || typeof s.id !== 'string' || !s.id) return bad('needs an id.');
    if (seen.has(s.id)) bad('duplicate id.');
    seen.add(s.id);
    if (!MODELS[s.model]) bad(`unknown model "${s.model}".`);
    if (!Array.isArray(s.position) || s.position.length !== 3 || !between(s.position[0], -900, 900) || !between(s.position[1], -50, 100) || !between(s.position[2], -900, 900)) bad('invalid position.');
    if (!between(s.scale, 0.5, 2)) bad('scale must be 0.5 to 2.');
    if (!between(s.rotation, -360, 360) || !between(s.length, 8, 220) || !between(s.rows, 1, 10) || !between(s.density, 0, 1) || !between(s.visibility, 0, 3000) || !Number.isInteger(s.seed) || s.seed < 1) bad('a number is out of range.');
    if (typeof s.enabled !== 'boolean' || !subset(s.quality, PRESETS) || !subset(s.engines, ENGINES)) bad('invalid enabled, quality or engines.');
    if (![s.color, s.roofColor].every((c) => c === '' || /^#[0-9a-f]{6}$/i.test(c))) bad('colours must be #rrggbb or empty.');
  });
  return errors;
}

// Browser copy is stored apart from the DRS copy, so neither can overwrite the other.
export const saved = (id) => { try { return JSON.parse(localStorage.getItem(key(id))); } catch { return null; } };
export const save = (id, items) => localStorage.setItem(key(id), JSON.stringify({ items }));
export const clear = (id) => localStorage.removeItem(key(id));
export async function fromFile(id) {
  try { const r = await fetch(`assets/tracks/${id}/track-config.json`); return r.ok ? (await r.json()).grandstands || null : null; } catch { return null; }
}
export async function attach(def) {
  for (const found of [saved(def.id), await fromFile(def.id)]) {
    if (!found) continue;
    const errors = validate(found.items);
    if (!errors.length) return { ...def, grandstands: found };
    console.warn(`Grandstands for ${def.id} ignored: ${errors.join(' ')}`);
  }
  return def; // nothing configured: the game places stands as before
}
// Used by both exporters so an exported track-config.json keeps browser grandstands.
export const withStands = (config) => (saved(config.track) ? { ...config, grandstands: saved(config.track) } : config);
