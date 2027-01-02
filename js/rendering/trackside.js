// AA RealX trackside layer. Everything made here is removed by release(); the Default Engine never sees it.
// Per-circuit choices live in assets/tracks/<id>/environment.json.
import { scatter, grandstand, placedStand } from '../scene/props.js';
import { limit } from '../scene/standView.js';
import { material } from '../scene/circuit.js';
import { planStands } from './trackPlan.js';
const B = window.BABYLON;
const DEFAULTS = { stands: 4, tecpro: ['#a51f1a', '#d9d9d4'], boards: [['VELOCE', '#8f2a24'], ['NORDWIND', '#1c476e'], ['APEX OIL', '#27603f']], boardEvery: 12 };
const LEVEL = { low: { stands: 1, post: 2 }, high: { stands: 3, post: 1 }, ultra: { stands: 5, post: 1 } };
const VEGETATION = /^(veg|crown|bole|rock)/;

export function createTrackside(scene) {
  let road = null, detail = '', ticket = 0, owned = [], undo = [];

  function release() {
    ticket++;
    undo.forEach((f) => f());
    owned.forEach((item) => item.dispose());
    undo = []; owned = [];
    road = null;
  }

  function build(route, cfg, level) {
    const straight = !!route.tile;
    const samples = straight
      ? route.samples.map((p) => ({ ...p, x: 0, y: 0, z: p.s - route.length / 2, tx: 0, tz: 1, nx: 1, nz: 0, half: route.half }))
      : route.samples;
    const margin = straight ? 6 : route.margin;
    const height = (p, off) => p.y - Math.max(-p.half - 1.2, Math.min(p.half + 1.2, off)) * (p.bank || 0);
    const point = (p, off) => [p.x + p.nx * off, height(p, off), p.z + p.nz * off];
    // One piece of a continuous run, from sample i to the next one.
    const span = (i, side, extra, up) => {
      const p = samples[i], q = samples[(i + 1) % samples.length];
      const a = point(p, side * (p.half + margin + extra)), b = point(q, side * (q.half + margin + extra));
      return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + up, z: (a[2] + b[2]) / 2, ry: Math.atan2(b[0] - a[0], b[2] - a[2]), len: Math.hypot(b[0] - a[0], b[2] - a[2]) };
    };
    const box = (w, h, d) => B.MeshBuilder.CreateBox('rxSide', { width: w, height: h, depth: d }, scene);
    const put = (mesh, mat, spots) => { scatter(mesh, mat, spots).receiveShadows = true; };
    const steel = material(scene, '#8d9499', 0.45, 1);

    const posts = [], arms = [], cables = [], panels = [], blocks = [[], []], boards = cfg.boards.map(() => []);
    const last = samples.length - (straight ? 1 : 0); // a straight road does not loop
    for (let i = 0; i < last; i++) {
      const p = samples[i];
      for (const side of [-1, 1]) {
        const c = span(i, side, 0.3, 2.75), run = { ...c, s: [0.03, 0.03, c.len] };
        if (i % level.post === 0) posts.push({ ...span(i, side, 0.08, 0.5), s: [0.1, 1, 0.14] });
        arms.push({ x: p.x + p.nx * side * (p.half + margin + 0.15), y: height(p, side * (p.half + margin)) + 2.65, z: p.z + p.nz * side * (p.half + margin + 0.15), ry: Math.atan2(p.tx, p.tz), s: [0.4, 0.07, 0.07] });
        cables.push(run);
        if (straight) {
          posts.push({ ...span(i, side, 0.32, 1.35), s: [0.09, 2.7, 0.09] });
          panels.push({ ...span(i, side, 0.3, 1.8), s: [0.02, 1.4, c.len] });
        }
        if (Math.abs(p.curve) > 1 / 120 && Math.sign(p.curve) === -side) {
          const t = span(i, side, -0.7, 0.5);
          blocks[i % 2].push({ ...t, s: [0.8, 1, t.len * 0.98] });
        } else if (i % cfg.boardEvery === 0) {
          const b = (i / cfg.boardEvery) % boards.length | 0;
          boards[b].push({ ...span(i, side, 0.26, 1.75), ry: Math.atan2(side * p.nx, side * p.nz) });
        }
      }
    }
    put(box(1, 1, 1), steel, posts);
    put(box(1, 1, 1), steel, arms);
    put(box(1, 1, 1), steel, cables);
    if (panels.length) {
      const wire = material(scene, '#9aa2a8', 0.5, 0.8);
      wire.alpha = 0.22;
      put(box(1, 1, 1), wire, panels);
    }
    blocks.forEach((list, i) => put(box(1, 1, 1), material(scene, cfg.tecpro[i], 0.75), list));
    // TecPro takes the place of the tyre stacks, on the same footprint.
    for (const m of scene.meshes) {
      if (m.name === 'tyre' && m.isEnabled() && blocks.some((b) => b.length)) { m.setEnabled(false); undo.push(() => m.isDisposed() || m.setEnabled(true)); }
    }
    cfg.boards.forEach(([text, color], i) => {
      const t = new B.DynamicTexture('rxBoard', { width: 512, height: 96 }, scene, true);
      t.drawText(text, null, 68, 'bold 56px sans-serif', '#e9e9e6', color);
      const m = material(scene, '#ffffff', 0.65);
      m.albedoTexture = t;
      m.backFaceCulling = true;
      put(B.MeshBuilder.CreatePlane('rxBoardPlane', { width: 3.6, height: 0.68 }, scene), m, boards[i]);
    });

    // Extra grandstands with spectators, on the outside of the sharpest clear corners.
    if (route.theme === 'city' && !route.stands) return; // street circuit buildings leave no safe room
    const max = Math.min(cfg.stands, level.stands);
    const wanted = level === LEVEL.low ? 'performance' : level === LEVEL.ultra ? 'ultra' : 'high';
    // Configured RealX-only stands. Shared ones are already built by the scenery.
    const own = route.stands?.filter((s) => s.model === 'pavilion' && s.enabled && s.engines.includes('realx') && !s.engines.includes('default') && s.quality.includes(wanted));
    if (own && !own.length) return;
    own?.forEach((s) => limit(placedStand(scene, s), s));
    const stands = own ? own.map((s) => ({ x: s.position[0], y: s.position[1], z: s.position[2], heading: ((s.rotation + 90) * Math.PI) / 180, side: 1, length: s.length * s.scale }))
      : straight
      ? (max ? [{ x: route.half + 10, y: 0, z: 50 - (route.length < 800 ? 20 : 0), heading: 0, side: 1, length: 60 }] : [])
      : planStands(samples, { margin, terrain: route.terrain, distance: (x, z) => route.nearest(x, z).distance,
        blocked: (x, z) => !route.custom && Math.abs(x) < 80 && z > -200 && z < 300 }, max);
    if (!own) stands.forEach((s) => grandstand(scene, s));
    // Plinths fill the gap where the ground falls away from an elevated road.
    put(box(1, 1, 1), material(scene, '#8f8c85', 0.9), stands.map((s) => ({
      x: s.x + Math.cos(s.heading) * 6 * s.side, y: s.y - 1.51, z: s.z - Math.sin(s.heading) * 6 * s.side, ry: s.heading, s: [12.5, 3, s.length],
    })));
    clearVegetation(stands);
    // High-detail vegetation is built on first use, possibly after the stands, so check again then.
    const picker = document.getElementById('vegQ');
    const recheck = () => clearVegetation(stands);
    picker?.addEventListener('change', recheck);
    undo.unshift(() => picker?.removeEventListener('change', recheck));
  }

  // Shrinks trees and plants that reach into a new grandstand, and restores them on release.
  function clearVegetation(stands) {
    // Distance from the stand's footprint (roof included) is compared with how far the plant spreads.
    const touches = (x, z, reach) => stands.some((s) => {
      const dx = x - s.x, dz = z - s.z, sin = Math.sin(s.heading), cos = Math.cos(s.heading);
      const out = (dx * cos - dz * sin) * s.side, along = dx * sin + dz * cos;
      return Math.hypot(Math.max(-0.7 - out, 0, out - 12.3), Math.max(Math.abs(along) - s.length / 2 - 1.5, 0)) < reach;
    });
    for (const mesh of scene.meshes) {
      const data = VEGETATION.test(mesh.name) && mesh._thinInstanceDataStorage?.matrixData;
      if (!data) continue;
      const tall = mesh.getBoundingInfo && (mesh.getVerticesData('position') || []).some((v, i) => i % 3 === 1 && v > 3);
      const saved = data.slice();
      let changed = false;
      for (let o = 0; o < data.length; o += 16) {
        if (!data[o + 5]) continue; // already cleared
        const reach = (tall ? 4.5 : 1) * Math.hypot(data[o], data[o + 2]);
        if (touches(data[o + 12], data[o + 14], reach)) { data.fill(0, o, o + 12); changed = true; }
      }
      if (!changed) continue;
      mesh.thinInstanceBufferUpdated('matrix');
      undo.push(() => { if (!mesh.isDisposed()) { data.set(saved); mesh.thinInstanceBufferUpdated('matrix'); } });
    }
  }

  async function apply(q) {
    const mesh = scene.meshes.find((m) => m.metadata?.rxRoad);
    if (mesh === road && detail === q.detail) return;
    release();
    if (!mesh) return;
    road = mesh; detail = q.detail;
    const mine = ticket;
    let cfg = {};
    try {
      const res = await fetch(`assets/tracks/${mesh.metadata.rxId}/environment.json`);
      if (res.ok) cfg = await res.json();
    } catch (e) { console.warn('RealX environment config ignored', e); }
    if (mine !== ticket || mesh.isDisposed()) return;
    const lists = () => [scene.meshes, scene.materials, scene.textures];
    const before = lists().map((list) => new Set(list));
    try { build(mesh.metadata.rxRoad, { ...DEFAULTS, ...cfg }, LEVEL[q.detail] || LEVEL.high); }
    catch (e) { console.error('RealX trackside failed', e); }
    owned = lists().flatMap((list, i) => list.filter((item) => !before[i].has(item) && item !== scene.environmentBRDFTexture));
  }

  return { apply, release };
}
