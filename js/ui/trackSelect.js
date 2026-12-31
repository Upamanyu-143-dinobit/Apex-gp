// Circuit selection screen. Restyles the existing track buttons as a carousel and frames the live 3D track.
import { createRoute } from '../track/route.js';
import * as store from '../editor/store.js';
import { loadJson } from '../assets/loader.js';
const B = window.BABYLON;
const bestKey = (id, def) => `apex-best-${id}-${def.length || def.centerline?.length || 0}`;
const time = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`;
export function saveBest(def, id, lap) {
  try { if (lap < (Number(localStorage.getItem(bestKey(id, def))) || Infinity)) localStorage.setItem(bestKey(id, def), lap); } catch { /* not saved */ }
}

function layout(def) {
  if (!(def.centerline?.length > 3 && def.race?.startFinish)) {
    return { length: def.length || 400, corners: 0, svg: '<svg viewBox="0 0 100 100"><path d="M50 8V92"/><path class="line" d="M42 80H58"/></svg>' };
  }
  const { samples: s, length } = createRoute(def);
  // A corner is one continuous bend in the same direction that turns at least 30 degrees.
  let corners = 0, turn = 0, sign = 0;
  for (const [i, p] of [...s, s[0]].entries()) {
    const q = s[(i + 1) % s.length], now = Math.abs(p.curve) > 1 / 220 ? Math.sign(p.curve) : 0;
    if (now !== sign) { if (Math.abs(turn) > 0.52) corners++; turn = 0; sign = now; }
    if (now) turn += p.curve * Math.hypot(q.x - p.x, q.z - p.z);
  }
  if (Math.abs(turn) > 0.52) corners++;
  const xs = s.map((p) => p.x), ys = s.map((p) => -p.z);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, pad = Math.max(w, h) * 0.08;
  const a = s[0], k = pad * 0.7;
  return { length, corners, svg: `<svg viewBox="${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}"><path d="M${s.map((p) => `${p.x.toFixed(1)} ${(-p.z).toFixed(1)}`).join('L')}Z"/><path class="line" d="M${a.x - a.nx * k} ${-a.z + a.nz * k}L${a.x + a.nx * k} ${-a.z - a.nz * k}"/></svg>` };
}

export function createTrackSelect({ scene, camera, menu }) {
  const $ = (id) => document.getElementById(id), body = document.body;
  const tab = menu.querySelector('.tab.tracks'), list = $('trackCards');
  const ui = document.createElement('div');
  ui.className = 'ts';
  ui.innerHTML = `<div class="ts-info"><label>Weather <select></select></label><h2></h2><p></p><div class="ts-map"></div><dl></dl></div>`;
  const bar = document.createElement('div');
  bar.className = 'ts-bar';
  bar.innerHTML = '<button type="button" data-ts="start"><kbd>Enter</kbd>Start session</button><button type="button" data-ts="next">Race options</button><button type="button" data-go="home"><kbd>Esc</kbd>Back</button>';
  tab.prepend(ui); tab.append(bar);
  const weather = ui.querySelector('select');
  weather.addEventListener('change', () => { $('weather').value = weather.value; ['input', 'change'].forEach((t) => $('weather').dispatchEvent(new Event(t))); });
  bar.addEventListener('click', (e) => { const act = e.target.closest('button')?.dataset.ts; if (act) $(act).click(); });

  // Session setup: the existing controls, with arrows to step through each choice.
  const setup = menu.querySelector('.tab.conditions');
  const head = document.createElement('header');
  head.innerHTML = '<h2>Session setup</h2><p></p>';
  const actions = document.createElement('div');
  actions.className = 'ts-bar';
  actions.innerHTML = '<button type="button" data-ts="start"><kbd>Enter</kbd>Start session</button><button type="button" data-ts="next">Review grid</button><button type="button" data-ts="prev">Back</button>';
  const rows = document.createElement('div');
  rows.className = 'ts-rows';
  rows.append(...setup.childNodes);
  setup.append(head, rows, actions);
  actions.addEventListener('click', (e) => { const act = e.target.closest('button')?.dataset.ts; if (act) $(act).click(); });
  for (const select of rows.querySelectorAll('select')) {
    const name = select.parentElement.firstChild.textContent.trim();
    for (const [step, mark, word] of [[-1, '‹', 'Previous'], [1, '›', 'Next']]) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: mark, className: step < 0 ? 'less' : 'more' });
      b.setAttribute('aria-label', `${word} ${name.toLowerCase()}`);
      b.addEventListener('click', (e) => {
        e.preventDefault();
        const n = select.options.length;
        if (!n) return;
        select.selectedIndex = (select.selectedIndex + step + n) % n;
        ['input', 'change'].forEach((t) => select.dispatchEvent(new Event(t, { bubbles: true })));
      });
      select.parentElement.append(b); // after the select, so it stays the label's control
    }
  }
  function refreshSetup() {
    head.querySelector('p').textContent = $('trackName').textContent;
    for (const id of ['aiCount', 'aiLaps']) $(id).parentElement.classList.toggle('off', !$('aiOn').checked);
  }
  $('aiOn').addEventListener('change', refreshSetup);

  const cache = new Map();
  let shown, token = 0, stage = null, on = false, spin = 0, saved;

  const selected = () => list.querySelector(`[data-id="${$('track').value}"]`);
  const read = (id) => store.get(id) || loadJson(`assets/tracks/${id}/track.json`, { name: id });
  async function outline(card) {
    if (card.dataset.outlined) return;
    card.dataset.outlined = '1';
    const svg = card.querySelector('svg');
    try { const def = await read(card.dataset.id); if (svg) svg.outerHTML = layout(def).svg; } catch { /* keep the simple thumbnail */ }
  }
  async function info() {
    const id = $('track').value, mine = ++token;
    const def = await read(id);
    if (mine !== token) return;
    let data = cache.get(id);
    if (!data || data.def !== JSON.stringify(def)) cache.set(id, data = { def: JSON.stringify(def), ...layout(def) });
    ui.querySelector('h2').textContent = def.name || id;
    ui.querySelector('p').textContent = [def.country || (def.custom || store.get(id) ? 'Custom circuit' : 'Project Apex'), ...(def.tags || [])].join(', ');
    ui.querySelector('.ts-map').innerHTML = data.svg;
    const km = def.lengthKm || data.length / 1000;
    let best = 0;
    try { best = Number(localStorage.getItem(bestKey(id, def))); } catch { /* none */ }
    const rows = [['Corners', data.corners || 'None'], ['Length', `${km.toFixed(3)} km / ${(km * 0.621371).toFixed(3)} mi`], ['Your best lap', best ? time(best) : 'Not set']];
    ui.querySelector('dl').replaceChildren(...rows.flatMap(([k, v]) => [Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })]));
  }
  function sync() {
    const now = body.classList.contains('menu') && !body.classList.contains('preview') && menu.dataset.screen === 'setup' && ['tracks', 'conditions'].includes(menu.dataset.tab);
    if (now !== on) {
      on = now;
      body.classList.toggle('trackview', on);
      if (on) {
        saved = { low: camera.lowerRadiusLimit, high: camera.upperRadiusLimit, beta: camera.upperBetaLimit, fov: camera.fov };
        camera.lowerRadiusLimit = camera.upperRadiusLimit = null;
        shown = null; spin = 0;
        if (!weather.length) weather.append(...[...$('weather').options].map((o) => new Option(o.text, o.value)));
        weather.value = $('weather').value;
      } else {
        Object.assign(camera, { lowerRadiusLimit: saved.low, upperRadiusLimit: saved.high, upperBetaLimit: saved.beta, fov: saved.fov, radius: 7, beta: 1.3 });
        camera.targetScreenOffset.set(0, 0);
        if (stage) scene.fogDensity = stage.fog;
      }
    }
    if (!on) return;
    if (menu.dataset.tab === 'conditions') { shown = null; refreshSetup(); return; }
    list.querySelectorAll('button').forEach(outline);
    const card = selected();
    if (card && shown !== card) {
      shown = card;
      card.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      info().catch((e) => console.warn(e));
    }
  }
  const watch = new MutationObserver(sync);
  watch.observe(menu, { attributes: true, attributeFilter: ['data-screen', 'data-tab'] });
  watch.observe(body, { attributes: true, attributeFilter: ['class'] });
  watch.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  addEventListener('resize', () => { shown = null; requestAnimationFrame(sync); });
  list.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { list.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!on || e.target.tagName === 'SELECT') return;
    if (menu.dataset.tab === 'conditions') { if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') $('start').click(); return; }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (step) {
      const cards = [...list.querySelectorAll('button:not([hidden])')];
      cards[(cards.indexOf(selected()) + step + cards.length) % cards.length]?.click();
      e.preventDefault();
    } else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') $('start').click();
  });

  return {
    get active() { return on; },
    // Called whenever the track pipeline finishes building a circuit.
    setStage(def, surface) {
      const s = surface.samples;
      const xs = s ? s.map((p) => p.x) : [-20, 20], zs = s ? s.map((p) => p.z) : [-(def.length || 400) / 4, (def.length || 400) / 4];
      const mid = (a) => (Math.min(...a) + Math.max(...a)) / 2, span = (a) => Math.max(...a) - Math.min(...a);
      const wide = span(xs) >= span(zs);
      stage = { x: mid(xs), z: mid(zs), size: Math.max(span(xs), span(zs)) + 60, angle: wide ? -Math.PI / 2 : 0, fog: def.environment?.fogDensity ?? 0.0035 };
      spin = 0;
      if (on) { shown = null; sync(); }
    },
    update(dt) {
      if (!stage) return;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) spin += dt * 0.035;
      const portrait = camera.fovMode === B.Camera.FOVMODE_HORIZONTAL_FIXED;
      camera.fov = 0.8;
      camera.upperBetaLimit = 1.5;
      camera.target.set(stage.x, 0, stage.z);
      camera.alpha = stage.angle + Math.sin(spin) * 0.45; // sways, so the long side stays across the screen
      camera.beta = portrait ? 0.85 : 1.0;
      camera.radius = Math.min(850, (stage.size / (2 * Math.tan(0.4))) * (portrait ? 0.95 : 0.6));
      camera.targetScreenOffset.set(portrait ? 0 : camera.radius * 0.12, 0);
      scene.fogDensity *= Math.min(1, 0.35 / camera.radius / (stage.fog || 1)); // thinner haze from height, weather still shows
    },
  };
}
