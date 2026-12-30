// Procedural racing audio. Web Audio nodes are created only after a user gesture,
// so browsers that block autoplay remain silent until the player interacts.
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const GEAR_LIMITS = [60, 105, 150, 200, 245];

export function createAudioManager(camera, carRoot) {
  let context = null, master = null, engineGain = null, intakeGain = null;
  let engineFilter = null, engineA = null, engineB = null, intakeFilter = null;
  let ambienceGain = null, brakeGain = null, skidGain = null, brakeFilter = null, skidFilter = null;
  let enginePanner = null, ambienceSource = null, noiseBuffer = null;
  let lastGear = 0, lastHit = null, unlocked = false, volume = 0.7;

  const set = (param, value, time = 0.06) => {
    if (!param || !context) return;
    param.setTargetAtTime(Math.max(0, value), context.currentTime, time);
  };
  const noise = (seconds = 2) => {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.65;
    return buffer;
  };
  const makeNoiseVoice = (filterType, frequency, q = 0.7) => {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { source, filter, gain };
  };
  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    context = new Audio();
    master = context.createGain();
    master.gain.value = volume;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 12;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    master.connect(limiter).connect(context.destination);

    enginePanner = context.createPanner();
    enginePanner.panningModel = 'HRTF';
    enginePanner.distanceModel = 'inverse';
    enginePanner.refDistance = 2;
    enginePanner.maxDistance = 90;
    enginePanner.rolloffFactor = 0.65;
    engineGain = context.createGain(); engineGain.gain.value = 0.001;
    engineFilter = context.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 900;
    engineA = context.createOscillator(); engineA.type = 'sawtooth';
    engineB = context.createOscillator(); engineB.type = 'triangle';
    const sub = context.createGain(); sub.gain.value = 0.24;
    engineA.connect(engineFilter); engineB.connect(sub).connect(engineFilter);
    engineFilter.connect(engineGain).connect(enginePanner).connect(master);
    engineA.start(); engineB.start();
    noiseBuffer = noise(2.5);
    const intake = makeNoiseVoice('bandpass', 1300, 0.55);
    intakeGain = intake.gain; intakeFilter = intake.filter;

    const ambient = makeNoiseVoice('lowpass', 260, 0.35);
    ambienceGain = ambient.gain;
    const brake = makeNoiseVoice('bandpass', 1900, 0.8);
    brakeGain = brake.gain; brakeFilter = brake.filter;
    const skid = makeNoiseVoice('bandpass', 850, 0.55);
    skidGain = skid.gain; skidFilter = skid.filter;
    unlocked = true;
    return true;
  }
  function unlock() {
    try {
      if (!context && !init()) return;
      if (context.state !== 'running') context.resume();
    } catch (error) { console.warn('Audio could not be initialized:', error); }
  }
  // Any deliberate input can unlock audio; no sound is started before interaction.
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);

  function oneShot({ frequency = 180, endFrequency = frequency, duration = 0.12, type = 'sine', gain = 0.08, filter = 1800 }) {
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const amp = context.createGain();
    const lp = context.createBiquadFilter();
    osc.type = type; osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFrequency), now + duration);
    lp.type = 'lowpass'; lp.frequency.value = filter;
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(lp).connect(amp).connect(master);
    osc.start(now); osc.stop(now + duration + 0.02);
    osc.onended = () => { osc.disconnect(); lp.disconnect(); amp.disconnect(); };
  }
  function shiftSound(up) {
    oneShot({ frequency: up ? 165 : 115, endFrequency: up ? 72 : 52, duration: 0.16, type: 'sawtooth', gain: 0.075, filter: 850 });
    oneShot({ frequency: 720, endFrequency: 310, duration: 0.055, type: 'square', gain: 0.018, filter: 1200 });
  }
  function collisionSound(impact) {
    const strength = clamp((impact?.v || 8) / 28, 0.2, 1);
    oneShot({ frequency: 95 + strength * 35, endFrequency: 38, duration: 0.24, type: 'triangle', gain: 0.13 * strength, filter: 420 });
    oneShot({ frequency: 520, endFrequency: 95, duration: 0.09, type: 'square', gain: 0.035 * strength, filter: 900 });
  }
  function updateListener() {
    if (!context || !camera) return;
    const listener = context.listener;
    const pos = camera.globalPosition || camera.position;
    const forward = camera.getForwardRay?.().direction;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(pos.x, context.currentTime, 0.08);
      listener.positionY.setTargetAtTime(pos.y, context.currentTime, 0.08);
      listener.positionZ.setTargetAtTime(pos.z, context.currentTime, 0.08);
      if (forward) {
        listener.forwardX.setTargetAtTime(forward.x, context.currentTime, 0.08);
        listener.forwardY.setTargetAtTime(forward.y, context.currentTime, 0.08);
        listener.forwardZ.setTargetAtTime(forward.z, context.currentTime, 0.08);
        listener.upX.setValueAtTime(0, context.currentTime);
        listener.upY.setValueAtTime(1, context.currentTime);
        listener.upZ.setValueAtTime(0, context.currentTime);
      }
    } else if (listener.setPosition) listener.setPosition(pos.x, pos.y, pos.z);
    if (enginePanner && carRoot) {
      const p = carRoot.getAbsolutePosition();
      if (enginePanner.positionX) {
        enginePanner.positionX.setTargetAtTime(p.x, context.currentTime, 0.06);
        enginePanner.positionY.setTargetAtTime(p.y + 0.5, context.currentTime, 0.06);
        enginePanner.positionZ.setTargetAtTime(p.z, context.currentTime, 0.06);
      } else enginePanner.setPosition(p.x, p.y + 0.5, p.z);
    }
  }
  function setVolume(value) {
    volume = clamp(Number(value), 0, 1);
    if (master && context) set(master.gain, volume, 0.04);
  }
  function update(state, input, dt) {
    if (!context || !unlocked || context.state !== 'running') return;
    const speed = Math.hypot(state.vx, state.vz);
    const kmh = speed * 3.6;
    const index = GEAR_LIMITS.findIndex((limit) => kmh < limit);
    const gear = state.forward < -0.3 ? -1 : kmh < 1 ? 0 : (index < 0 ? GEAR_LIMITS.length : index + 1);
    const safeGear = Math.max(1, gear);
    const low = safeGear > 1 ? GEAR_LIMITS[safeGear - 2] : 0;
    const high = GEAR_LIMITS[safeGear - 1] || 300;
    const revs = gear < 0 ? 0.18 : clamp((kmh - low) / (high - low));
    const rpm = 4000 + revs * 8000;
    const throttle = input.throttle ? 1 : 0;
    const rpmHz = 34 + (rpm / 12000) * 155;
    set(engineA?.frequency, rpmHz, 0.045);
    set(engineB?.frequency, rpmHz * 2.01, 0.045);
    set(engineFilter?.frequency, 520 + rpm * 0.17 + throttle * 500, 0.08);
    set(engineGain?.gain, 0.025 + throttle * 0.075 + revs * 0.025, 0.07);
    set(intakeGain?.gain, throttle * (0.012 + revs * 0.025), 0.09);
    set(intakeFilter?.frequency, 650 + rpm * 0.12, 0.1);
    set(ambienceGain?.gain, 0.012 + clamp(speed / 90) * 0.014, 0.18);

    const braking = input.brake || input.handbrake;
    set(brakeGain?.gain, braking ? clamp(speed / 40) * (input.handbrake ? 0.085 : 0.045) : 0, 0.07);
    set(brakeFilter?.frequency, input.handbrake ? 1250 : 1900, 0.1);
    const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
    const lateral = state.vx * cos - state.vz * sin;
    const slip = clamp((Math.abs(lateral) - 1.2) / 9) * clamp(speed / 14);
    const steerLoad = clamp(Math.abs(state.steer) * speed / 35);
    const skid = Math.max(slip, braking && input.handbrake ? steerLoad * 0.65 : 0);
    set(skidGain?.gain, skid * 0.105, 0.09);
    set(skidFilter?.frequency, 500 + skid * 1150, 0.12);

    if (gear > 0 && lastGear > 0 && gear !== lastGear) shiftSound(gear > lastGear);
    if (gear > 0) lastGear = gear;
    if (state.hit && state.hit !== lastHit) collisionSound(state.hit);
    lastHit = state.hit || null;
    updateListener();
  }
  return { update, unlock, setVolume, get supported() { return !!(window.AudioContext || window.webkitAudioContext); } };
}
