// Arcade physics model (not a rigid-body simulation). No Babylon code here,
// so Rapier can replace step() later.
import { CAR as DEFAULT_CAR, SPAWN, SURFACE } from './config.js';

export const createState = (spawn = SPAWN) => ({ ...spawn, vx: 0, vz: 0, steer: 0, forward: 0 });
export const resetState = (s, spawn) => Object.assign(s, createState(spawn));

const toward = (value, target, amount) =>
  value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);

export function step(s, input, dt, CAR = DEFAULT_CAR, track = SURFACE) {
  const offRoad = track.offRoad ? track.offRoad(s) : Math.abs(s.x) > track.halfWidth;
  const surface = (offRoad ? CAR.offRoadGrip : 1) * (s.grip ?? 1); // grip: weather and tyres
  s.steer = toward(s.steer, input.steer, (input.steer ? CAR.steerRate : CAR.steerReturn) * dt);

  let sin = Math.sin(s.heading), cos = Math.cos(s.heading);
  const speed = s.vx * sin + s.vz * cos;
  const slope = track.pose?.(s.x, s.z, s.heading);
  const banking = slope ? Math.max(-4, Math.min(4, -slope.across * 9.81 * Math.sign(s.steer))) : 0;
  const yawWanted = speed * Math.tan(s.steer * CAR.maxSteer + (speed > 1 ? CAR.pull || 0 : 0)) / CAR.wheelbase;
  const yawMax = (CAR.cornering * surface * (s.downforce ?? 1) + banking) * (input.handbrake ? 1.6 : 1) / Math.max(Math.abs(speed), 1);
  s.heading += Math.max(-yawMax, Math.min(yawMax, yawWanted)) * dt;

  // Split velocity into forward and sideways parts of the new heading.
  sin = Math.sin(s.heading); cos = Math.cos(s.heading);
  let f = s.vx * sin + s.vz * cos;
  let side = s.vx * cos - s.vz * sin;

  if (input.throttle && !(f >= s.cap)) { // no drive above the race-control limit
    if (f < -0.3) f = toward(f, 0, CAR.brake * surface * dt);
    else f += CAR.engine * surface * Math.max(0, 1 - (f / CAR.maxSpeed) ** 2) * dt + (s.boost || 0) * surface * dt; // boost: ERS
  }
  if (input.brake) {
    if (f > 0.3) f = toward(f, 0, CAR.brake * surface * dt);
    else if (!input.throttle) f = Math.max(f - CAR.reverse * dt, -CAR.maxReverse);
  }
  let resist = CAR.rolling + CAR.drag * f * f * (s.dragScale ?? 1); // DRS and slipstream
  if (offRoad) resist += CAR.offRoadDrag * Math.abs(f);
  if (input.handbrake) resist += CAR.handbrakeDecel;
  f = toward(f, 0, resist * dt);
  if (s.cap !== undefined && f > s.cap) f = toward(f, s.cap, 16 * dt); // race-control limiter
  side = toward(side, 0, (input.handbrake ? CAR.handbrakeGrip : CAR.grip) * surface * dt);
  if (!input.throttle && !input.brake && Math.hypot(f, side) < 0.3) f = side = 0;

  // Gravity on hills (a stopped car holds its place).
  if (slope && (f || input.throttle)) f -= 9.81 * slope.along * dt;
  s.forward = f;
  s.vx = f * sin + side * cos;
  s.vz = f * cos - side * sin;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  if (track.contain) return track.contain(s);
  // Rectangular track boundaries stop the car.
  if (s.x < track.minX || s.x > track.maxX) { s.hit = { v: Math.abs(s.vx), x: Math.sign(s.vx), z: 0 }; s.x = Math.max(track.minX, Math.min(track.maxX, s.x)); s.vx = 0; }
  if (s.z < track.minZ || s.z > track.maxZ) { s.hit = { v: Math.abs(s.vz), x: 0, z: Math.sign(s.vz) }; s.z = Math.max(track.minZ, Math.min(track.maxZ, s.z)); s.vz = 0; }
}
