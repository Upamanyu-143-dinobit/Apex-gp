// Monaco street-circuit scenery: merged vertex-coloured prototypes, thin-instanced per cell with near/far LOD.
import { byCell } from './vegetation.js';
import { scatter } from './props.js';
const B = window.BABYLON;

// Where the sea is: beyond the tunnel side of the lap, plus the harbour inside chicane-to-Rascasse.
export function coastOf(route) {
  const S = route.samples, at = (f) => S[Math.floor(f * S.length)];
  const cx = S.reduce((a, p) => a + p.x, 0) / S.length, cz = S.reduce((a, p) => a + p.z, 0) / S.length;
  const t = at(0.54), d = Math.hypot(t.x - cx, t.z - cz), dx = (t.x - cx) / d, dz = (t.z - cz) / d;
  const h = { x: (at(0.66).x + at(0.8).x + at(0.92).x) / 3, z: (at(0.66).z + at(0.8).z + at(0.92).z) / 3 };
  const edge = Math.max(...S.map((p) => (p.x - cx) * dx + (p.z - cz) * dz)) + 25;
  const offshore = (x, z) => (x - cx) * dx + (z - cz) * dz > edge;
  const sea = (x, z) => { const n = route.nearest(x, z); return n.distance > route.wall + 16 && (offshore(x, z) || Math.hypot(x - h.x, z - h.z) < 170 && n.p.y < 6); };
  return { sea, offshore, h, dx, dz };
}

