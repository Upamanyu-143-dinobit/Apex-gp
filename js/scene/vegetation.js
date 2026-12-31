// Leaf-card vegetation: static crossed cards (never camera-facing), three matching LODs, GPU wind.
// Photo override: assets/vegetation/<kind>.png (RGBA) replaces the generated texture.
const B = window.BABYLON;

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function paint(kind) {
  const r = rng(91), size = 512;
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d');
  const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
  const stroke = (x, y, x2, y2, w, color, bend = 0) => {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + bend, (y + y2) / 2, x2, y2); g.stroke();
  };
  if (kind === 'grass') {
    for (let i = 0; i < 150; i++) {
      const x = 60 + r() * 392, tip = x + (r() - 0.5) * 180;
      stroke(x, 512, tip, 40 + r() * 300, 3 + r() * 5, hsl(70 + r() * 18, 30 + r() * 10, 21 + r() * 16), (r() - 0.5) * 70);
    }
  } else if (kind === 'pine') {
    stroke(256, 500, 256, 30, 9, '#4a3626');
    for (let y = 470; y > 30; y -= 7) for (const s of [-1, 1]) {
      const len = 40 + (y / 512) * 180 * (0.7 + r() * 0.3);
      for (let n = 0; n < 5; n++) stroke(256, y, 256 + s * len * (0.6 + r() * 0.4), y + 10 + r() * 45, 2.5, hsl(105 + r() * 40, 25 + r() * 15, 14 + r() * 18));
    }
  } else {
    for (let i = 0; i < 14; i++) stroke(256, 470, 70 + r() * 372, 60 + r() * 330, 4, '#4f3d2a', (r() - 0.5) * 60);
    for (let i = 0; i < 520; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 215, len = 16 + r() * 17, hue = 72 + r() * 32, light = 18 + r() * 24;
      g.save(); g.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); g.rotate(r() * 6.283);
      g.fillStyle = hsl(hue, 30 + r() * 20, light);
      g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -len * 0.62, len, 0); g.quadraticCurveTo(0, len * 0.62, -len, 0); g.fill();
      stroke(-len, 0, len * 0.8, 0, 1.2, hsl(hue, 30, light + 12));
      g.restore();
    }
  }
  return c;
}

function foliage(scene, kind, wind) {
  const canvas = paint(kind);
  // Give clear pixels the average leaf colour, so mipmaps cannot bleed pale or black fringes.
  const pixels = () => {
    const d = canvas.getContext('2d').getImageData(0, 0, 512, 512).data, sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; for (let c = 0; c < 3; c++) sum[c] += d[i + c]; }
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) for (let c = 0; c < 3; c++) d[i + c] = sum[c] / (n || 1);
    return new Uint8Array(d.buffer);
  };
  const tex = B.RawTexture.CreateRGBATexture(pixels(), 512, 512, scene, true, true);
  tex.hasAlpha = true; tex.anisotropicFilteringLevel = 8;
  tex.wrapU = tex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
  const photo = new Image();
  photo.onload = () => { const g = canvas.getContext('2d'); g.clearRect(0, 0, 512, 512); g.drawImage(photo, 0, 0, 512, 512); tex.update(pixels()); };
  photo.src = `assets/vegetation/${kind}.png`;
  const m = new B.PBRMaterial(`veg-${kind}`, scene);
  m.albedoTexture = tex;
  m.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHATEST;
  m.alphaCutOff = 0.35;
  m.metallic = 0; m.roughness = 0.75; m.specularIntensity = 0;
  m.metallicF0Factor = 0;
  m.environmentIntensity = 0.7;
  m.backFaceCulling = false; m.twoSidedLighting = false;
  m.subSurface.isTranslucencyEnabled = true;
  m.subSurface.translucencyIntensity = 0.2;
  m.subSurface.tintColor = new B.Color3(0.55, 0.7, 0.25);
  new Wind(m, wind);
  return m;
}

