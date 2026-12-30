// Shared procedural PBR maps. Babylon PBRMaterial's microSurface map stores
// glossiness (the inverse of perceptual roughness); metallic and AO are linear.
const B = window.BABYLON;
const cache = new WeakMap();

function texture(scene, name, seed, draw) {
  const size = 128;
  const t = new B.DynamicTexture(name, { width: size, height: size }, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE);
  const ctx = t.getContext();
  const image = ctx.createImageData(size, size);
  let state = seed >>> 0;
  const rand = () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
  draw(image.data, size, rand);
  ctx.putImageData(image, 0, 0);
  t.update(false);
  t.gammaSpace = false;
  t.anisotropicFilteringLevel = 8;
  t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
  return t;
}

export function applyPbrMaps(material, scene, roughness = 0.7, metallic = 0) {
  const classicPbr = !!B.PBRMaterial && material instanceof B.PBRMaterial;
  const metalRoughPbr = !!B.PBRMetallicRoughnessMaterial && material instanceof B.PBRMetallicRoughnessMaterial;
  if (!material || (!classicPbr && !metalRoughPbr)) return material;
  let profiles = cache.get(scene);
  if (!profiles) cache.set(scene, (profiles = new Map()));
  const r = Math.max(0.02, Math.min(1, roughness));
  const m = Math.max(0, Math.min(1, metallic));
  const key = `${r.toFixed(2)}:${m.toFixed(2)}`;
  let maps = profiles.get(key);
  const disposed = (t) => typeof t?.isDisposed === 'function' && t.isDisposed();
  if (maps && Object.values(maps).some(disposed)) { profiles.delete(key); maps = null; }
  if (!maps) {
    const seed = Math.round(r * 1000 + m * 10000) + 91;
    maps = {
      // Micro-surface/gloss map: high values mean smoother, not rougher.
      microSurface: texture(scene, `pbrGloss-${key}`, seed, (data, size, rand) => {
        for (let i = 0; i < size * size; i++) {
          const n = (rand() - 0.5) * 0.12;
          const v = Math.round(Math.max(0, Math.min(1, 1 - r + n)) * 255);
          data.set([v, v, v, 255], i * 4);
        }
      }),
      metallic: texture(scene, `pbrMetal-${key}`, seed + 1, (data, size, rand) => {
        for (let i = 0; i < size * size; i++) {
          const n = (rand() - 0.5) * 0.025;
          const v = Math.round(Math.max(0, Math.min(1, m + n)) * 255);
          data.set([v, v, v, 255], i * 4);
        }
      }),
      metallicRoughness: texture(scene, `pbrMetalRough-${key}`, seed + 3, (data, size, rand) => {
        for (let i = 0; i < size * size; i++) {
          const rough = Math.round(Math.max(0, Math.min(1, r + (rand() - 0.5) * 0.12)) * 255);
          const metal = Math.round(Math.max(0, Math.min(1, m + (rand() - 0.5) * 0.025)) * 255);
          data.set([255, rough, metal, 255], i * 4);
        }
      }),
      ao: texture(scene, `pbrAO-${key}`, seed + 2, (data, size, rand) => {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const edge = Math.min(x, y, size - 1 - x, size - 1 - y) / (size * 0.12);
          const v = Math.round(Math.max(0.72, Math.min(1, 0.94 + Math.min(1, edge) * 0.06 + (rand() - 0.5) * 0.035)) * 255);
          data.set([v, v, v, 255], (y * size + x) * 4);
        }
      }),
    };
    profiles.set(key, maps);
  }
  if (classicPbr) {
    material.microSurfaceTexture = maps.microSurface;
    material.metallicTexture = maps.metallic;
  } else {
    material.metallicRoughnessTexture = maps.metallicRoughness;
  }
  material.ambientTexture = maps.ao;
  material.useAmbientInGrayScale = true;
  return material;
}

export function setTextureAnisotropy(scene, level) {
  for (const material of scene.materials) {
    for (const t of material.getActiveTextures?.() || []) {
      if ('anisotropicFilteringLevel' in t) t.anisotropicFilteringLevel = level;
    }
  }
}