export function monaco(scene, route, { coast, crowd, rand, mat }) {
  const S = route.samples, { wall, margin } = route;
  const make = (name, parts) => { // parts: [w, h, d, x, y, z, hex] merged into one mesh
    const meshes = parts.map(([w, h, d, x, y, z, hex]) => {
      const c = B.Color3.FromHexString(hex).toLinearSpace();
      const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      m.position.set(x, y, z);
      m.setVerticesData('color', Array.from({ length: m.getTotalVertices() }, () => [c.r, c.g, c.b, 1]).flat());
      return m;
    });
    return B.Mesh.MergeMeshes(meshes, true);
  };
  const paint = mat(scene, '#ffffff', 0.85);
  const put = (mesh, spots, tag, material = paint) => {
    for (const cell of byCell(spots, 150)) {
      const m = mesh.clone(mesh.name);
      m.makeGeometryUnique(); scatter(m, material, cell.list, true);
      m.alwaysSelectAsActiveMesh = false; m.thinInstanceRefreshBoundingInfo(false);
      m.metadata = { ...m.metadata, ...tag(cell) };
    }
    mesh.dispose();
  };
  const always = () => ({});

  // style: wall, trim, glass, width, height, depth, roof
  const STYLE = {
    apartment: ['#e8c9a0', '#f4ead8', '#35495c', 17, 27, 13, 'flat'], hotel: ['#f3ead7', '#c9a45c', '#2d4053', 26, 24, 15, 'dome'],
    mediterranean: ['#e59a78', '#f6e3c8', '#3d4a4a', 13, 13, 11, 'tile'], glass: ['#5f94ad', '#c9d8dd', '#27566f', 16, 36, 13, 'flat'],
    stone: ['#cbbd9e', '#a89878', '#3b3f45', 20, 18, 13, 'dome'], shop: ['#dfd9ce', '#a53a35', '#28333c', 22, 9, 11, 'flat'],
  };
  const proto = ([base, trim, glass, w, h, d, roof], detailed) => {
    const parts = [[w, h, d, 0, h / 2, 0, base]];
    for (let y = 3.6; y < h - 1; y += 3.3) {
      parts.push([w * 0.9, 1.6, d + 0.1, 0, y, 0, glass], [w + 0.1, 1.6, d * 0.8, 0, y, 0, glass]);
      if (detailed) parts.push([w * 0.92, 0.18, 1.1, 0, y - 0.95, d / 2 + 0.55, trim], [w * 0.92, 0.7, 0.08, 0, y - 0.55, d / 2 + 1.05, trim]);
    }
    if (detailed) for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3.2) parts.push([0.45, h - 3, 0.2, x, h / 2 + 1.3, d / 2 + 0.1, base]);
    if (detailed) parts.push([2.4, 2.8, 0.3, 0, 1.4, d / 2 + 0.1, '#3a2a22'], [w * 0.85, 0.25, 1.6, 0, 3, d / 2 + 0.8, trim]);
    if (roof === 'tile') parts.push([w + 1, 0.8, d + 1, 0, h + 0.4, 0, '#a9472f'], [w * 0.7, 0.9, d * 0.6, 0, h + 1.2, 0, '#b8553a']);
    else parts.push([w + 0.8, 0.5, d + 0.8, 0, h + 0.25, 0, trim], [w * 0.35, 2.2, d * 0.4, w * 0.2, h + 1.6, 0, base]);
    if (roof === 'dome') parts.push([w * 0.22, 3, w * 0.22, -w * 0.3, h + 2, 0, '#5d8c7a'], [w * 0.14, 1.4, w * 0.14, -w * 0.3, h + 4.2, 0, '#5d8c7a']);
    if (detailed && roof === 'flat') for (const x of [-w * 0.35, -w * 0.15]) parts.push([1.6, 0.9, 1.6, x, h + 0.9, d * 0.25, '#3f7a3a']);
    return make('building', parts);
  };

  // Districts by lap fraction: which styles line the road there.
  const district = (f) => (f < 0.08 ? ['apartment', 'shop', 'hotel'] : f < 0.19 ? ['apartment', 'mediterranean', 'shop'] : f < 0.32 ? ['hotel', 'stone', 'hotel', 'shop']
    : f < 0.46 ? ['apartment', 'glass', 'hotel'] : f < 0.66 ? ['mediterranean', 'glass', 'shop'] : f < 0.86 ? ['shop', 'mediterranean', 'stone'] : ['mediterranean', 'apartment', 'shop']);
  const taken = [], homes = Object.fromEntries(Object.keys(STYLE).map((k) => [k, []])), people = [];
  const clearOf = (x, z, r) => route.nearest(x, z).distance > wall + r + 1 && !coast.sea(x, z) && !coast.offshore(x, z)
    && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => !crowd.blocks(x + a, z + b)) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  for (const [row, off] of [[0, 3], [1, 28], [2, 54], [3, 82]]) {
    for (let i = 0; i < S.length; i += 3) {
      for (const side of [-1, 1]) {
        const p = S[i], list = district(i / S.length), name = list[Math.floor(rand() * list.length)], s = STYLE[name];
        const k = 0.85 + rand() * 0.3, tall = 0.8 + rand() * 0.4 + row * 0.12, r = Math.max(s[3], s[5]) * k * 0.55;
        const o = side * (wall + off + s[5] * k / 2 + 1), x = p.x + p.nx * o, z = p.z + p.nz * o;
        if (!clearOf(x, z, r)) continue;
        taken.push({ x, z, r });
        const ry = Math.atan2(-p.nx * side, -p.nz * side), y = route.terrain(x, z, 14);
        homes[name].push({ x, y, z, ry, s: [k, tall, k], color: 0.85 + rand() * 0.3 });
        if (!row && rand() < 0.5) for (let n = -2; n <= 2; n++) { // balcony spectators
          const fx = Math.sin(ry), fz = Math.cos(ry), out = s[5] * k / 2 + 0.6, along = n * 1.3;
          people.push({ x: x + fx * out + fz * along, y: y + (6.9 - 0.95 + 0.8) * tall, z: z + fz * out - fx * along, ry, color: 0.6 + rand() });
        }
      }
    }
  }
  for (const [name, spots] of Object.entries(homes)) {
    const tag = (near) => (cell) => ({ city: { x: cell.x, z: cell.z, near } });
    put(proto(STYLE[name], true), spots, tag(true));
    put(proto(STYLE[name], false), spots, tag(false));
  }
  put(make('fan', [[0.4, 0.8, 0.3, 0, 0, 0, '#c0453a'], [0.3, 0.3, 0.3, 0, 0.6, 0, '#d9a67e']]), people, (c) => ({ city: { x: c.x, z: c.z, near: true } }));

  // Mediterranean planting, one version per vegetation mode.
  const palms = [], shrubs = [];
  for (let i = 0; i < S.length; i += 4) {
    const p = S[i], f = i / S.length, side = i % 8 ? 1 : -1, o = side * (wall + 1.8), x = p.x + p.nx * o, z = p.z + p.nz * o;
    if (route.nearest(x, z).distance < wall + 1.2 || coast.sea(x, z) || crowd.blocks(x, z) || (f > 0.48 && f < 0.6)) continue;
    const spot = { x, y: route.terrain(x, z) + 0.1, z, ry: rand() * 6, color: 0.85 + rand() * 0.3 };
    ((f > 0.19 && f < 0.32) || rand() < 0.35 ? palms : shrubs).push(spot);
  }
  const palm = (fronds) => {
    const parts = [[0.4, 6.4, 0.4, 0, 3.2, 0, '#8a6a47']];
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * 6.283;
      for (let j = 1; j <= (fronds > 5 ? 3 : 1); j++) parts.push([fronds > 5 ? 0.8 - j * 0.15 : 1, 0.12, fronds > 5 ? 0.8 : 0.9, Math.sin(a) * j * 0.7, 6.6 - (j - 1) * (j - 1) * 0.25, Math.cos(a) * j * 0.7, '#3f7d32']);
    }
    return make('palm', parts);
  };
  const planter = (n) => make('planter', [[2.2, 0.5, 1, 0, 0.25, 0, '#b9ab94'], ...Array.from({ length: n }, (_, i) =>
    [0.55, 0.55, 0.55, -0.8 + (i % 4) * 0.53, 0.75 + (i > 3 ? 0.3 : 0), 0, i % 3 === 2 ? '#d94f70' : '#3c7a35'])]);
  for (const [veg, fr, fl] of [['classic', 4, 3], ['hd', 10, 8]]) {
    const tag = (c) => ({ lod: { x: c.x, z: c.z, level: 't', veg } });
    put(palm(fr), palms, tag); put(planter(fl), shrubs, tag);
  }

  // Sea, quay wall and moored yachts.
  const water = B.MeshBuilder.CreateGround('sea', { width: 5000, height: 5000 }, scene);
  water.position.set(coast.h.x, -0.9, coast.h.z);
  water.material = mat(scene, '#14608a', 0.12);
  const quay = [], boats = [];
  for (let x = coast.h.x - 800; x < coast.h.x + 800; x += 8) for (let z = coast.h.z - 800; z < coast.h.z + 800; z += 8) {
    if (!coast.sea(x, z)) continue;
    if ([[12, 0], [-12, 0], [0, 12], [0, -12]].some(([a, b]) => !coast.sea(x + a, z + b))) quay.push({ x, y: -0.9, z });
    else if (Math.hypot(x - coast.h.x, z - coast.h.z) < 260 && Math.round(x / 8) % 3 === 0 && Math.round(z / 8) % 2 === 0 && rand() < 0.7) boats.push({ x, y: -0.8, z, ry: (rand() - 0.5) * 0.2, s: [1, 1, 0.7 + rand() * 0.8], color: 0.9 + rand() * 0.2 });
  }
  put(make('quay', [[8.5, 1.6, 8.5, 0, 0, 0, '#a79c88']]), quay, always);
  put(make('yacht', [[3.6, 1.3, 12, 0, 0.5, 0, '#f4f4f0'], [2.2, 0.9, 3, 0, 0.6, 7, '#f4f4f0'], [3, 1.2, 6, 0, 1.7, -1, '#e6eaec'], [3.05, 0.45, 5, 0, 1.8, -1, '#1d3347'], [2, 0.8, 3, 0, 2.7, -1.5, '#f4f4f0'], [0.15, 6, 0.15, 0, 5, -1, '#9aa0a6']]), boats, always);

  // Pavements, traffic lights, boards, and the tunnel shell with light strips.
  const walk = [], poles = [], boards = [], shell = [], lamps = [];
  S.forEach((p, i) => {
    const f = i / S.length, ry = Math.atan2(p.tx, p.tz), at = (o, y, extra) => ({ x: p.x + p.nx * o, y: p.y + y, z: p.z + p.nz * o, ry, ...extra });
    const tunnel = f > 0.48 && f < 0.6;
    for (const side of [-1, 1]) {
      const o = side * (p.half + margin + 1.4), q = at(o, -0.05);
      if (!tunnel && route.nearest(q.x, q.z).distance > p.half + margin + 0.9) walk.push(q);
      if (tunnel) shell.push(at(side * (p.half + margin + 0.6), 3.2, { s: [0.5, 6.4, 4.4] }));
      if (!tunnel && i % 40 === (side > 0 ? 5 : 25)) boards.push(at(side * (p.half + margin + 0.5), 1.6));
    }
    if (tunnel) { shell.push(at(0, 6.6, { s: [(p.half + margin) * 2 + 1.7, 0.5, 4.4] })); if (i % 2 === 0) for (const side of [-1, 1]) lamps.push(at(side * (p.half - 0.5), 6.25)); }
    if (i % 90 === 45 && !tunnel) poles.push(at(p.half + margin + 0.9, 0));
  });
  put(make('walk', [[2.2, 0.25, 4.4, 0, 0, 0, '#9d978d']]), walk, always);
  put(make('shell', [[1, 1, 1, 0, 0, 0, '#8f897e']]), shell, always);
  put(make('light', [[0.25, 4.5, 0.25, 0, 2.25, 0, '#3a3f45'], [0.5, 1.2, 0.4, 0, 4.6, 0, '#15171a'], [0.3, 0.3, 0.45, 0, 4.95, 0, '#e02a20'], [0.3, 0.3, 0.45, 0, 4.3, 0, '#27c45a']]), poles, always);
  put(make('board', [[0.15, 1, 6, 0, 0, 0, '#b3231b'], [0.2, 0.3, 4.6, 0, 0, 0, '#f2eee2']]), boards, always);
  const glow = mat(scene, '#fff1c9', 0.5);
  glow.emissiveColor = new B.Color3(1, 0.85, 0.55);
  put(make('strip', [[0.3, 0.12, 3, 0, 0, 0, '#ffffff']]), lamps, always, glow);
}
