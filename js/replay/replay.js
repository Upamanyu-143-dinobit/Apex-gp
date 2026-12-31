// Replay viewer and automatic incident replays. It only moves models and the camera;
// the live physics is paused and left untouched.
import { createRecorder, HEAD, PER } from './recorder.js';

export function createReplay({ camera, cameras, car, controller, race, weather, damage, hybrid }) {
  const $ = (id) => document.getElementById(id);
  const rec = createRecorder(), out = [];
  let core = undefined, t = 0, end = 0, playing = true, saved = null, pending = null, cooldown = 0, seen = 0;
  const api = { active: false };
  const values = (s, input, unit) => [s.x, s.z, s.heading, s.vx, s.vz, s.forward, s.steer, unit.open, unit.charge,
    (input.throttle ? 1 : 0) + (input.brake ? 2 : 0), ['harvest', 'balanced', 'deploy'].indexOf(unit.mode)];

  api.record = (dt, input) => {
    const now = race.core;
    if (now !== core) { core = now; seen = 0; pending = null; rec.reset(['You', ...(now?.rivals.map((c) => c.name) || [])]); }
    const m = weather.model, ctl = now?.control;
    rec.add(dt, [m.cloud, m.rain, m.wet, ctl?.flag === 'sc' ? ctl.sc : NaN, ...Object.values(damage.model.parts)],
      [values(controller.state, input, hybrid.unit), ...(now?.rivals.map((c) => values(c.state, c.ai.input, c.unit)) || [])]);
    if (!now) return;
    while (seen < ctl.events.length) rec.events.push({ ...ctl.events[seen++], at: rec.time });
    const order = now.standings(), lead = order[0];
    if (lead.lapNo > (rec.lap ?? 0)) rec.events.push({ at: rec.time, text: `Lap ${lead.lapNo + 1}` });
    rec.lap = Math.max(0, lead.lapNo);
    if (now.time > 10 && rec.leader && rec.leader !== lead.name) rec.events.push({ at: rec.time, text: `${lead.name} takes the lead`, driver: lead.name });
    rec.leader = lead.name;
    if (now.you.finished && !rec.done) rec.events.push({ at: rec.time, text: 'Finish' });
    rec.done = !!now.you.finished;

    cooldown -= dt;
    if (ctl.fresh?.kind === 'Major crash' && cooldown <= 0 && $('autoReplay').checked) pending = { at: rec.time, name: ctl.fresh.car.name, text: ctl.fresh.kind, wait: 2.5 };
    ctl.fresh = null;
    if (pending && (pending.wait -= dt) <= 0) {
      cooldown = 40;
      open(pending.at - 4, pending);
      pending = null;
    }
  };

  function open(from, incident) {
    if (rec.frames.length < 2 || api.active) return;
    api.active = true;
    saved = { view: $('view').value, weather: { ...weather.model }, incident };
    cameras.set('chase'); // releases the orbit limits
    end = incident ? rec.end() : 0;
    t = Math.max(rec.start(), from);
    playing = true;
    document.body.classList.add('replaying');
    $('rSpeed').value = incident ? '0.5' : '1';
    $('rDriver').replaceChildren(...rec.names.map((n) => new Option(n)));
    $('rDriver').value = incident ? incident.name : 'You';
    $('rCamera').value = incident ? 'crash' : 'chase';
    $('rEvent').replaceChildren(new Option('Jump to event…', ''), ...rec.events.map((e) => new Option(`${Math.round(e.at - rec.start())}s ${e.text}`, `${e.at}|${e.driver || ''}`)));
    $('banner').textContent = incident ? `INCIDENT REPLAY · ${incident.text}: ${incident.name}` : 'REPLAY';
  }
  function close() {
    if (!api.active) return;
    api.active = false;
    document.body.classList.remove('replaying');
    Object.assign(weather.model, { cloud: saved.weather.cloud, rain: saved.weather.rain, wet: saved.weather.wet });
    damage.preview(damage.model.parts, true);
    cameras.set(saved.view);
    cameras.reset();
  }

  api.update = (dt) => {
    const stop = end || rec.end();
    if (playing) t = Math.min(stop, t + dt * Number($('rSpeed').value));
    if (saved.incident && t >= stop) return close();
    const f = rec.sample(t, out);
    Object.assign(weather.model, { cloud: f[1], rain: f[2], wet: f[3] });
    const driver = Math.max(0, rec.names.indexOf($('rDriver').value));
    let focus = car;
    rec.names.forEach((n, i) => {
      const m = i ? race.models[i - 1] : car, o = HEAD + i * PER;
      if (!m) return;
      if (i) race.place(m, f[o], f[o + 1], f[o + 2]);
      else { race.core ? race.place(m, f[o], f[o + 1], f[o + 2]) : m.root.position.set(f[o], 0, f[o + 1]); if (!race.core) m.root.rotation.set(0, f[o + 2], 0); }
      for (const w of m.wheels) {
        if (playing) w.spin.rotation.x += f[o + 5] * dt * 2.8 * Number($('rSpeed').value);
        if (w.front) w.pivot.rotation.y = f[o + 6] * 0.5;
      }
      const flap = m.root.getDescendants(false).find((x) => x.name === 'rearFlap');
      if (flap) flap.position.y = f[o + 7] * 0.07;
      if (i === driver) focus = m;
    });
    if (race.core && !race.core.quali) race.placeSafety(Number.isNaN(f[4]) ? null : f[4]);
    damage.preview({ frontWing: f[5], rearWing: f[6] }, false);
    weather.update(0, f[HEAD + 5]);
    aim(focus.root, dt);
    const o = HEAD + driver * PER;
    api.sound = playing ? { forward: f[o + 5], vx: f[o + 3], vz: f[o + 4], heading: f[o + 2], throttle: !!(f[o + 9] & 1), brake: !!(f[o + 9] & 2) }
      : { forward: 0, throttle: false, brake: false };
    $('rInfo').textContent = `${(t - rec.start()).toFixed(1)} / ${(stop - rec.start()).toFixed(0)}s · ${Math.round(Math.hypot(f[o + 3], f[o + 4]) * 3.6)} km/h · battery ${Math.round(f[o + 8] * 100)}%${f[o + 7] > 0.5 ? ' · DRS' : ''}`;
    $('rTime').value = (t - rec.start()) / Math.max(0.1, rec.end() - rec.start());
  };

  let fixed = null;
  function aim(root, dt) {
    const mode = $('rCamera').value, p = root.position, h = root.rotation.y;
    if (mode === 'free') { camera.attachControl($('game'), true); camera.target.copyFrom(p); return; }
    camera.detachControl();
    // Trackside: a fixed spot that moves on once the car is far away.
    if (!fixed || Math.hypot(fixed[0] - p.x, fixed[2] - p.z) > 70) fixed = [p.x + Math.sin(h) * 45 + Math.cos(h) * 14, p.y + 5, p.z + Math.cos(h) * 45 - Math.sin(h) * 14];
    const at = (back, up, side) => [p.x - Math.sin(h) * back + Math.cos(h) * side, p.y + up, p.z - Math.cos(h) * back - Math.sin(h) * side];
    const eye = { chase: at(7, 2.4, 0), cockpit: at(0.1, 1.15, 0), broadcast: at(16, 11, 8), crash: at(4, 2.2, 9), trackside: fixed }[mode];
    const look = mode === 'cockpit' ? at(-10, 0.6, 0) : [p.x, p.y + 0.6, p.z];
    const x = eye[0] - look[0], y = eye[1] - look[1], z = eye[2] - look[2], radius = Math.hypot(x, y, z);
    camera.target.copyFromFloats(...look);
    camera.alpha = Math.atan2(z, x);
    camera.beta = Math.acos(y / radius);
    camera.radius = radius;
    camera.fov = mode === 'trackside' ? 0.5 : 0.85;
  }

  const seek = (to) => { t = Math.max(rec.start(), Math.min(rec.end(), to)); end = 0; if (saved.incident) saved.incident = null; };
  $('replayBtn').addEventListener('click', () => open(rec.start()));
  $('watch').addEventListener('click', () => { $('results').hidden = true; open(rec.start()); });
  $('rExit').addEventListener('click', close);
  $('rPlay').addEventListener('click', () => { playing = !playing; });
  $('rRestart').addEventListener('click', () => { seek(rec.start()); playing = true; });
  $('rBack').addEventListener('click', () => seek(t - 5));
  $('rForward').addEventListener('click', () => seek(t + 5));
  $('rTime').addEventListener('input', () => seek(rec.start() + Number($('rTime').value) * (rec.end() - rec.start())));
  $('rEvent').addEventListener('change', () => {
    const [at, name] = $('rEvent').value.split('|');
    if (at) seek(Number(at) - 3);
    if (name) $('rDriver').value = name;
  });
  return api;
}
