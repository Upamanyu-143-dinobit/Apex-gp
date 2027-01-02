// Screens, selection cards, saved settings and pause. Game systems are reached through the existing controls.
import { loadJson } from '../assets/loader.js';
import { createWizard } from './wizard.js';
import { createSettings } from './settings.js';

const SAVED = ['rxQuality', 'rxBlur', 'gfxEngine', 'ogModel', 'autoRes', 'vegQ', 'crowdQ', 'car', 'track', 'weather', 'tyre', 'preset', 'view', 'quality', 'shadows', 'fx', 'dof', 'exposure', 'distance', 'height', 'sensitivity', 'showDash', 'showDamage', 'showInfo', 'touch', 'aiOn', 'aiCount', 'aiLevel', 'aiLaps', 'drsRules', 'qualiTime', 'autoReplay', 'volMaster', 'volEngine', 'volEffects', 'volAmbience', 'reflections', 'fogAmount', 'bloomAmount', 'bloomThreshold', 'look', 'damageOn', 'temperature', 'tint', 'contrast', 'brightness', 'saturation', 'vibrance', 'lift', 'gamma', 'gain', 'shadowLift'];
const KEY = 'apex-settings';

function thumbnail(def) {
  const pts = def.centerline || [[0, 0], [0, def.length || 400]];
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const x = Math.min(...xs) - 60, z = Math.min(...zs) - 60;
  const length = def.centerline ? pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }, 0) : def.length;
  const climb = Math.max(0, ...pts.map((p) => p[2] || 0));
  return `<svg viewBox="${x} ${z} ${Math.max(...xs) - x + 60} ${Math.max(...zs) - z + 60}"><path vector-effect="non-scaling-stroke" stroke-width="3" d="M${pts.join(' L').replace(/(-?[\d.]+),(-?[\d.]+)(,[\d.]+)*/g, '$1 $2')}${def.centerline ? 'Z' : ''}"/></svg>
    <b>${def.name}</b><small>${(length / 1000).toFixed(1)} km · ${def.centerline ? 'circuit' : 'straight'} · ${climb ? `hilly, ${climb} m` : 'flat'}</small>`;
}

const vehicle = (def) => {
  const p = def.physics || {};
  return `<b>${def.name}</b><small>${['formula', 'team'].includes(def.builder) ? 'Formula class' : 'Test class'}</small><small>${p.mass} kg · power ${p.power} · grip ${p.grip}</small>`;
};

