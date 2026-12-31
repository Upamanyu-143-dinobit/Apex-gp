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
export function createCarManager(scene, rig, onLoaded, beforeUnload = () => {}) {
  let unload = () => {};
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
    const made = [];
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
      rig.wheels.push({ pivot, spin, front: key.startsWith('f') });
    }
    return () => { made.forEach((n) => n.dispose()); holder.dispose(); container.dispose(); };
  }

  function procedural(def) {
    if (def.builder === 'team' && team.ready()) {
      const car = team.build(scene, def.id, team.chosen(def.id));
      car.root.parent = rig.root;
      rig.wheels.push(...car.wheels);
      [rig.root, car.root, ...car.root.getDescendants(false)].forEach((n) => n.computeWorldMatrix(true));
      rig.animate = car.animate;
      return car.dispose;
    }
    const visual = def.builder === 'formula' ? createFormulaCar(scene) : createVehicle(scene);
    visual.root.parent = rig.root;
    rig.wheels.push(...visual.wheels);
    rig.animate = visual.animate;
    // Fresh world matrices so camera attachment points are read correctly.
    [rig.root, visual.root, ...visual.root.getDescendants(false)].forEach((n) => n.computeWorldMatrix(true));
    if (def.visual?.paint) {
      scene.getMaterialByName('paint').albedoColor = B.Color3.FromHexString(def.visual.paint).toLinearSpace();
    }
    if (def.builder === 'formula') applyLivery(scene);
    return () => visual.root.dispose(false, true);
  }

  return {
    async load(id) {
      const mine = ++token;
      const folder = `assets/cars/${id}/`;
      const def = await loadJson(`${folder}car.json`, { id: 'prototype', name: 'Prototype Formula Car' });
      await team.preload(scene);
      const container = await loadModel(folder, def.model, scene);
      if (mine !== token) { container?.dispose(); return; } // a newer choice won
      beforeUnload();
      unload();
      rig.animate = null;
      rig.wheels.length = 0;
      unload = container ? fromModel(container, def) : procedural(def);
      team.badge(def.id);
      onLoaded({ def, spec: toSpec(def.physics), fallback: !container && !!def.model });
    },
  };
}
