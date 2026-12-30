// Volumetric fog, emissive glow and bloom controls.
import { fragment } from './fogShader.js';
import { SUN_DIRECTION } from '../scene/environment.js';
const B = window.BABYLON;

export function createAtmosphere(scene, camera, car) {
  const $ = (id) => document.getElementById(id);
  let fog = null, glow = null, pipeline = null, depth = null, wait = 0, time = 0, lamps = [];
  const lampData = new Float32Array(18), headPos = new Float32Array(9), headDir = new Float32Array(9);
  const forward = new B.Vector3(), right = new B.Vector3(), up = new B.Vector3();
  const env = { density: 0, lamp: 0, head: 0 };

  function build(q) {
    fog?.dispose(camera);
    glow?.dispose();
    fog = glow = null;
    if (depth) { scene.disableDepthRenderer(camera); depth = null; }
    if (!q.fogSteps) return; // Low: the simple distance fog only
    // Depth in metres, one texel per point (no filtering between near and far).
    depth = scene.enableDepthRenderer(camera, false, false, B.Texture.NEAREST_SAMPLINGMODE, true);
    B.Effect.ShadersStore.volumeFogFragmentShader = fragment;
    fog = new B.PostProcess('volumeFog', 'volumeFog',
      ['camPos', 'forward', 'rightT', 'upT', 'sunDir', 'sunColor', 'fogColor', 'lampPos', 'headPos', 'headDir', 'density', 'ground', 'time', 'lamp', 'head'],
      ['depthSampler'], 1, camera, B.Texture.BILINEAR_SAMPLINGMODE, scene.getEngine(), false,
      `#define STEPS ${q.fogSteps}\n`, B.Engine.TEXTURETYPE_HALF_FLOAT);
    fog.samples = q.samples;
    fog.onApply = (effect) => {
      const engine = scene.getEngine(), aspect = engine.getRenderWidth() / engine.getRenderHeight();
      const half = Math.tan(camera.fov / 2);
      const wide = camera.fovMode === B.Camera.FOVMODE_HORIZONTAL_FIXED ? half : half * aspect;
      camera.getDirectionToRef(B.Axis.Z, forward);
      camera.getDirectionToRef(B.Axis.X, right);
      camera.getDirectionToRef(B.Axis.Y, up);
      effect.setTexture('depthSampler', depth.getDepthMap());
      effect.setVector3('camPos', camera.globalPosition);
      effect.setVector3('forward', forward);
      effect.setVector3('rightT', right.scaleInPlace(wide));
      effect.setVector3('upT', up.scaleInPlace(wide / aspect));
      effect.setVector3('sunDir', SUN_DIRECTION);
      effect.setColor3('sunColor', scene.getLightByName('sun').diffuse.scale(scene.getLightByName('sun').intensity / 3));
      effect.setColor3('fogColor', scene.fogColor);
      effect.setArray3('lampPos', lampData);
      effect.setArray3('headPos', headPos);
      effect.setArray3('headDir', headDir);
      effect.setFloat('density', env.density);
      effect.setFloat('lamp', env.lamp);
      effect.setFloat('head', env.head);
      effect.setFloat('ground', car.root.position.y);
      effect.setFloat('time', time % 1000);
    };
    // A tight glow around emissive parts; the pipeline's bloom gives the wide halo.
    glow = new B.GlowLayer('glow', scene, { mainTextureRatio: 0.5, blurKernelSize: 24 });
  }

  function update(dt, weather, models) {
    time += dt;
    const { cloud, rain } = weather.model, amount = Number($('fogAmount').value);
    const gloom = Math.min(1, cloud * 0.7 + rain * 0.5);
    env.density = (0.0012 + 0.004 * cloud + 0.011 * rain) * amount;
    env.lamp = 0.15 + gloom;
    env.head = gloom > 0.3 ? gloom : 0; // headlights switch on in poor light
    const strength = Number($('bloomAmount').value);
    if (pipeline) {
      pipeline.bloomWeight = 0.35 * strength;
      pipeline.bloomThreshold = Number($('bloomThreshold').value);
    }
    if (glow) glow.intensity = 0.55 * strength;

    // Up to three cars throw headlight beams: yours first.
    const roots = [car.root, ...models.slice(0, 2).map((m) => m.root)];
    for (let i = 0; i < 3; i++) {
      const r = roots[i];
      if (!r) { headPos.set([0, -999, 0], i * 3); continue; }
      const x = Math.sin(r.rotation.y), z = Math.cos(r.rotation.y);
      headPos.set([r.position.x + x * 2.4, r.position.y + 0.5, r.position.z + z * 2.4], i * 3);
      headDir.set([x, -0.05, z], i * 3);
    }

    if ((wait -= dt) > 0) return;
    wait = 0.5;
    for (const m of scene.materials) {
      if (/headlight$/.test(m.name)) m.emissiveColor.set(env.head * 4, env.head * 4.3, env.head * 4.8);
      else if (m.name === 'lampGlow') m.emissiveColor.set(env.lamp * 3, env.lamp * 2.4, env.lamp * 1.5);
    }
    const eye = camera.globalPosition, d = (p) => (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2;
    lamps = scene.meshes.flatMap((m) => m.metadata?.lamps || []).sort((a, b) => d(a) - d(b)).slice(0, 6);
    for (let i = 0; i < 6; i++) lampData.set(lamps[i] ? [lamps[i].x, lamps[i].y, lamps[i].z] : [0, -999, 0], i * 3);
  }

  return { build, update, attach: (p) => { pipeline = p; } };
}
