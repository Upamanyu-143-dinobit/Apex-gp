// Custom tracks live in this browser's storage, in the same format as track.json.
import { createRoute } from '../track/route.js';
const KEY = 'apex-tracks';
export const all = () => { try { const value = JSON.parse(localStorage.getItem(KEY)) || {}; return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } };
const write = (map) => {
  const text = JSON.stringify(map);
  try { localStorage.setItem(KEY, text); }
  catch (error) {
    // If storage is full, keep the previous saved tracks intact and report the error.
    throw new Error(error?.name === 'QuotaExceededError' ? 'Track storage is full.' : 'Track storage is unavailable.');
  }
};
export const get = (id) => all()[id];
export const put = (def) => write({ ...all(), [def.id]: def });
export function remove(id) { const map = all(); delete map[id]; write(map); }

const POINTS = [[0, -200], [0, 0], [0, 220], [110, 320], [260, 260], [280, 60], [280, -180], [140, -300]];
export function newTrack(template) {
  return {
    id: `custom-${Date.now().toString(36)}`, name: 'My circuit', description: '', model: null, generator: 'circuit', custom: true, width: 14,
    centerline: template === 'empty' ? [] : POINTS.map(([x, z]) => [x, z, 0, 14, 0]),
    environment: { sky: 'day', sunIntensity: 3.2, fogDensity: 0.0017 },
    race: { laps: 3, checkpoints: [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], gridPositions: [] },
    collision: { enabled: true, wallDistance: 19 },
  };
}

// Sets the values derived from the points (start line, length).
export function finish(def) {
  const [x = 0, z = 0] = def.centerline[0] || [];
  def.race.startFinish = [x, z];
  if (def.centerline.length > 3) def.length = Math.round(createRoute(def).length);
  return def;
}

export function validate(def) {
  const c = def?.centerline, errors = [], warnings = [];
  const number = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!def || typeof def !== 'object' || !Array.isArray(c) || !def.race || typeof def.race !== 'object' || !def.collision || typeof def.collision !== 'object') return { errors: ['Not a Project Apex circuit file.'], warnings };
  if (def.centerline.length > 80) errors.push('Use 80 points or fewer.');
  if (typeof def.name !== 'string' || !def.name.trim()) errors.push('Give the track a name.');
  if (!Number.isFinite(def.width) || def.width < 8 || def.width > 24) warnings.push('Track default width should be between 8 and 24 m.');
  if (c.length < 4) errors.push('Add at least 4 points.');
  if (c.length > 80 && !errors.includes('Use 80 points or fewer.')) errors.push('Use 80 points or fewer.');
  if (c.some((p) => !Array.isArray(p) || p.length !== 5 || !p.every(number))) errors.push('A point has missing or invalid values.');
  else {
    if (c.some(([x, z, y, w, b]) => Math.abs(x) > 700 || Math.abs(z) > 700 || y < 0 || y > 40 || w < 8 || w > 24 || Math.abs(b) > 12)) errors.push('A point is outside the limits (±700 m, height 0–40, width 8–24, bank ±12°).');
    if (c.some((p, i) => Math.hypot(p[0] - c[(i + 1) % c.length][0], p[1] - c[(i + 1) % c.length][1]) < 15)) errors.push('Two neighbouring points are closer than 15 m.');
  }
  if (errors.length) return { errors, warnings };
  finish(def);
  const r = createRoute(def), S = r.samples;
  if (r.length < 400) errors.push('The circuit is shorter than 400 m.');
  if (S.some((p) => Math.abs(p.curve) > 1 / 14)) errors.push('A corner is too sharp (radius under 14 m).');
  else if (S.some((p) => Math.abs(p.curve) > 1 / 25)) warnings.push('Very tight corner.');
  if (S.some((p) => Math.abs(p.grade) > 0.18)) errors.push('A slope is steeper than 18%.');
  else if (S.some((p) => Math.abs(p.grade) > 0.1)) warnings.push('Steep slope.');
  if (S.some((p, i) => Math.abs(p.bank - S[(i + 1) % S.length].bank) > 0.04)) warnings.push('Banking changes abruptly.');
  let gap = Infinity;
  for (let i = 0; i < S.length; i += 2) {
    for (let j = i + 2; j < S.length; j += 2) {
      const along = Math.min(S[j].s - S[i].s, r.length - S[j].s + S[i].s);
      if (along > 120) gap = Math.min(gap, Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z) - S[i].half - S[j].half);
    }
  }
  if (gap < 4) errors.push('The road crosses or touches itself. Crossings and bridges are not supported.');
  else if (gap < 26) warnings.push('Two sections are close, so their barriers may overlap.');
  return { errors, warnings };
}
