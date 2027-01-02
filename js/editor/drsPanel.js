import * as store from './store.js';
import * as config from '../track/config.js';
import { withStands } from '../track/stands.js';
import { createRoute } from '../track/route.js';
import { zonesFor } from '../hybrid/system.js';

const HTML = `<summary>DRS zones</summary>
<canvas width="900" height="720" aria-label="DRS map. Click the track to place the chosen point." style="width:100%;background:#10141b;cursor:crosshair"></canvas>
<label>Zone <select data-f="zone"></select></label>
<nav><button data-drs="add">Add zone</button><button data-drs="remove">Remove zone</button></nav>
<label>Name <input data-f="name" maxlength="30"></label>
<label>Enabled <input type="checkbox" data-f="enabled"></label>
<label>Map click places <select data-f="point"><option value="detect">Detection (yellow)</option><option value="start">Activation (green)</option><option value="end">End (red)</option></select></label>
<label>Detection (m) <input type="number" data-f="detect" min="0" step="5"></label>
<label>Activation (m) <input type="number" data-f="start" min="0" step="5"></label>
<label>End (m) <input type="number" data-f="end" min="0" step="5"></label>
<nav><button data-drs="reset">Reset to file</button></nav>
<label>Import <input type="file" data-f="file" accept=".json"></label>
<output></output>`;

