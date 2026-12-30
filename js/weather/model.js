// Pure weather and wetness simulation (no Babylon).
export const PRESETS = {
  clear: { label: 'Clear', cloud: 0, rain: 0 },
  cloudy: { label: 'Overcast', cloud: 0.85, rain: 0 },
  light: { label: 'Light rain', cloud: 0.9, rain: 0.35 },
  heavy: { label: 'Heavy rain', cloud: 1, rain: 1 },
};
// Grip at wetness 0, 0.35 and 1. Dry slick = 1 keeps the original handling.
export const TYRES = { Slick: [1, 0.75, 0.52], Intermediate: [0.93, 0.88, 0.7], Wet: [0.87, 0.83, 0.8] };

export function tyreGrip(tyre, wet) {
  const [a, b, c] = TYRES[tyre];
  return wet < 0.35 ? a + (b - a) * (wet / 0.35) : b + (c - b) * ((wet - 0.35) / 0.65);
}

const toward = (v, t, step) => (v < t ? Math.min(t, v + step) : Math.max(t, v - step));

export function createWeatherModel(random = Math.random) {
  let target = PRESETS.clear, timer = 0, time = 0;
  const m = {
    mode: 'clear', tyre: 'Slick', cloud: 0, rain: 0, wet: 0, grip: 1, wind: 0,
    set(mode) { m.mode = mode; timer = 0; if (PRESETS[mode]) target = PRESETS[mode]; },
    update(dt) {
      time += dt;
      if (m.mode === 'dynamic' && (timer -= dt) <= 0) {
        // Step to a neighbouring condition so the weather evolves gradually.
        const order = Object.values(PRESETS);
        const i = order.indexOf(target) + (random() < 0.5 ? -1 : 1);
        target = order[i < 0 ? 1 : i > 3 ? 2 : i];
        timer = 30 + random() * 30;
      }
      m.cloud = toward(m.cloud, target.cloud, 0.08 * dt);
      // Rain waits for enough cloud.
      m.rain = toward(m.rain, m.cloud > 0.6 ? target.rain : 0, 0.07 * dt);
      const limit = Math.min(1, m.rain * 1.6);
      if (m.wet < limit) m.wet = Math.min(limit, m.wet + (0.008 + 0.025 * m.rain) * m.rain * dt);
      else m.wet = toward(m.wet, limit, (m.rain > 0.02 ? 0.002 : 0.007) * dt);
      m.wind = Math.sin(time / 17) * 0.25 + Math.sin(time / 5.3) * 0.08;
      m.grip = toward(m.grip, tyreGrip(m.tyre, m.wet), 0.25 * dt);
    },
    get label() {
      return m.rain > 0.6 ? 'Heavy rain' : m.rain > 0.02 ? 'Light rain' : m.cloud > 0.4 ? 'Overcast' : 'Clear';
    },
  };
  return m;
}
