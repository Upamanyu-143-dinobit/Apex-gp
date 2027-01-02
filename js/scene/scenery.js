import { GroundNoise } from './ground.js';
import { surface } from '../materials/library.js';
import { material } from './circuit.js';
import { scatter, grandstand, placedStand } from './props.js';
import { limit } from './standView.js';
import { crown, grassClump, materials, byCell } from './vegetation.js';
import { attachHD } from './vegetationHD.js';
import { monaco, coastOf } from './monaco.js';
const B = window.BABYLON;

import { buildCrowd } from '../crowd/crowd.js';
export function createScenery(scene, route) {
  const { samples, half, wall } = route;
  const crowd = buildCrowd(scene, route);
  // Covered stands for both engines; AA RealX-only ones are built by the trackside layer.
  for (const s of route.stands || []) {
    if (s.model === 'pavilion' && s.enabled && s.engines.includes('default')) limit(placedStand(scene, s), s);
  }
  let seed = 7; // same park every load
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const up = B.Vector3.Up();

  const box = (w, h, d) => B.MeshBuilder.CreateBox('box', { width: w, height: h, depth: d }, scene);
  const at = (p, off, y, extra = {}) =>
    ({ x: p.x + p.nx * off, y: y + p.y, z: p.z + p.nz * off, ry: Math.atan2(p.tx, p.tz), ...extra });

  const bx = samples.map((p) => p.x), bz = samples.map((p) => p.z);
  const mid = { x: (Math.min(...bx) + Math.max(...bx)) / 2, z: (Math.min(...bz) + Math.max(...bz)) / 2 };
  const reach = Math.max(...samples.map((p) => Math.hypot(p.x - mid.x, p.z - mid.z)));
  const ring = reach + 500, size = 2 * (ring + 100), cells = Math.round(size / (route.elevated ? 12 : 30));
  const coast = route.theme === 'city' ? coastOf(route) : null;
  const ground = B.MeshBuilder.CreateGround('park', { width: size, height: size, subdivisions: cells, updatable: true }, scene);
  ground.position.set(mid.x, 0, mid.z);
  const pos = ground.getVerticesData('position'), tint = [];
  for (let i = 0; i < pos.length; i += 3) {
    const k = 0.9 + 0.2 * Math.sin(pos[i] / 70) * Math.cos(pos[i + 2] / 90) + rand() * 0.12;
    tint.push(k, k, k * 0.9, 1);
    const gx = pos[i] + mid.x, gz = pos[i + 2] + mid.z;
    pos[i + 1] = coast?.sea(gx, gz) ? -4 : route.terrain(gx, gz, size / cells);
  }
  ground.updateVerticesData('position', pos);
  const normals = [];
  B.VertexData.ComputeNormals(pos, ground.getIndices(), normals);
  ground.updateVerticesData('normal', normals);
  ground.setVerticesData('color', tint);
  ground.material = material(scene, '#ffffff', 1);
  if (coast) ground.material.albedoColor = B.Color3.FromHexString('#948d80').toLinearSpace(); // paved city
  else { surface(ground.material, 'grass', 220); new GroundNoise(ground.material); }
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
  // Forest: clumped, three species, kept clear of the track and main buildings.
  const forest = [[], [], []], bushes = [], tufts = [];
  const clear = (x, z, gap) => route.nearest(x, z).distance > gap && (route.custom || !(x > -65 && x < 75 && z > -200 && z < 300));
  const xs = samples.map((p) => p.x), zs = samples.map((p) => p.z);
  const minX = route.custom ? Math.min(...xs) - 150 : -160, spanX = route.custom ? Math.max(...xs) + 150 - minX : 740;
  const minZ = route.custom ? Math.min(...zs) - 150 : -560, spanZ = route.custom ? Math.max(...zs) + 150 - minZ : 1540;
  for (let tries = 0, made = 0; made < ({ forest: 3200, country: 800, city: 90 }[route.theme] || 2400) && tries < 12000; tries++) {
    const x = minX + rand() * spanX, z = minZ + rand() * spanZ;
    const clump = Math.sin(x / 45) + Math.cos(z / 60) + Math.sin((x + z) / 110);
    if (clump < -0.6 || !clear(x, z, wall + 7)) continue;
    const k = 0.7 + rand() * 0.8;
    forest[made++ % 3].push({ x, y: route.terrain(x, z), z, ry: rand() * 6, s: [k, k * (0.85 + rand() * 0.4), k], color: 0.75 + rand() * 0.5 });
  }
  samples.forEach((p) => {
    for (let j = 0; j < 16; j++) {
      const side = rand() < 0.5 ? -1 : 1, x = p.x + p.nx * side * (half + 2 + rand() * 10), z = p.z + p.nz * side * (half + 2 + rand() * 10);
      if (route.nearest(x, z).distance > half + 2) tufts.push({ x, y: route.height(x, z) + 0.1, z, ry: rand() * 6, color: 0.7 + rand() * 0.6 });
    }
    const q = at(p, (rand() < 0.5 ? -1 : 1) * (wall + 2 + rand() * 5), 0.5, { color: 0.7 + rand() * 0.6 });
    if (clear(q.x, q.z, wall + 1.5)) bushes.push({ ...q, s: [1 + rand(), 0.7 + rand() * 0.6, 1 + rand()] });
  });
  // Validation: drop anything inside the barriers (per-sample width) or a building footprint.
  const line0 = samples[0];
  const inStand = (x, z) => {
    if (crowd.blocks(x, z)) return true;
    if (!route.custom) return x > -40 && x < 75 && z > -110 && z < 200; // grandstand, pit lane, paddock
    const dx = x - line0.x, dz = z - line0.z, along = dx * line0.tx + dz * line0.tz, out = -(dx * line0.nx + dz * line0.nz);
    return Math.abs(along) < 34 && out > 0 && out < wall + 19;
  };
  const gravelAt = (p, x, z) => Math.abs(p.curve) > 1 / 180 && Math.sign((x - p.x) * p.nx + (z - p.z) * p.nz) === -Math.sign(p.curve);
  const keep = (list, gap, verge = false) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const { x, z } = list[i], n = route.nearest(x, z);
      const bad = n.distance < n.p.half + gap || inStand(x, z) || (verge && n.distance < n.p.half + route.margin && gravelAt(n.p, x, z));
      if (bad) list.splice(i, 1);
    }
  };
  forest.forEach((list) => keep(list, route.margin + 7));
  keep(bushes, route.margin + 2);
  keep(tufts, 2, true);
  for (const list of [rocks, clumps, soil]) keep(list, route.margin + 1.5);

  const shuffle = (list) => list.sort(() => rand() - 0.5);

  scatter(B.MeshBuilder.CreateIcoSphere('rock', { radius: 0.7, subdivisions: 1 }, scene), material(scene, '#77746b', 0.95), rocks, true);
  const patch = B.MeshBuilder.CreateDisc('soil', { radius: 1, tessellation: 10 }, scene);
  patch.bakeTransformIntoVertices(B.Matrix.RotationX(Math.PI / 2));
  if (!route.elevated) scatter(patch, material(scene, '#6b573a', 1), soil);
  else patch.dispose();

  if (route.theme === 'city') {
    for (const list of [...forest, bushes, tufts, clumps, rocks, soil]) list.length = 0;
    monaco(scene, route, { coast, crowd, rand, mat: material });
  }

  const bark = surface(material(scene, '#4a3626', 1), 'bark', 2);
  const veg = materials(scene);
  const limb = (x, y, lean, height, width) => {
    const m = B.MeshBuilder.CreateCylinder('limb', { diameterTop: width * 0.35, diameterBottom: width, height, tessellation: 8 }, scene);
    m.position.set(x, y, 0);
    m.rotation.z = lean;
    return m;
  };
  const trunk = () => B.Mesh.MergeMeshes([limb(0, 3.2, 0, 6.6, 0.55), limb(0.8, 4.6, -0.7, 2.6, 0.22), limb(-0.8, 4.1, 0.8, 2.5, 0.22)], true);
  // Each cell gets its own copy so it can be culled and switched on its own.
  const place = (source, mat, spots, cell, level) => {
    const mesh = source.clone('veg');
    mesh.makeGeometryUnique();
    mesh.setEnabled(true);
    scatter(mesh, mat, spots, true);
    mesh.alwaysSelectAsActiveMesh = false;
    mesh.thinInstanceRefreshBoundingInfo(false);
    mesh.metadata.lod = { x: cell.x, z: cell.z, level, veg: 'classic' };
    mesh.setEnabled(level === 2);
  };
  const shadeTex = new B.DynamicTexture('shadeTex', 64, scene, true);
  const sg = shadeTex.getContext(), fade = sg.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgba(0,0,0,0.6)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = fade;
  sg.fillRect(0, 0, 64, 64);
  shadeTex.hasAlpha = true;
  shadeTex.update();
  const shade = material(scene, '#000000', 1);
  shade.opacityTexture = shadeTex;
  ['broadleaf', 'pine', 'poplar'].forEach((name, n) => {
    const leaves = veg[name === 'pine' ? 'pine' : 'broadleaf'];
    const lods = [crown(scene, name, 420), crown(scene, name, 140), crown(scene, name, 36)], wood = trunk();
    for (const cell of byCell(forest[n], 120)) {
      lods.forEach((m, level) => place(m, leaves, cell.list, cell, level));
      place(wood, bark, cell.list, cell, 't');
    }
    [...lods, wood].forEach((m) => m.dispose());
    const disc = B.MeshBuilder.CreateDisc('shade', { radius: 4, tessellation: 12 }, scene);
    disc.bakeTransformIntoVertices(B.Matrix.RotationX(Math.PI / 2));
    scatter(disc, shade, forest[n].map((p) => ({ ...p, x: p.x + 1, y: (p.y || 0) + 0.04, z: p.z + 0.8 })), true);
  });
  const bush = crown(scene, 'bush', 60, 60), tuft = grassClump(scene);
  for (const cell of byCell(shuffle(bushes), 120)) place(bush, veg.broadleaf, cell.list, cell, 't');
  const grass = shuffle([...tufts, ...clumps.map((c) => ({ ...c, y: c.y - 0.2 }))]);
  for (const cell of byCell(grass, 60)) place(tuft, veg.grass, cell.list, cell, 'g');
  bush.dispose();
  tuft.dispose();

  // High-detail set: built on first use, kept for instant switching, freed with this track's ground.
  attachHD(scene, route, { forest, bushes, grass, blocked: inStand }, ground);

  // Barriers, fence posts, tyres, marshal posts.
  const posts = [], tyres = [], marshals = [];
  samples.forEach((p, i) => {
    const wall = p.half + route.margin;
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
  const hills = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return { x: mid.x + Math.cos(a) * ring, y: -10, z: mid.z + Math.sin(a) * ring, ry: a, s: [150 + rand() * 90, 45 + rand() * 75, 150 + rand() * 90], color: 0.8 + rand() * 0.4 };
  });
  // Monaco: open sea on one side, so no hills there.
  scatter(hill, material(scene, '#2f4a2c', 1), hills.filter((h) => !coast || (h.x - mid.x) * coast.dx + (h.z - mid.z) * coast.dz < 0));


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
    if (room && !route.stands) grandstand(scene, { x: c.x - c.nx * edge, y: c.y, z: c.z - c.nz * edge, heading: Math.atan2(c.tx, c.tz), length: 60 });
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
  if (!route.stands) grandstand(scene, { x: -24, z: 40, length: 200 });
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
