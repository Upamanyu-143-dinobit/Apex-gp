import { attachHD } from './vegetationHD.js';
import { GroundNoise } from './ground.js';
import { surface } from '../materials/library.js';
import { grandstand } from './props.js';
const B = window.BABYLON;

function pbr(scene, name, color, roughness) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(color);
  m.metallic = 0;
  m.roughness = roughness;
  return m;
}

function strip(scene, name, width, x, z, length, y, material) {
  const mesh = B.MeshBuilder.CreateGround(name, { width, height: length }, scene);
  mesh.position.set(x, y, z);
  mesh.material = material;
  mesh.receiveShadows = true;
  return mesh;
}

export function createRoad(scene, { width = 14, length = 1600, id = 'test-road' } = {}) {
  const half = width / 2, end = length / 2;
  const asphalt = new B.PBRMaterial('road', scene);
  surface(asphalt, 'asphalt', 4, length / 4);
  const roadMesh = strip(scene, 'road', width, 0, 0, length, 0, asphalt);
  // AA RealX surface interface: lap samples plus how the mesh UVs map to 4 m texture tiles.
  const samples = Array.from({ length: Math.ceil(length / 4) }, (_, i) => ({ s: i * 4, curve: 0 }));
  roadMesh.metadata = { rxId: id, rxRoad: { samples, length, half, tile: [width / 4, length / 4] } };

  const verge = surface(pbr(scene, 'verge', '#2c3324', 1), 'grass', 400);
  new GroundNoise(verge);
  strip(scene, 'ground', 2000, 0, 0, 2000, -0.02, verge);

  const paint = pbr(scene, 'linePaint', '#d8d5cc', 0.5);
  for (const x of [0.5 - half, half - 0.5]) strip(scene, 'edge', 0.2, x, 0, length, 0.005, paint);

  // Repeated items use thin instances: many copies, one draw call each.
  const repeat = (mesh, spots) => {
    mesh.position.setAll(0);
    spots.forEach(([x, y, z], n) =>
      mesh.thinInstanceAdd(B.Matrix.Translation(x, y, z), n === spots.length - 1));
    mesh.alwaysSelectAsActiveMesh = true;
  };
  const range = (from, to, gap) => Array.from({ length: Math.floor((to - from) / gap) }, (_, i) => from + i * gap);

  repeat(strip(scene, 'dash', 0.14, 0, 0, 3, 0, paint), range(-end, end, 8).map((z) => [3.2, 0.006, z]));
  for (let i = 0; i < (width - 1) * 2; i++) {
    strip(scene, 'check', 0.5, 0.75 - half + i * 0.5, 5 + (i % 2) * 0.5, 0.5, 0.007, paint);
  }
  const red = pbr(scene, 'curbRed', '#b5231c', 0.6);
  [red, paint].forEach((material, n) => {
    repeat(strip(scene, 'curb', 0.8, 0, 0, 2, 0, material),
      range(-end + n * 2, end, 4).flatMap((z) => [[-half - 0.3, 0.01, z], [half + 0.3, 0.01, z]]));
  });
  // Roadside marker posts give a sense of speed. They have no collision.
  const post = B.MeshBuilder.CreateBox('post', { width: 0.15, height: 1.1, depth: 0.15 }, scene);
  post.material = paint;
  repeat(post, range(-end, end, 20).flatMap((z) => [[-half - 9, 0.55, z], [half + 9, 0.55, z]]));

  // Guardrails (the track's side limits), posts, start gantry, grandstand, trees and rocks.
  const wall = half + 6;
  const steel = pbr(scene, 'rail', '#aab0b5', 0.35);
  surface(steel, 'metal', length / 2, 1);
  const block = (name, w, h, d, material) => {
    const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.material = material;
    return m;
  };
  for (const x of [-wall, wall]) {
    for (const y of [0.4, 0.75]) block('beam', 0.12, 0.22, length, steel).position.set(x, y, 0);
  }
  repeat(block('railPost', 0.14, 1, 0.14, steel), range(-end, end, 4).flatMap((z) => [[-wall - 0.1, 0.5, z], [wall + 0.1, 0.5, z]]));
  for (const x of [-half - 3, half + 3]) block('gantryLeg', 0.5, 7, 0.5, steel).position.set(x, 3.5, 12);
  block('gantryBeam', width + 6.5, 0.9, 0.5, steel).position.set(0, 7, 12);
  grandstand(scene, { x: -wall - 4, z: 50, length: Math.min(96, length / 4) });
  const cone = (y, d, h) => {
    const m = B.MeshBuilder.CreateCylinder('crown', { diameterTop: 0, diameterBottom: d, height: h, tessellation: 9 }, scene);
    m.position.y = y;
    return m;
  };
  const crowns = B.Mesh.MergeMeshes([cone(4, 5, 4), cone(6.2, 3.8, 3.6), cone(8.2, 2.6, 3)], true);
  crowns.material = pbr(scene, 'pine', '#2b4f2a', 0.95);
  const bark = B.MeshBuilder.CreateCylinder('bole', { diameter: 0.6, height: 2.6, tessellation: 6 }, scene);
  bark.material = surface(pbr(scene, 'bark', '#4a3626', 1), 'bark', 2);
  const spots = [];
  for (let z = -end; z < end; z += 7) {
    for (const side of [-1, 1]) {
      const x = side * (wall + 8 + Math.random() * 30);
      if (!(side < 0 && z > -5 && z < 110 && x > -wall - 20)) spots.push([x, 0, z + Math.random() * 5]);
    }
  }
  repeat(crowns, spots);
  repeat(bark, spots.map(([x, , z]) => [x, 1.3, z]));
  const rock = B.MeshBuilder.CreateIcoSphere('rock', { radius: 0.5, subdivisions: 1 }, scene);
  rock.material = pbr(scene, 'stone', '#77746b', 0.95);
  // High-detail set for straight roads, seeded so it is the same every session.
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const scatterAt = (n, near, far) => Array.from({ length: n }, () => {
    const x = (r() < 0.5 ? -1 : 1) * (wall + near + r() * far), z = -end + r() * end * 2;
    return { x, y: 0, z, ry: r() * 6, s: [1, 1, 1], color: 0.8 + r() * 0.4 };
  }).filter((p) => !(p.x < 0 && p.x > -wall - 24 && p.z > -10 && p.z < 115));
  const count = Math.min(600, Math.round(end / 2));
  attachHD(scene, { margin: wall - half, terrain: () => 0, nearest: (x) => ({ distance: Math.abs(x), p: { half } }) },
    { forest: [scatterAt(count, 8, 60)], bushes: scatterAt(count, 2, 12), grass: scatterAt(count * 5, 1, 30), blocked: () => false }, rock, [crowns, bark]);
  repeat(rock, range(-end, end, 11).map((z) => [(Math.random() < 0.5 ? -1 : 1) * (wall + 2 + Math.random() * 4), 0.2, z]));
}
