import { loadJson, loadModel } from './loader.js';
import { buildCircuit } from '../scene/circuit.js';
import { createRoad } from '../scene/road.js';
import { loadConfig, apply } from '../track/config.js';
import { attach } from '../track/stands.js';

export function createTrackManager(scene, onLoaded) {
  let unload = () => {};
  let token = 0;

  // Remembers what the builder adds, so unloading removes exactly that.
  function procedural(def) {
    const lists = () => [scene.meshes, scene.materials, scene.textures];
    const before = lists().map((list) => new Set(list));
    let built, failure;
    try { built = def.generator === 'circuit' ? buildCircuit(scene, def) : createRoad(scene, def); } catch (e) { failure = e; }
    const added = lists().map((list, i) => list.filter((item) => !before[i].has(item) && item !== scene.environmentBRDFTexture));
    const dispose = () => added.forEach((items) => items.forEach((item) => item.dispose()));
    if (failure) { dispose(); throw failure; } // no half-built scenery left behind
    return { dispose, built };
  }

  return {
    async load(id, given) {
      const mine = ++token;
      const folder = `assets/tracks/${id}/`;
      const base = given || await loadJson(`${folder}track.json`, { id: 'test-road', name: 'Dusk test road' });
      // An editor draft already carries its unsaved DRS and grandstands.
      const def = given?.draft ? given : await attach(apply(base, await loadConfig(id)));
      const container = await loadModel(folder, def.model, scene);
      if (mine !== token) { container?.dispose(); return; }
      unload();
      unload = () => {};
      let built;
      if (container) {
        container.addAllToScene();
        container.meshes.forEach((m) => { m.receiveShadows = true; });
        unload = () => container.dispose();
      } else ({ dispose: unload, built } = procedural(def));

      const spawn = def.race?.gridPositions?.[0] || def.spawn || {};
      const [x = 0, , z = 0] = spawn.position || [];
      const bounds = (def.collision?.enabled && def.collision.boundaries) || {};
      onLoaded({
        def,
        fallback: !container && !!def.model,
        spawn: built?.spawn || { x, z, heading: (spawn.rotation?.[1] || 0) * Math.PI / 180 },
        surface: built?.surface || {
          halfWidth: (def.width || 14) / 2 + 0.7,
          minX: -900, maxX: 900, minZ: -900, maxZ: 900, ...bounds,
          // Straight roads: stop at the guardrails that are now drawn.
          ...(container ? {} : { minX: -((def.width || 14) / 2 + 4.8), maxX: (def.width || 14) / 2 + 4.8 }),
        },
      });
    },
  };
}
