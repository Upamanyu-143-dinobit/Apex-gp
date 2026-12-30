// Snapshot recording of every car at 20 Hz, with interpolation for playback. No graphics.
export const HEAD = 12, PER = 11; // header values, values per car
export function createRecorder(maxFrames = 36000) { // 30 minutes
  const r = { frames: [], names: [], events: [], wait: 0, time: 0 };
  r.reset = (names) => { r.frames = []; r.names = names; r.events = []; r.wait = r.time = 0; };
  // head: [cloud, rain, wet, safety car distance or NaN, ...6 damage values]
  r.add = (dt, head, cars) => {
    r.time += dt;
    if ((r.wait -= dt) > 0) return;
    r.wait += 0.05;
    const f = new Float32Array(HEAD + cars.length * PER);
    f[0] = r.time;
    f.set(head, 1);
    cars.forEach((c, i) => f.set(c, HEAD + i * PER)); // x z heading vx vz forward steer drs battery pedals mode
    r.frames.push(f);
    if (r.frames.length > maxFrames) r.frames.shift();
  };
  r.start = () => r.frames[0]?.[0] || 0;
  r.end = () => r.frames.at(-1)?.[0] || 0;
  r.sample = (t, out) => {
    let lo = 0, hi = r.frames.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (r.frames[mid][0] <= t) lo = mid; else hi = mid - 1; }
    const a = r.frames[lo], b = r.frames[Math.min(lo + 1, r.frames.length - 1)];
    const k = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
    out.length = a.length;
    for (let i = 0; i < a.length; i++) {
      const turn = i >= HEAD && (i - HEAD) % PER === 2;
      const d = turn ? Math.atan2(Math.sin(b[i] - a[i]), Math.cos(b[i] - a[i])) : b[i] - a[i];
      out[i] = Number.isNaN(a[i]) || Number.isNaN(b[i]) ? a[i] : a[i] + d * k;
    }
    return out;
  };
  return r;
}
