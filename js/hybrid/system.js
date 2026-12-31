// ERS, DRS and slipstream for any car. It only sets state.boost, dragScale and downforce;
// vehicle/physics.js does the driving. No graphics here.
import { MODES } from './config.js';

export const createUnit = () => ({ charge: 1, mode: 'balanced', on: true, flow: 'idle', tow: 0, open: 0, want: false, eligible: false, zone: -1, status: 'off', last: null });

// DRS zones (metres along the lap): the three longest straights, unless the track lists its own.
export function zonesFor(samples, length, custom) {
  if (custom) return custom.map((z) => ({ detect: z.detect * length, start: z.start * length, end: z.end * length }));
  return search(samples, length, 600) || search(samples, length, 300) || search(samples, length, 180) || [];
}

// Gently curving layouts get a looser idea of "straight".
function search(samples, length, radius) {
  const n = samples.length, bend = (i) => Math.abs(samples[i % n].curve) > 1 / radius;
  const first = samples.findIndex((p, i) => bend(i));
  const found = [];
  let from = -1;
  for (let k = 0; k <= n && first >= 0; k++) {
    const i = (first + k) % n;
    if (!bend(i) && from < 0) from = i;
    if (bend(i) && from >= 0) {
      const size = (samples[i].s - samples[from].s + length) % length;
      if (size >= 150) found.push({ size, detect: (samples[from].s - 20 + length) % length, start: (samples[from].s + 60) % length, end: (samples[i].s - 40 + length) % length });
      from = -1;
    }
  }
  return found.length ? found.sort((a, b) => b.size - a.size).slice(0, 3) : null;
}

const ahead = (from, to, length) => (to - from + length) % length;

export function slipstream(me, others, p, curve = 0) {
  const v = me.forward;
  if (v < 30) return 0;
  const sin = Math.sin(me.heading), cos = Math.cos(me.heading);
  let best = 0;
  for (const o of others) {
    const dx = o.x - me.x, dz = o.z - me.z;
    const front = dx * sin + dz * cos, side = Math.abs(dx * cos - dz * sin);
    if (front < 3 || front > p.towRange || side > p.towWidth) continue;
    const aligned = Math.max(0, (Math.cos(o.heading - me.heading) - 0.9) / 0.1);
    const tow = (1 - (front - 3) / (p.towRange - 3)) * (1 - side / p.towWidth) * aligned
      * Math.min(1, (v - 30) / 30) * Math.min(1, Math.max(0, o.forward) / 40);
    best = Math.max(best, tow);
  }
  return Math.abs(curve) > 1 / 200 ? best * 0.3 : best; // little tow through corners
}

// car: { state, s (metres along lap), lap }. env: { length, zones, others, sim, racing, wet, curve, safe }
export function updateHybrid(u, car, input, env, p, dt) {
  const s = car.state, v = s.forward, mode = MODES[u.mode];
  // ERS: power = force x speed, so the push fades as speed rises.
  const deploying = u.on && input.throttle && !input.brake && v > 15 && u.charge > 0;
  const kw = deploying ? p.deployKw * mode.deploy : 0;
  const recover = !deploying && v > 10 ? (input.brake ? p.brakeKw : input.throttle ? 0 : p.coastKw) * mode.recover : 0;
  u.charge = Math.max(0, Math.min(1, u.charge + ((recover - kw) * dt) / p.capacity));
  u.flow = kw ? 'deploying' : recover && u.charge < 1 ? 'recovering' : 'idle';
  s.boost = (kw * 1000) / (p.mass * Math.max(v, 25));

  // DRS
  u.status = 'off';
  if (env.zones.length) {
    const L = env.length;
    env.zones.forEach((z, i) => { // crossing a detection point decides eligibility
      if (u.last === null || ahead(u.last, z.detect, L) >= ahead(u.last, car.s, L) || ahead(u.last, car.s, L) > 50) return;
      const close = env.others.some((o) => o.s !== undefined && ahead(car.s, o.s, L) < Math.max(20, v) && ahead(car.s, o.s, L) > 1);
      u.eligible = !env.sim || !env.racing || (car.lap > 1 && close);
      u.detected = i;
    });
    u.last = car.s;
    u.zone = env.zones.findIndex((z) => ahead(z.start, car.s, L) < ahead(z.start, z.end, L));
    const unsafe = env.wet > 0.2 || !env.safe;
    if (u.zone < 0 || input.brake || unsafe) u.want = false;
    if (unsafe) u.status = 'disabled';
    else if (u.zone < 0) u.status = u.eligible ? 'armed' : 'off';
    else if (!env.sim || (u.eligible && u.detected === u.zone)) u.status = u.want ? 'open' : 'available';
    else u.status = 'not eligible';
  }
  u.open += Math.max(-dt * 5, Math.min(dt * 5, (u.status === 'open' ? 1 : 0) - u.open));

  u.tow = slipstream(s, env.others.map((o) => o.state), p, env.curve);
  s.dragScale = (1 - u.tow * p.towStrength) * (1 - u.open * p.drsDragCut);
  s.downforce = 1 - u.open * p.drsGripLoss;
}
