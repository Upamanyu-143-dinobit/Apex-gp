// Gates must be crossed forwards and in order, so reversing over the line never counts.
export function createLapTimer(checkpoints) {
  const gates = [...checkpoints, 1];
  let last = null, next = 0, time = 0, lap = 0, best = null;
  const state = {
    update(progress, dt) {
      if (lap) time += dt;
      if (last !== null) {
        const moved = (progress - last + 1) % 1;
        const crossed = (gate) => moved > 0 && moved < 0.1 && (gate - last + 1) % 1 <= moved && gate % 1 !== last;
        if (!lap) { if (crossed(1)) { lap = 1; time = 0; next = 0; } }
        else if (crossed(gates[next])) {
          if (++next === gates.length) { best = Math.min(best ?? time, time); lap++; time = 0; next = 0; }
        }
      }
      last = progress;
    },
    get text() {
      const f = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
      return (lap ? `Lap ${lap}  ${f(time)}` : 'Cross the line to start') + (best ? `  Best ${f(best)}` : '');
    },
    get lap() { return lap; },
    get best() { return best; },
  };
  return state;
}
