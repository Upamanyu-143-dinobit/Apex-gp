// Tuning values. Units: metres, seconds, radians.
export const CAR = {
  engine: 17, brake: 32, reverse: 7, maxSpeed: 90, maxReverse: 12,
  drag: 0.0006, rolling: 0.8, wheelbase: 3.0, wheelRadius: 0.36,
  maxSteer: 0.5, steerRate: 3, steerReturn: 5,
  cornering: 27,        // most sideways acceleration steering can ask for
  grip: 32,             // how fast the tyres cancel sliding
  handbrakeGrip: 6, handbrakeDecel: 9,
  offRoadGrip: 0.45, offRoadDrag: 0.35,
};
export const SPAWN = { x: 0, z: 0, heading: 0 };
export const SURFACE = { halfWidth: 7.7, minX: -900, maxX: 900, minZ: -900, maxZ: 900 };
