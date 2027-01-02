// Instanced spectators and flags. One shared vertex shader animates them; no skeletons.
import { planStands } from './place.js';
import * as model3 from '../track/stands.js';
import { limit, cull, shown, restricted } from '../scene/standView.js';
const B = window.BABYLON;
import { COUNTRIES, TEAMS } from './flags.js';
// fill, near range, medium range, far range, animation
const Q = { off: null, low: [0.3, 0, 60, 320, 0], medium: [0.55, 45, 110, 420, 0.7], high: [0.8, 70, 170, 550, 1], ultra: [1, 110, 240, 750, 1] };
const SKIN = [[0.8, 0.52, 0.36], [0.55, 0.3, 0.18], [0.32, 0.16, 0.09], [0.7, 0.42, 0.25], [0.16, 0.08, 0.05]];
const mood = { time: 0, level: 0.3, x: 0, z: 0, boost: 0, anim: 1 };
let stands = [];

class Cheer extends B.MaterialPluginBase {
  constructor(m, flag) { super(m, 'Cheer', 210, { CHEER: false, CHEERFLAG: false }); this.flag = flag; this._enable(true); }
  getClassName() { return 'Cheer'; }
  prepareDefines(d) { d.CHEER = true; d.CHEERFLAG = this.flag; }
  getUniforms() { return { ubo: [{ name: 'cheerA', size: 4, type: 'vec4' }, { name: 'cheerB', size: 2, type: 'vec2' }], vertex: 'uniform vec4 cheerA; uniform vec2 cheerB;' }; }
  bindForSubMesh(u) { u.updateFloat4('cheerA', mood.time, mood.level, mood.x, mood.z); u.updateFloat2('cheerB', mood.boost, mood.anim); }
  getCustomCode(type) {
    return type !== 'vertex' ? null : { CUSTOM_VERTEX_UPDATE_WORLDPOS: `
      float h = fract(sin(dot(finalWorld[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
      #ifdef CHEERFLAG
        float w = uv.x;
        float wave = sin(cheerA.x * 4.3 - w * 7.0 + h * 6.28) * 0.13 + sin(cheerA.x * 7.9 - w * 13.0 + uv.y * 4.0 + h * 17.0) * 0.045;
        worldPos.xyz += normalize(finalWorld[2].xyz) * wave * w;
        worldPos.y -= w * w * (0.07 + 0.03 * sin(cheerA.x * 1.7 + h * 9.0));
      #else
        float e = clamp(cheerA.y + cheerB.x * (1.0 - smoothstep(25.0, 110.0, distance(finalWorld[3].xz, cheerA.zw))), 0.0, 1.0);
        float keen = step(1.0 - e, fract(h * 7.3)) * cheerB.y;
        float kind = floor(fract(h * 3.17) * 4.0);
        float t = cheerA.x * (3.5 + h * 4.0) + h * 40.0;
        float arm = step(0.21, abs(positionUpdated.x)) * keen;
        float low = max(0.0, 0.5 - positionUpdated.y);
        worldPos.y += sin(t * 0.3) * 0.015 * cheerB.y;
        if (kind < 0.5) { worldPos.y += keen * max(0.0, sin(t)) * 0.22 + arm * low * 1.7; } // jump
        else if (kind < 1.5) { float one = arm * step(0.0, positionUpdated.x); // wave one arm
          worldPos.y += one * low * 1.8; worldPos.xyz += normalize(finalWorld[0].xyz) * one * low * sin(t * 1.4) * 0.3; }
        else if (kind < 2.5) { float c = 0.5 + 0.5 * sin(t * 2.2); // clap
          worldPos.y += arm * low * 0.6; worldPos.xyz += arm * low * (normalize(finalWorld[2].xyz) * 0.55 - normalize(finalWorld[0].xyz) * sign(positionUpdated.x) * (0.25 + 0.2 * c)); }
        else { worldPos.y += arm * low * (1.6 + 0.35 * sin(t)); } // both arms up
      #endif` };
  }
}

