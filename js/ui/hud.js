const GEARS = [60, 105, 150, 200, 245]; // km/h shift points (display only)
const SHORT = { frontWing: 'Front wing', rearWing: 'Rear wing', suspension: 'Suspension', wheels: 'Wheels', steering: 'Steering', chassis: 'Chassis' };

// Simple automatic gearbox shared by the HUD and the engine sound.
export function gearState(kmh) {
  const index = GEARS.findIndex((limit) => kmh < limit);
  const gear = index < 0 ? GEARS.length : index;
  const low = gear ? GEARS[gear - 1] : 0, high = GEARS[gear] || 300;
  const revs = kmh ? Math.min(1, (kmh - low) / (high - low)) : 0;
  return { gear, revs, rpm: 4000 + revs * 8000 };
}

export function createHud(damage) {
  const $ = (id) => document.getElementById(id);
  let shown = '';
  return (state, input) => {
    const kmh = Math.round(Math.hypot(state.vx, state.vz) * 3.6);
    const { gear: g, revs } = gearState(kmh);
    $('speed').textContent = kmh;
    $('gear').textContent = state.forward < -0.3 ? 'R' : kmh ? g + 1 : 'N';
    $('rpm').textContent = Math.round(4000 + revs * 8000);
    $('rpmbar').firstElementChild.style.width = `${25 + revs * 75}%`;
    $('gas').value = input.throttle ? 1 : 0;
    $('brakebar').value = input.brake || input.handbrake ? 1 : 0;
    $('steerbar').firstElementChild.style.left = `${50 + state.steer * 48}%`;

    const parts = damage().model.parts;
    const key = Object.values(parts).join();
    if (key === shown) return;
    shown = key;
    const total = Object.values(parts).reduce((a, b) => a + b, 0) / 6;
    $('dmg').innerHTML = `<b>${total ? `Damage ${Math.round(total * 100)}%` : 'Car OK'}</b>` + Object.entries(SHORT).map(([k, name]) => {
      const v = parts[k];
      return `<span class="${v >= 0.6 ? 'bad' : v > 0 ? 'warn' : ''}">${name} ${Math.round((1 - v) * 100)}%</span>`;
    }).join('');
  };
}
