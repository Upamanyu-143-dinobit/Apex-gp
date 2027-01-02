import * as store from './store.js';
import * as model from '../track/stands.js';
import * as config from '../track/config.js';
import { createRoute } from '../track/route.js';

const num = (f, label, step) => `<label>${label} <input type="number" data-g="${f}" step="${step}"></label>`;
const HTML = `<summary>Grandstands</summary>
<canvas width="900" height="720" aria-label="Grandstand map. Drag a stand to move it, drag empty space to pan, scroll to zoom." style="width:100%;background:#10141b;touch-action:none"></canvas>
<nav><button data-gs="in">Zoom +</button><button data-gs="out">Zoom −</button><button data-gs="focus">Find stand</button><button data-gs="fit">Fit</button></nav>
<label>Stand <select data-g="pick"></select></label>
<nav><button data-gs="add">Add stand</button><button data-gs="confirm" class="primary" hidden>Confirm</button><button data-gs="cancel" hidden>Cancel</button></nav>
<nav><button data-gs="copy">Duplicate</button><button data-gs="remove">Delete</button><button data-gs="left">⟲ 5°</button><button data-gs="right">⟳ 5°</button></nav>
<label>Model <select data-g="model">${Object.entries(model.MODELS).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
<label>Enabled <input type="checkbox" data-g="enabled"></label>
${num('x', 'X (m)', 1)}${num('y', 'Y (m)', 0.1)}${num('z', 'Z (m)', 1)}${num('rotation', 'Rotation (°)', 5)}${num('scale', 'Scale', 0.1)}${num('length', 'Length (m)', 2)}${num('rows', 'Rows (tiered)', 1)}${num('density', 'Crowd 0–1', 0.05)}${num('visibility', 'Visible to (m, 0 = no limit)', 50)}
${model.PRESETS.map((p) => `<label>Show on ${p} <input type="checkbox" data-q="${p}"></label>`).join('')}
${model.ENGINES.map((p) => `<label>${p === 'realx' ? 'AA RealX' : 'Default engine'} <input type="checkbox" data-e="${p}"></label>`).join('')}
<label>Seat / structure colour <input data-g="color" placeholder="#rrggbb"></label><label>Roof colour (covered) <input data-g="roofColor" placeholder="#rrggbb"></label>
<nav><button data-gs="reset">Reset to file</button></nav>
<label>Import <input type="file" data-g="file" accept=".json"></label>
<output></output>`;

