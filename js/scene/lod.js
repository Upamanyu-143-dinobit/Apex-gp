// Level of detail: swaps tree models and hides small car parts by distance from the camera.
const FAR = { low: { trees: 80, parts: 30 }, medium: { trees: 160, parts: 55 }, high: { trees: 280, parts: 100 } };

export function createLod(scene, camera) {
  let wait = 0;
  return (dt, quality) => {
    if ((wait -= dt) > 0) return;
    wait = 0.25;
    const eye = camera.globalPosition, range = FAR[quality] || FAR.medium;
    for (const mesh of scene.meshes) {
      const m = mesh.metadata;
      if (m?.lod) mesh.setEnabled((Math.hypot(m.lod.x - eye.x, m.lod.z - eye.z) < range.trees) === m.lod.near);
      else if (m?.fine) {
        const p = mesh.getAbsolutePosition();
        mesh.setEnabled(Math.hypot(p.x - eye.x, p.z - eye.z) < range.parts);
      }
    }
  };
}
