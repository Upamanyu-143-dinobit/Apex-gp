import { config } from '../damage/model.js';
import { createCarStatus } from './carStatus.js';
const GEARS = [60, 105, 150, 200, 245]; // km/h shift points (display only)

// Simple automatic gearbox shared by the HUD and the engine sound.
export function gearState(kmh) {
  const index = GEARS.findIndex((limit) => kmh < limit);
  const gear = index < 0 ? GEARS.length : index;
  const low = gear ? GEARS[gear - 1] : 0, high = GEARS[gear] || 300;
  const revs = kmh ? Math.min(1, (kmh - low) / (high - low)) : 0;
  return { gear, revs, rpm: 4000 + revs * 8000 };
}

export function createHud(damage, tyre = () => '') {
  const $ = (id) => document.getElementById(id);
  const cache = new Map();
  const status = createCarStatus($('dmg'));
  const put = (key, value, write) => { if (cache.get(key) !== value) { cache.set(key, value); write(value); } };
  const text = (id, value) => put(id, value, (v) => { $(id).textContent = v; });
  const lights = Array.from({ length: 10 }, () => $('shift').appendChild(document.createElement('i')));
  const pedals = ['gasRing', 'brakeRing'].map((id) => ({ el: $(id), value: 0 }));
  let last = performance.now();

  // The whole cluster shrinks to fit between the touch pads and below the car.
  const fit = () => {
    const c = document.body.classList;
    const sides = innerWidth > innerHeight && c.contains('touchdev') && !c.contains('no-touch') ? 460 : 16;
    const scale = Math.min(1.15, (innerWidth - sides) / 270, (innerHeight * 0.22) / 92);
    document.documentElement.style.setProperty('--hud', Math.max(0.7, scale).toFixed(2));
  };
  addEventListener('resize', fit);
  $('touch').addEventListener('change', () => setTimeout(fit));
  fit();

  return (state, input) => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const kmh = Math.round(Math.hypot(state.vx, state.vz) * 3.6);
    const { gear: g, revs } = gearState(kmh);
    text('speed', kmh);
    text('gear', state.forward < -0.3 ? 'R' : kmh ? g + 1 : 'N');
    text('rpm', Math.round((4000 + revs * 8000) / 50) * 50);
    put('revArc', Math.round(revs * 100), (v) => { $('revArc').style.strokeDasharray = `${v} 100`; $('revArc').classList.toggle('hot', v > 88); });
    put('shift', Math.round(revs * 10), (n) => lights.forEach((l, i) => l.classList.toggle('on', i < n)));
    put('steer', Math.round(state.steer * 48), (v) => { $('steerbar').firstElementChild.style.left = `${50 + v}%`; });
    put('bat', $('battery').value, (v) => { $('batPct').textContent = Math.round(v * 100); $('batArc').style.strokeDasharray = `${v * 75} 100`; });

    // Fast easing (about 40 ms) so the rings sweep without feeling late.
    [input.throttle ? 1 : 0, input.brake ? 1 : 0].forEach((target, i) => {
      const p = pedals[i];
      p.value += (target - p.value) * (1 - Math.exp(-dt * 25));
      put(i ? 'brake' : 'gas', Math.round(p.value * 100), (v) => {
        p.el.querySelector('.fill').style.strokeDasharray = `${v} 100`;
        p.el.querySelector('.fill').style.opacity = v ? 0.45 + v * 0.0055 : 0;
        p.el.querySelector('b').textContent = v;
        p.el.setAttribute('aria-valuenow', v);
      });
    });

    status(damage().model.parts, config.vehicleDamageEnabled, tyre());
  };
}
