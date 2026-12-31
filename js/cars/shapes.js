const B = window.BABYLON;
export const V = (x, y, z) => new B.Vector3(x, y, z);

// Smooth surface through rounded cross-sections [z, halfWidth, halfHeight, centreY, x].
// power: 2 = oval, higher = squarer.
export function loft(scene, sections, power = 2.6, sides = 24, open = null) {
  const positions = [], uvs = [], indices = [];
  const curve = (v) => Math.sign(v) * Math.abs(v) ** (2 / power);
  sections.forEach(([z, w, h, y, x = 0], i) => {
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      positions.push(x + w * curve(Math.cos(a)), y + h * curve(Math.sin(a)), z);
      uvs.push(k / sides + 0.25, (z + 2) / 4.6);
      if (i && k && !open?.(z, sections[i - 1][0], (k - 0.5) / sides)) {
        const n = i * (sides + 1) + k, m = n - sides - 1;
        indices.push(m - 1, n - 1, m, m, n - 1, n);
      }
    }
  });
  const normals = [];
  B.VertexData.ComputeNormals(positions, indices, normals);
  for (const end of [0, sections.length - 1]) { // flat end caps
    const [z, , , y, x = 0] = sections[end];
    const dir = Math.sign(z - sections[sections.length - 1 - end][0]);
    const centre = positions.length / 3;
    positions.push(x, y, z); normals.push(0, 0, dir); uvs.push(0, 0);
    for (let k = 0; k <= sides; k++) {
      const s = (end * (sides + 1) + k) * 3;
      positions.push(positions[s], positions[s + 1], positions[s + 2]);
      normals.push(0, 0, dir); uvs.push(0, 0);
      if (k) indices.push(centre, centre + k, centre + k + 1);
    }
  }
  const mesh = new B.Mesh('loft', scene);
  Object.assign(new B.VertexData(), { positions, normals, uvs, indices }).applyToMesh(mesh);
  return mesh;
}

export const tube = (scene, points, radius) =>
  B.MeshBuilder.CreateTube('tube', { path: points.map((p) => V(...p)), radius, tessellation: 10, cap: B.Mesh.CAP_ALL }, scene);

// Curved wing element spanning the car's width.
export function wing(scene, span, chord, y, z, angle) {
  const m = loft(scene, [-span / 2, -span / 4, 0, span / 4, span / 2].map((s) => [s, chord / 2, 0.016, 0]), 1.8, 16);
  m.rotation.set(0, Math.PI / 2, 0);
  m.bakeCurrentTransformIntoVertices();
  m.rotation.x = -angle;
  m.position.set(0, y, z);
  return m;
}
