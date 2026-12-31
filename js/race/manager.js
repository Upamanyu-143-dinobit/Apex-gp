// Connects the race to the game: rival car models, countdown and standings panel.
import { createRaceCore } from './core.js';
import { createFormulaCar } from '../cars/formulaCar.js';
import { createVehicle } from '../scene/vehicle.js';
import { createSafetyCar } from '../cars/safetyCar.js';
import { CAR } from '../vehicle/config.js';
import * as team from '../cars/teamCar.js';
const B = window.BABYLON;
const COLORS = ['#1456b8', '#e8b000', '#0f8a5f', '#d8d8d8', '#7a2fb5', '#ff6a00', '#10b4c4', '#e0367a', '#7bd12a', '#8a5a2b', '#2a2a2e'];

export function createRaceManager(scene, controller, hybrid) {
  const $ = (id) => document.getElementById(id);
  let track = null, def = null, spec = CAR, race = null, models = [], dirty = true, hud = 0;
  let quali = false, order = null, qualiPos = 0, safety = null, shown = false, passed = 0;

  function clear() {
    models.forEach((m) => (m.dispose ? m.dispose() : m.root.dispose(false, true)));
    models = [];
    safety?.root.dispose(false, true);
    safety = null;
    $('results').hidden = true;
    race = null;
    delete controller.state.cap;
    $('race').textContent = $('count').textContent = '';
    if (track) controller.setTrack(track.spawn, track.surface);
  }
  function model(k) {
    if (team.ready()) return team.rival(scene, k, def?.id);
    const before = new Set(scene.materials);
    const m = def?.builder === 'formula' ? createFormulaCar(scene) : createVehicle(scene);
    // Rename, so graphics presets and car paint still find only the player's materials.
    scene.materials.filter((x) => !before.has(x) && x !== scene.defaultMaterial).forEach((x) => {
      if (x.name.startsWith('paint')) x.albedoColor = B.Color3.FromHexString(COLORS[k]).toLinearSpace();
      x.name = `ai_${x.name}`;
    });
    return m;
  }
  function begin() {
    const wasRacing = !!race;
    clear();
    dirty = false;
    if (!$('aiOn').checked && !quali) {
      if (wasRacing) controller.reset();
      return wasRacing;
    }
    if (!track.surface.samples) { $('race').textContent = 'AI racing needs a circuit track.'; return false; }
    const samples = track.surface.samples, last = samples[samples.length - 1];
    const length = last.s + Math.hypot(samples[0].x - last.x, samples[0].z - last.z);
    race = createRaceCore({ surface: track.surface, length, spec, count: Number($('aiCount').value), level: $('aiLevel').value, laps: Number($('aiLaps').value), quali: quali ? Number($('qualiTime').value) : 0,
      order: !quali && order?.length === Number($('aiCount').value) + 1 ? order : null, player: controller.state, params: hybrid.params, zones: hybrid.zones });
    hybrid.reset();
    controller.setTrack(race.grid, track.surface);
    controller.reset();
    models = race.rivals.map((c, k) => model(k));
    if (!quali) { safety = createSafetyCar(scene); safety.root.setEnabled(false); }
    shown = false; passed = 0;
    return true;
  }
  // Places a car model on the road (also used by the replay).
  function place(m, x, z, heading) {
    const pose = track.surface.pose(x, z, heading);
    m.root.position.set(x, pose.y, z);
    m.root.rotation.set(-Math.atan(pose.along), heading, Math.atan(pose.across));
  }
  function placeSafety(dist) {
    if (!safety) return; // qualifying has none
    safety.root.setEnabled(dist !== null);
    if (dist === null) return;
    const S = track.surface.samples, p = S[Math.round((((dist % race.length) + race.length) % race.length) / race.length * S.length) % S.length];
    place(safety, p.x, p.z, Math.atan2(p.tx, p.tz));
    safety.root.flash();
    safety.state = { x: p.x, z: p.z, forward: 24 }; // for its engine sound
  }
  const clock = (t) => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : 'no time');
  function results() {
    shown = true;
    const list = race.standings();
    if (quali) order = list.map((c) => c.name);
    if (quali) qualiPos = order.indexOf('You') + 1;
    $('resultText').textContent = [quali ? 'QUALIFYING CLASSIFICATION' : 'RACE CLASSIFICATION',
      ...list.map((c, i) => `${i + 1}. ${c.name}  ${quali ? clock(c.best) : `${c.finished ? clock(c.finished + c.penalty) : 'running'} · ${Math.max(0, c.lapNo)} laps · best ${clock(c.best)}`}${c.penalty ? ` (+${c.penalty}s)` : ''}`),
      quali ? `You start P${qualiPos}` : `Your qualifying: ${qualiPos ? `P${qualiPos}` : 'none'} · incidents ${race.control.events.filter((e) => e.incident).length}`].join('\n');
    $('toRace').hidden = !quali;
    $('results').hidden = false;
  }
  function draw(dt) {
    race.rivals.forEach((c, k) => {
      const m = models[k], s = c.state;
      place(m, s.x, s.z, s.heading);
      if (!m.root.flap || m.root.flap.isDisposed()) m.root.flap = m.root.getDescendants(false).find((n) => n.name === 'rearFlap');
      const flap = m.root.flap;
      if (flap) flap.position.y = c.unit.open * 0.07; // DRS flap lifts
      for (const w of m.wheels) {
        w.spin.rotation.x += (s.forward * dt) / CAR.wheelRadius;
        if (w.front) w.pivot.rotation.y = s.steer * spec.maxSteer;
      }
    });
  }
  function panel() {
    const order = race.standings(), you = race.you, quali = race.quali;
    const status = race.countdown > 0 ? 'On the grid' : you.finished ? `Finished P${order.indexOf(you) + 1}` : 'Racing';
        if (quali) {
      $('race').textContent = [`QUALIFYING ${clock(Math.max(0.01, race.quali - race.time))}${you.invalid ? ' · lap invalid' : ''}`, ...order.map((c, i) => `${i + 1}. ${c.name}  ${clock(c.best)}`)].join('\n');
      return;
    }
    $('race').textContent = [`P${order.indexOf(you) + 1}/${order.length} · Lap ${race.lapOf(you)}/${race.laps}`, `${status} · ${race.rivals.filter((c) => !c.finished).length} rivals running`,
      ...order.map((c, i) => `${i + 1}. ${c.name}  ${c.finished ? `${c.finished.toFixed(1)}s` : `L${race.lapOf(c)}`}`)].join('\n');
  }

  ['aiOn', 'aiCount', 'aiLevel', 'aiLaps'].forEach((id) => $(id).addEventListener('change', () => { dirty = true; order = null; qualiPos = 0; }));
  $('toRace').addEventListener('click', () => { $('aiOn').checked = true; quali = false; dirty = true; $('results').hidden = true; });
  $('closeResults').addEventListener('click', () => { $('results').hidden = true; });
  $('qualiBtn').addEventListener('click', () => { quali = true; dirty = true; });
  document.addEventListener('click', (e) => { if (e.target.id === 'start' && quali) { quali = false; dirty = true; } });
  $('restart').addEventListener('click', () => { dirty = true; });

  return {
    setTrack(spawn, surface) { clear(); track = { spawn, surface }; dirty = true; order = null; qualiPos = 0; },
    setCar(carDef, carSpec) { def = carDef; spec = carSpec; dirty = true; },
    // True when the next prepare() will build rival cars.
    get pending() { return !!(dirty && track?.surface.samples && def && (quali || $('aiOn').checked)); },
    // True when a new race was just set up (the caller resets cameras and damage).
    prepare: () => (dirty && track && def ? begin() : false),
    get holding() { return !!race && race.countdown > 0; },
    get core() { return race; },
    get models() { return models; },
    get safetyState() { return safety?.root.isEnabled() ? safety.state : null; },
    place, placeSafety,
    get results() { return results; },
    update(dt, grip) {
      if (!race) return;
      race.update(dt, grip, { sim: $('drsRules').value === 'simulation', wet: hybrid.wet });
      draw(dt);
      const ctl = race.control;
      controller.state.cap = ctl.cap(race.you);
      placeSafety(ctl.flag === 'sc' ? ctl.sc : null);
      // Gaining places under a flag costs the player 5 s.
      const rank = race.standings().indexOf(race.you);
      if (ctl.cap(race.you) !== undefined && rank < passed && ctl.who !== race.you && !(ctl.who?.speed < 8)) { race.you.penalty += 5; ctl.events.push({ time: race.time, text: 'Penalty: passed under race control' }); }
      passed = rank;
      if (race.over && !shown) results();
      const c = race.countdown;
      $('count').textContent = c > 0.5 ? '●'.repeat(Math.min(3, 4 - Math.ceil(c - 0.5))) : c > -1 ? 'GO' : '';
      if ((hud -= dt) <= 0) { hud = 0.25; panel(); }
    },
    // Returns true if a race is running: reset then keeps your place in it.
    prepareReset() {
      if (race) controller.setTrack(race.countdown > 0 ? race.grid : race.recovery(), track.surface);
      return !!race;
    },
  };
}
