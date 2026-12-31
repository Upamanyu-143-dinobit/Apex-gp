// Full-screen team and car selection. It drives the existing (hidden) selection buttons,
// so loading, liveries, saving and race setup behave as before.
import * as team from '../cars/teamCar.js';
import { loadJson } from '../assets/loader.js';
import { createStage } from './stage.js';
const B = window.BABYLON;
const BIT = 0x10000000, NORMAL = 0x0fffffff, ANGLE = 0.5;
const STATS = [['power', 'Power'], ['maxSpeed', 'Top speed'], ['acceleration', 'Acceleration'], ['braking', 'Braking'], ['grip', 'Grip'], ['steering', 'Steering'], ['mass', 'Mass'], ['drag', 'Drag']];
const INFO = [['principal', 'Team principal'], ['chassis', 'Chassis'], ['base', 'Base'], ['engine', 'Engine supplier']];

// Dark team colours are lightened so bars and markers stay visible on the dark panels.
function legible(hex) {
  const c = B.Color3.FromHexString(hex);
  const light = 0.21 * c.r + 0.72 * c.g + 0.07 * c.b;
  return light < 0.3 ? B.Color3.Lerp(c, B.Color3.White(), 0.45).toHexString() : hex;
}

function createStudio(scene, camera, sun) {
  const floor = B.MeshBuilder.CreateDisc('studioFloor', { radius: 32, tessellation: 64 }, scene);
  floor.rotation.x = Math.PI / 2;
  const wall = B.MeshBuilder.CreateCylinder('studioWall', { diameter: 62, height: 20, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.BACKSIDE }, scene);
  const art = new B.DynamicTexture('studioArt', { width: 2048, height: 512 }, scene, true);
  const unlit = (name) => Object.assign(new B.StandardMaterial(name, scene), { disableLighting: true, backFaceCulling: false });
  const wallMat = unlit('studioWallMat'), floorMat = unlit('studioFloorMat');
  wallMat.emissiveTexture = art;
  wall.material = wallMat; floor.material = floorMat;
  const mirror = new B.MirrorTexture('studioMirror', 512, scene, true);
  mirror.level = 0.3; mirror.renderList = [];
  const key = new B.HemisphericLight('studioKey', new B.Vector3(0.3, 1, 0.6), scene);
  key.intensity = 1.5;
  const meshes = [floor, wall];
  for (const m of meshes) { m.layerMask = BIT; m.applyFog = false; m.isPickable = false; m.setEnabled(false); sun.excludedMeshes.push(m); }
  key.setEnabled(false);

  let followed = '';
  return {
    colour(hex) {
      const c = art.getContext();
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#05060a'); g.addColorStop(0.65, '#171a24'); g.addColorStop(1, '#07080c');
      c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, 2048, 512);
      c.strokeStyle = hex;
      for (let i = 0; i < 14; i++) { // light streaks in the team colour
        const y = 230 + ((i * 53) % 190);
        c.globalAlpha = 0.18 + (i % 4) * 0.14; c.lineWidth = 2 + ((i * 7) % 22);
        c.beginPath(); c.moveTo(0, y);
        c.bezierCurveTo(512, y - 70, 1536, y + 70, 2048, y);
        c.stroke();
      }
      art.update();
      floorMat.emissiveColor = B.Color3.FromHexString(hex).scale(0.07).add(new B.Color3(0.015, 0.017, 0.022));
    },
    show(on) { meshes.forEach((m) => m.setEnabled(on)); key.setEnabled(on); },
    follow(root, parts, reflect) {
      const y = root.position.y;
      // Reassigning the light and mirror lists makes Babylon re-check every mesh, so only on change.
      const state = `${parts.map((m) => m.uniqueId)}|${y}|${reflect}`;
      if (state === followed) return;
      followed = state;
      floor.position.set(root.position.x, y - 0.01, root.position.z);
      wall.position.set(root.position.x, y + 8, root.position.z);
      key.includedOnlyMeshes = parts.length ? parts : [floor];
      mirror.renderList = parts;
      mirror.mirrorPlane = new B.Plane(0, -1, 0, y - 0.01);
      floorMat.reflectionTexture = reflect ? mirror : null;
    },
  };
}

