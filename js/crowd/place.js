// Stand placement from track geometry only (no Babylon). Every footprint point stays behind the barriers.
export function planStands(route) {
  const { samples, margin, custom } = route, out = [], a = samples[0];
  const reserved = (x, z) => {
    if (!custom) return x > -70 && x < 80 && z > -210 && z < 310; // main stand, pit lane, paddock
    const dx = x - a.x, dz = z - a.z; return Math.hypot(dx, dz) < 120; // covers a 12-car grid
  };
  let seed = 7, since = 1e9;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  samples.forEach((p, i) => {
    since += i ? p.s - samples[i - 1].s : 0;
    const corner = Math.abs(p.curve) > 1 / 180;
    if (since < (corner ? 55 : 100)) return;
    const preferred = corner ? -Math.sign(p.curve) : rand() < 0.5 ? -1 : 1;
    for (const side of [preferred, -preferred]) {
      const big = corner && rand() < 0.5, length = big ? 36 : 20, rows = big ? 6 : 3;
      const off = p.half + margin + 6, cx = p.x + p.nx * side * off, cz = p.z + p.nz * side * off;
      const at = (deep, along) => [cx + p.nx * side * deep + p.tx * along, cz + p.nz * side * deep + p.tz * along];
      const points = [];
      for (let d = -0.5; d <= rows * 1.2 + 0.5; d += 1.2) for (let w = -length / 2; w <= length / 2; w += 2) points.push(at(d, w));
      const ok = points.every(([x, z]) => { const n = route.nearest(x, z); return n.distance > n.p.half + margin + 3 && !reserved(x, z); })
        && out.every((s) => Math.hypot(s.x - cx, s.z - cz) > (s.length + length) / 2 + 6);
      if (!ok) continue;
      const ground = points.map(([x, z]) => route.terrain(x, z));
      out.push({ x: cx, z: cz, low: Math.min(...ground) - 0.3, top: Math.max(...ground) + 0.2, length, rows, at,
        heading: Math.atan2(-p.nx * side, -p.nz * side), fill: big ? 0.9 : 0.4 + rand() * 0.4, seed: 1 + Math.floor(rand() * 1e6) });
      since = 0;
      break;
    }
  });
  return out;
}
