import { loading } from './ui/loading.js';
import * as team from './cars/teamCar.js';
import { tuneMaterials } from './materials/tune.js';
import { createDiagnostics } from './rendering/diagnostics.js';
import { createPerf } from './rendering/perf.js';
import { defaultQuality } from './config/quality.js';
import { createEnvironment } from './scene/environment.js';
import { loadJson } from './assets/loader.js';
import { createWeatherManager } from './weather/manager.js';
import { createDamageManager } from './damage/manager.js';
import { createEditor } from './editor/editor.js';
import { all as customTracks } from './editor/store.js';
import { createGrading } from './rendering/grading.js';
import { createAtmosphere } from './rendering/atmosphere.js';
import { createReflections } from './rendering/reflections.js';
import { createLod } from './scene/lod.js';
import { createFx } from './race/fx.js';
import { updateCrowd } from './crowd/crowd.js';
import { createAudio } from './audio/audio.js';
import { createReplay } from './replay/replay.js';
import { createHybridManager } from './hybrid/manager.js';
import { createRaceManager } from './race/manager.js';
import { createMenu } from './ui/menu.js';
import { createLapTimer } from './track/lapTimer.js';
import { createCarManager } from './assets/carManager.js';
import { createTrackManager } from './assets/trackManager.js';
import { keepSharp } from './rendering/speedBlur.js';
import { createRendering } from './rendering/pipeline.js';
import { SUN_DIRECTION } from './scene/environment.js';
import { createController } from './vehicle/controller.js';
import { createInput } from './input/input.js';
import { createCameraManager } from './camera/cameraManager.js';
import { createHud } from './ui/hud.js';
import { createTrackSelect, saveBest } from './ui/trackSelect.js';
import { createShowroom } from './ui/showroom.js';

import { createLiveryUi } from './cars/livery.js';