class Wind extends B.MaterialPluginBase {
  constructor(material, strength) {
    super(material, 'Wind', 200, { VEGWIND: false });
    this.strength = strength;
    this._enable(true);
  }
  getClassName() { return 'Wind'; }
  prepareDefines(defines) { defines.VEGWIND = true; }
  getUniforms() {
    return { ubo: [{ name: 'vegWind', size: 2, type: 'vec2' }], vertex: 'uniform vec2 vegWind;' };
  }
  bindForSubMesh(ubo) { ubo.updateFloat2('vegWind', (performance.now() / 1000) % 3600, this.strength); }
  getCustomCode(type) {
    return type === 'vertex' ? { CUSTOM_VERTEX_UPDATE_WORLDPOS: `
      float sway = sin(vegWind.x * 1.3 + worldPos.x * 0.11 + worldPos.z * 0.17) + 0.35 * sin(vegWind.x * 3.7 + worldPos.x + worldPos.y);
      worldPos.xz += vec2(0.8, 0.5) * sway * vegWind.y * clamp(positionUpdated.y * 0.12 + uv.y * 0.1, 0.0, 1.0);` } : null;
  }
}

// One mesh of quads. Normals point out from the crown centre, so it lights as a volume.
function cards(scene, list, centre) {
  const positions = [], normals = [], uvs = [], indices = [], colors = [];
  for (const { p, right, up, shade } of list) {
    const base = positions.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const q = p.add(right.scale(u - 0.5)).add(up.scale(v - 0.5));
      const n = q.subtract(centre).normalize();
      positions.push(q.x, q.y, q.z); normals.push(n.x, n.y + 0.25, n.z); uvs.push(u, v); colors.push(shade, shade, shade, 1);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const mesh = new B.Mesh('foliage', scene);
  Object.assign(new B.VertexData(), { positions, normals, uvs, indices, colors }).applyToMesh(mesh);
  return mesh;
}

const SHAPES = { // crown centre height, radius, half height, card size
  broadleaf: { y: 6, r: 3.3, h: 3, card: 1.7 },
  pine: { y: 6.2, r: 2.7, h: 4.6, card: 1.7, cone: true },
  poplar: { y: 6.3, r: 1.5, h: 4.8, card: 1.4 },
  bush: { y: 0.55, r: 1, h: 0.75, card: 0.9 },
};

// count cards from one seed: lower LODs reuse the first cards, enlarged, so silhouettes match.
export function crown(scene, name, count, full = 420) {
  const s = SHAPES[name], r = rng(17 + name.length), grow = Math.pow(full / count, 0.42), list = [];
  for (let i = 0; i < count; i++) {
    const a = r() * 6.283, t = r() * 2 - 1, d = 0.35 + 0.65 * Math.sqrt(r());
    const ring = s.cone ? (1 - t) / 2 : Math.sqrt(1 - t * t);
    const p = new B.Vector3(Math.cos(a) * ring * s.r * d, s.y + t * s.h, Math.sin(a) * ring * s.r * d);
    const yaw = r() * 6.283, tilt = (r() - 0.5) * 1.8, size = s.card * grow * (0.75 + r() * 0.5);
    const right = new B.Vector3(Math.cos(yaw), 0, Math.sin(yaw)).scale(size);
    const up = new B.Vector3(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).scale(size);
    list.push({ p, right, up, shade: 0.5 + 0.5 * d * (0.8 + 0.2 * t) });
  }
  return cards(scene, list, new B.Vector3(0, s.y - 1, 0));
}

export function grassClump(scene) {
  const list = [0, 1, 2].map((i) => {
    const a = (i * Math.PI) / 3;
    return { p: new B.Vector3(0, 0.17, 0), right: new B.Vector3(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6), up: new B.Vector3(0, 0.38, 0), shade: 1 };
  });
  return cards(scene, list, new B.Vector3(0, -3, 0));
}

export const materials = (scene) => ({
  broadleaf: foliage(scene, 'broadleaf', 0.12),
  pine: foliage(scene, 'pine', 0.07),
  grass: foliage(scene, 'grass', 0.05),
});

export function byCell(spots, size) {
  const cells = new Map();
  for (const s of spots) {
    const x = (Math.floor(s.x / size) + 0.5) * size, z = (Math.floor(s.z / size) + 0.5) * size, key = `${x},${z}`;
    if (!cells.has(key)) cells.set(key, { x, z, list: [] });
    cells.get(key).list.push(s);
  }
  return [...cells.values()];
}
