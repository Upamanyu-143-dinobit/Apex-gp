import * as store from './store.js';
import { createRoute } from '../track/route.js';

const HTML = `<canvas id="map" tabindex="0" aria-label="Track editor map. Click Add points to place points; drag existing points to move them."></canvas><div class="tools card">
<nav><button data-ed="exit">Menu</button><button data-ed="undo">Undo</button><button data-ed="redo">Redo</button></nav>
<label>Name <input id="edName" maxlength="40"></label><label>Notes <input id="edNotes" maxlength="120"></label>
<nav><button data-ed="add">Add points</button><button data-ed="insert">Insert after</button><button data-ed="delete">Delete point</button></nav>
<nav><button data-ed="start">Set as start</button><button data-ed="reverse">Reverse</button><button data-ed="smooth">Smooth</button></nav>
<nav><button data-ed="in">Zoom +</button><button data-ed="out">Zoom −</button><button data-ed="fit">Fit track</button></nav>
<nav><button data-ed="prev">◀ Point</button><output id="edPoint">Point 1 / 0</output><button data-ed="next">Point ▶</button></nav>
<label>Height (m) <input type="range" data-k="2" min="0" max="40"><output></output></label>
<label>Width (m) <input type="range" data-k="3" min="8" max="24"><output></output></label>
<label>Bank (°, + right side low) <input type="range" data-k="4" min="-12" max="12"><output></output></label>
<label>Width for all points <input type="range" id="edAll" min="8" max="24" value="14"></label>
<canvas id="profile" height="60"></canvas><output id="edInfo"></output>
<nav><button class="primary" data-ed="test">Test drive</button><button data-ed="preview">3D preview</button><button data-ed="save">Save</button></nav>
<label>Saved <select id="edSaved"></select></label>
<nav><button data-ed="new">New template</button><button data-ed="empty">New empty</button></nav>
<nav><button data-ed="copy">Duplicate</button><button data-ed="remove">Delete track</button></nav>
<textarea id="edJson" rows="3" placeholder="track.json text"></textarea>
<nav><button data-ed="export">Export</button><button data-ed="import">Import</button></nav>
<input type="file" id="edFile" accept=".json"></div>`;

