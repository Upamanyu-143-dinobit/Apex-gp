// Incident detection, yellow flags and safety car. No graphics.
export const RULES = { minor: 8, major: 14, stoppedAfter: 8, scMin: 20, scPace: 24, yellow: 10 };

export function createControl(length) {
  const c = { flag: 'green', at: 0, timer: 0, sc: 0, who: null, events: [], fresh: null };
  const log = (time, text, extra) => { c.events.push({ time, text, ...extra }); };

  c.update = (cars, time, dt) => {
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
        if (serious && c.flag !== 'sc') {
          c.flag = 'sc';
          c.sc = Math.max(...cars.map((o) => o.dist)) + 40;
          log(time, 'Safety car deployed');
        } else if (c.flag === 'green') c.flag = 'yellow';
      }
      c.fresh = incident;
    }
    if (c.flag === 'green') return;
    c.timer += dt;
    const clear = !c.who || c.who.speed > 12 || c.who.finished;
    if (c.flag === 'yellow' && clear && c.timer > RULES.yellow) c.flag = 'green';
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
    if (c.flag === 'yellow') {
      const to = ((c.at - car.s) % length + length) % length;
      if (to < 200 || to > length - 20) return { limit: 30, hold: true };
    }
    return null;
  };
  return c;
}
