import { createWeatherModel, PRESETS } from './model.js';
import { createEffects, soft } from './effects.js';
import { QUALITY } from '../config/quality.js';
const B = window.BABYLON;

export function createWeatherManager(scene, camera, sun, car) {
  const model = createWeatherModel();
  const effects = createEffects(scene, camera);
  const $ = (id) => document.getElementById(id);
  const base = { sun: sun.intensity, fogDensity: scene.fogDensity, fog: scene.fogColor.clone() };
  const grey = new B.Color3(0.36, 0.4, 0.46);
  let road = null, puddles = null, hudTimer = 0;

  for (const [id, p] of [...Object.entries(PRESETS), ['dynamic', { label: 'Dynamic' }]]) $('weather').add(new Option(p.label, id));
  for (const name of ['Slick', 'Intermediate', 'Wet']) $('tyre').add(new Option(name));
  $('weather').addEventListener('change', (e) => { model.set(e.target.value); e.target.blur(); });
  $('tyre').addEventListener('change', (e) => { model.tyre = e.target.value; e.target.blur(); });

  // Soft-edged glossy patches, rebuilt for each track.
  function makePuddles(surface) {
    puddles?.dispose(false, true);
    const mesh = B.MeshBuilder.CreateDisc('puddle', { radius: 1, tessellation: 20 }, scene);
    mesh.rotation.x = Math.PI / 2;
    mesh.bakeCurrentTransformIntoVertices();
    const water = new B.PBRMaterial('water', scene);
    water.albedoColor = new B.Color3(0.015, 0.018, 0.022);
    water.metallic = 0;
    water.roughness = 0.03;
    water.backFaceCulling = false;
    const mask = new B.DynamicTexture('puddleMask', 64, scene, true);
    soft(mask.getContext(), 64, 64);
    mask.update();
    mask.hasAlpha = true;
    water.opacityTexture = mask;
    mesh.material = water;
    const samples = surface.samples;
    for (let i = 0; i < 110; i++) {
      const off = (Math.random() - 0.5) * (surface.halfWidth * 1.5);
      const p = samples ? samples[Math.floor(Math.random() * samples.length)]
        : { x: 0, z: (Math.random() - 0.5) * (surface.length || 400), nx: 1, nz: 0, tx: 0, tz: 1 };
      const matrix = B.Matrix.Compose(new B.Vector3(0.6 + Math.random() * 1.2, 1, 1.5 + Math.random() * 3),
        B.Quaternion.RotationYawPitchRoll(Math.atan2(p.tx, p.tz), -Math.atan(p.grade || 0), -Math.atan(p.bank || 0)),
        new B.Vector3(p.x + p.nx * off, (p.y || 0) - off * (p.bank || 0) + 0.05, p.z + p.nz * off));
      mesh.thinInstanceAdd(matrix, i === 109);
    }
    mesh.alwaysSelectAsActiveMesh = true;
    puddles = mesh;
  }

  return {
    model,
    base,
    // Call after a track loads: remembers its dry lighting and asphalt.
    rebase(surface) {
      base.sun = sun.intensity;
      base.fogDensity = scene.fogDensity;
      base.fog.copyFrom(scene.fogColor);
      const m = scene.getMaterialByName('road');
      road = m && { m, color: m.albedoColor.clone(), roughness: m.roughness, bump: m.bumpTexture?.level };
      makePuddles(surface);
    },
    update(dt, speed) {
      model.update(dt);
      const { cloud, rain, wet } = model;
      sun.intensity = base.sun * (1 - 0.82 * cloud);
      scene.environmentIntensity = 0.8 - 0.15 * cloud - 0.1 * rain;
      const fill = scene.getLightByName('fill');
      fill.intensity = 0.45 + 0.3 * cloud;
      scene.fogDensity = base.fogDensity + 0.0006 * cloud + 0.0055 * rain;
      B.Color3.LerpToRef(base.fog, grey, cloud, scene.fogColor);
      if (road) {
        road.color.scaleToRef(1 - 0.55 * wet, road.m.albedoColor);
        road.m.roughness = road.roughness + (0.16 - road.roughness) * wet;
        if (road.m.bumpTexture) road.m.bumpTexture.level = road.bump * (1 - 0.7 * wet);
      }
      if (puddles) {
        const depth = Math.max(0, Math.min(1, (wet - 0.45) / 0.45));
        puddles.material.alpha = depth * 0.75;
        puddles.setEnabled(depth > 0);
      }
      effects(model, car, speed, QUALITY[$('quality').value].density, dt, this.rivals?.() || []);

      if ((hudTimer -= dt) > 0) return;
      hudTimer = 0.25;
      const text = `${model.label} · rain ${Math.round(rain * 100)}% · wet ${Math.round(wet * 100)}% · ${model.tyre}`;
      $('wx').textContent = $('wxInfo').textContent = text;
      $('lens').style.opacity = rain * 0.5;
    },
  };
}
