// Race-control banner, toasts, tow readout and sparks, all driven by live game state.
import { createNotify } from '../ui/notify.js';
const B = window.BABYLON;
const TEXT = { yellow: 'YELLOW FLAG', vsc: 'VSC ACTIVE', sc: 'SAFETY CAR', red: 'RED FLAG' };

export function createFx(scene, { audio, controller, hybrid }) {
  const notify = createNotify(), toast = notify.toast;
  const flagLine = notify.chip('#ffd21f'), towLine = notify.chip('#22d3ee'), drsLine = notify.chip('#22e06b');
  const resume = notify.button('Resume race', () => current?.control.resume());
  let current = null;

  const dot = new B.DynamicTexture('sparkDot', 16, scene, false), g = dot.getContext();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(8, 8, 6, 0, 7); g.fill(); dot.update(); dot.hasAlpha = true;
  const pool = [0, 1, 2].map((i) => {
    const p = new B.ParticleSystem(`sparks${i}`, 90, scene);
    Object.assign(p, { particleTexture: dot, emitter: new B.Vector3(), minLifeTime: 0.1, maxLifeTime: 0.35, minSize: 0.015, maxSize: 0.045,
      emitRate: 0, manualEmitCount: 0, blendMode: B.ParticleSystem.BLENDMODE_ADD, billboardMode: B.ParticleSystem.BILLBOARDMODE_STRETCHED,
      color1: new B.Color4(1, 0.95, 0.7, 1), color2: new B.Color4(1, 0.7, 0.2, 1), colorDead: new B.Color4(0.6, 0.2, 0, 0), gravity: new B.Vector3(0, -12, 0) });
    p.minEmitBox = new B.Vector3(-0.5, 0, -0.1); p.maxEmitBox = new B.Vector3(0.5, 0.02, 0.1);
    p.start();
    return p;
  });

  let last = {}, gain = 0, drsGain = 0;
  // Fixed "bumps" on the road: the floor touches there at very high speed.
  const bump = (s) => { const v = Math.sin(Math.floor(s.x / 6) * 127.1 + Math.floor(s.z / 6) * 311.7) * 43758.5453; return v - Math.floor(v) > 0.9; };

  return (dt, input, race) => {
    const s = controller.state, u = hybrid.unit, flag = race?.control.flag || 'green', kmh = Math.abs(s.forward) * 3.6;

    let used = 0;
    for (const car of [s, ...(race?.rivals.map((c) => c.state) || [])]) {
      const slam = car.lastForward - car.forward > 1.5; // hard contact
      car.lastForward = car.forward;
      if (used >= pool.length || !(slam || (car.forward > 68 && bump(car)))) continue;
      const near = car === s || Math.hypot(car.x - s.x, car.z - s.z) < 80;
      if (!near) continue;
      const p = pool[used++], sin = Math.sin(car.heading), cos = Math.cos(car.heading), y = controller.height(car.x, car.z, car.heading);
      p.emitter.set(car.x - sin * 1.4, y + 0.06, car.z - cos * 1.4);
      p.direction1.set(-sin * 12 - 2, 0.3, -cos * 12 - 2); p.direction2.set(-sin * 22 + 2, 2.5, -cos * 22 + 2);
      p.manualEmitCount = 8;
      if (car === s) audio.cue('scrape');
    }

    if (controller.offRoad() && kmh > 20) audio.cue('gravel');
    else if (controller.onKerb() && kmh > 20) audio.cue('kerb');

    current = race;
    const drs = u.status === 'available' || u.status === 'open' ? u.status : '';
    if (drs !== (last.drs || '')) {
      if (drs === 'available' && last.drs !== 'open') toast('DRS AVAILABLE');
      if (drs === 'open') audio.cue('drsOn'); else if (last.drs === 'open') audio.cue('drsOff');
    }
    // Say why nothing can trigger, once per change of setup.
    const why = !hybrid.zones.length ? 'NO DRS OR AI ON THIS TRACK · PICK A CIRCUIT' : !race ? 'AI OFF · NO SLIPSTREAM'
      : document.getElementById('drsRules').value === 'simulation' && !race.quali ? 'DRS: FROM LAP 2, WITHIN 1 S' : '';
    if (why && why !== last.why && kmh > 30) { toast(why, '#8b9bb4'); last.why = why; }
    const off = controller.offRoad();
    if (off && !last.off) toast('OFF TRACK', '#ff9f1a');
    if ((s.hit?.v || 0) > 4 && !(last.hit > 4)) toast('COLLISION', '#ff2d3d');
    const best = race?.you.best || 0;
    if (best && best !== last.best) toast(race.rivals.every((c) => !c.best || best <= c.best) ? 'FASTEST LAP' : last.best ? 'PERSONAL BEST' : 'BEST LAP', '#b36bff');

    // Speed gained = extra acceleration from the cut drag, less what drag and the engine curve take back.
    const spec = controller.spec, f = Math.max(0, s.forward), k = spec.drag * f * f, p = hybrid.params;
    const damping = 2 * spec.drag * f * (s.dragScale ?? 1) + 2 * spec.engine * f / spec.maxSpeed ** 2;
    const limit = race?.control.cap(race.you);
    const build = (g, extra) => (input.brake || off || limit !== undefined ? 0 : Math.max(0, g + ((input.throttle ? extra : 0) - g * damping) * dt));
    gain = build(gain, k * (1 - u.open * p.drsDragCut) * u.tow * p.towStrength);
    drsGain = build(drsGain, k * (1 - u.tow * p.towStrength) * u.open * p.drsDragCut);
    towLine(u.tow > 0.05 && gain * 3.6 >= 0.5 ? `SLIPSTREAM +${Math.max(1, Math.round(gain * 3.6))} KM/H` : '');
    drsLine(drs !== 'open' ? '' : drsGain * 3.6 >= 0.5 ? `DRS +${Math.max(1, Math.round(drsGain * 3.6))} KM/H` : 'DRS ACTIVE');

    const where = flag === 'yellow' ? ` S${race.control.sector}` : '';
    const rule = limit > 0 ? ` · ${Math.round(limit * 3.6)} KM/H${s.forward > limit + 1 ? ' · SLOW DOWN' : ''}` : '';
    flagLine(flag === 'green' ? '' : `${TEXT[flag]}${where}${flag === 'red' ? '' : ' · NO OVERTAKING'}${rule}`, flag === 'red' ? '#ff2d3d' : '#ffd21f');
    resume.hidden = flag !== 'red';
    last = { why: last.why, drs, off, hit: s.hit?.v || 0, best };
  };
}