export function createDrsPanel(parent, changed) {
  const root = parent.appendChild(Object.assign(document.createElement('details'), { innerHTML: HTML }));
  const f = (name) => root.querySelector(`[data-f="${name}"]`);
  const canvas = root.querySelector('canvas'), g = canvas.getContext('2d');
  let id = '', data, route, view, index = 0, history = [], at = 0, request = 0;
  const say = (text) => { root.querySelector('output').textContent = text; };
  const zone = () => data.drs.zones[index];

  async function definition(track) {
    return store.get(track) || (await fetch(`assets/tracks/${track}/track.json`)).json();
  }
  async function list() {
    const registry = await (await fetch('assets/registry.json')).json();
    const all = await Promise.all([...registry.tracks, ...Object.keys(store.all())].map(async (t) => [t, await definition(t).catch(() => null)]));
    f('track').replaceChildren(...all.filter(([, d]) => d?.centerline).map(([t, d]) => new Option(d.name, t)));
    if (id) f('track').value = id;
    await open(f('track').value);
  }
  // The starting point when a circuit has no file: exactly what the game would choose itself.
  function automatic(def) {
    return { version: config.VERSION, track: id, drs: { zones: zonesFor(route.samples, route.length, def.drs).map((z, i) => (
      { name: `DRS ${i + 1}`, enabled: true, detect: z.detect / route.length, start: z.start / route.length, end: z.end / route.length })) } };
  }
  async function open(track, useSaved = true) {
    const mine = ++request;
    const def = await definition(track), file = await config.fromFile(track), local = useSaved ? config.saved(track) : null;
    if (mine !== request) return;
    id = track;
    route = createRoute(def);
    const found = [local, file].find((c) => c && !config.validate(c, id).length);
    data = structuredClone(found || automatic(def));
    history = [JSON.stringify(data)]; at = index = 0;
    draw();
    say(found ? (found === local ? 'Editing the copy saved in this browser.' : 'Loaded track-config.json.') : 'Automatic zones (no file).');
  }
  function commit() {
    const text = JSON.stringify(data);
    draw();
    changed();
    say(config.validate(data, id).join(' ') || 'Not saved yet.');
  }
  function travel(by) {
    at = Math.max(0, Math.min(history.length - 1, at + by));
    data = JSON.parse(history[at]);
    index = Math.max(0, Math.min(index, data.drs.zones.length - 1));
    draw();
  }

  function draw() {
    const S = route.samples, xs = S.map((p) => p.x), zs = S.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const k = Math.min((canvas.width - 24) / (maxX - minX), (canvas.height - 24) / (maxZ - minZ));
    view = (p) => [canvas.width / 2 + (p.x - (minX + maxX) / 2) * k, canvas.height / 2 - (p.z - (minZ + maxZ) / 2) * k];
    g.clearRect(0, 0, canvas.width, canvas.height);
    const line = (list, color, width) => {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath();
      list.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...view(p)));
      g.stroke();
    };
    const dot = (p, color, r) => { g.fillStyle = color; g.beginPath(); g.arc(...view(p), r, 0, 7); g.fill(); };
    const sample = (t) => S.find((p) => p.s >= t * route.length) || S[0];
    line([...S, S[0]], '#4a5260', 5);
    data.drs.zones.forEach((z, i) => {
      const inside = (p) => (p.s / route.length - z.start + 1) % 1 <= (z.end - z.start + 1) % 1;
      const ordered = [...S.filter((p) => p.s >= z.start * route.length), ...S.filter((p) => p.s < z.start * route.length)].filter(inside);
      line(ordered, !z.enabled ? '#7b8290' : i === index ? '#39e58c' : '#1f8f5a', i === index ? 5 : 3);
      const r = i === index ? 5 : 3;
      dot(sample(z.detect), '#ffd21f', r); dot(sample(z.start), '#39e58c', r); dot(sample(z.end), '#ff4d4d', r);
    });
    dot(S[0], '#ffffff', 3);
    f('zone').replaceChildren(...data.drs.zones.map((z, i) => new Option(z.name, i)));
    f('zone').value = index;
    const z = zone();
    for (const name of ['name', 'enabled', 'detect', 'start', 'end']) f(name).disabled = !z;
    f('name').value = z?.name || '';
    f('enabled').checked = !!z?.enabled;
    for (const name of ['detect', 'start', 'end']) f(name).value = z ? Math.round(z[name] * route.length) : '';
  }

  const usable = () => { const errors = config.validate(data, id); if (errors.length) say(errors.join(' ')); return !errors.length; };
  const actions = {
    add() {
      const z = data.drs.zones;
      if (z.length >= 6) return say('Maximum 6 zones.');
      index = z.push({ name: `DRS ${z.length + 1}`, enabled: false, detect: 0, start: 0.02, end: 0.08 }) - 1;
      commit();
    },
    remove() { data.drs.zones.splice(index, 1); index = 0; commit(); },
    undo: () => travel(-1), redo: () => travel(1),
    save() {
      if (!usable()) return;
      try { config.save(data); say('Saved in this browser. Reload the game to drive it.'); } catch { say('Browser storage unavailable. Use Export.'); }
    },
    export() {
      if (!usable()) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(withStands(data), null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: 'track-config.json' }).click();
      URL.revokeObjectURL(url);
    },
    async reset() { const f = await config.fromFile(id); data = f || automatic(def0); index = 0; commit(); },
  };

  root.addEventListener('click', (e) => { const b = e.target.closest('[data-drs]'); if (b && data) actions[b.dataset.drs](); });
  // Keep Delete and arrow keys from reaching the track-point shortcuts.
  root.addEventListener('keydown', (e) => e.stopPropagation());
  root.addEventListener('change', async (e) => {
    const name = e.target.dataset.f;
    if (name === 'track') return open(e.target.value);
    if (!data) return;
    if (name === 'zone') { index = Number(e.target.value); return draw(); }
    if (name === 'file') {
      try {
        const next = JSON.parse(await e.target.files[0].text()), errors = config.validate(next, id);
        if (errors.length) return say(errors.join(' '));
        data = next; index = 0; commit();
      } catch { say('That file is not valid JSON.'); }
      e.target.value = '';
      return;
    }
    const z = zone();
    if (!z || name === 'point') return;
    if (name === 'name') z.name = e.target.value;
    else if (name === 'enabled') z.enabled = e.target.checked;
    else z[name] = Math.min(0.9999, Math.max(0, Number(e.target.value) / route.length));
    commit();
  });
  canvas.addEventListener('click', (e) => {
    if (!data || !zone()) return;
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * canvas.width / r.width, y = (e.clientY - r.top) * canvas.height / r.height;
    const gap = (p) => Math.hypot(view(p)[0] - x, view(p)[1] - y);
    const nearest = route.samples.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    if (gap(nearest) > 15) return;
    zone()[f('point').value] = nearest.s / route.length;
    commit();
  });
  let def0;
  const api = {
    async load(track, def) {
      const file = await config.fromFile(track), found = [config.saved(track), file].find((c) => c && !config.validate(c, track).length);
      id = track; def0 = def; route = createRoute(def); index = 0; data = structuredClone(found || automatic(def)); draw(); say('');
      return !!found;
    },
    get: () => data,
    set(next) { data = next; index = Math.max(0, Math.min(index, data.drs.zones.length - 1)); draw(); },
    show(def) { def0 = def; route = createRoute(def); draw(); },
  };
  return api;
}
