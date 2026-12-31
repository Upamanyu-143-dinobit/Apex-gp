import { loadJson, loadModel } from './loader.js';
import { createFormulaCar } from '../cars/formulaCar.js';
import { createVehicle } from '../scene/vehicle.js';
import { CAR } from '../vehicle/config.js';
import { applyLivery } from '../cars/livery.js';
import * as team from '../cars/teamCar.js';
const B = window.BABYLON;

// JSON values are relative to the original M3 tuning, so 1 / 800 kg / 500 = unchanged.
export function toSpec(p = {}) {
  const v = (key, base = 1) => (p[key] > 0 ? p[key] : base);
  return { ...CAR,
    engine: CAR.engine * v('acceleration') * (v('power', 500) / 500) * (800 / v('mass', 800)),
    brake: CAR.brake * v('braking'),
    maxSpeed: CAR.maxSpeed * v('maxSpeed', 320) / 320,
    maxSteer: CAR.maxSteer * v('steering'),
    cornering: CAR.cornering * v('grip'),
    grip: CAR.grip * v('grip'),
    drag: CAR.drag * v('drag'),
    wheelbase: v('wheelbase', CAR.wheelbase),
  };
}

// rig = { root, wheels }. It stays alive; only the visuals under it are swapped.
// Built cars are parked (detached and disabled) and reused, never rebuilt: building one blocks
// the main thread and throws away its compiled shaders. All team cars share geometry, so there
// is one per model type ("OG" and GLB) and switching team only swaps materials.
export function createCarManager(scene, rig, onLoaded, beforeUnload = () => {}) {
  const parked = new Map(), defs = new Map();
  let current = null;
  let token = 0;

  function fromModel(container, def) {
    container.addAllToScene();
    const holder = new B.TransformNode('carModel', scene);
    holder.parent = rig.root;
    const t = def.transform || {};
    holder.scaling.setAll(t.scale || 1);
    holder.rotation.fromArray((t.rotation || [0, 0, 0]).map((d) => d * Math.PI / 180));
    holder.position.fromArray(t.offset || [0, 0, 0]);
    container.rootNodes.forEach((node) => { node.parent = holder; });

    rig.root.computeWorldMatrix(true);
    const toLocal = B.Matrix.Invert(rig.root.getWorldMatrix());
    const nodes = holder.getDescendants(false);
    const made = [], wheels = [];
    for (const [key, name] of Object.entries(def.wheels || {})) {
      const node = nodes.find((n) => n.name === name);
      if (!node) continue;
      node.computeWorldMatrix(true);
      const pivot = new B.TransformNode('pivot', scene);
      pivot.parent = rig.root;
      pivot.position = B.Vector3.TransformCoordinates(node.getAbsolutePosition(), toLocal);
      const spin = new B.TransformNode('spin', scene);
      spin.parent = pivot;
      pivot.computeWorldMatrix(true);
      spin.computeWorldMatrix(true);
      node.setParent(spin); // keeps the wheel's authored orientation
      made.push(pivot);
      wheels.push({ pivot, spin, front: key.startsWith('f') });
    }
    return { keep: true, nodes: [holder, ...made], wheels, dispose: () => { made.forEach((n) => n.dispose()); holder.dispose(); container.dispose(); } };
  }

  const keyOf = (def) => (def.builder === 'team' && team.ready() ? `team:${team.og()}`
    : def.builder === 'formula' ? 'formula' : def.model ? `model:${def.id}` : 'vehicle');

  function procedural(def) {
    if (def.builder === 'team' && team.ready()) {
      const car = team.build(scene, def.id, team.chosen(def.id));
      return { keep: true, team: car.root, nodes: [car.root], wheels: car.wheels, animate: car.animate, dispose: car.dispose };
    }
    const visual = def.builder === 'formula' ? createFormulaCar(scene) : createVehicle(scene);
    // The plain test car is not kept: its 'paint' material would shadow the formula car's.
    return { keep: def.builder === 'formula', nodes: [visual.root], wheels: visual.wheels, animate: visual.animate,
      dispose: () => visual.root.dispose(false, true) };
  }

  function park(car) {
    if (!car.keep) { car.dispose(); return; }
    for (const node of car.nodes) { node.setEnabled(false); node.parent = null; }
  }

  function attach(car, def) {
    for (const node of car.nodes) { node.parent = rig.root; node.setEnabled(true); }
    rig.wheels.push(...car.wheels);
    rig.animate = car.animate || null;
    if (car.team) team.repaint(car.team, scene, def.id, team.chosen(def.id));
    if (def.visual?.paint) {
      const paint = scene.getMaterialByName('paint');
      if (paint) paint.albedoColor = B.Color3.FromHexString(def.visual.paint).toLinearSpace();
    }
    if (def.builder === 'formula') applyLivery(scene);
    // Fresh world matrices so camera attachment points are read correctly.
    [rig.root, ...rig.root.getDescendants(false)].forEach((n) => n.computeWorldMatrix(true));
  }

  async function definition(id) {
    if (defs.has(id)) return defs.get(id);
    const fallback = { id: 'prototype', name: 'Prototype Formula Car' };
    const def = await loadJson(`assets/cars/${id}/car.json`, fallback);
    if (def !== fallback) defs.set(id, def);
    return def;
  }

  return {
    async load(id) {
      const mine = ++token;
      const def = await definition(id);
      await team.preload(scene);
      const ready = parked.get(keyOf(def));
      const container = ready ? null : await loadModel(`assets/cars/${id}/`, def.model, scene);
      if (mine !== token) { container?.dispose(); return; } // a newer choice won
      beforeUnload();
      if (current) park(current);
      rig.wheels.length = 0;
      rig.root.flap = null; // main.js re-finds the DRS flap on the new car
      // A model that failed to load is cached under the fallback builder's key, so it can be retried.
      const key = container || !def.model ? keyOf(def) : null;
      current = ready || (container ? fromModel(container, def) : procedural(def));
      if (!key) current.keep = false;
      else if (current.keep) parked.set(key, current);
      attach(current, def);
      team.badge(def.id);
      onLoaded({ def, spec: toSpec(def.physics), fallback: !container && !ready && !!def.model });
    },
    // Called behind the start-up screen: builds the team car and every livery ahead of time.
    async prepare(selected) {
      await team.preload(scene);
      if (!team.ready()) return;
      const key = `team:${team.og()}`;
      let car = parked.get(key);
      if (!car) {
        car = procedural(team.teams()[0]);
        park(car);
        parked.set(key, car);
      }
      team.warm(scene, car.team);
      const id = car === current && selected();
      if (id && team.has(id)) team.repaint(car.team, scene, id, team.chosen(id));
    },
  };
}
