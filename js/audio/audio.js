// Connects the synth to the game. Browsers only allow sound after a tap or key press.
import { createSynth } from './engine.js';
const SLIDERS = { volMaster: 'master', volEngine: 'engine', volEffects: 'effects', volAmbience: 'ambience' };

export function createAudio() {
  let ctx = null, synth = null;
  const $ = (id) => document.getElementById(id);
  const volumes = () => synth && Object.entries(SLIDERS).forEach(([id, name]) => synth.volume(name, Number($(id).value)));
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) { ctx = new AC(); synth = createSynth(ctx); volumes(); }
    if (ctx.state === 'suspended' && !document.body.classList.contains('menu')) ctx.resume();
  }
  addEventListener('pointerup', unlock);
  addEventListener('keydown', unlock);
  Object.keys(SLIDERS).forEach((id) => $(id).addEventListener('input', volumes));
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); });

  return {
    cue(name) { if (ctx?.state === 'running') synth.cue(name); },
    pause() { if (ctx?.state === 'running') ctx.suspend(); },
    // state: physics-style car state; cars: rival states; camera: the listener.
    update(dt, state, input, { crowd, rain = 0, offRoad = false, cars = [], camera }) {
      if (!synth) return;
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
      synth.update(dt, {
        forward: state.forward, side: (state.vx || 0) * Math.cos(state.heading || 0) - (state.vz || 0) * Math.sin(state.heading || 0),
        throttle: input.throttle, brake: input.brake, handbrake: input.handbrake, hit: state.hit?.v || 0, rain, offRoad,
      });
      const yaw = Math.atan2(camera.target.x - camera.position.x, camera.target.z - camera.position.z);
      synth.crowd((crowd?.stands || []).map((c) => {
        const dx = c.x - camera.position.x, dz = c.z - camera.position.z;
        return { x: dx * Math.cos(yaw) - dz * Math.sin(yaw), z: dx * Math.sin(yaw) + dz * Math.cos(yaw), size: c.size };
      }), crowd?.excitement || 0);
      synth.nearby(cars.map((c) => {
        const dx = c.x - camera.position.x, dz = c.z - camera.position.z;
        return { x: dx * Math.cos(yaw) - dz * Math.sin(yaw), z: dx * Math.sin(yaw) + dz * Math.cos(yaw), speed: Math.abs(c.forward) };
      }), dt);
    },
  };
}
