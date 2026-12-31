import { createDamageModel, config } from './model.js';

const MAX_DEBRIS = 12;

export function createDamageManager(car, controller) {
  const model = createDamageModel();
  let spec = null;
  const debris = [];
  const find = (name) => car.root.getDescendants(false).find((n) => n.name === name);

  // Leaves copies of a part on the track (shared geometry) and hides the original.
  function detach(node) {
    if (!node || !node.isEnabled(false)) return;
    const { vx, vz } = controller.state;
    for (const mesh of node.getChildMeshes()) {
      mesh.computeWorldMatrix(true);
      const piece = mesh.clone('debris', mesh.parent);
      piece.setParent(null);
      const height = mesh.getBoundingInfo().boundingBox.minimumWorld.y - car.root.position.y;
      debris.push({ piece, vx: vx * 0.5, vz: vz * 0.5, floor: piece.position.y - Math.max(0, height - 0.03) });
    }
    node.setEnabled(false);
    while (debris.length > MAX_DEBRIS) debris.shift().piece.dispose(true, false);
  }
  function clearDebris() {
    debris.splice(0).forEach((d) => d.piece.dispose(true, false));
  }

  function show() {
    const p = model.parts;
    const wing = (name, broken, lean) => {
      const node = find(name);
      if (!node) return;
      if (broken) detach(node);
      else {
        node.setEnabled(true);
        node.rotation.z = lean;
        node.position.y = -Math.abs(lean);
      }
    };
    const front = model.side < 0 ? ['frontWingL', 'frontWingR'] : ['frontWingR', 'frontWingL'];
    wing(front[0], p.frontWing >= 0.6, p.frontWing * 0.06 * model.side);
    wing(front[1], p.frontWing >= 1, p.frontWing * 0.02 * model.side);
    wing('rearFlap', p.rearWing >= 0.6, p.rearWing * 0.1);
    wing('rearWing', p.rearWing >= 1, p.rearWing * 0.04);
    for (let i = 0; i < 4; i++) { // the struck side sags
      const arms = find(`arms${i}`);
      const hit = (i % 2 ? 1 : -1) === model.side && p.suspension >= 0.3;
      if (arms) arms.position.y = hit ? -0.08 * p.suspension : 0;
      if (arms) arms.rotation.z = hit ? 0.04 * p.suspension * model.side : 0;
    }
    if (spec) controller.setSpec(model.apply(spec));
  }

  const reset = () => { model.reset(); controller.state.hit = null; clearDebris(); show(); };

  // Shows recorded wing damage during a replay without changing the live damage.
  function preview(parts, live) {
    const flip = model.side < 0;
    const set = (name, on) => find(name)?.setEnabled(on);
    set(flip ? 'frontWingL' : 'frontWingR', parts.frontWing < 0.6);
    set(flip ? 'frontWingR' : 'frontWingL', parts.frontWing < 1);
    set('rearFlap', parts.rearWing < 0.6);
    set('rearWing', parts.rearWing < 1);
    debris.forEach((d) => d.piece.setEnabled(live));
  }

  // Turning damage off repairs the car at once; collisions themselves are unchanged.
  const toggle = document.getElementById('damageOn');
  config.vehicleDamageEnabled = toggle.checked;
  toggle.addEventListener('change', () => {
    config.vehicleDamageEnabled = toggle.checked;
    if (!toggle.checked) reset();
  });

  return {
    preview,
    model,
    reset,
    clearDebris, // call before the car model is swapped
    setCar(nextSpec) { spec = nextSpec; reset(); },
    update(dt) {
      const s = controller.state;
      model.tick(dt);
      if (s.hit) {
        const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
        const { v, x, z } = s.hit;
        s.hit = null;
        if (model.impact(v, x * sin + z * cos, x * cos - z * sin)) show();
      }
      // Damaged wheels lean and wobble.
      const bad = model.parts.wheels;
      car.wheels.forEach((w, i) => {
        const side = i % 2 ? 1 : -1;
        w.pivot.rotation.z = side === model.side ? bad * (0.12 * side + 0.07 * Math.sin(w.spin.rotation.x)) : 0;
      });
      for (const d of debris) {
        if (Math.abs(d.vx) + Math.abs(d.vz) > 0.1) {
          d.piece.position.x += d.vx * dt;
          d.piece.position.z += d.vz * dt;
          const slow = Math.exp(-4 * dt);
          d.vx *= slow; d.vz *= slow;
        }
        d.piece.position.y = Math.max(d.floor, d.piece.position.y - 2 * dt);
      }
    },
  };
}
