// Defaults. A car.json "hybrid" object overrides any of these.
export const HYBRID = {
  capacity: 4000,   // kJ
  deployKw: 120,    // maximum electrical power
  brakeKw: 200,     // recovery under braking
  coastKw: 30,      // recovery off throttle
  mass: 800,        // kg, turns power into acceleration
  drsDragCut: 0.3, drsGripLoss: 0.12,
  towStrength: 0.35, towRange: 45, towWidth: 3,
};
export const MODES = { harvest: { deploy: 0.2, recover: 1.4 }, balanced: { deploy: 0.65, recover: 1 }, deploy: { deploy: 1, recover: 0.8 } };