export function buildCrowd(scene, route, host = route.country) {
  const mat = (flag, animate = true) => {
    const m = new B.PBRMaterial('crowd', scene);
    m.metallic = 0; m.roughness = 0.9; m.backFaceCulling = false;
    if (animate) new Cheer(m, flag);
    return m;
  };
  const instances = (mesh, material, items) => { // items: [x, y, z, yaw, r, g, b]
    const matrix = new Float32Array(items.length * 16), color = new Float32Array(items.length * 4);
    items.forEach(([x, y, z, yaw, r = 1, g = 1, b = 1, tall = 1, wide = 1], i) => {
      B.Matrix.Compose(new B.Vector3(wide, tall, 1), B.Quaternion.RotationAxis(B.Vector3.Up(), yaw), new B.Vector3(x, y, z)).copyToArray(matrix, i * 16);
      color.set([r, g, b, 1], i * 4);
    });
    mesh.material = material; mesh.isPickable = false;
    mesh.thinInstanceSetBuffer('matrix', matrix, 16, true);
    mesh.thinInstanceSetBuffer('color', color, 4, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
    mesh.metadata = { total: items.length };
    return mesh;
  };
  const box = (w, h, d, x = 0, y = 0, z = 0) => { const m = B.MeshBuilder.CreateBox('crowd', { width: w, height: h, depth: d }, scene); m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices(); return m; };
  const torso = () => { const m = B.MeshBuilder.CreateCylinder('crowd', { height: 0.56, diameterBottom: 0.3, diameterTop: 0.42, tessellation: 6 }, scene); m.scaling.z = 0.65; m.bakeCurrentTransformIntoVertices(); return m; };
  const arms = () => [-0.28, 0.28].map((x) => box(0.1, 0.5, 0.11, x, 0));
  const merge = (list) => B.Mesh.MergeMeshes(list, true);
  const model = {
    sit: () => merge([torso(), ...arms(), box(0.34, 0.13, 0.42, 0, -0.27, 0.2), box(0.3, 0.36, 0.12, 0, -0.45, 0.4)]),
    stand: () => merge([torso(), ...arms(), box(0.13, 0.62, 0.15, -0.09, -0.58), box(0.13, 0.62, 0.15, 0.09, -0.58)]),
    mid: () => merge([box(0.38, 0.6, 0.2), ...arms()]),
    head: () => { const m = B.MeshBuilder.CreateIcoSphere('crowd', { radius: 0.14, subdivisions: 1 }, scene); m.position.y = 0.43; m.bakeCurrentTransformIntoVertices(); return m; },
  };
  const shirt = mat(false), skin = mat(false), concrete = mat(false, false), steel = mat(false, false);
  concrete.albedoColor = new B.Color3(0.28, 0.27, 0.25);
  steel.albedoColor = new B.Color3(0.08, 0.1, 0.13); steel.metallic = 0.6; steel.roughness = 0.5;
  // Far impostor: one shared picture of a row of people, 8 m wide.
  const art = new B.DynamicTexture('crowdRow', { width: 512, height: 64 }, scene, true), a = art.getContext();
  a.clearRect(0, 0, 512, 64);
  let k = 3;
  const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let x = 14; x < 500; x += 40 + r() * 10) {
    const top = 8 + r() * 14;
    a.fillStyle = `hsl(${r() * 360} ${30 + r() * 55}% ${25 + r() * 45}%)`; a.fillRect(x - 13, top + 16, 26, 48 - top);
    if (r() < 0.3) { a.fillRect(x - 19, top, 6, 28); a.fillRect(x + 13, top, 6, 28); }
    a.fillStyle = ['#c68a68', '#8d5537', '#e0aa85'][Math.floor(r() * 3)]; a.beginPath(); a.arc(x, top + 8, 9, 0, 7); a.fill();
  }
  art.update(); art.hasAlpha = true;
  const picture = mat(false, false);
  picture.albedoTexture = art; picture.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHATEST;
  // Configured stands replace the automatic plan.
  const plans = !route.stands ? planStands(route) : route.stands.filter((c) => c.model === 'tiered' && c.enabled).map((c) => {
    const at = (deep, along) => model3.at(c, deep * c.scale, c.mirror ? -along : along);
    const ground = model3.corners(c).map(([x, z]) => route.terrain(x, z));
    return { x: c.position[0], z: c.position[2], top: c.position[1], low: Math.min(...ground, c.position[1]) - 0.3, length: model3.span(c), rows: Math.round(c.rows), at,
      heading: (c.rotation * Math.PI) / 180, fill: c.density, seed: c.seed, k: c.scale, color: c.color, item: restricted(c) ? c : null };
  });
  const flagSpots = new Map(), batches = new Map();
  const nations = Object.keys(COUNTRIES), teams = Object.keys(TEAMS);
  stands = plans.map((s) => {
    let seed = s.seed;
    const k = s.k || 1, group = s.item ? s.item.id : s.color || '';
    if (!batches.has(group)) batches.set(group, { tiers: [], metal: [], s });
    const { tiers, metal } = batches.get(group);
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sit = [], stand = [], rows = [];
    const roofed = s.rows > 3 && rand() < 0.7, standing = !roofed && rand() < 0.4;
    const part = (list, deep, along, y, sx, sy, sz) => { const [x, z] = s.at(deep, along); list.push({ x, y, z, s: [sx, sy, sz], yaw: s.heading }); };
    for (let row = 0; row < s.rows; row++) {
      const y = s.top + row * 0.55 * k, deep = row * 1.2 + 0.6;
      part(tiers, deep, 0, (s.low + y) / 2, s.length, y - s.low, 1.2 * k);
      for (let w = -s.length / 2 + 0.5; w < s.length / 2 - 0.3; w += 0.62 + rand() * 0.3) {
        if (rand() > s.fill || (s.length > 30 && Math.abs(w) < 0.8)) continue; // centre aisle
        const [px, pz] = s.at(deep + (rand() - 0.5) * 0.25, w), up = standing || rand() < 0.2;
        const c = [0, 0, 0].map(() => 0.02 + rand() ** 2 * 0.85);
        (up ? stand : sit).push([px, y + (up ? 0.89 : 0.66), pz, s.heading + (rand() - 0.5) * 0.5, ...c, 0.9 + rand() * 0.2]);
      }
      const parts = Math.round(s.length / 8);
      for (let n = 0; n < parts; n++) {
        const [x, z] = s.at(deep, -s.length / 2 + ((n + 0.5) * s.length) / parts), shade = 0.75 + rand() * 0.4;
        rows.push([x, y + 0.65, z, s.heading + (rand() < 0.5 ? Math.PI : 0), shade, shade, shade, 1, s.length / parts / 8]);
      }
      if ((row === s.rows - 1 || rand() < 0.25) && !s.item) for (let n = 0; n < 2; n++) {
        const key = rand() < 0.45 ? teams[Math.floor(rand() * teams.length)] : COUNTRIES[host] && rand() < 0.65 ? host : nations[Math.floor(rand() * nations.length)];
        const def = TEAMS[key] || COUNTRIES[key], [fx, fz] = s.at(deep + 0.3, (rand() - 0.5) * (s.length - 3)), half = def.ratio / 2;
        if (!flagSpots.has(key)) flagSpots.set(key, []);
        flagSpots.get(key).push([fx, y + 1.9, fz, s.heading + Math.PI]); // readable from the track
        metal.push({ x: fx + Math.cos(s.heading) * half, z: fz - Math.sin(s.heading) * half, y: y + 1.45, s: [0.05, 1.95, 0.05], yaw: 0 });
      }
    }
    const depth = s.rows * 1.2 * k;
    part(metal, -0.2, 0, s.top + 0.75, s.length, 0.07, 0.07); // front rail
    for (let w = -s.length / 2; w <= s.length / 2; w += s.length / 8) part(metal, -0.2, w, s.top + 0.3, 0.07, 0.95, 0.07);
    if (roofed) {
      const roof = s.top + s.rows * 0.55 + 2.8;
      part(metal, s.rows * 0.6, 0, roof, s.length + 1, 0.18, depth + 1);
      for (let w = -s.length / 2; w <= s.length / 2; w += s.length / 3) part(metal, s.rows * 1.2 + 0.1, w, (s.low + roof) / 2, 0.25, roof - s.low, 0.25);
    }
    const heads = (list) => list.map((p) => [...p.slice(0, 4), ...SKIN[Math.floor(rand() * SKIN.length)], p[7]]); // same order as the bodies
    const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    shuffle(sit); shuffle(stand);
    const set = (name, material, items) => (items.length ? [instances(model[name](), material, items)] : []);
    const near = [...set('sit', shirt, sit), ...set('head', skin, heads(sit)), ...set('stand', shirt, stand), ...set('head', skin, heads(stand))];
    const all = shuffle([...sit, ...stand]);
    const mid = [...set('mid', shirt, all), ...set('head', skin, heads(all))];
    const plane = B.MeshBuilder.CreatePlane('crowd', { width: 8, height: 1.3 }, scene);
    const far = [instances(plane, picture, rows)];
    return { x: s.x, z: s.z, y: s.top, item: s.item, lods: [near, mid, far], size: all.length };
  });
  const parts = [...batches.values()].flatMap(({ tiers, metal, s }) => {
    let stone = concrete;
    if (s.color) { stone = mat(false, false); stone.albedoColor = B.Color3.FromHexString(s.color).toLinearSpace(); }
    return [[tiers, stone, s], [metal, steel, s]];
  });
  for (const [list, material, s] of parts) {
    if (!list.length) continue;
    const mesh = box(1, 1, 1), matrix = new Float32Array(list.length * 16);
    list.forEach((p, i) => B.Matrix.Compose(new B.Vector3(...p.s), B.Quaternion.RotationAxis(B.Vector3.Up(), p.yaw), new B.Vector3(p.x, p.y, p.z)).copyToArray(matrix, i * 16));
    mesh.material = material;
    mesh.thinInstanceSetBuffer('matrix', matrix, 16, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
    limit([mesh], s.item);
  }
  for (const [key, spots] of flagSpots) {
    const def = TEAMS[key] || COUNTRIES[key], W = Math.round(160 * def.ratio);
    const tex = new B.DynamicTexture('flag', { width: W, height: 160 }, scene, true);
    def.draw(tex.getContext(), W, 160);
    tex.update();
    tex.anisotropicFilteringLevel = 8;
    const m = mat(true); m.albedoTexture = tex;
    const plane = B.MeshBuilder.CreateGround('flag', { width: def.ratio, height: 1, subdivisions: 10 }, scene);
    plane.rotation.x = -Math.PI / 2; plane.bakeCurrentTransformIntoVertices();
    instances(plane, m, spots).onDisposeObservable.add(() => m.dispose(false, true));
  }
  // Scenery keeps clear of stands, including covered stands you added (originals keep their old rule).
  const added = (route.stands || []).filter((c) => c.model === 'pavilion' && c.enabled && !c.auto);
  return { blocks: (x, z) => plans.some((s) => Math.hypot(x - s.x, z - s.z) < s.length / 2 + s.rows * 1.2 * (s.k || 1) + 3)
    || added.some((c) => Math.hypot(x - c.position[0], z - c.position[2]) < model3.span(c) / 2 + model3.depth(c) + 3) };
}

let wait = 0, rank = null, spike = 0, target = 0.25, boost = 0, emitters = [];
// Returns the three nearest stands for audio. Camera position drives detail.
export function updateCrowd(dt, quality, race, me, eye) {
  const q = quality in Q ? Q[quality] : Q.medium;
  cull(eye);
  mood.time = (performance.now() / 1000) % 3600;
  mood.x = me.x; mood.z = me.z; mood.anim = q ? q[4] : 0;
  spike -= dt;
  if ((wait -= dt) <= 0) {
    wait = 0.25;
    target = 0.25; boost = 0;
    if (race && race.countdown <= 0) {
      const you = race.you, place = race.standings().indexOf(you), flag = race.control.flag;
      if (rank !== null && place !== rank && flag === 'green' && race.time > 5) spike = 4;
      rank = place;
      if (race.time < 8) target = 0.9;
      else if (you.finished) target = place === 0 ? 1 : 0.6;
      else if (flag === 'red') target = 0.05;
      else if (flag !== 'green') target = 0.15;
      else if (race.lapOf(you) === race.laps) target = 0.45 + 0.45 * Math.max(0, Math.min(1, you.dist / race.length - race.laps + 1));
      const close = race.rivals.some((c) => Math.hypot(c.state.x - me.x, c.state.z - me.z) < 14);
      if (flag === 'green') boost = spike > 0 ? 0.7 : close ? 0.45 : 0.3;
    } else rank = null;
    for (const s of stands) {
      if (s.lods[2][0].isDisposed()) continue;
      const d = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z);
      // 15% hysteresis stops a stand flickering between two levels.
      let level = !q || d > q[3] || (s.item && !shown(s.item, eye)) ? 3 : d < q[1] ? 0 : d < q[2] ? 1 : 2;
      if (s.level !== undefined && level > s.level && s.level < 3 && d < q?.[s.level + 1] * 1.15) level = s.level;
      s.level = level;
      s.lods.forEach((meshes, i) => meshes.forEach((m) => m.setEnabled(i === level)));
      if (q) for (const m of [...s.lods[0], ...s.lods[1]]) m.thinInstanceCount = Math.max(1, Math.floor((m.metadata.total) * q[0]));
    }
    emitters = q ? stands.filter((s) => !s.lods[2][0].isDisposed()).map((s) => ({ s, d: Math.hypot(s.x - eye.x, s.z - eye.z) }))
      .sort((a, b) => a.d - b.d).slice(0, 3).map(({ s }) => ({ x: s.x, z: s.z, size: Math.min(1, s.size / 180) })) : [];
  }
  const ease = 1 - Math.exp(-dt * 1.5);
  mood.level += (target - mood.level) * ease; mood.boost += (boost - mood.boost) * ease;
  return { stands: emitters, excitement: Math.min(1, mood.level + mood.boost) };
}
