// AA RealX: an optional layer over the shared pipeline. Default engine never runs this code's effects.
import { QUALITY } from '../config/quality.js';
import { createTrackSurface } from './trackSurface.js';
import { createTrackside } from './trackside.js';
import { createSpeedBlur } from './speedBlur.js';
const B = window.BABYLON;

export const REALX = {
  performance: { ...QUALITY.low, pixelRatio: 1, shadowSize: 1024, shadowFilter: 0, cascades: 0, clearCoat: true, anisotropy: 4, sharpen: 0, blur: false, env: 1.05, sky: 256, roadTex: 512, detail: 'low' },
  high: { ...QUALITY.high, pixelRatio: 1.25, samples: 2, ssao: 8, cascades: 2, anisotropy: 8, sharpen: 0.2, blur: true, env: 1.2, sky: 512, roadTex: 1024, detail: 'high' },
  ultra: { ...QUALITY.ultra, pixelRatio: 1.75, samples: 4, ssao: 16, cascades: 4, anisotropy: 16, sharpen: 0.25, blur: true, env: 1.3, sky: 1024, roadTex: 2048, detail: 'ultra' },
};
// Matched by material name. env: reflection strength, coat: clear-coat roughness, bump: normal depth.
const LOOKS = [
  [/paint|livery|body/i, { env: 1.15, coat: 0.03 }],
  [/carbon/i, { env: 1, coat: 0.12 }],
  [/glass|visor/i, { env: 1.4 }],
  [/metal|rim|brake/i, { env: 1.2 }],
  [/^(road|curb|kerb)/i, { env: 0.8, bump: 1.25 }],
];

export function createRealX(scene, camera) {
  const saved = new Map(); // material -> original values, so Default is restored exactly
  let sharpen = null, blur = null;
  const track = createTrackSurface(scene);
  const trackside = createTrackside(scene);

  function materials(q) {
    track.apply(q);
    trackside.apply(q);
    for (const m of scene.materials) {
      if (m.getClassName() !== 'PBRMaterial') continue;
      const look = LOOKS.find(([name]) => name.test(m.name))?.[1];
      if (!look) continue;
      if (!saved.has(m)) saved.set(m, { env: m.environmentIntensity, on: m.clearCoat.isEnabled, rough: m.clearCoat.roughness, bump: m.bumpTexture?.level });
      const o = saved.get(m);
      m.environmentIntensity = o.env * look.env * q.env;
      if (look.coat !== undefined) { m.clearCoat.isEnabled = true; m.clearCoat.roughness = look.coat; }
      if (look.bump && m.bumpTexture) m.bumpTexture.level = o.bump * look.bump;
    }
  }

  function shadows(q, sun) {
    if (!q.cascades || !B.CascadedShadowGenerator.IsSupported) return null;
    const s = new B.CascadedShadowGenerator(q.shadowSize, sun);
    s.numCascades = q.cascades;
    s.lambda = 0.8;
    s.shadowMaxZ = 90;
    s.stabilizeCascades = true;
    s.cascadeBlendPercentage = 0.08;
    return s;
  }

  function post(q) {
    if (q.sharpen) {
      sharpen = new B.SharpenPostProcess('rxSharpen', 1, camera);
      sharpen.edgeAmount = q.sharpen;
    }
    if (q.blur && document.getElementById('rxBlur').checked) {
      blur = createSpeedBlur(scene, camera);
    }
  }

  function release() {
    track.release();
    trackside.release();
    sharpen?.dispose(camera);
    blur?.dispose();
    sharpen = blur = null;
    for (const [m, o] of saved) {
      if (!scene.materials.includes(m)) continue;
      m.environmentIntensity = o.env;
      m.clearCoat.isEnabled = o.on;
      m.clearCoat.roughness = o.rough;
      if (m.bumpTexture && o.bump !== undefined) m.bumpTexture.level = o.bump;
    }
    saved.clear();
  }

  return { materials, shadows, post, release };
}
