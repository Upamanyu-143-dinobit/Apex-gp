import { surface } from '../materials/library.js';
// Scenery shared by circuits and straight roads.
import { material } from './circuit.js';
const B = window.BABYLON;

// One draw call for many copies. spots: {x, y, z, ry, s: [x,y,z], color}
export function scatter(mesh, mat, spots, detail = false) {
  mesh.material = mat;
  const matrices = new Float32Array(spots.length * 16), colors = new Float32Array(spots.length * 4);
  spots.forEach((p, i) => {
    B.Matrix.Compose(new B.Vector3(...(p.s || [1, 1, 1])), B.Quaternion.RotationAxis(B.Vector3.Up(), p.ry || 0),
      new B.Vector3(p.x, p.y || 0, p.z)).copyToArray(matrices, i * 16);
    const c = p.color || 1;
    colors.set([c, c, c, 1], i * 4);
  });
  mesh.thinInstanceSetBuffer('matrix', matrices, 16);
  mesh.thinInstanceSetBuffer('color', colors, 4);
  mesh.alwaysSelectAsActiveMesh = true;
  if (!spots.length) mesh.setEnabled(false); // an empty set would draw the source at the origin
  if (detail) mesh.metadata = { instances: spots.length }; // graphics presets thin these out
  return mesh;
}

// Covered grandstand with seats, spectators, stairs, rail and roof trusses.
// (x, z) is the front edge's centre; heading runs along it; side -1 builds to the left.
export function grandstand(scene, { x, y = 0, z, heading = 0, length, side = -1, density = 0.82, color = '', roofColor = '' }) {
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const at = (out, up, along, extra) => ({ x: x + cos * out * side + sin * along, y: y + up, z: z - sin * out * side + cos * along, ry: heading, ...extra });
  const box = (w, h, d) => B.MeshBuilder.CreateBox('stand', { width: w, height: h, depth: d }, scene);
  const concrete = material(scene, '#b9b6ae', 0.85), steel = material(scene, '#59616a', 0.35, 1);
  surface(concrete, 'concrete', 30, 2);
  surface(steel, 'metal', 4, 1);
  const seat = material(scene, color || '#23508f', 0.6);
  const steps = [], seats = [], stairs = [], rails = [], frame = [];
  const crowd = ['#c0392b', '#e8e4da', '#2d6cb5', '#e0a21a'].map((hex) => ({ hex, spots: [] }));
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 7; row++) {
    const out = 1 + row * 1.5, top = 1 + row * 0.75;
    steps.push(at(out, top / 2, 0, { s: [1.5, top, length] }));
    for (let w = -length / 2 + 0.6; w < length / 2; w += 0.9) {
      if (Math.abs((w + length) % 24 - 12) < 0.9) { stairs.push(at(out, top + 0.08, w, { s: [0.75, 0.16, 1.1] })); continue; }
      seats.push(at(out + 0.25, top + 0.35, w));
      if (rand() < density) crowd[Math.floor(rand() * 4)].spots.push(at(out, top + 0.55, w + rand() * 0.2, { color: 0.6 + rand() * 0.7 }));
    }
  }
  rails.push(at(0.1, 2.1, 0, { s: [0.08, 0.08, length] }), at(0.1, 1.65, 0, { s: [0.05, 0.05, length] }));
  for (let w = -length / 2; w <= length / 2; w += 3) rails.push(at(0.1, 1.55, w, { s: [0.06, 1.15, 0.06] }));
  for (let w = -length / 2; w <= length / 2; w += 12) {
    frame.push(at(11.8, 5.4, w, { s: [0.3, 10.8, 0.3] }), at(6, 10.6, w, { s: [12, 0.2, 0.2] }), at(6, 11.2, w, { s: [12, 0.12, 0.12] }));
    for (let out = 1; out < 12; out += 2) frame.push(at(out, 10.9, w, { s: [0.08, 0.7, 0.08] }));
  }
  scatter(box(1, 1, 1), concrete, steps);
  scatter(box(0.12, 0.55, 0.6), seat, seats);
  scatter(box(1, 1, 1), concrete, stairs);
  scatter(box(1, 1, 1), steel, rails);
  scatter(box(1, 1, 1), steel, frame);
  scatter(box(1, 1, 1), material(scene, roofColor || '#d9dbde', 0.4, 0.4), [at(5.8, 11.4, 0, { s: [13, 0.18, length + 3] })]);
  const skin = material(scene, '#c79a7a', 0.8);
  for (const group of crowd) {
    scatter(box(0.34, 0.6, 0.46), material(scene, group.hex, 0.85), group.spots, true);
    scatter(B.MeshBuilder.CreateIcoSphere('head', { radius: 0.17, subdivisions: 2 }, scene), skin,
      group.spots.map((p) => ({ ...p, y: p.y + 0.46, color: 1 })), true);
  }
}

// A configured covered stand: built at the origin, then placed with the mesh transform.
export function placedStand(scene, s, y = s.position[1]) {
  const before = scene.meshes.length;
  grandstand(scene, { x: 0, z: 0, heading: -Math.PI / 2, length: s.length, density: s.density, color: s.color, roofColor: s.roofColor });
  const meshes = scene.meshes.slice(before);
  for (const m of meshes) {
    m.position.set(s.position[0], y, s.position[2]);
    m.rotation.y = (s.rotation * Math.PI) / 180;
    m.scaling.setAll(s.scale);
  }
  return meshes;
}
