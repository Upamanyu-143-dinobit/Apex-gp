// High-detail low-poly vegetation. Faceted vertex-coloured models, one shared material, thin instances per cell.
// Reuses the classic (already validated) spots, so exclusion zones stay identical.
import { scatter } from './props.js';
import { byCell } from './vegetation.js';
const B = window.BABYLON;
const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mats = new WeakMap();

function model(scene, seed) {
  const r = rng(seed), P = [], I = [], C = [];
  // Append a primitive: jitter is keyed by corner position, so faces stay joined.
  const add = (data, place, hex, jitter = 0) => {
    const base = P.length / 3, col = B.Color3.FromHexString(hex).scale(0.86 + r() * 0.28).toLinearSpace(), moved = new Map();
    for (let i = 0; i < data.positions.length; i += 3) {
      const v = B.Vector3.FromArray(data.positions, i), key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      if (!moved.has(key)) moved.set(key, 1 + (r() - 0.5) * jitter);
      const k = moved.get(key), q = place(v.scale(k));
      P.push(q.x, q.y, q.z); C.push(col.r, col.g, col.b, 1);
    }
    for (const i of data.indices) I.push(base + i);
  };
  const blob = (x, y, z, rx, ry, hex, sub) => add(B.CreateIcoSphereVertexData({ radius: 1, subdivisions: sub }),
    (v) => new B.Vector3(x + v.x * rx, y + v.y * ry, z + v.z * rx), hex, 0.45);
  const limb = (from, to, w, hex) => {
    const a = B.Vector3.FromArray(from), d = B.Vector3.FromArray(to).subtract(a), q = new B.Quaternion(), m = new B.Matrix();
    B.Quaternion.FromUnitVectorsToRef(B.Vector3.Up(), d.normalizeToNew(), q); q.toRotationMatrix(m);
    const h = d.length();
    add(B.CreateCylinderVertexData({ height: h, diameterBottom: w, diameterTop: w * 0.45, tessellation: 5 }),
      (v) => B.Vector3.TransformCoordinates(new B.Vector3(v.x, v.y + h / 2, v.z), m).add(a), hex);
  };
  const tier = (y, d, h, hex, sides) => add(B.CreateCylinderVertexData({ height: h, diameterBottom: d, diameterTop: 0, tessellation: sides }),
    (v) => new B.Vector3(v.x, y + v.y, v.z), hex, 0.4);
  const mesh = (name) => {
    const N = [];
    B.VertexData.ComputeNormals(P, I, N);
    const m = new B.Mesh(name, scene);
    Object.assign(new B.VertexData(), { positions: P, indices: I, normals: N, colors: C }).applyToMesh(m);
    return m;
  };
  return { r, add, blob, limb, tier, mesh };
}

// crown: [centre height, spread, clusters, cluster radius, cluster height]
const SPECIES = {
  spruce: { cone: [1.6, 10.5, 4.6], leaf: ['#1f4a30', '#285636'], bark: '#4a3424' },
  fir: { cone: [2.2, 8.2, 3.4], leaf: ['#365f2c', '#44692f'], bark: '#54402c' },
  oak: { crown: [5.6, 2.6, 9, 1.55, 1.25], leaf: ['#3f6a26', '#527a2b', '#35591f'], bark: '#54402c' },
  beech: { crown: [6.4, 1.6, 10, 1.45, 1.5], leaf: ['#2f5a2a', '#426d2e'], bark: '#6a6253' },
  birch: { crown: [5, 1.1, 7, 1, 1.2], leaf: ['#779436', '#8a9e3c'], bark: '#c9c5b5' },
};

function tree(scene, name, level) {
  const s = SPECIES[name], m = model(scene, 31 + name.charCodeAt(0) * 7 + name.length);
  if (s.cone) {
    const [base, top, width] = s.cone, n = [8, 4, 1][level], step = (top - base) / n;
    if (level < 2) m.limb([0, 0, 0], [0, base + 2, 0], 0.55, s.bark);
    for (let i = 0; i < n; i++) m.tier(n === 1 ? (base + top) / 2 : base + step * (i + 0.7), width * (1 - (i / n) * 0.75), n === 1 ? top - base : step * 2, s.leaf[i % s.leaf.length], [11, 7, 5][level]);
  } else {
    const [y, spread, count, size, tall] = s.crown, n = [count, 4, 1][level];
    if (level < 2) m.limb([0, 0, 0], [0.1, y - 0.8, 0], 0.6, s.bark);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + m.r(), d = n === 1 || i === 0 ? 0 : spread * (0.6 + m.r() * 0.4);
      const x = Math.cos(a) * d, z = Math.sin(a) * d, cy = y + (i === 0 ? tall * 0.7 : (m.r() - 0.45) * tall * 1.6);
      if (level === 0 && i) m.limb([0, y * 0.45 + i * 0.1, 0], [x, cy, z], 0.22, s.bark);
      const k = [1, 1.35, 1][level];
      m.blob(x, cy, z, n === 1 ? spread + size * 0.7 : size * k, n === 1 ? tall * 1.7 : tall * k, s.leaf[i % s.leaf.length], level === 0 ? 2 : 1);
    }
  }
  return m.mesh(`${name}${level}`);
}

function shrub(scene, seed, hex, flowers) {
  const m = model(scene, seed);
  for (let i = 0; i < 5; i++) m.blob((m.r() - 0.5) * 1.5, 0.35 + m.r() * 0.3, (m.r() - 0.5) * 1.5, 0.55, 0.45, hex, 1);
  if (flowers) for (let i = 0; i < 9; i++) m.blob((m.r() - 0.5) * 1.6, 0.85 + m.r() * 0.2, (m.r() - 0.5) * 1.6, 0.09, 0.09, flowers, 1);
  return m.mesh('shrub');
}