export function createEditor({ menu, trackManager, camera, scene }) {
  const $ = (id) => document.getElementById(id);
  const host = $('editor');
  host.innerHTML = HTML;
  const map = $('map'), ctx = map.getContext('2d');
  const sliders = [...host.querySelectorAll('[data-k]')];
  let def, history, at, selected = 0, adding = false, zoom = 1.6, pan = [0, 0], drag = null, armed = false;

  const say = (text) => { $('edInfo').textContent = text; };
  function open(next) {
    def = structuredClone(next);
    history = [JSON.stringify(def)];
    at = selected = 0;
    draw();
  }
  function commit() {
    const text = JSON.stringify(def);
    if (text !== history[at]) { history.splice(++at, Infinity, text); if (history.length > 100) { history.shift(); at--; } }
    draw();
  }
  function step(by) {
    at = Math.max(0, Math.min(history.length - 1, at + by));
    def = JSON.parse(history[at]);
    selected = Math.min(selected, Math.max(0, def.centerline.length - 1));
    draw();
  }

  const scale = () => (Math.min(map.width, map.height) / 1400) * zoom;
  function fit() {
    const c = def.centerline;
    if (!c.length) { pan = [0, 0]; zoom = 1.6; draw(); return; }
    const xs = c.map(p => p[0]), zs = c.map(p => p[1]);
    pan = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 100);
    zoom = Math.max(.45, Math.min(4, 1050 / span));
    draw();
  }
  const toScreen = (x, z) => [map.width / 2 + (x - pan[0]) * scale(), map.height / 2 - (z - pan[1]) * scale()];
  const toWorld = (e) => {
    const r = map.getBoundingClientRect();
    return [pan[0] + (e.clientX - r.left - r.width / 2) / scale(), pan[1] - (e.clientY - r.top - r.height / 2) / scale()].map((v) => Math.round(Math.max(-700, Math.min(700, v))));
  };

  function draw() {
    map.width = map.clientWidth || 300;
    map.height = map.clientHeight || 300;
    const c = def.centerline, profile = $('profile'), p = profile.getContext('2d');
    ctx.clearRect(0, 0, map.width, map.height);
    ctx.fillStyle = '#10141b'; ctx.fillRect(0, 0, map.width, map.height);
    const grid = 50 * scale();
    if (grid > 8) { ctx.strokeStyle = '#252c36'; ctx.lineWidth = 1; for (let x = (map.width / 2 + (-pan[0] * scale())) % grid; x < map.width; x += grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, map.height); ctx.stroke(); } for (let y = (map.height / 2 + pan[1] * scale()) % grid; y < map.height; y += grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(map.width, y); ctx.stroke(); } }
    profile.width = profile.clientWidth || 260;
    if (c.length > 3) {
      const { samples } = createRoute({ ...def, race: { startFinish: c[0] } });
      ctx.lineCap = 'round';
      samples.forEach((a, i) => {
        const b = samples[(i + 1) % samples.length];
        ctx.strokeStyle = `hsl(${220 - a.y * 5} 40% ${35 + a.y}%)`; // higher = warmer
        ctx.lineWidth = Math.max(2, a.half * 2 * scale());
        ctx.beginPath(); ctx.moveTo(...toScreen(a.x, a.z)); ctx.lineTo(...toScreen(b.x, b.z)); ctx.stroke();
      });
      p.strokeStyle = '#ff5a1f';
      p.beginPath();
      samples.forEach((a, i) => p.lineTo((i / samples.length) * profile.width, profile.height - 5 - (a.y / 40) * 50));
      p.stroke();
    }
    c.forEach(([x, z], i) => {
      ctx.fillStyle = i === selected ? '#ff5a1f' : i ? '#eef0f3' : '#39d98a';
      ctx.beginPath(); ctx.arc(...toScreen(x, z), i === selected ? 9 : 6, 0, 7); ctx.fill();
    });
    sliders.forEach((s) => {
      s.value = c[selected]?.[s.dataset.k] ?? 0;
      s.nextElementSibling.value = s.value;
    });
    $('edPoint').textContent = c.length ? `Point ${selected + 1} / ${c.length}` : 'No points';
    $('edName').value = def.name;
    $('edNotes').value = def.description;
    const copy = structuredClone(def);
    const { errors, warnings } = store.validate(copy);
    say([!errors.length ? `Length ${copy.length} m` : '', ...errors, ...warnings].filter(Boolean).join(' · '));
    host.querySelector('[data-ed=add]').classList.toggle('selected', adding);
  }

  function list() {
    $('edSaved').replaceChildren(new Option('Load a saved track…', ''), ...Object.values(store.all()).map((t) => new Option(t.name, t.id)));
  }
  function save() {
    const { errors } = store.validate(def);
    if (errors.length) { say(`Not saved: ${errors.join(' ')}`); return false; }
    try { store.put(def); } catch { say('Browser storage is unavailable or full. Export the text instead.'); return false; }
    menu.refreshTrack(def.id, def);
    list();
    say(`Saved “${def.name}”.`);
    return true;
  }
  async function world(mode) {
    const { errors } = store.validate(def);
    if (errors.length) return say(errors.join(' '));
    say('Building the track…');
    try { await trackManager.load(def.id, structuredClone(def)); } catch { return say('The track could not be built.'); }
    document.body.classList.add(mode);
    if (mode === 'testing') return menu.close();
    // 3D preview: the real track, viewed with a wide orbit camera.
    const s = createRoute(def).samples, p = s[Math.floor(s.length / 2)];
    const focus = def.centerline[selected] || [p.x, p.z, p.y];
    camera.upperRadiusLimit = 1500;
    camera.panningSensibility = 8;
    camera.target.set(focus[0], focus[2], focus[1]);
    camera.radius = 350;
    camera.beta = 0.8;
    scene.fogDensity = 0.0002;
  }
  $('back').addEventListener('click', () => {
    document.body.classList.remove('testing', 'preview');
    camera.panningSensibility = 0;
    camera.upperRadiusLimit = 18;
    camera.radius = 7;
    camera.beta = 1.3;
    menu.showEditor();
  });

  const actions = {
    undo: () => step(-1), redo: () => step(1),
    add: () => { adding = !adding; draw(); },
    insert: () => {
      const c = def.centerline, a = c[selected], b = c[(selected + 1) % c.length];
      if (!a) return;
      c.splice(++selected, 0, a.map((v, k) => Math.round((v + b[k]) / 2)));
      commit();
    },
    delete: () => { def.centerline.splice(selected, 1); selected = Math.max(0, selected - 1); commit(); },
    start: () => { def.centerline.push(...def.centerline.splice(0, selected)); selected = 0; commit(); },
    reverse: () => { const [first, ...rest] = def.centerline; if (first) def.centerline = [first, ...rest.reverse()]; selected = 0; commit(); },
    smooth: () => {
      const c = def.centerline, n = c.length;
      if (n < 3) return;
      c[selected] = c[selected].map((v, k) => Math.round(v / 2 + (c[(selected + n - 1) % n][k] + c[(selected + 1) % n][k]) / 4));
      commit();
    },
    in: () => { zoom = Math.min(5, zoom * 1.3); draw(); }, out: () => { zoom = Math.max(.25, zoom / 1.3); draw(); }, fit,
    prev: () => { if (def.centerline.length) { selected = (selected - 1 + def.centerline.length) % def.centerline.length; draw(); } },
    next: () => { if (def.centerline.length) { selected = (selected + 1) % def.centerline.length; draw(); } },
    save, test: () => world('testing'), preview: () => world('preview'),
    new: () => open(store.newTrack()), empty: () => { adding = true; open(store.newTrack('empty')); },
    copy: () => { open({ ...def, id: store.newTrack().id, name: `${def.name} copy` }); save(); },
    remove: (button) => { // two taps, so nothing is lost by accident
      if (!armed) { armed = true; button.textContent = 'Tap again'; return; }
      store.remove(def.id); menu.refreshTrack(def.id, null); list(); open(store.newTrack());
    },
    export: () => { $('edJson').value = JSON.stringify(store.finish(structuredClone(def))); $('edJson').select(); navigator.clipboard?.writeText($('edJson').value).catch(() => {}); say('Exported below. Copy it into a track.json file.'); },
    import: () => {
      try {
        const next = JSON.parse($('edJson').value);
        const { errors } = store.validate(structuredClone(next));
        if (errors.length) return say(errors.join(' '));
        const safe = store.newTrack();
        // Preserve compatible imported track settings while assigning a local custom ID.
        open({ ...safe, ...next, id: safe.id, custom: true, generator: 'circuit', model: null, name: String(next.name || safe.name).slice(0, 40), description: String(next.description || '').slice(0, 120), centerline: next.centerline.map(p => p.map(Number)) });
      } catch { say('That text is not valid JSON.'); }
    },
    exit: () => menu.home(),
  };
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ed]');
    if (!b) return;
    if (b.dataset.ed !== 'remove') { armed = false; host.querySelector('[data-ed=remove]').textContent = 'Delete track'; }
    actions[b.dataset.ed](b);
  });
  sliders.forEach((s) => {
    s.addEventListener('input', () => { const p = def.centerline[selected]; if (p) { p[s.dataset.k] = Number(s.value); draw(); } });
    s.addEventListener('change', commit);
  });
  $('edAll').addEventListener('change', () => { def.centerline.forEach((p) => { p[3] = Number($('edAll').value); }); commit(); });
  $('edName').addEventListener('change', () => { def.name = $('edName').value.trim() || 'My circuit'; commit(); });
  $('edNotes').addEventListener('change', () => { def.description = $('edNotes').value; commit(); });
  $('edSaved').addEventListener('change', () => { const t = store.get($('edSaved').value); if (t) open(t); });
  $('edFile').addEventListener('change', async () => { $('edJson').value = (await $('edFile').files[0]?.text()) || ''; actions.import(); });

  map.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(.25, Math.min(5, zoom * (e.deltaY < 0 ? 1.12 : .89))); draw(); }, { passive: false });
  map.addEventListener('pointerdown', (e) => {
    map.setPointerCapture(e.pointerId);
    const [x, z] = toWorld(e);
    const hit = def.centerline.findIndex((p) => Math.hypot(p[0] - x, p[1] - z) * scale() < 18);
    if (hit >= 0) { selected = hit; drag = { point: true }; }
    else if (adding) {
      if (def.centerline.length >= 80) { say('Maximum 80 control points.'); return; }
      selected = def.centerline.length ? Math.min(selected + 1, def.centerline.length) : 0;
      def.centerline.splice(selected, 0, [x, z, 0, Number($('edAll').value), 0]);
      drag = { point: true };
    } else drag = { x: e.clientX, y: e.clientY };
    draw();
  });
  map.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.point) [def.centerline[selected][0], def.centerline[selected][1]] = toWorld(e);
    else {
      pan = [pan[0] - (e.clientX - drag.x) / scale(), pan[1] + (e.clientY - drag.y) / scale()];
      drag = { x: e.clientX, y: e.clientY };
    }
    draw();
  });
  for (const type of ['pointerup', 'pointercancel']) map.addEventListener(type, () => { if (drag?.point) commit(); drag = null; });
  host.addEventListener('keydown', (e) => {
    if (e.target.matches('input,textarea,select')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); step(1); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.delete(); }
    else if (e.key === '+' || e.key === '=') actions.in();
    else if (e.key === '-') actions.out();
    else if (e.key.toLowerCase() === 'f') actions.fit();
    else if (e.key === 'ArrowLeft') actions.prev();
    else if (e.key === 'ArrowRight') actions.next();
  });
  addEventListener('resize', () => { if (host.offsetParent) draw(); });

  open(store.newTrack());
  list();
  fit();
  return { show: () => { list(); draw(); } };
}
