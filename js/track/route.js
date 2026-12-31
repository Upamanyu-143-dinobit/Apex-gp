// Pure geometry (no Babylon): smooth closed centreline, barriers and position along the lap.
const lerp = (a, b, ta, tb, t) => a + (b - a) * (t - ta) / (tb - ta);

function spline(p0, p1, p2, p3, u) { // centripetal Catmull-Rom: no loops or cusps
  const next = (t, a, b) => t + Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
  const t1 = next(0, p0, p1), t2 = next(t1, p1, p2), t3 = next(t2, p2, p3), t = t1 + (t2 - t1) * u;
  return [0, 1, 2, 3, 4].map((k) => {
    const a1 = lerp(p0[k], p1[k], 0, t1, t), a2 = lerp(p1[k], p2[k], t1, t2, t), a3 = lerp(p2[k], p3[k], t2, t3, t);
    return lerp(lerp(a1, a2, 0, t2, t), lerp(a2, a3, t1, t3, t), t1, t2, t);
  });
}

export function createRoute(def) {
  // Points are [x, z, height, width, bank]; the last three are optional.
  const c = def.centerline.map(([x, z, y = 0, w = def.width, b = 0]) => [x, z, y, w, b * Math.PI / 180]), n = c.length;
  let pts = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((o) => c[(i + o + n) % n]);
    const steps = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 4);
    for (let j = 0; j < steps; j++) pts.push(spline(p0, p1, p2, p3, j / steps));
  }
  // Sample 0 is the start/finish line.
  const [sx, sz] = def.race.startFinish;
  const d2 = (p, x, z) => (p[0] - x) ** 2 + (p[1] - z) ** 2;
  const first = pts.reduce((best, p, i) => (d2(p, sx, sz) < d2(pts[best], sx, sz) ? i : best), 0);
  pts = [...pts.slice(first), ...pts.slice(0, first)];

  const count = pts.length;
  let length = 0;
  const samples = pts.map(([x, z, y, w, bank], i) => {
    const a = pts[(i - 1 + count) % count], b = pts[(i + 1) % count];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const tx = (b[0] - a[0]) / d, tz = (b[1] - a[1]) / d;
    const s = length;
    length += Math.hypot(b[0] - x, b[1] - z);
    return { x, z, y, tx, tz, nx: tz, nz: -tx, s, half: w / 2, bank: Math.tan(bank), grade: (b[2] - a[2]) / d }; // n points to the driver's right
  });
  samples.forEach((p, i) => { // signed curvature, positive = right turn
    const a = samples[(i - 3 + count) % count], b = samples[(i + 3) % count];
    p.curve = Math.atan2(a.tz * b.tx - a.tx * b.tz, a.tx * b.tx + a.tz * b.tz) / 24;
  });

  // Spatial grid: same answer as a full scan, but only checks nearby samples.
  const CELL = 24, grid = new Map(), key = (i, j) => i * 100003 + j;
  samples.forEach((p, i) => {
    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  const nearest = (x, z) => {
    let index = 0, best = Infinity;
    const test = (i) => {
      const d = (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2;
      if (d < best || (d === best && i < index)) { best = d; index = i; }
    };
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let r = 0; r <= 5 && !(r && best <= ((r - 1) * CELL) ** 2); r++) {
      for (let a = -r; a <= r; a++) {
        for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : 2 * r || 1) grid.get(key(cx + a, cz + b))?.forEach(test);
      }
    }
    if (best > (5 * CELL) ** 2) for (let i = 0; i < count; i++) test(i); // far off track
    return { index, p: samples[index], distance: Math.sqrt(best) };
  };
  const half = def.width / 2, wall = def.collision.wallDistance;
  const margin = wall - half; // barrier distance beyond the road edge
  const elevated = samples.some((p) => p.y !== 0 || p.bank !== 0);

  // Height of the drivable surface, blended between neighbouring samples.
  function height(x, z) {
    const { index, p } = nearest(x, z);
    const along = (x - p.x) * p.tx + (z - p.z) * p.tz;
    const q = samples[(index + (along < 0 ? count - 1 : 1)) % count];
    const t = Math.min(1, Math.abs(along) / (Math.hypot(q.x - p.x, q.z - p.z) || 1));
    const side = (x - p.x) * p.nx + (z - p.z) * p.nz;
    const mix = (k) => p[k] + (q[k] - p[k]) * t;
    const edge = mix('half') + 1.2;
    return mix('y') - Math.max(-edge, Math.min(edge, side)) * mix('bank');
  }
  // Grass level: just under the road nearby, easing down to zero further away.
  function terrain(x, z, cell = 0) {
    const reach = cell ? cell * Math.SQRT2 + half + 3 : 0;
    let low = Infinity, best = Infinity, p = samples[0];
    for (const q of samples) {
      const d = Math.hypot(q.x - x, q.z - z);
      if (d < best) { best = d; p = q; }
      if (d < reach) low = Math.min(low, q.y - Math.abs(q.bank) * (q.half + 1.2));
    }
    const k = Math.min(1, Math.max(0, (best - wall - 14) / 90));
    const natural = elevated ? (p.y - 1.6) * (1 - k * k * (3 - 2 * k)) : 0;
    // Rolling ground well away from the road (never near it, so nothing clips).
    const ramp = Math.min(1, Math.max(0, (best - wall - 50) / 80));
    const roll = ramp * Math.max(0, Math.sin(x / 61) * Math.cos(z / 47) + 0.5 * Math.sin((x - z) / 29)) * 6;
    return Math.min(natural, low - 0.4) + roll;
  }
  const pose = { y: 0, along: 0, across: 0 };

  return {
    samples, length, half, wall, margin, elevated, custom: !!def.custom, country: def.country, theme: def.theme, nearest, height, terrain,
    surface: {
      halfWidth: half + 1.2,
      samples,
      offRoad: (s) => { const n = nearest(s.x, s.z); return n.distance > n.p.half + 1.2; },
      progress: (x, z) => nearest(x, z).index / count,
      // Height and slopes under the car (reuses one object).
      pose(x, z, heading) {
        const fx = Math.sin(heading) * 1.5, fz = Math.cos(heading) * 1.5;
        pose.y = height(x, z);
        pose.along = (height(x + fx, z + fz) - height(x - fx, z - fz)) / 3;
        pose.across = (height(x + fz, z - fx) - height(x - fz, z + fx)) / 3;
        return pose;
      },
      contain(s) { // barrier: stop outward speed but let the car slide along
        const { p, distance } = nearest(s.x, s.z);
        const limit = p.half + margin - 1.2;
        if (distance <= limit) return;
        const ox = (s.x - p.x) / distance, oz = (s.z - p.z) / distance;
        s.x = p.x + ox * limit; s.z = p.z + oz * limit;
        const out = s.vx * ox + s.vz * oz;
        if (out > (s.hit?.v ?? 0)) s.hit = { v: out, x: ox, z: oz };
        if (out > 0) { s.vx -= out * ox; s.vz -= out * oz; }
      },
    },
  };
}