export function createMenu({ scene, camera, cameras, weather, damage, sun }) {
  const $ = (id) => document.getElementById(id);
  const menu = $('menu'), body = document.body;
  let view = 'chase', paused = false;
  const pause = document.createElement('section');
  pause.className = 'pause card';
  pause.innerHTML = '<h2>Paused</h2><button class="primary" data-act="resume">Resume race</button><button data-act="restart">Restart race</button><button data-go="settings">Settings and controls</button><button data-act="quit">Return to main menu</button>';
  menu.append(pause);
  const wizard = createWizard(scene, (s, t) => go(s, t));
  const api = { active: true };
  const emit = (id) => ['input', 'change'].forEach((type) => $(id).dispatchEvent(new Event(type)));
  const value = (el) => (el.type === 'checkbox' ? el.checked : el.value);
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(SAVED.map((id) => [id, id === 'view' && api.active ? view : value($(id))])))); } catch { /* storage unavailable */ }
  };

  const settings = createSettings({ saved: SAVED, emit, save, apply: () => apply() });

  const preview = () => { cameras.set('orbit'); $('view').value = view; };
  function apply() {
    sun.shadowEnabled = $('shadows').checked;
    scene.particlesEnabled = $('fx').checked;
    $('lens').hidden = !$('fx').checked;
    for (const [id, name] of [['touch', 'no-touch'], ['showDash', 'no-dash'], ['showDamage', 'no-damage'], ['showInfo', 'no-info']]) body.classList.toggle(name, !$(id).checked);
  }
  function mark() {
    for (const id of ['car', 'track']) {
      $(`${id}Cards`).querySelectorAll('button').forEach((b) => {
        b.classList.toggle('selected', b.dataset.id === $(id).value);
        const hurt = Object.values(damage.model.parts).reduce((a, v) => a + v, 0) / 6;
        const status = b.querySelector('.status');
        if (status) status.textContent = b.dataset.id === $(id).value ? `Condition ${Math.round((1 - hurt) * 100)}%` : '';
      });
    }
    $('trackName').textContent = $('trackCards').querySelector('.selected b')?.textContent || '';
  }
  function go(screen, tab) {
    if (screen === 'home' && paused) screen = 'pause';
    menu.dataset.screen = screen;
    if (tab) menu.dataset.tab = tab;
    menu.querySelectorAll('nav button').forEach((b) => b.classList.toggle('selected', b.dataset.tab === menu.dataset.tab));
    mark();
    wizard.refresh();
    settings.refresh(paused);
    save();
  }
  function open() {
    if (!api.active) {
      api.active = true;
      view = $('view').value;
      body.classList.add('menu');
      dispatchEvent(new Event('blur')); // release held controls
      preview(); // live view of the car behind the menu
    }
    paused = true;
    go('pause');
  }
  function close() {
    api.active = false;
    paused = false;
    body.classList.remove('menu');
    document.activeElement?.blur();
    cameras.set(view);
    save();
  }

  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'resume') return close();
    if (b.dataset.act === 'restart') { emit('track'); return close(); }
    if (b.dataset.act === 'quit') { paused = false; emit('track'); return go('home'); }
    if (b.dataset.go) go(b.dataset.go, b.dataset.tab);
    else if (b.dataset.tab) go('setup', b.dataset.tab);
    else if (b.id === 'editorOpen') { paused = false; go('editor'); editor.show(); }
    else if (b.dataset.id) { $(b.dataset.kind).value = b.dataset.id; emit(b.dataset.kind); mark(); save(); }
  });
  $('drive').textContent = 'Play';
  $('drive').addEventListener('click', () => go('setup', 'mode'));
  wizard.start.addEventListener('click', close);
  $('qualiBtn').addEventListener('click', close);
  $('pause').addEventListener('click', open);
  $('hide').addEventListener('click', () => body.classList.add('nohud'));
  $('show').addEventListener('click', () => body.classList.remove('nohud'));
  $('view').addEventListener('change', () => { if (api.active) view = $('view').value; });
  $('preset').addEventListener('change', () => { $('sensitivity').value = $('preset').value; });
  ['shadows', 'fx', 'touch', 'showDash', 'showDamage', 'showInfo'].forEach((id) => $(id).addEventListener('change', apply));
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.defaultPrevented) if (!api.active) open(); else if (paused) close(); else go('home'); });
  addEventListener('pagehide', save);
  $('touch').checked = matchMedia('(pointer: coarse)').matches;
  menu.dataset.tab = 'mode';

  function addCard(kind, id, def) {
    const card = document.createElement('button');
    Object.assign(card.dataset, { id, kind });
    card.innerHTML = kind === 'car' ? vehicle(def) + '<small class="status"></small>' : thumbnail({ ...def, name: '' });
    if (kind === 'track') {
      card.querySelector('b').textContent = def.name; // user text stays text
      if (def.tags) card.append(Object.assign(document.createElement('small'), { textContent: `${def.country} · ${def.lengthKm} km · ${def.tags.join(', ')}` }));
    }
    card.hidden = def.builder === 'team'; // teams are picked by logo above
    const old = $(`${kind}Cards`).querySelector(`[data-id="${id}"]`);
    if (old) old.replaceWith(card); else $(`${kind}Cards`).append(card);
  }
  // Keeps the track menu in step with the editor's saved tracks.
  api.refreshTrack = (id, def) => {
    let option = [...$('track').options].find((o) => o.value === id);
    if (!def) {
      const wasSelected = $('track').value === id;
      option?.remove();
      $('trackCards').querySelector(`[data-id="${id}"]`)?.remove();
      if (wasSelected) emit('track');
      return;
    }
    if (!option) $('track').add((option = new Option(def.name, id)));
    addCard('track', id, def);
    if ($('track').value === id) emit('track');
  };
  api.home = () => { emit('track'); go('home'); }; // restore the chosen track
  api.showEditor = () => { open(); paused = false; go('editor'); editor.show(); };
  api.close = close;
  let editor;
  api.useEditor = (e) => { editor = e; };

  api.idle = (dt) => { // while a menu is open the race is frozen
    if (body.classList.contains('ed3d')) return; // while a menu is open the race is frozen
    const track = api.stage?.active;
    if (!track) {
      if (!body.classList.contains('showroom')) camera.alpha += dt * 0.15; // the showroom holds its angle
      cameras.update(dt);
    }
    weather.update(menu.dataset.screen === 'setup' ? dt : 0, 0);
    if (track) api.stage.update(dt); // after weather, which also sets the fog
  };
  api.ready = async () => {
    settings.captureDefaults(); // before stored values are applied
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first visit */ }
    for (const kind of ['car', 'track']) {
      for (const { value: id } of $(kind).options) addCard(kind, id, await loadJson(`assets/${kind}s/${id}/${kind}.json`, { name: id }));
    }
    for (const id of SAVED) {
      const el = $(id), v = stored[id];
      if (v === undefined || (el.options && ![...el.options].some((o) => o.value === v))) continue;
      const changed = value(el) !== v;
      if (el.type === 'checkbox') el.checked = v; else el.value = v;
      if (id === 'view') view = v;
      else if (changed) emit(id);
    }
    view = stored.view || 'chase';
    apply();
    settings.refresh(paused);
    preview();
    camera.radius = 7;
    mark();
  };
  return api;
}
