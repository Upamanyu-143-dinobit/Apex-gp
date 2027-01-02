// One editor shell: shared circuit, history, save and selection for every tab.
import * as store from './store.js';
import * as config from '../track/config.js';
import * as model from '../track/stands.js';
import { createDrsPanel } from './drsPanel.js';
import { createStandsPanel } from './standsPanel.js';
import { createViewport } from './viewport3d.js';

const TABS = { overview: 'Track overview', drs: 'DRS zones', stands: 'Grandstands', view: '3D preview', env: 'Environment' };

export function createWorkspace(host, ed) {
  const make = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
  const q = (s) => host.querySelector(s);
  const tools = q('.tools'), map = q('#map');
  const bar = make('header', 'ws-bar', '<select data-ws="circuit" aria-label="Circuit"></select>');
  const tabs = make('nav', 'ws-tabs', Object.entries(TABS).map(([k, v]) => `<button data-pane="${k}">${v}</button>`).join(''));
  const stage = make('div', 'ws-stage'), status = make('footer', 'ws-status');
  const grip = make('div', 'ws-grip');
  const view3d = make('div', 'ws-3d', '<div class="ws-hud"><button data-cam="orbit">Orbit</button><button data-cam="free">Free camera</button><button data-cam="reset" aria-label="Reset camera">↺</button><button data-cam="top">Top</button><button data-cam="side">Side</button><button data-cam="focus">Focus</button><button data-cam="in" aria-label="Zoom in">+</button><button data-cam="out" aria-label="Zoom out">−</button><input type="range" min="5" max="400" value="60" aria-label="Free camera speed"></div><div class="ws-hud ws-tools"><button data-tool="select" class="selected">Select</button><button data-tool="move">Move</button><button data-tool="rotate">Rotate</button><button data-tool="scale">Scale</button></div><output></output>');
  view3d.tabIndex = 0;
  const env = make('div', 'ws-env', '<p>Environment editing is reserved for a later stage. Nothing here changes the circuit.</p>');
  const panes = { overview: make('div', 'pane'), drs: make('div', 'pane'), stands: make('div', 'pane'), env: make('div', 'pane', '<p>No environment settings yet.</p>') };

  for (const name of ['exit', 'undo', 'redo', 'save']) bar.append(q(`[data-ed=${name}]`));
  bar.append(make('button', '', 'Export config'), q('[data-ed=test]'));
  const exportButton = bar.children[bar.children.length - 2];
  q('#edSaved').parentElement.remove();
  q('[data-ed=preview]').remove();
  panes.overview.append(...tools.childNodes);
  tools.append(...Object.values(panes));
  let drs, stands, viewport, id = '', tab = 'overview', history = [], at = 0, saved = '', base = {}, ready = false, token = 0, timer, built = '';
  drs = createDrsPanel(panes.drs, () => changed());
  stands = createStandsPanel(panes.stands, () => changed());
  for (const p of [panes.drs, panes.stands]) { p.querySelector('details').open = true; p.querySelector('summary').hidden = true; }
  const canvases = { overview: map, drs: panes.drs.querySelector('canvas'), stands: panes.stands.querySelector('canvas'), view: view3d, env };
  const ICON = { exit: 'M4 6h16M4 12h16M4 18h16', overview: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', drs: 'M4 6h16M7 12h10M10 18h4', stands: 'M4 20h16V5L4 20z', view: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9', env: 'M12 3l6 8h-3l4 6H5l4-6H6zM12 17v4', import: 'M12 3v11m-4-4l4 4 4-4M4 17v4h16v-4', export: 'M12 15V4m-4 4l4-4 4 4M4 17v4h16v-4', save: 'M5 3h12l3 3v15H4V3zM8 3v5h7V3M8 21v-7h8v7', test: 'M7 4l13 8-13 8z' };
  const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
  function dressStands() {
    const root = panes.stands.querySelector('details'), one = (s) => root.querySelector(s);
    const row = (s) => one(s).closest('label'), btn = (n) => one(`[data-gs=${n}]`);
    const group = (title, cls, nodes) => { const g = make('div', `grp ${cls}`, title ? `<h3>${title}</h3>` : ''); g.append(...nodes); root.append(g); };
    const maps = make('div', 'ws-zoom', '<button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="fit" aria-label="Fit track">⛶</button>');
    maps.addEventListener('click', (e) => { if (e.target.dataset.z) btn(e.target.dataset.z).click(); });
    stage.append(maps);
    btn('focus').textContent = 'Find'; btn('reset').textContent = 'Revert stands to file';
    group('Grandstands', 'actions', [row('[data-g=pick]'), ...['add', 'confirm', 'cancel', 'focus', 'copy', 'remove', 'left', 'right'].map(btn)]);
    group('Transform', 'grid', ['x', 'y', 'z', 'rotation', 'scale'].map((n) => row(`[data-g=${n}]`)));
    group('Structure and crowd', 'grid', ['model', 'enabled', 'length', 'rows', 'density', 'visibility', 'color', 'roofColor'].map((n) => row(`[data-g=${n}]`)));
    const where = make('details', '', '<summary>Where it appears</summary>');
    where.append(...[...root.querySelectorAll('[data-q],[data-e]')].map((el) => el.closest('label')));
    const keep = [btn('reset'), row('[data-g=file]'), one('output')];
    keep[1].hidden = true;
    root.append(where, ...keep);
    root.querySelectorAll(':scope > nav, :scope > canvas').forEach((n) => { n.hidden = true; });
    return maps;
  }
  stage.append(...Object.values(canvases));
  const maps = dressStands();
  for (const b of tabs.children) b.insertAdjacentHTML('afterbegin', icon(b.dataset.pane));
  const label = (b, k, text) => { b.innerHTML = icon(k) + text; };
  const importButton = make('button', ''), file = make('input', ''), state = make('span', 'ws-state');
  Object.assign(file, { type: 'file', accept: '.json', hidden: true });
  label(bar.querySelector('[data-ed=exit]'), 'exit', ''); bar.querySelector('[data-ed=exit]').ariaLabel = 'Menu';
  bar.querySelector('[data-ed=undo]').textContent = '↶'; bar.querySelector('[data-ed=undo]').ariaLabel = 'Undo';
  bar.querySelector('[data-ed=redo]').textContent = '↷'; bar.querySelector('[data-ed=redo]').ariaLabel = 'Redo';
  bar.querySelector('[data-ed=exit]').after(make('b', 'ws-title', 'TRACK EDITOR'), bar.querySelector('[data-ws=circuit]'));
  label(importButton, 'import', 'Import'); label(exportButton, 'export', 'Export');
  label(bar.querySelector('[data-ed=save]'), 'save', 'Save'); label(bar.querySelector('[data-ed=test]'), 'test', 'Test drive');
  exportButton.before(state, importButton, file);
  const viewPane = make('div', 'pane', '<h3>View</h3><label>DRS zones <input type="checkbox" data-v="drs" checked></label><button data-v="refresh">Refresh scenery</button><p>Nothing selected. Click a grandstand in the view.</p>');
  tools.prepend(viewPane);
  let picked = false;
  importButton.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    try {
      const next = JSON.parse(await file.files[0].text()), { grandstands, ...rest } = next;
      const bad = [...config.validate(rest, id), ...(grandstands ? model.validate(grandstands.items) : [])];
      if (bad.length) say(`Not imported: ${bad[0]}`);
      else { drs.set(rest); if (grandstands) stands.set(grandstands.items); changed(); }
    } catch { say('Not imported: that file is not valid JSON.'); }
    file.value = '';
  });
  viewPane.addEventListener('change', () => viewport.highlight());
  viewPane.querySelector('[data-v=refresh]').addEventListener('click', () => { built = ''; rebuild(); });
  setInterval(() => { if (tab === 'view' && host.offsetParent) refresh(); }, 500);
  host.append(bar, tabs, stage, grip, tools, status);

  // Panels need a complete route, even for a track that has not been saved or has too few points yet.
  const shape = (d) => (d.custom ? store.finish(structuredClone(d.centerline.length > 3 ? d : { ...d, centerline: store.newTrack().centerline })) : d);
  const snap = () => JSON.stringify({ def: ed.def(), drs: drs.get(), stands: stands.get() });
  const dirty = () => ready && snap() !== saved;
  const say = (text) => { status.dataset.msg = text; refresh(); };
  function problems() {
    const def = ed.def();
    return [...(def.custom ? store.validate(structuredClone(def)).errors : []), ...config.validate(drs.get(), def.id), ...model.validate(stands.get())];
  }
  function refresh() {
    if (!ready) return;
    const bad = problems(), s = stands.get()[stands.index()];
    const len = ed.def().length, cam = tab === 'view' && viewport.position();
    status.replaceChildren(make('span', 'ws-msg'), make('span', ''), make('span', ''), make('span', bad.length ? 'ws-warn' : ''));
    const [msg, view, length, warn] = status.children;
    msg.textContent = [status.dataset.msg, s && tab === 'stands' ? `Selected: ${s.id}` : ''].filter(Boolean).join('  ');
    view.textContent = cam ? `${viewport.mode()}, ${Math.round(ed.scene.getEngine().getFps())} fps   Camera ${cam.map(Math.round).join(', ')}` : TABS[tab];
    length.textContent = len ? `${(len / 1000).toFixed(3)} km` : '';
    warn.textContent = bad.length ? `⚠ ${bad.length}: ${bad[0]}` : 'Valid';
    state.textContent = dirty() ? 'Unsaved changes' : 'All changes saved';
    state.classList.toggle('dirty', dirty());
    bar.querySelector('[data-ed=undo]').disabled = at === 0;
    bar.querySelector('[data-ed=redo]').disabled = at >= history.length - 1;
  }
  // Which parts go into the game: ones already configured, or changed here.
  const part = (name) => {
    const value = name === 'drs' ? drs.get() : stands.get();
    return base[name].configured || JSON.stringify(value) !== base[name].text ? value : null;
  };
  function draft() {
    let def = config.apply(ed.def().custom ? store.finish(structuredClone(ed.def())) : structuredClone(ed.def()), part('drs'));
    const items = part('stands');
    if (items) def = { ...def, grandstands: { items: structuredClone(items) } };
    return { ...def, draft: true };
  }
  async function rebuild() {
    if (tab !== 'view' || !ready) return;
    const next = draft(), text = JSON.stringify(next);
    if (problems().length) return say('3D view not updated.');
    if (text !== built) {
      try { await ed.trackManager.load(next.id, next); built = text; } catch { return say('The track could not be built.'); }
    }
    if (tab !== 'view' || !host.offsetParent) return;
    document.body.classList.add('ed3d');
    viewport.enter(next.centerline);
    viewport.highlight();
  }
  function changed() {
    if (!ready) return;
    const text = snap();
    if (text !== history[at]) { history.splice(++at, Infinity, text); if (history.length > 100) { history.shift(); at--; } }
    status.dataset.msg = '';
    refresh();
    clearTimeout(timer); timer = setTimeout(rebuild, 400);
  }
  function step(by) {
    if (!ready || !history[at + by]) return;
    const next = JSON.parse(history[(at += by)]);
    ed.put(next.def); drs.show(shape(next.def)); drs.set(next.drs); stands.show(shape(next.def)); stands.set(next.stands); ed.draw();
    refresh(); clearTimeout(timer); timer = setTimeout(rebuild, 400);
  }
  async function opened() {
    const mine = ++token, def = ed.def();
    ready = false; id = def.id;
    const a = await drs.load(id, shape(def)), b = await stands.load(id, shape(def));
    if (mine !== token) return;
    base = { drs: { configured: a, text: JSON.stringify(drs.get()) }, stands: { configured: b, text: JSON.stringify(stands.get()) } };
    ready = true; history = [snap()]; at = 0; saved = history[0]; status.dataset.msg = '';
    ed.fit(); await list(); refresh(); await rebuild();
  }
  async function list() {
    const registry = await (await fetch('assets/registry.json')).json();
    const ids = [...new Set([...registry.tracks, ...Object.keys(store.all()), id])];
    const all = await Promise.all(ids.map(async (t) => [t, t === id ? ed.def() : store.get(t) || await (await fetch(`assets/tracks/${t}/track.json`)).json().catch(() => null)]));
    const select = q('[data-ws=circuit]');
    select.replaceChildren(...all.filter(([, d]) => d?.centerline && d.generator === 'circuit').map(([t, d]) => new Option(d.name, t)));
    select.value = id;
  }
  function save() {
    const bad = problems();
    if (bad.length) { say(`Not saved: ${bad[0]}`); return false; }
    const def = ed.def(), keys = ['apex-tracks', `apex-track-config:${id}`, `apex-grandstands:${id}`];
    let old;
    try {
      old = keys.map((k) => localStorage.getItem(k));
      if (def.custom) store.put(def);
      const d = part('drs'), s = part('stands');
      if (d) config.save(d);
      if (s) model.save(id, s);
    } catch {
      old?.forEach((v, i) => { try { v === null ? localStorage.removeItem(keys[i]) : localStorage.setItem(keys[i], v); } catch { /* keep going */ } });
      say('Save failed: browser storage is unavailable or full.'); return false;
    }
    if (def.custom) ed.menu.refreshTrack(id, def);
    saved = snap(); say('Configuration saved.'); list();
    return true;
  }
  const leave = () => {
    if (dirty() && !confirm('Discard unsaved changes?')) return false;
    if (dirty()) { const old = JSON.parse(saved); ed.put(old.def); drs.set(old.drs); stands.set(old.stands); history = [saved]; at = 0; built = ''; }
    viewport.leave(); document.body.classList.remove('ed3d');
    return true;
  };
  function show(next = tab) {
    tab = next;
    host.dataset.pane = tab;
    for (const b of tabs.children) b.classList.toggle('selected', b.dataset.pane === tab);
    for (const [k, c] of Object.entries(canvases)) c.hidden = k !== tab;
    for (const [k, p] of Object.entries(panes)) p.hidden = k !== (tab === 'view' ? (picked && 'stands') : tab);
    viewPane.hidden = tab !== 'view'; viewPane.querySelector('p').hidden = picked;
    maps.hidden = tab !== 'stands';
    if (tab !== 'view') { viewport.leave(); document.body.classList.remove('ed3d'); }
    if (ready) { drs.show(shape(ed.def())); stands.show(shape(ed.def())); ed.draw(); }
    refresh(); rebuild();
  }

  viewport = createViewport(ed.scene, view3d, {
    stands: () => stands.get() || [], selected: () => (picked ? stands.index() : -1),
    zones: () => (viewPane.querySelector('[data-v=drs]').checked ? drs.get().drs.zones.filter((z) => z.enabled) : []),
    def: () => shape(ed.def()),
    transform: (...a) => { stands.transform(...a); viewport.highlight(); const why = panes.stands.querySelector('output').textContent; if (why.startsWith('Not applied')) say(why); },
    select: (i) => { picked = true; stands.select(i); viewport.highlight(); show(); },
    mode: (free, speed) => {
      view3d.querySelector('[data-cam=free]').classList.toggle('selected', free);
      view3d.querySelector('[data-cam=orbit]').classList.toggle('selected', !free);
      view3d.querySelector('output').textContent = free ? `Free camera, ${Math.round(speed)} m/s. WASD move, mouse look, Q down, E up, Shift faster, wheel speed, Esc exit.` : 'Drag orbit, right-drag pan, wheel zoom, click to select';
      view3d.querySelector('input').value = speed;
    },
  });
  tabs.addEventListener('click', (e) => { if (e.target.dataset.pane) show(e.target.dataset.pane); });
  exportButton.addEventListener('click', () => {
    const bad = problems();
    if (bad.length) return say(bad[0]);
    const items = part('stands');
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...drs.get(), ...(items && { grandstands: { items } }) }, null, 2)], { type: 'application/json' }));
    Object.assign(make('a', ''), { href: url, download: 'track-config.json' }).click();
    URL.revokeObjectURL(url);
  });
  for (const h of view3d.querySelectorAll('.ws-hud')) for (const t of ['pointerdown', 'pointerup']) h.addEventListener(t, (e) => e.stopPropagation());
  view3d.querySelector('.ws-tools').addEventListener('click', (e) => {
    if (!e.target.dataset.tool) return;
    viewport.tool(e.target.dataset.tool);
    for (const b of e.currentTarget.children) b.classList.toggle('selected', b === e.target);
  });
  view3d.querySelector('.ws-hud').addEventListener('click', (e) => {
    const name = e.target.dataset.cam;
    if (name === 'free') viewport.toggleFree();
    else if (name === 'orbit') viewport.setFree(false);
    else if (name === 'in' || name === 'out') viewport.zoom(name === 'in' ? 0.8 : 1.25);
    else if (name === 'focus') { if (picked) viewport.focus(); }
    else if (name) viewport.preset(name === 'reset' ? 'perspective' : name, ed.def().centerline);
  });
  view3d.querySelector('input').addEventListener('input', (e) => viewport.setSpeed(Number(e.target.value)));
  q('[data-ws=circuit]').addEventListener('change', async (e) => {
    const next = e.target.value;
    if (dirty() && !confirm('Discard unsaved changes and switch circuit?')) { e.target.value = id; return; }
    ed.open(store.get(next) || await (await fetch(`assets/tracks/${next}/track.json`)).json().then((d) => ({ ...d, id: next })));
  });
  // Selecting in the inspector or 2D map updates the 3D highlight.
  for (const type of ['change', 'pointerup']) panes.stands.addEventListener(type, () => { viewport.highlight(); refresh(); });
  canvases.stands.addEventListener('pointerup', () => refresh());
  grip.addEventListener('pointerdown', (e) => grip.setPointerCapture(e.pointerId));
  grip.addEventListener('pointermove', (e) => { if (grip.hasPointerCapture(e.pointerId)) { host.style.setProperty('--side', `${Math.max(240, Math.min(480, innerWidth - e.clientX))}px`); ed.draw(); } });
  addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
  document.getElementById('back').addEventListener('click', () => { built = ''; show(); });
  return { opened, changed, step, save, say, problems, draft, leave, show: () => { built = ''; show(); }, viewport };
}
