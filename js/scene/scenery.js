import { surface } from '../materials/library.js';
import { material } from './circuit.js';
import { scatter, grandstand } from './props.js';
const B = window.BABYLON;

export function createScenery(scene, route) {
  const { samples, half, wall } = route;
  let seed = 7; // same park every load
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const up = B.Vector3.Up();

  const box = (w, h, d) => B.MeshBuilder.CreateBox('box', { width: w, height: h, depth: d }, scene);
  const at = (p, off, y, extra = {}) =>
    ({ x: p.x + p.nx * off, y: y + p.y, z: p.z + p.nz * off, ry: Math.atan2(p.tx, p.tz), ...extra });

  const ground = B.MeshBuilder.CreateGround('park', { width: 2400, height: 2400, subdivisions: route.elevated ? 200 : 80, updatable: true }, scene);
  ground.position.set(210, 0, 220);
  const pos = ground.getVerticesData('position'), tint = [];
  for (let i = 0; i < pos.length; i += 3) {
    const k = 0.9 + 0.2 * Math.sin(pos[i] / 70) * Math.cos(pos[i + 2] / 90) + rand() * 0.12;
    tint.push(k, k, k * 0.9, 1);
    pos[i + 1] = route.terrain(pos[i] + 210, pos[i + 2] + 220, 2400 / (route.elevated ? 200 : 80));
  }
  ground.updateVerticesData('position', pos);
  const normals = [];
  B.VertexData.ComputeNormals(pos, ground.getIndices(), normals);
  ground.updateVerticesData('normal', normals);
  ground.setVerticesData('color', tint);
  ground.material = material(scene, '#ffffff', 1);
  surface(ground.material, 'grass', 220);
  ground.receiveShadows = true;
  const rocks = [], clumps = [], soil = [];
  for (let i = 0; i < 9000 && clumps.length < 2500; i++) {
    const p = samples[Math.floor(rand() * samples.length)], side = rand() < 0.5 ? -1 : 1, off = wall + 1.5 + rand() * 45;
    const x = p.x + p.nx * side * off, z = p.z + p.nz * side * off;
    if (route.nearest(x, z).distance < wall + 1.5 || (!route.custom && x > -65 && x < 75 && z > -200 && z < 300)) continue;
    const y = route.terrain(x, z), k = 0.5 + rand(), spot = { x, y, z, ry: rand() * 6, color: 0.7 + rand() * 0.6 };
    if (i % 12 === 0) rocks.push({ ...spot, s: [k, k * 0.55, k * 0.8] });
    else if (i % 40 === 1) soil.push({ ...spot, y: y + 0.03, s: [2 + rand() * 4, 1, 1.5 + rand() * 3] });
    else clumps.push({ ...spot, y: y + 0.2, s: [k, k, k] });
  }
  scatter(B.MeshBuilder.CreateIcoSphere('rock', { radius: 0.7, subdivisions: 1 }, scene), material(scene, '#77746b', 0.95), rocks, true);
  scatter(B.MeshBuilder.CreateCylinder('clump', { diameterTop: 0.5, diameterBottom: 0.1, height: 0.45, tessellation: 5, cap: B.Mesh.NO_CAP }, scene), material(scene, '#607c30', 1), clumps, true);
  const patch = B.MeshBuilder.CreateDisc('soil', { radius: 1, tessellation: 10 }, scene);
  patch.bakeTransformIntoVertices(B.Matrix.RotationX(Math.PI / 2));
  if (!route.elevated) scatter(patch, material(scene, '#6b573a', 1), soil);
  else patch.dispose();

  // Forest: clumped, three species, kept clear of the track and main buildings.
  const forest = [[], [], []], bushes = [], tufts = [];
  const clear = (x, z, gap) => route.nearest(x, z).distance > gap && (route.custom || !(x > -65 && x < 75 && z > -200 && z < 300));
  const xs = samples.map((p) => p.x), zs = samples.map((p) => p.z);
  const minX = route.custom ? Math.min(...xs) - 150 : -160, spanX = route.custom ? Math.max(...xs) + 150 - minX : 740;
  const minZ = route.custom ? Math.min(...zs) - 150 : -560, spanZ = route.custom ? Math.max(...zs) + 150 - minZ : 1540;
  for (let tries = 0, made = 0; made < 2400 && tries < 9000; tries++) {
    const x = minX + rand() * spanX, z = minZ + rand() * spanZ;
    const clump = Math.sin(x / 45) + Math.cos(z / 60) + Math.sin((x + z) / 110);
    if (clump < -0.6 || !clear(x, z, wall + 7)) continue;
    const k = 0.7 + rand() * 0.8;
    forest[made++ % 3].push({ x, y: route.terrain(x, z), z, ry: rand() * 6, s: [k, k * (0.85 + rand() * 0.4), k], color: 0.75 + rand() * 0.5 });
  }
  samples.forEach((p) => {
    for (let j = 0; j < 7; j++) {
      const side = rand() < 0.5 ? -1 : 1, x = p.x + p.nx * side * (half + 2 + rand() * 10), z = p.z + p.nz * side * (half + 2 + rand() * 10);
      if (route.nearest(x, z).distance > half + 2) tufts.push({ x, y: route.height(x, z) + 0.1, z, ry: rand() * 6, color: 0.7 + rand() * 0.6 });
    }
    const q = at(p, (rand() < 0.5 ? -1 : 1) * (wall + 2 + rand() * 5), 0.5, { color: 0.7 + rand() * 0.6 });
    if (clear(q.x, q.z, wall + 1.5)) bushes.push({ ...q, s: [1 + rand(), 0.7 + rand() * 0.6, 1 + rand()] });
  });
  const shuffle = (list) => list.sort(() => rand() - 0.5);

  const bark = surface(material(scene, '#4a3626', 1), 'bark', 2);
  const blob = (x, y, z, sx, sy) => {
    const m = B.MeshBuilder.CreateIcoSphere('leaf', { radius: 1, subdivisions: 2, flat: true }, scene);
    m.scaling.set(sx, sy, sx);
    m.position.set(x, y, z);
    return m;
  };
  const cone = (y, d, h) => {
    const m = B.MeshBuilder.CreateCylinder('pine', { diameterTop: 0, diameterBottom: d, height: h, tessellation: 9 }, scene);
    m.position.y = y;
    return m;
  };
  const species = [
    [[blob(0, 6, 0, 3, 2.6), blob(1.6, 5, 0.6, 2, 1.8), blob(-1.4, 5.4, -0.8, 2.2, 2)], '#3f6b27'],
    [[cone(4.5, 5, 5), cone(7, 3.8, 4.5), cone(9.3, 2.6, 3.5)], '#24492a'],
    [[blob(0, 6.5, 0, 1.6, 4.8)], '#55762c'],
  ];
  // Forest in 200 m cells: a detailed tree nearby, a light one far away.
  const limb = (x, y, lean, height) => {
    const m = B.MeshBuilder.CreateCylinder('limb', { diameterTop: 0.12, diameterBottom: 0.3, height, tessellation: 5 }, scene);
    m.position.set(x, y, 0);
    m.rotation.z = lean;
    return m;
  };
  const trunk = () => B.Mesh.MergeMeshes([limb(0, 2, 0, 4.4), limb(0.7, 3.9, -0.7, 2.2), limb(-0.6, 3.4, 0.8, 2)], true);
  const extra = [[blob(0.4, 7.8, -0.6, 1.9, 1.6), blob(-0.9, 4.4, 1.4, 1.6, 1.4), blob(1, 6.6, 1.3, 1.5, 1.3)],
    [cone(5.8, 4.4, 3.4), cone(8.1, 3.2, 3)], [blob(0.3, 4.2, 0.2, 1.5, 2.6), blob(-0.2, 9.4, 0, 1, 2.6)]];
  const simple = [() => blob(0, 5.6, 0, 3.4, 3.2), () => cone(6.2, 4.8, 8.5), () => blob(0, 6.5, 0, 1.6, 4.8)];
  const place = (mesh, mat, spots, cell, near) => {
    scatter(mesh, mat, spots, true);
    mesh.alwaysSelectAsActiveMesh = false;
    mesh.thinInstanceRefreshBoundingInfo(false); // lets off-screen cells be skipped
    mesh.metadata.lod = { x: cell.x, z: cell.z, near };
    mesh.setEnabled(near);
  };
  species.forEach(([parts, hex], n) => {
    const leaves = material(scene, hex, 0.95);
    const near = B.Mesh.MergeMeshes([...parts, ...extra[n]], true), wood = trunk(), far = simple[n]();
    far.bakeCurrentTransformIntoVertices();
    const cells = new Map();
    for (const spot of forest[n]) {
      const key = `${Math.floor(spot.x / 200)},${Math.floor(spot.z / 200)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(spot);
    }
    const copy = (mesh) => { const c = mesh.clone('tree'); c.makeGeometryUnique(); c.setEnabled(true); return c; };
    for (const [key, list] of cells) {
      const [i, j] = key.split(',').map(Number), cell = { x: i * 200 + 100, z: j * 200 + 100 };
      const spots = shuffle(list);
      place(copy(near), leaves, spots, cell, true);
      place(copy(wood), bark, spots, cell, true);
      place(copy(far), leaves, spots, cell, false);
    }
    [near, wood, far].forEach((m) => m.dispose());
    // Soft fake tree shadows.
    const disc = B.MeshBuilder.CreateDisc('shade', { radius: 3, tessellation: 12 }, scene);
    disc.bakeTransformIntoVertices(B.Matrix.RotationX(Math.PI / 2));
    const shade = material(scene, '#000000', 1);
    shade.alpha = 0.3;
    scatter(disc, shade, shuffle(forest[n]).map((p) => ({ ...p, x: p.x + 2, y: (p.y || 0) + 0.04, z: p.z + 1.5 })), true);
  });
  scatter(blob(0, 0, 0, 1, 1).bakeCurrentTransformIntoVertices(), material(scene, '#35581f', 1), shuffle(bushes), true);
  scatter(B.MeshBuilder.CreateCylinder('tuft', { diameterTop: 0, diameterBottom: 0.25, height: 0.22, tessellation: 3 }, scene),
    material(scene, '#5d8233', 1), shuffle(tufts), true);

  // Barriers, fence posts, tyres, marshal posts.
  const posts = [], tyres = [], marshals = [];
  samples.forEach((p, i) => {
    for (const side of [-1, 1]) {
      if (i % 2 === 0) posts.push(at(p, side * (wall + 0.3), 1.25));
      if (Math.abs(p.curve) > 1 / 120 && Math.sign(p.curve) === -side) tyres.push(at(p, side * (wall - 0.7), 0.45, { color: i % 4 < 2 ? 1 : 8 }));
    }
    if (i % 60 === 30) marshals.push(at(p, -(wall + 3), 1.2));
  });
  scatter(box(0.1, 2.5, 0.1), material(scene, '#70777c', 0.4, 1), posts);
  scatter(B.MeshBuilder.CreateCylinder('tyre', { diameter: 1.1, height: 0.9, tessellation: 10 }, scene), material(scene, '#1b1b1d', 0.9), tyres);
  scatter(box(2, 2.4, 2), material(scene, '#e06a1b', 0.7), marshals);

  // Start gantry with its five lights, over any circuit.
  const line = samples[0], steel = material(scene, '#4a5058', 0.35, 1), span = line.half + 3;
  scatter(box(0.5, 7.5, 0.5), steel, [-span, span].map((off) => at(line, off, 3.75)));
  scatter(box(span * 2, 0.25, 0.5), steel, [6.6, 7.4].map((y) => at(line, 0, y)));
  scatter(box(0.15, 1.1, 0.15), steel, Array.from({ length: 9 }, (_, i) => at(line, (i - 4) * span / 4.5, 7)));
  const lamp = material(scene, '#300000', 0.3);
  lamp.emissiveColor = new B.Color3(0.9, 0.04, 0.02);
  scatter(box(0.45, 0.45, 0.2), lamp, [-2, -1, 0, 1, 2].map((i) => at(line, i * 0.9, 6.2)));
  // Marshal flags and windows on the huts.
  scatter(box(0.08, 3.4, 0.08), steel, marshals.map((m) => ({ ...m, y: m.y + 1.7 })));
  const flag = material(scene, '#e8c614', 0.7);
  scatter(box(0.04, 0.7, 1.1), flag, marshals.map((m) => ({ ...m, y: m.y + 3, x: m.x + Math.sin(m.ry) * 0.55, z: m.z + Math.cos(m.ry) * 0.55 })));
  const glass = material(scene, '#1d2a36', 0.06, 0.8);
  scatter(box(2.04, 0.7, 1.2), glass, marshals.map((m) => ({ ...m, y: m.y + 0.5 })));
  // Distant hills give the horizon depth.
  const hill = B.MeshBuilder.CreateIcoSphere('hill', { radius: 1, subdivisions: 3 }, scene);
  scatter(hill, material(scene, '#2f4a2c', 1), Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2;
    return { x: 210 + Math.cos(a) * 1150, y: -10, z: 220 + Math.sin(a) * 1150, ry: a, s: [150 + rand() * 90, 45 + rand() * 75, 150 + rand() * 90], color: 0.8 + rand() * 0.4 };
  }));

  // Floodlights beside every circuit, skipped where another stretch of road is too close.
  const lamps = samples.filter((_, i) => i % 24 === 0).map((p, i) => at(p, (i % 2 ? 1 : -1) * (wall + 2.5), 9))
    .filter((q) => route.nearest(q.x, q.z).distance > wall + 1.5);
  scatter(box(0.25, 9, 0.25), steel, lamps.map((l) => ({ ...l, y: l.y - 4.5 })));
  const bulb = material(scene, '#d8d4c8', 0.3);
  bulb.name = 'lampGlow';
  const heads = scatter(box(1.4, 0.35, 0.6), bulb, lamps);
  heads.metadata = { lamps };

  if (route.custom) { // start line follows the road; fixed buildings are skipped
    const c = samples[0], edge = wall + 3;
    const room = [-30, 0, 30].every((w) => [2, 12].every((o) =>
      route.nearest(c.x - c.nx * (edge + o) + c.tx * w, c.z - c.nz * (edge + o) + c.tz * w).distance > wall + 1));
    if (room) grandstand(scene, { x: c.x - c.nx * edge, y: c.y, z: c.z - c.nz * edge, heading: Math.atan2(c.tx, c.tz), length: 60 });
    const p = samples[0];
    scatter(box(p.half * 2 - 1, 0.01, 0.8), material(scene, '#e8e6df', 0.6), [at(p, 0, 0.05)]);
    return;
  }

  // Start line and grid boxes (main straight runs along +Z at x = 0).
  const checks = [], grid = [];
  for (let i = 0; i < 28; i++) checks.push({ x: -6.75 + i * 0.5, y: 0.035, z: (i % 2) * 0.5 });
  for (let i = 0; i < 10; i++) grid.push({ x: i % 2 ? 3.2 : -3.2, y: 0.035, z: -7 - i * 8 });
  const white = material(scene, '#e8e6df', 0.6);
  scatter(box(0.5, 0.01, 0.5), white, checks);
  scatter(box(2.6, 0.01, 0.2), white, grid);

  // Grandstand with crowd, pit building, garages, paddock and pit lane.
  const doors = [];
  grandstand(scene, { x: -24, z: 40, length: 200 });
  scatter(box(1, 1, 1), material(scene, '#e6e4de', 0.6), [
    { x: 38, y: 4, z: 40, s: [10, 8, 200] }, { x: 37, y: 8.4, z: 40, s: [13, 0.5, 204] },
    ...[-60, 0, 60, 120].map((z) => ({ x: 60, y: 2.5, z, s: [12, 5, 30] }))]);
  for (let z = -55; z <= 135; z += 10) doors.push({ x: 32.9, y: 1.8, z });
  scatter(box(0.2, 3.4, 7), material(scene, '#26323d', 0.3, 0.5), doors);
  const windows = material(scene, '#1d2a36', 0.06, 0);
  const lights = new B.DynamicTexture('windowLights', 128, scene, true);
  const paintLights = lights.getContext();
  paintLights.fillStyle = '#000000';
  paintLights.fillRect(0, 0, 128, 128);
  paintLights.fillStyle = '#ffd9a0';
  for (let i = 0; i < 6; i++) if (i !== 2) paintLights.fillRect(i * 21 + 3, 20, 16, 88);
  lights.update();
  windows.emissiveTexture = lights;
  windows.emissiveColor = new B.Color3(0.5, 0.5, 0.5);
  scatter(box(0.15, 1.6, 8.4), windows, doors.map((d) => ({ ...d, y: 6 })));
  scatter(box(0.3, 2.4, 0.25), steel, doors.map((d) => ({ x: 32.8, y: 6, z: d.z + 5 })));
  scatter(box(2.4, 0.9, 3), steel, doors.filter((_, i) => i % 2).map((d) => ({ x: 39, y: 9.1, z: d.z })));
  scatter(box(9, 0.02, 260), material(scene, '#4a4b4f', 0.9), [{ x: 26, y: 0.02, z: 40 }]);
  // Signs: fictional brands and braking distance boards.
  function sign(text, bg, w, h, spots) {
    const t = new B.DynamicTexture('sign', { width: 256, height: 64 }, scene, true);
    t.drawText(text, null, 47, 'bold italic 44px sans-serif', '#ffffff', bg);
    const m = material(scene, '#ffffff', 0.6);
    m.albedoTexture = t;
    spots.forEach((p) => {
      const s = B.MeshBuilder.CreatePlane('sign', { width: w, height: h }, scene);
      s.position.set(p.x, p.y, p.z);
      s.rotation.y = p.ry;
      s.material = m;
    });
  }
  const brands = [['VELOCE', '#b3231b'], ['NORDWIND', '#14497a'], ['APEX OIL', '#1c6b45']];
  brands.forEach(([name, color], b) => sign(name, color, 8, 1.4, samples
    .filter((p, i) => i % 75 === b * 25)
    .map((p) => at(p, -(wall - 0.3), 1.7, { ry: Math.atan2(-p.nx, -p.nz) }))));
  for (const d of [150, 100, 50]) {
    sign(String(d), '#111111', 1.6, 0.9, [-9, 9].map((x) => ({ x, y: 1.2, z: 470 - d, ry: 0 })));
  }
}
