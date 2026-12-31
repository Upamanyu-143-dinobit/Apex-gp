// Procedural PBR maps. Each surface is built from one height field, so colour, normal,
// roughness and occlusion line up. ORM packs occlusion (R), roughness (G), metalness (B).
const B = window.BABYLON;
const cache = new Map();

function noise(size, cell, seed) { // tileable value noise
  const n = Math.max(1, Math.round(size / cell));
  const at = (i, j) => { const v = Math.sin(((i % n) * 127.1 + (j % n) * 311.7 + seed) * 12.9898) * 43758.5453; return v - Math.floor(v); };
  const ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = (x / size) * n, v = (y / size) * n, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

// h: height 0..1, color: sRGB (omit to keep the material's colour), rough/metal/ao: 0..1
const KINDS = {
  asphalt: { size: 512, bump: 2.5, h: (n) => n.fine * 0.7 + n.mid * 0.3, color: (h, n) => { const c = 34 + h * 46 + (n.wide - 0.5) * 16; return [c, c, c + 3]; }, rough: (h) => 0.92 - h * 0.18, metal: 0 },
  concrete: { size: 256, bump: 0.8, h: (n) => n.fine * 0.3 + n.mid * 0.4 + n.wide * 0.3, color: (h) => { const c = 150 + h * 55; return [c, c - 3, c - 9]; }, rough: (h) => 0.95 - h * 0.15, metal: 0 },
  grass: { size: 512, bump: 3, h: (n) => n.blade * 0.6 + n.fine * 0.4, color: (h, n) => [50 + h * 40 + n.wide * 16, 66 + h * 48 + n.wide * 6, 30 + h * 22], rough: () => 0.95, metal: 0 },
  gravel: { size: 256, bump: 2.5, h: (n) => n.pebble, color: (h) => [118 + h * 70, 100 + h * 62, 72 + h * 48], rough: () => 0.98, metal: 0 },
  bark: { size: 128, bump: 3, h: (n) => n.blade, color: (h) => [48 + h * 46, 35 + h * 34, 25 + h * 24], rough: () => 0.95, metal: 0 },
  rubber: { size: 128, bump: 0.6, h: (n) => n.fine, rough: (h) => 0.86 + h * 0.1, metal: 0 },
  carbon: { size: 128, bump: 0.7, h: (n, x, y) => { const across = (Math.floor(x / 8) + Math.floor(y / 8)) % 2; return Math.sin((((across ? x : y) % 8) / 8) * Math.PI); },
    color: (h) => [14 + h * 24, 15 + h * 25, 18 + h * 27], rough: (h) => 0.42 - h * 0.12, metal: 0 },
  paint: { size: 128, bump: 0.08, h: (n) => n.fine, rough: (h) => 0.28 + h * 0.08, metal: 0.65 }, // metallic flake
  metal: { size: 128, bump: 0.25, h: (n) => n.brush, rough: (h) => 0.38 + h * 0.2, metal: 1 },
};

function canvases(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const def = KINDS[kind], size = def.size;
  const layers = { fine: noise(size, 2, 1), mid: noise(size, 9, 2), wide: noise(size, 96, 3), pebble: noise(size, 6, 4), blade: noise(size, 3, 5), brush: noise(size, 1, 6) };
  const stretch = { blade: [1, 0.25], brush: [0.06, 1] };
  const height = new Float32Array(size * size);
  const make = () => Object.assign(document.createElement('canvas'), { width: size, height: size });
  const images = { albedo: def.color && make(), normal: make(), orm: make() };
  const data = Object.fromEntries(Object.entries(images).filter(([, c]) => c).map(([k]) => [k, new ImageData(size, size)]));
  const n = {};
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (const k in layers) { const [sx, sy] = stretch[k] || [1, 1]; n[k] = layers[k](x * sx, y * sy); }
      const h = def.h(n, x, y), i = y * size + x;
      height[i] = h;
      if (def.color) data.albedo.data.set([...def.color(h, n), 255], i * 4);
      data.orm.data.set([(0.7 + 0.3 * h) * 255, def.rough(h) * 255, def.metal * 255, 255], i * 4);
    }
  }
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * def.bump, ny = (at(x, y - 1) - at(x, y + 1)) * def.bump, len = Math.hypot(nx, ny, 1);
      data.normal.data.set([128 + (nx / len) * 127, 128 + (ny / len) * 127, 128 + 127 / len, 255], (y * size + x) * 4);
    }
  }
  for (const k in data) images[k].getContext('2d').putImageData(data[k], 0, 0);
  cache.set(kind, images);
  return images;
}
export { canvases };

// Gives a PBRMaterial the maps of one surface, repeated u by v times.
export function surface(material, kind, u = 1, v = u) {
  const scene = material.getScene(), images = canvases(kind);
  const texture = (name) => {
    const t = new B.DynamicTexture(`${kind}-${name}`, images[name], scene, true);
    t.update();
    t.uScale = u;
    t.vScale = v;
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  if (images.albedo) {
    material.albedoTexture = texture('albedo');
    material.albedoColor = B.Color3.White();
  }
  material.bumpTexture = texture('normal');
  material.metallicTexture = texture('orm');
  material.metallic = 1; // factors: the map holds the real values
  material.roughness = 1;
  material.useRoughnessFromMetallicTextureAlpha = false;
  material.useRoughnessFromMetallicTextureGreen = true;
  material.useMetallnessFromMetallicTextureBlue = true;
  material.useAmbientOcclusionFromMetallicTextureRed = true;
  if (kind === 'grass') {
    material.metallicF0Factor = 0;
    material.metadata = { ...material.metadata, grass: true };
  }
  return material;
}