export function createShowroom(scene, camera, sun) {
  const $ = (id) => document.getElementById(id), menu = $('menu'), body = document.body;
  const host = menu.querySelector('.tab.cars');
  const ui = document.createElement('div');
  ui.className = 'showroomUi';
  ui.innerHTML = `<div class="srInfo" aria-live="polite"><img alt=""><h2></h2><dl></dl></div>
    <details class="srStats"><summary>Car performance</summary><ul></ul><p></p></details>
    <div class="srDock"><div class="srLiveries" role="group" aria-label="Livery"></div>
      <div class="srNav"><button type="button" data-step="-1" aria-label="Previous car">‹</button><div class="srStrip"></div><button type="button" data-step="1" aria-label="Next car">›</button></div></div>`;
  host.prepend(ui);
  const q = (s) => ui.querySelector(s);
  const custom = document.createElement('details');
  custom.className = 'srCustom'; custom.innerHTML = '<summary>Customize livery</summary>';
  custom.append($('livery'));
  q('.srDock').prepend(custom);
  q('.srStats').open = matchMedia('(min-width: 701px) and (min-height: 501px)').matches;

  const studio = createStudio(scene, camera, sun);
  const defs = new Map();
  let active = false, list = [], colour = '', wanted = '', shown = '';
  const stage = createStage();
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paintStudio = () => { if (wanted && wanted !== colour) studio.colour((colour = wanted)); };
  // Camera move: an offset from the resting angle and distance that eases to zero.
  const move = { angle: 0, zoom: 0, applied: 0, radius: 0 };
  function sweep(angle = 0.16, zoom = 0.07) {
    paintStudio();
    if (!reduced()) { move.angle = angle; move.zoom = zoom; }
  }

  const liveryOf = (def) => def.liveries?.find((l) => l.id === team.chosen(def.id))?.id || def.defaultLivery;
  const carMeshes = () => car().getChildMeshes();
  const failed = () => { document.getElementById('note').textContent = 'That car could not be shown. Choose it again.'; };
  function choose(id, livery) {
    // A new livery on the same car is applied while covered. A new car is covered by carManager.load.
    if (livery && id === $('car').value) {
      if (livery !== liveryOf(defs.get(id))) stage.swap(() => apply(id, livery), carMeshes, sweep).catch(failed);
    } else apply(id, livery);
  }
  function apply(id, livery) {
    const def = defs.get(id);
    if (def.builder === 'team') menu.querySelector(`.teams button[value="${id}:${livery || liveryOf(def)}"]`)?.click();
    else if ($('car').value !== id) $('carCards').querySelector(`[data-id="${id}"]`)?.click();
    render();
  }
  const step = (by) => choose(list[(list.indexOf($('car').value) + by + list.length) % list.length]);

  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  function render() {
    const def = defs.get($('car').value);
    if (!def) return;
    const isTeam = def.builder === 'team', accent = legible(def.color || '#e10600');
    menu.style.setProperty('--team', accent);
    wanted = accent;
    if (!stage.covered) paintStudio(); // otherwise the backdrop changes with the car, at reveal
    if (shown !== def.id) {
      shown = def.id;
      if (!reduced()) q('.srInfo').animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
    }
    const logo = q('.srInfo img');
    logo.hidden = !def.logo;
    if (def.logo) { logo.src = `assets/cars/${def.id}/${def.logo}`; logo.style.background = def.logoBg; }
    q('.srInfo h2').textContent = def.name;
    const rows = [...INFO.filter(([k]) => def[k]).map(([k, n]) => [n, def[k]]),
      ['Class', ['formula', 'team'].includes(def.builder) ? 'Formula' : 'Test'],
      ...(isTeam ? [['Car model', team.og() ? 'Original' : 'Current']] : [])];
    q('dl').replaceChildren(...rows.map(([k, v]) => { const d = el('div'); d.append(el('dt', { textContent: k }), el('dd', { textContent: v })); return d; }));
    q('.srStats ul').replaceChildren(...STATS.map(([k, name]) => {
      const value = def.physics?.[k] ?? 0, max = Math.max(...[...defs.values()].map((d) => d.physics?.[k] ?? 0));
      const li = el('li'), bar = el('meter', { max: max || 1, value });
      bar.setAttribute('aria-label', name);
      li.append(el('span', { textContent: name }), bar, el('b', { textContent: k === 'mass' ? `${value} kg` : value }));
      return li;
    }));
    const teamSpecs = new Set([...defs.values()].filter((d) => d.builder === 'team').map((d) => JSON.stringify(d.physics)));
    q('.srStats p').textContent = isTeam && teamSpecs.size === 1 ? 'All team cars perform the same.' : '';
    q('.srLiveries').replaceChildren(...(def.liveries || []).map((l) => {
      const b = el('button', { type: 'button', textContent: l.name, onclick: () => choose(def.id, l.id) });
      b.setAttribute('aria-pressed', l.id === liveryOf(def));
      return b;
    }));
    custom.hidden = def.builder !== 'formula';
    for (const b of q('.srStrip').children) {
      const on = b.value === def.id;
      b.setAttribute('aria-pressed', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    }
  }

  async function fill() {
    const ids = [...$('car').options].map((o) => o.value);
    const loaded = await Promise.all(ids.map((id) => loadJson(`assets/cars/${id}/car.json`, { id, name: id })));
    loaded.sort((a, b) => (b.builder === 'team') - (a.builder === 'team'));
    list = loaded.map((d) => d.id);
    loaded.forEach((d) => defs.set(d.id, d));
    q('.srStrip').replaceChildren(...loaded.map((d) => {
      const b = el('button', { type: 'button', value: d.id, title: d.name, onclick: () => choose(d.id) });
      b.setAttribute('aria-label', d.name);
      b.style.setProperty('--own', d.color || '#8b9097');
      if (d.logo) b.append(el('img', { src: `assets/cars/${d.id}/${d.logo}`, alt: '' }));
      else b.textContent = d.name;
      return b;
    }));
  }

  ui.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step))));
  addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (active && by && !e.target.closest?.('input, select, canvas')) step(by);
  });

  const car = () => scene.getTransformNodeByName('carRig');
  async function sync() {
    const on = body.classList.contains('menu') && menu.dataset.screen === 'setup' && menu.dataset.tab === 'cars';
    if (on === active) { if (on) render(); return; }
    active = on;
    body.classList.toggle('showroom', on);
    studio.show(on);
    camera.layerMask = on ? BIT : NORMAL;
    if (on) {
      stage.enter(carMeshes);
      if (!list.length) await fill();
      move.angle = move.applied = move.zoom = move.radius = 0;
      camera.alpha = Math.PI / 2 - car().rotation.y + ANGLE;
      camera.beta = 1.37;
      shown = '';
      render();
      sweep(0.45, 0.22);
    } else {
      stage.enter(carMeshes, 340);
      camera.targetScreenOffset.set(0, 0);
      camera.radius = 7; camera.beta = 1.3;
      for (const m of car().getChildMeshes()) m.layerMask = NORMAL;
    }
  }
  new MutationObserver(sync).observe(menu, { attributes: true, attributeFilter: ['data-screen', 'data-tab'] });
  new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ['class'] });

  // Size and centre of the visible car, in its own space. Re-read only when the model changes.
  let measured = null;
  function measure() {
    const root = car(), parts = root.getChildMeshes().filter((m) => m.name !== 'contactPatch' && m.isEnabled() && m.getTotalVertices());
    if (measured?.id !== parts[0]?.uniqueId) {
      const inverse = B.Matrix.Invert(root.computeWorldMatrix(true));
      const min = new B.Vector3(99, 99, 99), max = min.scale(-1);
      for (const m of parts) {
        m.computeWorldMatrix(true);
        for (const corner of m.getBoundingInfo().boundingBox.vectorsWorld) {
          const p = B.Vector3.TransformCoordinates(corner, inverse);
          min.minimizeInPlace(p); max.maximizeInPlace(p);
        }
      }
      measured = { id: parts[0]?.uniqueId, size: max.subtract(min), middle: min.add(max).scale(0.5) };
    }
    const { x, y, z } = measured.size;
    return { x, y, z, centre: B.Vector3.TransformCoordinates(measured.middle, root.getWorldMatrix()) };
  }

  // Keep the car inside the space the panels leave free.
  scene.onBeforeRenderObservable.add(() => {
    if (!active) return;
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 1 / 30); // a long frame must not skip the move
    const parts = car().getChildMeshes();
    for (const m of parts) m.layerMask = NORMAL | BIT;
    studio.follow(car(), parts, !['low', 'performance'].includes($('quality').value));
    const W = innerWidth, H = innerHeight, info = q('.srInfo').getBoundingClientRect(), stats = q('.srStats').getBoundingClientRect();
    const dock = q('.srDock').getBoundingClientRect(), wide = W > 700;
    const right = wide ? stats.left : W, top = wide ? info.bottom - 30 : Math.max(info.bottom, stats.bottom), bottom = dock.top;
    const fw = Math.max(0.3, right / W), fh = Math.max(0.18, (bottom - top) / H);
    const half = Math.tan(camera.fov / 2), aspect = W / H;
    const horizontal = camera.fovMode === B.Camera.FOVMODE_HORIZONTAL_FIXED;
    const tanH = horizontal ? half : half * aspect, tanV = horizontal ? half / aspect : half;
    const box = measure();
    const wideness = (box.x * Math.cos(ANGLE) + box.z * Math.sin(ANGLE)) / 2, depth = (box.z * Math.cos(ANGLE) + box.x * Math.sin(ANGLE)) / 2;
    const r = Math.min(18, Math.max(5, Math.max(wideness / (tanH * fw * 0.94), (box.y / 2 + 0.3) / (tanV * fh)) + depth * 0.7));
    const settle = Math.exp(-6 * dt);
    move.angle *= settle; move.zoom *= settle;
    camera.alpha += move.angle - move.applied;
    move.applied = move.angle;
    // Glide between car sizes; snap on the first frame.
    move.radius = move.radius ? r + (move.radius - r) * settle : r;
    camera.target.copyFrom(box.centre);
    camera.radius = move.radius * (1 + move.zoom);
    camera.targetScreenOffset.set((right / W / 2 - 0.5) * 2 * tanH * r, (0.5 - (top + bottom) / 2 / H) * 2 * tanV * r);
  });

  // Buttons that leave this screen fade out first, then act.
  let leaving = false, replay = false;
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!active || replay || !b || !(['start', 'prev', 'next'].includes(b.id) || b.dataset.go || (b.dataset.tab && b.dataset.tab !== 'cars'))) return;
    e.stopImmediatePropagation();
    if (leaving) return;
    leaving = true;
    stage.out().then(() => {
      replay = true;
      try { b.click(); } finally { replay = leaving = false; }
    });
  }, true);
  // Escape leaves too, so it gets the same fade.
  addEventListener('keydown', (e) => {
    if (!active || replay || e.code !== 'Escape') return;
    e.stopImmediatePropagation();
    if (leaving) return;
    leaving = true;
    stage.out().then(() => {
      replay = true;
      try { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); } finally { replay = leaving = false; }
    });
  }, true);

  return {
    get active() { return active; },
    swap: (work) => stage.swap(work, carMeshes, sweep),
    // Runs behind the start-up screen: loads the car details and compiles the studio's shaders,
    // so the first visit does not stall.
    async prepare() {
      if (!list.length) await fill();
      const parts = car().getChildMeshes(), mask = camera.layerMask;
      studio.colour('#e10600');
      studio.show(true);
      camera.layerMask = BIT | NORMAL;
      for (const m of parts) m.layerMask = NORMAL | BIT;
      studio.follow(car(), parts, !['low', 'performance'].includes($('quality').value));
      const end = performance.now() + 4000;
      do { await new Promise((r) => requestAnimationFrame(r)); } while (!scene.isReady() && performance.now() < end);
      studio.show(false);
      camera.layerMask = mask;
      for (const m of parts) m.layerMask = NORMAL;
    },
  };
}