export function createStandsPanel(parent, changed) {
  const root = parent.appendChild(Object.assign(document.createElement('details'), { innerHTML: HTML }));
  const f = (n) => root.querySelector(`[data-g="${n}"]`), b = (n) => root.querySelector(`[data-gs="${n}"]`);
  const canvas = root.querySelector('canvas'), g = canvas.getContext('2d');
  let id = '', route, items, index = 0, ghost = null, history = [], at = 0, zoom = 1, pan = [0, 0], base = 1, drag = null, request = 0;
  const say = (t) => { root.querySelector('output').textContent = t; };
  const definition = async (t) => store.get(t) || (await fetch(`assets/tracks/${t}/track.json`)).json();

  async function list() {
    const registry = await (await fetch('assets/registry.json')).json();
    const all = await Promise.all([...registry.tracks, ...Object.keys(store.all())].map(async (t) => [t, await definition(t).catch(() => null)]));
    f('track').replaceChildren(...all.filter(([, d]) => d?.centerline && d.generator === 'circuit').map(([t, d]) => new Option(d.name, t)));
    if (id) f('track').value = id;
    await open(f('track').value);
  }
  async function open(track, useSaved = true) {
    const mine = ++request;
    const def = await definition(track), file = await model.fromFile(track), local = useSaved ? model.saved(track) : null;
    if (mine !== request) return;
    id = track; route = createRoute(def); ghost = null;
    const found = [local, file].find((c) => c && !model.validate(c.items).length);
    items = structuredClone(found ? found.items : model.automatic(route));
    history = [JSON.stringify(items)]; at = index = 0;
    fit();
    say(found === undefined ? 'Automatic stands (none configured).' : found === local ? 'Editing the copy saved in this browser.' : 'Loaded track-config.json.');
  }
  const scale = () => base * zoom;
  function fit() {
    const xs = route.samples.map((p) => p.x), zs = route.samples.map((p) => p.z);
    pan = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    base = Math.min(canvas.width / (Math.max(...xs) - Math.min(...xs) + 100), canvas.height / (Math.max(...zs) - Math.min(...zs) + 100));
    zoom = 1; draw();
  }
  const screen = (x, z) => [canvas.width / 2 + (x - pan[0]) * scale(), canvas.height / 2 - (z - pan[1]) * scale()];
  const world = (e) => {
    const r = canvas.getBoundingClientRect();
    return [pan[0] + ((e.clientX - r.left) / r.width - 0.5) * canvas.width / scale(), pan[1] - ((e.clientY - r.top) / r.height - 0.5) * canvas.height / scale()];
  };
  function draw() {
    g.clearRect(0, 0, canvas.width, canvas.height);
    const path = (list) => { g.beginPath(); list.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...screen(...p))); g.closePath(); };
    const line = route.samples.map((p) => [p.x, p.z]);
    path(line); g.lineJoin = 'round'; g.strokeStyle = '#6b3b3b'; g.lineWidth = route.wall * 2 * scale(); g.stroke(); // barriers
    g.strokeStyle = '#4a5260'; g.lineWidth = Math.max(3, route.half * 2 * scale()); g.stroke();
    const shape = (s, fill, edge) => {
      path(model.corners(s)); g.fillStyle = fill; g.fill(); g.strokeStyle = edge; g.lineWidth = 1.5; g.stroke();
      const a = screen(...model.at(s, model.depth(s) / 2, 0)), t = screen(...model.at(s, -Math.max(6, 12 / scale()), 0)); // facing arrow
      g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(...a); g.lineTo(...t); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(...t, 2.5, 0, 7); g.fill();
    };
    items.forEach((s, i) => shape(s, !s.enabled ? '#55596166' : s.engines.includes('default') ? '#3d7be0aa' : '#a45ee0aa', i === index ? '#ffd21f' : '#9db7e8'));
    if (ghost) shape(ghost, ghost.problem ? '#ff4d4d99' : '#39e58c99', '#fff');
    f('pick').replaceChildren(...items.map((s, i) => new Option(`${s.id}${s.enabled ? '' : ' (off)'}`, i)));
    f('pick').value = index;
    const s = ghost || items[index];
    root.querySelectorAll('[data-g]').forEach((el) => {
      const n = el.dataset.g;
      if (['track', 'pick', 'file'].includes(n)) return;
      el.disabled = !s;
      const v = !s ? '' : n === 'x' ? s.position[0] : n === 'y' ? s.position[1] : n === 'z' ? s.position[2] : s[n];
      if (n === 'enabled') el.checked = !!v; else el.value = v;
    });
    root.querySelectorAll('[data-q]').forEach((el) => { el.checked = !!s?.quality.includes(el.dataset.q); });
    root.querySelectorAll('[data-e]').forEach((el) => { el.checked = !!s?.engines.includes(el.dataset.e); });
    b('confirm').hidden = b('cancel').hidden = !ghost;
    b('add').hidden = !!ghost;
  }
  function commit() {
    const text = JSON.stringify(items);
    draw(); say('Not saved yet.'); changed();
  }
  function travel(by) {
    at = Math.max(0, Math.min(history.length - 1, at + by));
    items = JSON.parse(history[at]); ghost = null;
    index = Math.max(0, Math.min(index, items.length - 1));
    draw();
  }
  // Apply a change to the preview or the selected stand; geometry changes must stay clear.
  function change(edit, geometry = true) {
    const current = ghost || items[index];
    if (!current) return;
    const next = structuredClone(current);
    edit(next);
    const invalid = model.validate([next]);
    if (invalid.length) { draw(); return say(invalid.join(' ')); }
    const problem = geometry && next.enabled ? model.blocker(route, next, items) : '';
    if (ghost) { ghost = { ...next, problem }; draw(); return say(problem || 'Clear. Confirm to add.'); }
    if (problem) { draw(); return say(`Not applied: ${problem}`); }
    items[index] = next; commit();
  }
  // Puts the preview at a point, on its side of the road and facing it.
  function preview([x, z]) {
    const p = route.nearest(x, z).p;
    const h = Math.atan2(p.x - x, p.z - z);
    ghost.position = [Math.round(x), 0, Math.round(z)];
    ghost.rotation = Math.round((h * 180) / Math.PI + 360) % 360;
    ghost.position[1] = model.ground(route, ghost);
    ghost.problem = model.blocker(route, ghost, items);
    draw(); say(ghost.problem || 'Clear. Click to hold, then Confirm.');
  }
  const newId = () => { let n = 1; while (items.some((s) => s.id === `stand-${n}`)) n++; return `stand-${n}`; };
  const usable = () => { const e = model.validate(items); if (e.length) say(e.join(' ')); return !e.length; };
  const actions = {
    in: () => { zoom = Math.min(20, zoom * 1.5); draw(); }, out: () => { zoom = Math.max(1, zoom / 1.5); draw(); }, fit,
    focus() { const s = items[index]; if (s) { pan = [s.position[0], s.position[2]]; zoom = 6; draw(); } },
    add() { ghost = model.create({ id: newId(), held: false }); preview([pan[0], pan[1]]); say('Move over the map, click to hold the preview, then Confirm.'); },
    confirm() {
      if (ghost.problem) return say(ghost.problem);
      const { problem, held, ...s } = ghost;
      index = items.push(s) - 1; ghost = null; commit();
    },
    cancel() { ghost = null; draw(); },
    copy() {
      const s = items[index];
      if (!s) return;
      const next = { ...structuredClone(s), id: newId() };
      delete next.auto;
      const h = (s.rotation * Math.PI) / 180, step = model.span(s) + 4;
      for (const k of [1, -1, 2, -2]) {
        next.position = [s.position[0] + Math.cos(h) * step * k, s.position[1], s.position[2] - Math.sin(h) * step * k];
        next.position[1] = model.ground(route, next);
        if (!model.blocker(route, next, items)) { index = items.push(next) - 1; return commit(); }
      }
      say('No clear space beside this stand. Use Add stand.');
    },
    remove() { if (ghost || !items[index]) return; items.splice(index, 1); index = Math.max(0, index - 1); commit(); },
    left: () => change((s) => { s.rotation = (s.rotation + 355) % 360; }), right: () => change((s) => { s.rotation = (s.rotation + 5) % 360; }),
    undo: () => travel(-1), redo: () => travel(1),
    save() { if (!usable()) return; try { model.save(id, items); say('Saved in this browser. Reload the game to see it.'); } catch { say('Browser storage unavailable. Use Export.'); } },
    async export() {
      if (!usable()) return;
      const drs = config.saved(id) || (await config.fromFile(id)) || { version: config.VERSION, track: id, drs: { zones: [] } };
      const url = URL.createObjectURL(new Blob([JSON.stringify({ ...drs, grandstands: { items } }, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: 'track-config.json' }).click();
      URL.revokeObjectURL(url);
    },
    async reset() { const f = await model.fromFile(id); items = f ? f.items : model.automatic(route); index = 0; ghost = null; commit(); },
  };
  root.addEventListener('click', (e) => { const el = e.target.closest('[data-gs]'); if (el && items) actions[el.dataset.gs](); });
  root.addEventListener('keydown', (e) => e.stopPropagation());
  root.addEventListener('change', async (e) => {
    const { g: n, q, e: engine } = e.target.dataset, v = e.target.value, on = e.target.checked;
    if (n === 'track') return open(v);
    if (!items) return;
    if (n === 'pick') { index = Number(v); ghost = null; return draw(); }
    if (n === 'file') {
      try {
        const next = JSON.parse(await e.target.files[0].text()), errors = next.track !== id ? [`This file is not for "${id}".`] : model.validate(next.grandstands?.items);
        if (errors.length) say(errors.join(' ')); else { items = next.grandstands.items; index = 0; ghost = null; commit(); }
      } catch { say('That file is not valid JSON.'); }
      e.target.value = '';
      return;
    }
    const toggle = (list, x) => (on ? [...new Set([...list, x])] : list.filter((y) => y !== x));
    if (q) return change((s) => { s.quality = toggle(s.quality, q); }, false);
    if (engine) return change((s) => { s.engines = toggle(s.engines, engine); });
    const axis = { x: 0, y: 1, z: 2 }[n];
    change((s) => {
      if (axis !== undefined) { s.position[axis] = Number(v); if (axis !== 1) s.position[1] = model.ground(route, s); }
      else if (n === 'enabled') s.enabled = on;
      else s[n] = ['model', 'color', 'roofColor'].includes(n) ? v.trim() : Number(v);
    }, !['color', 'roofColor', 'density', 'visibility'].includes(n));
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!items) return;
    const p = world(e);
    canvas.setPointerCapture(e.pointerId);
    if (ghost) { ghost.held = true; preview(p); return; }
    const hit = items.findIndex((s) => { const h = (s.rotation * Math.PI) / 180, [cx, cz] = model.at(s, model.depth(s) / 2, 0), dx = p[0] - cx, dz = p[1] - cz;
      return Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < model.span(s) / 2 + 3 && Math.abs(dx * Math.sin(h) + dz * Math.cos(h)) < model.depth(s) / 2 + 3; });
    if (hit >= 0) { index = hit; drag = { from: p, origin: [...items[hit].position], moved: false }; draw(); }
    else drag = { from: p, pan: true };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = world(e);
    if (ghost) { if (!ghost.held) preview(p); return; }
    if (!drag) return;
    if (drag.pan) { pan = [pan[0] + drag.from[0] - p[0], pan[1] + drag.from[1] - p[1]]; return draw(); }
    const s = items[index], dx = p[0] - drag.from[0], dz = p[1] - drag.from[1];
    if (!drag.moved && Math.hypot(dx, dz) * scale() < 4) return;
    drag.moved = true;
    s.position = [Math.round(drag.origin[0] + dx), s.position[1], Math.round(drag.origin[2] + dz)];
    draw();
    say(model.blocker(route, s, items) || 'Release to place.');
  });
  const release = () => {
    if (drag?.moved) {
      const s = items[index];
      s.position[1] = model.ground(route, s);
      const problem = s.enabled ? model.blocker(route, s, items) : '';
      if (problem) { s.position = drag.origin; draw(); say(`Move cancelled: ${problem}`); } else commit();
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (items) actions[e.deltaY < 0 ? 'in' : 'out'](); }, { passive: false });
  const api = {
    async load(track, def) {
      const file = await model.fromFile(track), found = [model.saved(track), file].find((c) => c && !model.validate(c.items).length);
      id = track; route = createRoute(def); ghost = null; index = 0; items = structuredClone(found ? found.items : model.automatic(route)); fit(); say('');
      return !!found;
    },
    get: () => items,
    set(next) { items = next; ghost = null; index = Math.max(0, Math.min(index, items.length - 1)); draw(); },
    show(def) { route = createRoute(def); if (canvas.clientWidth) { canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; fit(); } else draw(); },
    index: () => index,
    // 3D tools edit through the same validation as the inspector.
    transform(dx, dz, turn, grow) {
      change((s) => {
        s.position[0] += dx; s.position[2] += dz; s.rotation = (s.rotation + turn + 360) % 360;
        s.scale = Math.round(Math.max(0.5, Math.min(2, s.scale * grow)) * 100) / 100;
        s.position[1] = model.ground(route, s);
      });
    },
    select(i) { index = i; ghost = null; draw(); },
  };
  return api;
}
