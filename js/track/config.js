// Per-circuit settings (assets/tracks/<id>/track-config.json). Pure logic, no Babylon.
// A copy saved in the editor (this browser) takes priority over the file. Unknown fields are kept.
export const VERSION = 1;
const key = (id) => `apex-track-config:${id}`;
const POINTS = ['detect', 'start', 'end']; // fractions of a lap; "start" is the activation point
const ahead = (from, to) => (to - from + 1) % 1;

export function validate(config, id) {
  if (!config || typeof config !== 'object') return ['Not a track configuration.'];
  const errors = [], zones = config.drs?.zones;
  if (config.version !== VERSION) errors.push(`"version" must be ${VERSION}.`);
  if (config.track !== id) errors.push(`This file is for "${config.track}", not "${id}".`);
  if (!Array.isArray(zones) || zones.length > 6) return [...errors, '"drs.zones" must be a list of up to 6 zones.'];
  zones.forEach((z, i) => {
    const label = z?.name || `Zone ${i + 1}`;
    if (!z || typeof z.enabled !== 'boolean' || !POINTS.every((k) => Number.isFinite(z[k]) && z[k] >= 0 && z[k] < 1)) errors.push(`${label}: needs "enabled" (true/false) and detect, start, end from 0 to below 1.`);
    else if (z.start === z.end) errors.push(`${label}: activation and end are the same point.`);
    else if (ahead(z.start, z.detect) < ahead(z.start, z.end)) errors.push(`${label}: detection must come before activation, not inside the zone.`);
  });
  if (!errors.length) {
    const live = zones.filter((z) => z.enabled);
    if (live.some((a) => live.some((b) => a !== b && ahead(a.start, b.start) < ahead(a.start, a.end)))) errors.push('Two enabled zones overlap.');
  }
  return errors;
}

export function saved(id) {
  try { return JSON.parse(localStorage.getItem(key(id))); } catch { return null; }
}
export const save = (config) => localStorage.setItem(key(config.track), JSON.stringify(config));
export const clear = (id) => localStorage.removeItem(key(id));

export async function fromFile(id) {
  try {
    const response = await fetch(`assets/tracks/${id}/track-config.json`);
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
export async function loadConfig(id) {
  for (const config of [saved(id), await fromFile(id)]) {
    if (!config) continue;
    const errors = validate(config, id);
    if (!errors.length) return config;
    console.warn(`Track configuration for ${id} ignored: ${errors.join(' ')}`);
  }
  return null;
}
// Feeds the existing DRS system, which already reads def.drs.
export function apply(def, config) {
  if (!config) return def;
  return { ...def, drs: config.drs.zones.filter((z) => z.enabled).map(({ detect, start, end }) => ({ detect, start, end })) };
}
