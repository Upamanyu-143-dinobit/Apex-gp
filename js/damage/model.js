// Pure damage rules (no Babylon). Each value runs from 0 (perfect) to 1 (destroyed).
export const PARTS = { frontWing: 'Front wing', rearWing: 'Rear wing', suspension: 'Suspension', wheels: 'Wheels', steering: 'Steering', chassis: 'Chassis' };
export const RULES = { minSpeed: 4, fullSpeed: 34, release: 0.5 }; // m/s into the obstacle, seconds

// Central switch for collision damage and its handling penalties.
export const config = { vehicleDamageEnabled: true };

export function createDamageModel() {
  const m = { parts: {}, side: 1, contact: 0 };
  m.reset = () => { for (const k in PARTS) m.parts[k] = 0; m.contact = 0; };
  const add = (k, v) => { m.parts[k] = Math.min(1, m.parts[k] + v); };
  // forward/right: unit direction from the car towards what it hit.
  // Returns true when damage was added. Continuous contact counts once.
  m.impact = (speed, forward, right) => {
    const fresh = m.contact <= 0;
    m.contact = RULES.release;
    if (!config.vehicleDamageEnabled) return false;
    if (!fresh || speed < RULES.minSpeed) return false;
    const s = Math.min(1, (speed - RULES.minSpeed) / (RULES.fullSpeed - RULES.minSpeed));
    m.side = right < 0 ? -1 : 1;
    if (forward > 0.4) add('frontWing', 1.3 * s * forward);
    if (forward < -0.4) add('rearWing', 1.3 * s * -forward);
    const lateral = Math.abs(right);
    add('wheels', s * lateral);
    add('suspension', s * (0.3 + 0.6 * lateral));
    add('steering', s * (0.15 + 0.5 * lateral));
    add('chassis', s * s * 0.8);
    return true;
  };
  m.tick = (dt) => { m.contact -= dt; };
  // Undamaged, this returns the same handling numbers as the input.
  m.apply = (spec) => {
    if (!config.vehicleDamageEnabled) return { ...spec, pull: 0 };
    const p = m.parts;
    return { ...spec,
      maxSteer: spec.maxSteer * (1 - 0.25 * p.frontWing),
      steerRate: spec.steerRate * (1 - 0.6 * p.steering),
      cornering: spec.cornering * (1 - 0.25 * p.frontWing - 0.15 * p.suspension - 0.15 * p.wheels),
      grip: spec.grip * (1 - 0.45 * p.rearWing - 0.15 * p.suspension - 0.1 * p.wheels),
      rolling: spec.rolling + 3 * p.wheels,
      engine: spec.engine * (1 - 0.45 * p.chassis),
      maxSpeed: spec.maxSpeed * (1 - 0.3 * p.chassis),
      pull: m.side * (0.035 * p.steering + 0.02 * p.suspension),
    };
  };
  m.reset();
  return m;
}