function start() {
  const B = window.BABYLON;
  const canvas = document.getElementById('game');
  const engine = new B.Engine(canvas, true, { stencil: true });
  const scene = new B.Scene(engine);
  tuneMaterials(scene);
  createLiveryUi(scene, document.getElementById('livery'));

  const camera = new B.ArcRotateCamera('camera', -2.1, 1.3, 8, new B.Vector3(0, 0.5, 0), scene);
  camera.attachControl(canvas, true);
  camera.lowerRadiusLimit = 4.5;
  camera.upperRadiusLimit = 18;
  camera.upperBetaLimit = 1.5;
  camera.panningSensibility = 0;
  camera.wheelDeltaPercentage = 0.01;
  camera.pinchDeltaPercentage = 0.01;
  camera.minZ = 0.2; // better depth precision, less flicker

  const { sun, setSky, useHdr } = createEnvironment(scene);
  let laps = null, progress = null;
  let resetLaps = () => {};
  let trackSelect = null, stageTrack = null;
  const car = { root: new B.TransformNode('carRig', scene), wheels: [] };
  const casters = [];
  let weather = null; // created below; grading only reads it
  const atmosphere = createAtmosphere(scene, camera, car);
  const applyQuality = createRendering(engine, scene, camera, sun, casters, atmosphere, createGrading(scene, camera, () => weather), useHdr);

  const select = document.getElementById('quality');
  select.value = defaultQuality();
  select.addEventListener('change', () => applyQuality(select.value));
  applyQuality(select.value);
  for (const id of ['gfxEngine', 'rxQuality', 'rxBlur']) document.getElementById(id).addEventListener('change', () => applyQuality(select.value));
  for (const b of document.querySelectorAll('[data-gfx]')) b.addEventListener('click', () => {
    const box = document.getElementById('gfxEngine');
    if (box.value === b.dataset.gfx) return;
    box.value = b.dataset.gfx;
    document.getElementById('rxNote').textContent = '';
    box.dispatchEvent(new Event('change', { bubbles: true }));
  });

  const slider = (id, set) => {
    const input = document.getElementById(id);
    input.addEventListener('input', () => set(Number(input.value)));
  };
  slider('sun', (v) => { weather.base.sun = v; });
  slider('exposure', (v) => { scene.imageProcessingConfiguration.exposure = v; });
  const dof = document.getElementById('dof');
  dof.addEventListener('change', () => applyQuality(select.value));

  const controller = createController(car);
  const cameras = createCameraManager(camera, canvas, car.root, controller.state);
  const read = createInput({
    reset: () => { const racing = race.prepareReset(); controller.reset(); damage.reset(); cameras.reset(); if (!racing) { resetLaps(); hybrid.reset(); } },
    camera: () => cameras.next(),
    ers: () => hybrid.toggle(),
    mode: () => hybrid.cycle(),
    drs: () => hybrid.drs(),
  });
  const damage = createDamageManager(car, controller);
  const hud = createHud(() => damage, () => weather?.model.tyre);
  const hybrid = createHybridManager(controller);
  const race = createRaceManager(scene, controller, hybrid);
  // The first entry is the player's car.
  keepSharp(() => [car.root, ...race.models.map((m) => m.root), race.safetyRoot]);
  const picker = document.getElementById('view');
  cameras.views.forEach((v) => picker.add(new Option(v.label, v.id)));
  picker.addEventListener('change', () => { cameras.set(picker.value); picker.blur(); });
  cameras.onChange((id) => { picker.value = id; });
  slider('distance', (v) => { cameras.settings.distance = v; });
  slider('height', (v) => { cameras.settings.height = v; });

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
    lod(dt, applyQuality.detail());
    reflect(dt, applyQuality.detail());
    atmosphere.update(dt, weather, race.models);
    const crowd = updateCrowd(dt, document.getElementById('crowdQ').value, race.core, controller.state, camera.globalPosition);
    if (!menu.active && !replay.active && !loading.busy && race.pending) {
      loading.run('Forming the grid', () => { if (race.prepare()) { damage.reset(); cameras.reset(); resetLaps(); } }).catch(() => {});
    }
    if (loading.busy) { audio.pause(); cameras.update(dt); return; } // countdown and physics wait
    if (menu.active) { audio.pause(); return menu.idle(dt); }
    if (replay.active) {
      replay.update(dt);
      const s = replay.sound;
      if (s) audio.update(dt, s, s, { rain: weather.model.rain, camera });
      return;
    }
    if (race.prepare()) { damage.reset(); cameras.reset(); resetLaps(); }
    const input = read();
    if (race.holding) { input.throttle = input.brake = false; input.steer = 0; }
    input.steer *= Number(document.getElementById('sensitivity').value);
    weather.update(dt, controller.state.forward);
    controller.state.grip = weather.model.grip;
    hybrid.update(dt, input, race.core, weather.model.wet);
    if (!car.root.flap || car.root.flap.isDisposed()) car.root.flap = car.root.getDescendants(false).find((n) => n.name === 'rearFlap');
      const flap = car.root.flap;
    if (flap) flap.position.y = hybrid.unit.open * 0.07;
    controller.update(input, dt);
    race.update(dt, weather.model.grip);
    audio.update(dt, controller.state, input, {
      crowd, rain: weather.model.rain, camera, offRoad: controller.offRoad(), cars: [...(race.core?.rivals.map((c) => c.state) || []), ...(race.safetyState ? [race.safetyState] : [])],
    }); // also before damage clears the impact
    fx(dt, input, race.core);
    replay.record(dt, input); // before damage clears the impact
    damage.update(dt);
    car.animate?.(controller.state, input, dt);
    cameras.update(dt);
    hud(controller.state, input);
    if (laps) {
      laps.update(progress(controller.state.x, controller.state.z), dt);
      if (laps.best) saveBest(stageTrack[0], document.getElementById('track').value, laps.best);
    }
    document.getElementById('lap').textContent = laps ? laps.text : '';
    // Keep the sun, and so the shadow, with the car.
    SUN_DIRECTION.scaleToRef(30, sun.position).addInPlace(car.root.position);
  });

  const carManager = createCarManager(scene, car, ({ def, spec, fallback }) => {
    casters.splice(0, casters.length, ...car.root.getChildMeshes().filter((m) => m.name !== 'contactPatch'));
    applyQuality.refresh();
    damage.setCar(spec);
    race.setCar(def, spec);
    hybrid.setCar(def);
    cameras.refreshAttachments();
    note(fallback ? `${def.name}: model missing, using the prototype shape.` : '');
  }, () => damage.clearDebris());
  weather = createWeatherManager(scene, camera, sun, car);
  weather.rivals = () => race.models;
  const trackManager = createTrackManager(scene, ({ def, spawn, surface, fallback }) => {
    hybrid.setTrack(def, surface);
    race.setTrack(spawn, surface);
    controller.setTrack(spawn, surface);
    controller.reset();
    damage.reset();
    cameras.reset();
    progress = surface.progress;
    resetLaps = () => { laps = progress ? createLapTimer(def.race.checkpoints) : null; };
    resetLaps();
    surface.length = def.length;
    stageTrack = [def, surface];
    trackSelect?.setStage(def, surface);
    setSky(def.environment?.sky === 'day' ? 'day' : 'dusk');
    sun.intensity = def.environment?.sunIntensity ?? 3;
    document.getElementById('sun').value = document.getElementById('sun').dataset.default = sun.intensity;
    scene.fogDensity = def.environment?.fogDensity ?? 0.0035;
    scene.fogColor = def.environment?.sky === 'day' ? new B.Color3(0.6, 0.7, 0.8) : new B.Color3(0.6, 0.37, 0.28);
    weather.rebase(surface);
    syncModel();
    applyQuality.refresh();
    note(fallback ? `${def.name}: model missing, using the test road.` : '');
  });
  // Swapping models mid-race would reset the grid, so it waits until the race is left.
  function syncModel() {
    const box = document.getElementById('ogModel'), select = document.getElementById('car');
    const wait = !!race.core && team.og() !== box.checked;
    document.getElementById('ogNote').textContent = wait ? 'Applies when you restart or quit from the pause menu.' : '';
    if (!wait && team.setOg(box.checked) && team.has(select.value)) carManager.load(select.value).catch(() => {});
  }
  document.getElementById('ogModel').addEventListener('change', syncModel);
  const note = (text) => { document.getElementById('note').textContent = text; };

  const audio = createAudio();
  const fx = createFx(scene, { audio, controller, hybrid });
  const lod = createLod(scene, camera);
  const reflect = createReflections(scene, camera, car, weather);
  const replay = createReplay({ camera, cameras, car, controller, race, weather, damage, hybrid });
  const menu = createMenu({ scene, camera, cameras, weather, damage, sun });

  // Ready means shaders and textures are compiled and two frames have been drawn (15 s cap).
  loading.setReady(async () => {
    const next = () => new Promise((r) => requestAnimationFrame(r));
    const end = performance.now() + 15000;
    do { await next(); } while (!scene.isReady() && performance.now() < end);
    await next(); await next();
  });
  // Every track and car change (menus, restart, quit, editor) goes through these two.
  const buildTrack = trackManager.load, buildCar = carManager.load;
  let wanted, built;
  trackManager.load = (id, given) => {
    const name = given?.name || document.querySelector(`#track option[value="${id}"]`)?.textContent;
    const message = id === wanted ? 'Resetting the circuit' : id.startsWith('custom-') ? 'Building your circuit' : 'Loading circuit';
    wanted = id;
    const last = built;
    return loading.run(name && name !== id ? `${message}: ${name}` : message, async () => { await buildTrack(id, given); built = [id, given]; },
      { retry: () => trackManager.load(id, given).catch(() => {}), restore: last && (() => trackManager.load(...last).catch(() => {})) });
  };
  const covered = (id) => loading.run('Preparing your car', () => buildCar(id), { retry: () => carManager.load(id).catch(() => {}) });
  // In the showroom the view fades over to the new car; a failure falls back to the overlay.
  carManager.load = (id) => (showroom.active ? showroom.swap(() => buildCar(id)).catch(() => covered(id)) : covered(id));
  // Settings that rebuild graphics: paint the overlay, then let the normal listeners run.
  let replaying = false;
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (replaying || !(['quality', 'gfxEngine', 'rxQuality'].includes(el.id) || (el.id === 'vegQ' && el.value === 'hd'))) return;
    e.stopImmediatePropagation();
    loading.run(el.id === 'vegQ' ? 'Growing detailed vegetation' : 'Applying graphics settings', () => {
      replaying = true;
      try { el.dispatchEvent(new Event('change', { bubbles: true })); } finally { replaying = false; }
    }).catch(() => {});
  }, true);
  let restored;
  engine.onContextLostObservable.add(() => loading.run('Restoring graphics', () => new Promise((r) => { restored = r; })).catch(() => {}));
  engine.onContextRestoredObservable.add(() => restored?.());

  const showroom = createShowroom(scene, camera, sun);
  trackSelect = createTrackSelect({ scene, camera, menu: document.getElementById('menu') });
  if (stageTrack) trackSelect.setStage(...stageTrack);
  menu.stage = trackSelect;
  menu.useEditor(createEditor({ menu, trackManager, camera, scene }));

  async function boot(progress) {
    await progress(0, 4);
    const registry = await loadJson('assets/registry.json', { cars: ['prototype'], tracks: ['test-road'] });
    registry.tracks.push(...Object.keys(customTracks()));
    let step = 1;
    await progress(step, 4);
    for (const [elementId, ids, manager] of [['track', registry.tracks, trackManager], ['car', registry.cars, carManager]]) {
      const menu = document.getElementById(elementId);
      ids.forEach((id) => menu.add(new Option(id, id)));
      menu.addEventListener('change', () => { manager.load(menu.value).catch(() => {}); menu.blur(); });
      await manager.load(ids[0]);
      await progress(++step, 4);
    }
    await menu.ready();
    await carManager.prepare(() => document.getElementById('car').value).catch((e) => console.warn('Car warm-up skipped', e));
    await showroom.prepare();
    await progress(4, 4);
  }
  loading.run('Starting Project Apex', boot, { retry: () => location.reload(), timeout: 120000 })
    .catch((err) => note(`Loading failed: ${err.message}`));

  // Portrait screens need a wider view to keep the whole car visible.
  const resize = () => {
    engine.resize();
    camera.fovMode = canvas.clientWidth < canvas.clientHeight
      ? B.Camera.FOVMODE_HORIZONTAL_FIXED : B.Camera.FOVMODE_VERTICAL_FIXED;
  };
  window.addEventListener('resize', resize);
  resize();

  const fps = document.getElementById('fps');
  setInterval(() => { fps.value = `${engine.getFps().toFixed(0)} fps`; }, 500);
  const perf = createPerf(engine, scene, () => (select.disabled ? `rx-${applyQuality.detail()}` : select.value), () => applyQuality.settings().pixelRatio);
  const diag = createDiagnostics(engine, () => applyQuality.refresh());
  engine.runRenderLoop(() => {
    if (diag.lost) return; // game state is untouched while the GPU context is gone
    try { perf.apply(); diag.tick(); scene.render(); perf(); }
    catch (e) { diag.record('render-exception', e.stack || e); }
  });
}

try {
  start();
} catch (err) {
  console.error(err);
  loading.dismiss();
  const box = document.getElementById('error');
  box.textContent = `The 3D view could not start. Check your internet connection and that WebGL is on, then reload. (${err.message})`;
  box.hidden = false;
}
