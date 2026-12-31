// The player's hybrid unit, HUD and buttons.
import { HYBRID } from './config.js';
import { onPress } from '../input/input.js';
import { createUnit, updateHybrid, zonesFor } from './system.js';

export function createHybridManager(controller) {
  const $ = (id) => document.getElementById(id);
  let track = null, hud = 0;
  const api = { unit: createUnit(), params: HYBRID, zones: [], length: 1, wet: 0 };
  const car = { state: controller.state, s: 0, lap: 1 };

  api.toggle = () => { api.unit.on = !api.unit.on; };
  api.cycle = () => { const list = ['harvest', 'balanced', 'deploy']; api.unit.mode = list[(list.indexOf(api.unit.mode) + 1) % 3]; };
  api.drs = () => { if (['available', 'open'].includes(api.unit.status)) api.unit.want = !api.unit.want; };
  api.reset = () => { const { mode, on } = api.unit; api.unit = Object.assign(createUnit(), { mode, on }); };
  api.setCar = (def) => { api.params = { ...HYBRID, ...def.hybrid }; api.reset(); };
  api.setTrack = (def, surface) => {
    track = surface.samples ? surface : null;
    api.zones = [];
    if (track) {
      const S = track.samples, last = S[S.length - 1];
      api.length = last.s + Math.hypot(S[0].x - last.x, S[0].z - last.z);
      api.zones = zonesFor(S, api.length, def.drs);
    }
    api.reset();
  };
  onPress($('ersBtn'), api.toggle);
  onPress($('modeBtn'), api.cycle);
  onPress($('drsBtn'), api.drs);

  api.update = (dt, input, race, wet) => {
    api.wet = wet;
    const state = controller.state, u = api.unit;
    let curve = 0;
    if (track) {
      const i = Math.round(track.progress(state.x, state.z) * track.samples.length) % track.samples.length;
      car.s = track.samples[i].s;
      curve = track.samples[i].curve;
    }
    car.lap = race ? race.lapOf(race.you) : 1;
    if (race?.you.finished) { state.boost = 0; state.dragScale = state.downforce = 1; return; }
    updateHybrid(u, car, input, {
      length: api.length, zones: api.zones, others: race ? race.rivals : [], racing: !!race,
      sim: $('drsRules').value === 'simulation', wet, curve, safe: !(track?.offRoad(state)) && (!race || race.control.flag === 'green'),
    }, api.params, dt);

    if ((hud -= dt) > 0) return;
    hud = 0.15;
    $('battery').value = u.charge;
    $('ersText').textContent = !u.on ? 'ERS OFF' : !u.charge ? 'EMPTY' : { deploying: 'DEPLOYING', recovering: 'HARVESTING' }[u.flow] || '';
    $('drsText').textContent = `${api.zones.length ? `DRS ${u.status}` : ''}${u.zone >= 0 ? ` · zone ${u.zone + 1}` : u.eligible ? ' · detected' : ''}${u.tow > 0.05 ? ` · tow ${Math.round(u.tow * 100)}%` : ''}`;
    $('modeBtn').textContent = u.mode;
    $('ersBtn').classList.toggle('selected', u.on);
    $('drsBtn').classList.toggle('selected', u.status === 'open');
    $('ersBtn').dataset.state = u.on ? u.flow : 'off';
    $('ersBtn').setAttribute('aria-pressed', u.on);
    $('drsBtn').dataset.state = u.status;
    $('drsBtn').setAttribute('aria-pressed', u.status === 'open');
    $('drsBtn').disabled = !['available', 'open'].includes(u.status);
  };
  return api;
}
