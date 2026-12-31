import { CAR, SPAWN, SURFACE } from './config.js';
import { createState, resetState, step } from './physics.js';

const STEP = 1 / 120; // fixed step: same handling at any frame rate

export function createController(car) {
  const state = createState();
  let spec = CAR, spawn = SPAWN, surface = SURFACE;
  let pending = 0;
  let spin = 0;
  let px = state.x, pz = state.z, ph = state.heading; // previous physics step
  const sync = () => {
    const a = pending / STEP; // blend between steps to prevent jitter
    car.root.position.set(px + (state.x - px) * a, 0, pz + (state.z - pz) * a);
    car.root.rotation.y = ph + (state.heading - ph) * a;
    const ground = surface.pose?.(car.root.position.x, car.root.position.z, car.root.rotation.y);
    car.root.position.y = ground ? ground.y : 0;
    car.root.rotation.x = ground ? -Math.atan(ground.along) : 0;
    car.root.rotation.z = ground ? Math.atan(ground.across) : 0;
    for (const w of car.wheels) {
      w.spin.rotation.x = spin;
      if (w.front) w.pivot.rotation.y = state.steer * spec.maxSteer;
    }
  };
  return {
    state,
    offRoad: () => !!surface.offRoad?.(state),
    get spec() { return spec; },
    height: (x, z, h) => surface.pose?.(x, z, h).y || 0,
    onKerb: () => !!surface.samples && !surface.offRoad(state) && surface.offRoad({ x: state.x + Math.cos(state.heading) * 1.7, z: state.z - Math.sin(state.heading) * 1.7 }) !== surface.offRoad({ x: state.x - Math.cos(state.heading) * 1.7, z: state.z + Math.sin(state.heading) * 1.7 }),
    setSpec(next) { spec = next; },
    setTrack(nextSpawn, nextSurface) { spawn = nextSpawn; surface = nextSurface; sync(); },
    update(input, dt) {
      pending += dt;
      while (pending >= STEP) {
        ({ x: px, z: pz, heading: ph } = state);
        step(state, input, STEP, spec, surface);
        pending -= STEP;
      }
      spin = (spin + state.forward * dt / CAR.wheelRadius) % (Math.PI * 2);
      sync();
    },
    reset() { resetState(state, spawn); pending = spin = 0; ({ x: px, z: pz, heading: ph } = state); sync(); },
  };
}
