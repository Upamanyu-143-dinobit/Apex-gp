// Race rules without any graphics: grid, AI stepping, car contact, laps and standings.
import { createUnit, updateHybrid } from '../hybrid/system.js';
import { HYBRID } from '../hybrid/config.js';
import { createDriver, think, plan, strategy, LEVELS } from '../ai/driver.js';
import { createControl } from './control.js';
import { createState, step } from '../vehicle/physics.js';
const STEP = 1 / 120;
const NAMES = ['Vega', 'Okafor', 'Lindqvist', 'Marino', 'Tanaka', 'Duarte', 'Novak', 'Keller', 'Santos', 'Ibarra', 'Haddad'];

export function createRaceCore({ surface, length, spec, count, level, laps, player, random = Math.random, params = HYBRID, zones = [], quali = 0, order = null }) {
  const control = createControl(length);
  const { samples } = surface;
  const route = { samples, length };
  const locate = (c) => {
    const s = c.state;
    c.index = Math.round(surface.progress(s.x, s.z) * samples.length) % samples.length;
    const p = samples[c.index];
    c.lateral = (s.x - p.x) * p.nx + (s.z - p.z) * p.nz;
    c.speed = Math.hypot(s.vx, s.vz);
    c.s = p.s;
    const at = p.s + (s.x - p.x) * p.tx + (s.z - p.z) * p.tz;
    if (c.last !== undefined) c.dist += ((at - c.last) % length + length * 1.5) % length - length / 2;
    c.last = at;
  };
  // Two by two behind the line; the player starts at the back.
  const slot = (k) => {
    const back = 10 + k * (quali ? 70 : 7.5); // qualifying: spread out
    const i = samples.findIndex((p) => p.s >= length - back);
    const p = samples[i], side = k % 2 ? 3 : -3;
    return { x: p.x + p.nx * side, z: p.z + p.nz * side, heading: Math.atan2(p.tx, p.tz), back };
  };
  const car = (name, state, back, ai) => {
    const c = { name, state, ai, dist: -back, finished: 0, lapNo: -1, lapStart: 0, best: 0, invalid: false, penalty: 0 };
    locate(c);
    return c;
  };
  const rivals = Array.from({ length: count }, (_, k) => {
    const g = slot(order ? order.indexOf(NAMES[k]) : k), c = car(NAMES[k], createState({ x: g.x, z: g.z, heading: g.heading }), g.back, createDriver(LEVELS[level], random));
    c.plan = plan(samples, length, spec, LEVELS[level]);
    c.unit = createUnit();
    c.talent = 1 - k * 0.006; // the field spreads out a little
    return c;
  });
  const grid = slot(order ? order.indexOf('You') : count);
  Object.assign(player, createState({ x: grid.x, z: grid.z, heading: grid.heading }));
  const you = car('You', player, grid.back, null);
  const cars = [...rivals, you];
  let pending = 0;
  const race = { length, control, quali, over: false, cars, rivals, you, grid, laps, time: 0, countdown: 3.5, contacts: 0 };

  // Each car is two circles (nose and tail).
  function contact(a, b) {
    if (quali) return; // other cars are ghosts in qualifying
    const A = a.state, B = b.state;
    if (Math.abs(A.x - B.x) > 6 || Math.abs(A.z - B.z) > 6) return;
    for (const i of [-1.3, 1.3]) {
      for (const j of [-1.3, 1.3]) {
        const dx = B.x + Math.sin(B.heading) * j - A.x - Math.sin(A.heading) * i;
        const dz = B.z + Math.cos(B.heading) * j - A.z - Math.cos(A.heading) * i;
        const d = Math.hypot(dx, dz);
        if (d >= 2 || !d) continue;
        const nx = dx / d, nz = dz / d, push = (2 - d) / 2;
        A.x -= nx * push; A.z -= nz * push; B.x += nx * push; B.z += nz * push;
        const closing = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
        if (closing <= 0) return;
        const k = closing * 0.55;
        A.vx -= nx * k; A.vz -= nz * k; B.vx += nx * k; B.vz += nz * k;
        race.contacts++;
        a.impact = Math.max(a.impact || 0, closing);
        b.impact = Math.max(b.impact || 0, closing);
        // The player's damage system reads "hit".
        if (b === you) B.hit = { v: closing, x: -nx, z: -nz };
        if (a === you) A.hit = { v: closing, x: nx, z: nz };
        return;
      }
    }
  }

  // Call after the player's own physics. grip comes from the weather.
  race.update = (dt, grip = 1, env = {}) => {
    race.countdown -= dt;
    if (race.countdown > 0) return;
    if (!quali) control.update(cars, race.time, dt);
    pending = Math.min(pending + dt, 0.1);
    while (pending >= STEP) {
      pending -= STEP;
      if (control.flag !== 'red') race.time += STEP;
      for (const c of rivals) {
        c.state.grip = grip * c.talent;
        c.state.cap = control.cap(c);
        const input = think(c.ai, c, quali ? [] : cars.filter((o) => o !== c), route, c.plan, spec, STEP, control.orders(c, cars));
        if (c.finished) { input.throttle = c.state.forward < 25; input.brake = c.state.forward > 30; }
        const others = cars.filter((o) => o !== c), lap = race.lapOf(c);
        strategy(LEVELS[level], c.unit, c, others, route, lap === laps);
        if (control.flag === 'sc') c.unit.on = false;
        c.unit.want = true; // rivals open DRS whenever the rules allow
        if (c.finished) { c.state.boost = 0; c.state.dragScale = c.state.downforce = 1; }
        else updateHybrid(c.unit, { state: c.state, s: c.s, lap }, input, {
          length, zones, others, racing: true, sim: env.sim ?? true, wet: env.wet || 0,
          curve: samples[c.index].curve, safe: control.flag === 'green' && Math.abs(c.lateral) <= samples[c.index].half + 1.2,
        }, params, STEP);
        step(c.state, input, STEP, spec, surface);
      }
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) contact(cars[i], cars[j]);
      for (const c of cars) {
        locate(c);
        if (Math.abs(c.lateral) > samples[c.index].half + 1.2) c.invalid = true; // track limits
        const lapNo = Math.floor(c.dist / length);
        if (lapNo > c.lapNo) {
          const time = race.time - c.lapStart;
          if (c.lapNo >= 0 && !(quali && c.invalid) && (!c.best || time < c.best)) c.best = time;
          c.lapNo = lapNo; c.lapStart = race.time; c.invalid = false;
          if (c.ai) c.talent = 0.975 + random() * 0.03; // every lap differs a little
        }
        if (!quali && !c.finished && c.dist >= laps * length) c.finished = race.time;
      }
    }
    race.over = quali ? race.time >= quali : !!you.finished;
  };
  race.standings = () => [...cars].sort(quali ? (a, b) => (a.best || 1e9) - (b.best || 1e9)
    : (a, b) => (a.finished ? a.finished + a.penalty : 1e9) - (b.finished ? b.finished + b.penalty : 1e9) || b.dist - a.dist);
  race.lapOf = (c) => Math.max(1, Math.min(laps, Math.floor(c.dist / length) + 1));
  // Where "Reset" puts the player during a race: on the centreline, same place.
  race.recovery = () => {
    const p = samples[you.index];
    return { x: p.x, z: p.z, heading: Math.atan2(p.tx, p.tz) };
  };
  return race;
}
