// Pure placement maths for AA RealX trackside objects (no Babylon, testable in Node).
export function planStands(samples, { margin, terrain, distance, blocked = () => false }, max, length = 40) {
  const picked = [], n = samples.length, total = samples[n - 1].s;
  const order = samples.map((p, i) => i).sort((a, b) => Math.abs(samples[b].curve || 0) - Math.abs(samples[a].curve || 0));
  for (const i of order) {
    if (picked.length >= max) break;
    const p = samples[i], side = p.curve > 0 ? -1 : 1; // outside of the corner
    if (Math.min(p.s, total - p.s) < 250) continue; // the start straight has its own buildings
    const off = side * (p.half + margin + 4);
    const x = p.x + p.nx * off, z = p.z + p.nz * off;
    const feet = [];
    for (let a = -length / 2; a <= length / 2; a += 5) {
      for (const out of [0, 6, 13]) feet.push([x + p.nx * side * out + p.tx * a, z + p.nz * side * out + p.tz * a]);
    }
    const ok = feet.every(([fx, fz]) => !blocked(fx, fz) && distance(fx, fz) > p.half + margin + 2.5 && terrain(fx, fz) - p.y < 0.5 && p.y - terrain(fx, fz) < 3)
      && picked.every((q) => Math.hypot(q.x - x, q.z - z) > length + 30);
    if (ok) picked.push({ x, z, y: terrain(x, z) < p.y - 0.5 ? p.y - 0.3 : p.y, heading: Math.atan2(p.tx, p.tz), side, length });
  }
  return picked;
}
