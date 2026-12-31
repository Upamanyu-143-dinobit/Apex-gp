// Incident detection, yellow flags and safety car. No graphics.
export const RULES = { minor: 8, major: 14, stoppedAfter: 8, scMin: 20, scPace: 24, yellow: 10, vsc: 15 };
// Game rules (simplified, not FIA regulations). Speeds in m/s.
export const LIMITS = { yellow: 80 / 3.6, vsc: 130 / 3.6, sc: 130 / 3.6, red: 0 };

export function createControl(length) {
  const c = { flag: 'green', at: 0, timer: 0, sc: 0, who: null, events: [], fresh: null };
  const log = (time, text, extra) => { c.events.push({ time, text, ...extra }); };

  const zone = (car) => { const to = ((c.at - car.s) % length + length) % length; return to < 200 || to > length - 20; };
  c.cap = (car) => (c.flag === 'green' || (c.flag === 'yellow' && !zone(car)) ? undefined : LIMITS[c.flag]);
  c.resume = () => { if (c.flag === 'red') { c.flag = 'green'; c.hold = true; } };
  Object.defineProperty(c, 'sector', { get: () => Math.floor((c.at / length) * 3) % 3 + 1 });

  c.update = (cars, time, dt) => {
    if (c.flag === 'red') return;
    if (c.hold) { c.hold = false; for (const o of cars) { o.quiet = 20; o.still = 0; } }
    for (const car of cars) {
      const s = car.state;
      const impact = Math.max(car.impact || 0, s.hit?.v || 0);
      car.impact = 0;
      if (car.ai) s.hit = null; // the player's is cleared by the damage system
      car.quiet = (car.quiet || 0) - dt;
      car.still = car.speed < 3 && time > 15 && !car.finished ? (car.still || 0) + dt : 0;
      const spin = car.speed > 15 && s.forward < -5;
      if (car.speed > 12) car.reported = false;
      const stopped = car.still > RULES.stoppedAfter && !car.reported; // report each stop once
      const kind = impact >= RULES.major ? 'Major crash' : stopped ? 'Car stopped' : spin ? 'Spin' : impact >= RULES.minor ? 'Contact' : null;
      if (!kind || car.quiet > 0) continue;
      car.quiet = 10;
      if (stopped) car.reported = true;
      const serious = kind === 'Major crash' || kind === 'Car stopped';
      const incident = { kind, car, serious };
      log(time, `${kind}: ${car.name}`, { driver: car.name, incident: true });
      if (serious || c.flag === 'green') {
        c.who = car; c.at = car.s; c.timer = 0;
        if (kind === 'Major crash' && c.flag !== 'sc') {
          c.flag = 'sc';
          c.sc = Math.max(...cars.map((o) => o.dist)) + 40;
          log(time, 'Safety car deployed');
        } else if (stopped && c.flag !== 'sc') { c.flag = 'vsc'; log(time, 'Virtual safety car'); }
        else if (c.flag === 'green') c.flag = 'yellow';
      }
      if (cars.filter((o) => o.still > 4).length >= 2) { c.flag = 'red'; log(time, 'Red flag'); }
      c.fresh = incident;
    }
    if (c.flag === 'green') return;
    c.timer += dt;
    const clear = !c.who || c.who.speed > 12 || c.who.finished;
    if (c.flag === 'yellow' && clear && c.timer > RULES.yellow) c.flag = 'green';
    if (c.flag === 'vsc' && ((clear && c.timer > RULES.vsc) || c.timer > 45)) { c.flag = 'green'; log(time, 'VSC ending: green flag'); }
    if (c.flag === 'sc') {
      c.sc += RULES.scPace * dt;
      // A car that cannot get going is cleared after 45 s.
      if ((clear && c.timer > RULES.scMin) || c.timer > 45) { c.flag = 'green'; log(time, 'Safety car in: green flag'); }
    }
  };

  // Speed limit and "no overtaking" for one AI car.
  c.orders = (car, cars) => {
    if (c.flag === 'sc') {
      let gap = c.sc - car.dist;
      for (const o of cars) if (o !== car && o.speed > 8 && o.dist > car.dist) gap = Math.min(gap, o.dist - car.dist);
      return { limit: Math.max(8, Math.min(36, RULES.scPace + (gap - 16) * 0.6)), hold: true };
    }
    const limit = c.cap(car);
    if (limit !== undefined) return { limit, hold: true };
    return null;
  };
  return c;
}
