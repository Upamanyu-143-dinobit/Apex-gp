// Level of detail: swaps tree models and hides small car parts by distance from the camera.
const FAR = { performance: { trees: 60, parts: 22 }, low: { trees: 80, parts: 30 }, medium: { trees: 160, parts: 55 }, high: { trees: 220, parts: 80 }, ultra: { trees: 280, parts: 100 } };

export function createLod(scene, camera) {
  let wait = 0, last = '';
  return (dt, quality) => {
    const veg = document.getElementById('vegQ').value;
    if ((wait -= dt) > 0 && veg === last) return;
    last = veg;
    wait = 0.25;
    const eye = camera.globalPosition, range = FAR[quality] || FAR.medium;
    for (const mesh of scene.meshes) {
      const m = mesh.metadata;
      if (m?.lod) {
        // Distances are to the cell centre. Levels 0-2: full, mid, far crown. 't': trunks and bushes. 'g': grass.
        const d = Math.hypot(m.lod.x - eye.x, m.lod.z - eye.z), near = 70 + range.trees * 0.2, mid = 150 + range.trees;
        const level = m.lod.level;
        mesh.setEnabled(m.lod.veg !== veg ? false : level === 'g' ? d < 50 + range.trees * 0.3 : level === 't' ? d < mid : level === (d < near ? 0 : d < mid ? 1 : 2) && (veg !== 'hd' || d < mid * 3));
      }
      else if (m?.city) {
        const d = Math.hypot(m.city.x - eye.x, m.city.z - eye.z), near = 130 + range.trees * 0.5;
        mesh.setEnabled(m.city.near ? d < near : d >= near && d < 900);
      }
      else if (m?.fine) {
        const p = mesh.getAbsolutePosition();
        mesh.setEnabled(Math.hypot(p.x - eye.x, p.z - eye.z) < range.parts);
      }
    }
  };
}
