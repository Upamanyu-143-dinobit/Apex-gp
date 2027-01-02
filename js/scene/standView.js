// Live engine, preset and distance visibility for configured grandstands.
let limited = [];
export function preset() {
  const v = (id) => document.getElementById(id)?.value;
  const q = v('gfxEngine') === 'realx' ? v('rxQuality') : v('quality');
  return q === 'ultra' ? 'ultra' : q === 'low' || q === 'performance' ? 'performance' : 'high';
}
export const restricted = (s) => s.visibility > 0 || s.quality.length < 3 || s.engines.length < 2;
export function shown(s, eye) {
  const engine = document.getElementById('gfxEngine')?.value === 'realx' ? 'realx' : 'default';
  return s.engines.includes(engine) && s.quality.includes(preset())
    && (!s.visibility || Math.hypot(s.position[0] - eye.x, s.position[2] - eye.z) < s.visibility);
}
export const limit = (meshes, s) => { if (s && restricted(s)) limited.push({ meshes, s }); };
export function cull(eye) {
  limited = limited.filter((l) => l.meshes.some((m) => !m.isDisposed()));
  for (const l of limited) {
    const on = shown(l.s, eye);
    for (const m of l.meshes) m.setEnabled(on);
  }
}