// Blades light from above like the ground they stand on.
function tuft(scene, seed, hex, blades, height, lean) {
  const m = model(scene, seed);
  for (let i = 0; i < blades; i++) {
    const a = m.r() * 6.283, d = m.r() * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d, h = height * (0.5 + m.r() * 0.7);
    const sx = -Math.sin(a) * 0.05, sz = Math.cos(a) * 0.05;
    m.add({ positions: [x - sx, 0, z - sz, x + sx, 0, z + sz, x + Math.cos(a) * h * lean, h, z + Math.sin(a) * h * lean], indices: [0, 1, 2] }, (v) => v, hex);
  }
  const mesh = m.mesh('tuft');
  mesh.setVerticesData('normal', Array.from({ length: mesh.getTotalVertices() * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)));
  return mesh;
}

function material(scene, name, twoSided) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.White(); m.metallic = 0; m.roughness = 1;
  m.specularIntensity = 0; m.metallicF0Factor = 0; m.environmentIntensity = 0.65;
  m.backFaceCulling = !twoSided;
  return m;
}

export function buildHD(scene, route, { forest, bushes, grass, blocked }) {
  if (!mats.has(scene)) mats.set(scene, [material(scene, 'veg-hd', false), material(scene, 'veg-hd-grass', true)]);
  const [solid, blade] = mats.get(scene), r = rng(4242), made = [];
  const place = (source, mat, spots, size, level) => {
    for (const cell of byCell(spots, size)) {
      const mesh = source.clone('veg-hd');
      mesh.makeGeometryUnique(); mesh.setEnabled(true);
      scatter(mesh, mat, cell.list, true);
      mesh.alwaysSelectAsActiveMesh = false; mesh.thinInstanceRefreshBoundingInfo(false);
      mesh.metadata.lod = { x: cell.x, z: cell.z, level, veg: 'hd' };
      mesh.setEnabled(false); made.push(mesh);
    }
    source.dispose();
  };
  const free = (x, z, gap) => { const n = route.nearest(x, z); return n.distance > n.p.half + route.margin + gap && !blocked(x, z); };
  const flat = (x, z) => Math.abs(route.terrain(x + 3, z) - route.terrain(x - 3, z)) + Math.abs(route.terrain(x, z + 3) - route.terrain(x, z - 3)) < 4;
  const groves = Object.keys(SPECIES).map(() => []), under = [[], []], under2 = bushes.map((b) => ({ ...b }));
  for (const t of forest.flat()) {
    const wood = Math.sin(t.x / 130) + Math.cos(t.z / 105); // conifer stands, mixed woods, broadleaf stands
    if (!flat(t.x, t.z) || (Math.sin(t.x / 75 + 2) * Math.cos(t.z / 65) > 0.55 && r() < 0.85)) continue; // glades
    const pick = r() < 0.12 ? 4 : wood > 0.3 ? (r() < 0.7 ? 0 : 1) : wood < -0.3 ? (r() < 0.6 ? 2 : 3) : Math.floor(r() * 4);
    const k = 0.65 + r() * 0.6, w = k * (0.85 + r() * 0.3);
    groves[pick].push({ ...t, s: [w, k * (0.85 + r() * 0.35), w], color: 0.82 + r() * 0.36 });
    const x = t.x + (r() - 0.5) * 9, z = t.z + (r() - 0.5) * 9;
    if (r() < 0.45 && free(x, z, 3)) under[r() < 0.85 ? 0 : 1].push({ x, y: route.terrain(x, z), z, ry: r() * 6, s: [0.8 + r(), 0.7 + r() * 0.8, 0.8 + r()], color: 0.8 + r() * 0.4 });
  }
  Object.keys(SPECIES).forEach((name, i) => [0, 1, 2].forEach((level) => place(tree(scene, name, level), solid, groves[i], 140, level)));
  under[0].push(...under2.filter((_, i) => i % 3));
  under[1].push(...under2.filter((_, i) => !(i % 3)));
  place(shrub(scene, 5, '#355a24'), solid, under[0], 120, 't');
  place(shrub(scene, 9, '#4d6e2a', '#d9d2a0'), solid, under[1], 120, 't');
  const kinds = [[], [], []];
  grass.forEach((g) => {
    const patch = Math.sin(g.x / 23) + Math.cos(g.z / 31), k = 0.7 + r() * 0.8;
    kinds[patch > 0.8 ? 1 : patch < -1 ? 2 : 0].push({ ...g, y: g.y - 0.08, s: [k, k, k], color: 0.8 + r() * 0.4 });
  });
  place(tuft(scene, 3, '#557c2c', 14, 0.45, 0.35), blade, kinds[0], 60, 'g');
  place(tuft(scene, 4, '#8a8c42', 16, 0.75, 0.25), blade, kinds[1], 60, 'g');
  place(tuft(scene, 6, '#386427', 11, 0.55, 0.9), blade, kinds[2], 60, 'g'); // fern-like ground plants
  return made;
}

// Builds on first use, keeps the set for instant switching and frees it with the track (owner mesh).
export function attachHD(scene, route, data, owner, hideInHD = []) {
  const mode = document.getElementById('vegQ');
  let hd = null;
  const use = () => {
    const on = mode.value === 'hd';
    if (on && !hd) hd = buildHD(scene, route, data);
    hideInHD.forEach((m) => m.setEnabled(!on));
  };
  mode.addEventListener('change', use);
  owner.onDisposeObservable.add(() => { mode.removeEventListener('change', use); hd?.forEach((m) => m.dispose()); });
  use();
}
