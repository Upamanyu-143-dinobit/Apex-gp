// Synthesised racing audio: no sound files, so nothing to download and no audible loop points.
import { gearState } from '../ui/hud.js';

export function createSynth(ctx) {
  const node = (type, props = {}) => {
    const n = ctx[`create${type}`]();
    for (const [k, v] of Object.entries(props)) if (n[k]?.setValueAtTime) n[k].value = v; else n[k] = v;
    return n;
  };
  const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n.at(-1); };
  const set = (param, value, time = 0.05) => param.setTargetAtTime(value, ctx.currentTime, time);

  const limiter = node('DynamicsCompressor', { threshold: -12, ratio: 8 });
  const master = node('Gain');
  chain(master, limiter, ctx.destination);
  const bus = { engine: node('Gain'), effects: node('Gain'), ambience: node('Gain') };
  Object.values(bus).forEach((b) => b.connect(master));

  const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });
  const hiss = (type, frequency, Q, out) => { // a filtered noise layer with its own volume
    const src = node('BufferSource', { buffer: noise, loop: true });
    const filter = node('BiquadFilter', { type, frequency, Q });
    const gain = node('Gain', { gain: 0 });
    chain(src, filter, gain, out);
    src.start(0, Math.random() * 5);
    return { gain, filter };
  };

  function motor(out) { // firing frequency plus a half-order growl and an overtone
    const filter = node('BiquadFilter', { type: 'lowpass', frequency: 800, Q: 2 });
    const gain = node('Gain', { gain: 0 });
    chain(filter, gain, out);
    const parts = [['sawtooth', 1, 0.5], ['square', 0.5, 0.25], ['sawtooth', 2.01, 0.2]].map(([type, ratio, level]) => {
      const osc = node('Oscillator', { type });
      chain(osc, node('Gain', { gain: level }), filter);
      osc.start();
      return { osc, ratio };
    });
    return {
      set(rpm, load, level, pitch = 1) {
        for (const p of parts) set(p.osc.frequency, (rpm / 20) * p.ratio * pitch, 0.03);
        set(filter.frequency, 500 + rpm * (0.12 + load * 0.28));
        set(gain.gain, level);
      },
      gain,
    };
  }

  const player = motor(bus.engine);
  const fx = {
    skid: hiss('bandpass', 1100, 5, bus.effects), brake: hiss('bandpass', 3200, 8, bus.effects),
    road: hiss('lowpass', 300, 0.7, bus.effects), wind: hiss('bandpass', 900, 0.5, bus.ambience),
    rain: hiss('highpass', 2500, 0.5, bus.ambience), crowd: hiss('bandpass', 480, 1.5, bus.ambience),
  };
  // Up to three nearest rivals, positioned around the listener.
  const rivals = [0, 1, 2].map(() => {
    const panner = node('Panner', { panningModel: 'equalpower', refDistance: 6, rolloffFactor: 1.3 });
    panner.connect(bus.engine);
    return { motor: motor(panner), panner, last: 0 };
  });

  let gear = 0, shiftUntil = 0, hitAt = -1, time = 0;
  function burst(frequency, level, length) { // one-shot: impacts and gear shifts
    const src = node('BufferSource', { buffer: noise });
    const gain = node('Gain', { gain: level });
    chain(src, node('BiquadFilter', { type: 'lowpass', frequency }), gain, bus.effects);
    gain.gain.setTargetAtTime(0, ctx.currentTime, length / 3);
    src.start(0, Math.random() * 4);
    src.stop(ctx.currentTime + length * 2);
  }

  // Three pooled emitters follow the nearest grandstands.
  const stands = [0, 1, 2].map((i) => {
    const panner = node('Panner', { panningModel: 'equalpower', refDistance: 18, rolloffFactor: 1.4 });
    panner.connect(bus.ambience);
    return { panner, low: hiss('bandpass', 430 + i * 90, 1.3, panner), high: hiss('bandpass', 1200 + i * 230, 1.6, panner) };
  });
  function crowd(list, excitement) {
    stands.forEach((e, i) => {
      const c = list[i];
      if (c) { set(e.panner.positionX, c.x, 0.15); set(e.panner.positionZ, -c.z, 0.15); }
      const swell = 1 + 0.3 * Math.sin(time * (0.6 + i * 0.17)) * Math.sin(time * (0.21 + i * 0.05));
      set(e.low.gain.gain, c ? (0.1 + excitement * 0.35) * c.size * swell : 0, 0.6);
      set(e.high.gain.gain, c ? Math.max(0, excitement - 0.3) * 0.4 * c.size * (2 - swell) : 0, 0.5);
    });
  }

  const played = {};
  const CUES = { drsOn: [0.3, 660, 990], drsOff: [0.3, 700, 440], scrape: [0.12, 6000, 0.12], kerb: [0.07, 260, 0.3], gravel: [0.09, 1400, 0.16] };
  function cue(name) {
    const [gap, a, b] = CUES[name], now = ctx.currentTime;
    if (now - (played[name] ?? -1) < gap) return;
    played[name] = now;
    if (!name.startsWith('drs')) return burst(a, b, gap);
    const osc = node('Oscillator', { frequency: a }), gain = node('Gain', { gain: 0.08 });
    chain(osc, gain, bus.effects);
    osc.frequency.linearRampToValueAtTime(b, now + 0.12);
    gain.gain.setTargetAtTime(0, now + 0.08, 0.04);
    osc.start(); osc.stop(now + 0.25);
  }

  return {
    cue, crowd,
    volume(name, v) { set((name === 'master' ? master : bus[name]).gain, v); },
    update(dt, s) {
      time += dt;
      const speed = Math.abs(s.forward), box = gearState(speed * 3.6);
      const rpm = speed < 1 ? (s.throttle ? 9000 : 4000) : box.rpm;
      if (box.gear !== gear && speed > 3) { shiftUntil = time + 0.09; burst(1800, 0.25, 0.06); }
      gear = box.gear;
      const load = s.throttle ? 1 : 0;
      player.set(rpm, load, time < shiftUntil ? 0.08 : 0.25 + load * 0.3);
      const slide = Math.min(1, Math.abs(s.side) / 5 + (s.handbrake && speed > 8 ? 0.6 : 0) + (s.brake && speed > 55 ? 0.15 : 0));
      set(fx.skid.gain.gain, speed > 4 ? slide * 0.5 : 0);
      set(fx.skid.filter.frequency, 900 + slide * 500 + Math.sin(time * 13) * 80);
      set(fx.brake.gain.gain, s.brake && s.forward > 5 ? Math.min(0.18, speed / 300) : 0);
      set(fx.road.gain.gain, Math.min(1, speed / 80) * (s.offRoad ? 1.2 : 0.3));
      set(fx.wind.gain.gain, (speed / 90) ** 2 * 0.5, 0.2);
      set(fx.rain.gain.gain, s.rain * 0.12, 0.5);
      set(fx.crowd.gain.gain, 0.015, 0.6); // distant bed
      if (s.hit > 1.5 && time - hitAt > 0.3) { hitAt = time; burst(700 + s.hit * 60, Math.min(1, s.hit / 18), 0.1 + s.hit / 60); }
    },
    // list: { x: metres to the right, z: metres ahead, speed }
    nearby(list, dt) {
      const near = [...list].sort((a, b) => a.x * a.x + a.z * a.z - b.x * b.x - b.z * b.z);
      rivals.forEach((r, i) => {
        const car = near[i];
        if (!car) return set(r.motor.gain.gain, 0);
        const d = Math.hypot(car.x, car.z);
        const doppler = r.last && dt ? 340 / (340 + Math.max(-90, Math.min(90, (d - r.last) / dt))) : 1;
        r.last = d;
        set(r.panner.positionX, car.x, 0.05);
        set(r.panner.positionZ, -car.z, 0.05);
        r.motor.set(gearState(car.speed * 3.6).rpm, 1, 0.2, doppler);
      });
    },
  };
}
