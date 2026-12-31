// AI driver: reads any circuit's samples and returns the same controls a player uses.
// Skill changes cornering, braking, line, consistency and racecraft, never engine power.
export const LEVELS = {
  rookie: { ers: 'simple', corner: 0.45, brake: 0.4, line: 0.3, wobble: 0.08, pass: false, defend: false },
  amateur: { ers: 'basic', corner: 0.6, brake: 0.55, line: 0.55, wobble: 0.05, pass: true, defend: false },
  professional: { ers: 'smart', corner: 0.75, brake: 0.68, line: 0.75, wobble: 0.025, pass: true, defend: true },
  expert: { ers: 'smart', corner: 0.86, brake: 0.8, line: 0.9, wobble: 0.012, pass: true, defend: true },
};
const clamp = (v, a) => Math.max(-a, Math.min(a, v));

// Target speed and racing line for every sample (dry; wet grip scales speed by sqrt(grip)).
export function plan(samples, length, spec, level) {
  const n = samples.length;
  const speed = samples.map((p) => Math.min(spec.maxSpeed, Math.sqrt((spec.cornering * level.corner) / Math.max(Math.abs(p.curve), 1e-4))));
  for (let k = 2 * n; k >= 0; k--) { // work backwards so braking starts early enough
    const i = k % n, next = (i + 1) % n;
    const ds = (samples[next].s - samples[i].s + length) % length;
    speed[i] = Math.min(speed[i], Math.sqrt(speed[next] ** 2 + 2 * spec.brake * level.brake * ds));
  }
  const line = samples.map((p, i) => {
    let curve = 0;
    for (let o = -10; o <= 10; o++) curve += samples[(i + o + n) % n].curve / 21;
    return clamp(curve * 500, Math.max(0, p.half - 2)) * level.line;
  });
  return { speed, line, spacing: length / n };
}

export const createDriver = (level, random = Math.random) =>
  ({ level, random, offset: 0, pace: 1, timer: 0, stuck: 0, reverse: 0, input: { throttle: false, brake: false, handbrake: false, steer: 0 } });

// me/others: { state, index, lateral, dist, speed }
// Energy strategy: how this driver sets its ERS.
export function strategy(level, unit, me, others, route, finalLap) {
  const { samples } = route;
  const straight = Math.abs(samples[(me.index + 12) % samples.length].curve) < 1 / 300;
  if (level.ers === 'simple') { unit.on = unit.charge > 0.15; unit.mode = 'balanced'; return; }
  unit.on = true;
  if (level.ers === 'basic') { unit.mode = unit.charge < 0.25 ? 'harvest' : straight && unit.charge > 0.6 ? 'deploy' : 'balanced'; return; }
  const fight = others.some((o) => Math.abs(o.dist - me.dist) < Math.max(20, me.speed));
  if (straight && (fight || finalLap) && unit.charge > 0.15) unit.mode = 'deploy';
  else unit.mode = unit.charge < 0.45 ? 'harvest' : 'balanced';
}

export function think(d, me, others, route, p, spec, dt, orders) {
  const { samples } = route, n = samples.length, s = me.state, here = samples[me.index];
  const { level, input } = d;
  if (orders?.limit === 0) { d.stuck = d.reverse = 0; input.throttle = false; input.brake = s.forward > 0.5; return input; }
  if ((d.timer -= dt) <= 0) { // small inconsistencies, now and then a late braking mistake
    d.timer = 1.5 + d.random() * 3;
    d.pace = 1 + (d.random() - 0.6) * level.wobble * 2 + (d.random() < level.wobble ? 0.1 : 0);
  }
  const ahead = (m) => (me.index + Math.round(m / p.spacing) + n) % n;
  let limit = p.speed[ahead(me.speed * 0.15)] * d.pace * Math.sqrt(s.grip ?? 1);
  let want = 0; // sideways shift from the racing line
  const line = p.line[me.index];

  for (const o of others) {
    const gap = o.dist - me.dist; // positive: the other car is ahead
    const wrapped = ((gap % route.length) + route.length * 1.5) % route.length - route.length / 2;
    const side = o.lateral - me.lateral;
    const straight = Math.abs(samples[ahead(40)].curve) < 1 / 500;
    if (o.speed < 8 && wrapped > 0 && wrapped < 20 + me.speed && Math.abs(side) < 4) { // stopped car: go round early
      want = (o.lateral > 0 ? o.lateral - 3.6 : o.lateral + 3.6) - line;
      if (wrapped < 30 && Math.abs(side) < 2.4) limit = Math.min(limit, 8 + wrapped * 0.8);
    } else if (level.pass && straight && wrapped > 15 && wrapped < 40 && Math.abs(side) < 5) want = o.lateral - line; // tuck into the tow
    else if (wrapped > 4 && wrapped < 10 + me.speed * 0.5 && Math.abs(side) < 2.8) {
      const room = here.half - 1.3;
      const pass = o.lateral > 0 ? o.lateral - 3.4 : o.lateral + 3.4;
      if ((level.pass || o.speed < 12) && Math.abs(pass) < room) want = pass - line;
      if (Math.abs(side) < 2.3) limit = Math.min(limit, o.speed + Math.max(-4, (wrapped - 7) * (level.pass ? 0.9 : 0.5), o.speed < 12 ? 9 : 0));
    } else if (Math.abs(wrapped) <= 5 && Math.abs(side) < 3.2) {
      want = o.lateral - (side >= 0 ? 3.3 : -3.3) - line; // side by side: leave room
    } else if (level.defend && wrapped < -5 && wrapped > -16 && !want) {
      want = Math.sign(samples[ahead(60)].curve) * 1.4; // one steady move to the inside
    }
  }
  if (orders) { // flags: slow down and hold station, but still steer round stopped cars
    limit = Math.min(limit, orders.limit);
    if (orders.hold && !others.some((o) => o.speed < 8 && Math.abs(o.dist - me.dist) < 40)) want = 0;
  }
  const off = Math.abs(me.lateral) > here.half;
  if (off) { want = -line; limit = Math.min(limit, 22); }
  d.offset += clamp(want - d.offset, 3.5 * dt);

  // Pure pursuit: aim at a point further ahead the faster the car goes.
  const look = 7 + me.speed * 0.32;
  const j = ahead(look), q = samples[j];
  const aim = clamp(p.line[j] + d.offset, Math.max(0, q.half - 1.4));
  const dx = q.x + q.nx * aim - s.x, dz = q.z + q.nz * aim - s.z;
  const error = Math.atan2(dx, dz) - s.heading;
  const angle = Math.atan(2 * Math.sin(error) * spec.wheelbase / Math.max(4, Math.hypot(dx, dz)));
  input.steer = clamp(angle / spec.maxSteer, 1);
  if (Math.cos(error) < 0) input.steer = Math.sign(Math.sin(error)) || 1;
  input.throttle = s.forward < limit;
  input.brake = s.forward > limit + 1 && s.forward > 3;

  // Stuck: back out, then carry on.
  d.stuck = me.speed < 2 ? d.stuck + dt : 0;
  if (d.stuck > 2.5) { d.reverse = 1.2; d.stuck = 0; }
  if (d.reverse > 0) {
    d.reverse -= dt;
    input.throttle = false; input.brake = true; input.steer = -input.steer;
  }
  return input;
}
