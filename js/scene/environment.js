// Generates a dusk sky in code, so no image files are needed yet.
// The same sky lights the materials (image-based lighting) and fills the background.
const B = window.BABYLON;
const SIZE = 256;
export const SUN_DIRECTION = new B.Vector3(-0.6, 0.35, -0.5).normalize();

// Direction for each cube face pixel, in WebGL order: +X -X +Y -Y +Z -Z
const FACES = [
  (u, v) => [1, -v, -u], (u, v) => [-1, -v, u],
  (u, v) => [u, 1, v],   (u, v) => [u, -1, -v],
  (u, v) => [u, -v, 1],  (u, v) => [-u, -v, -1],
];

// Soft streaky clouds from layered sine waves (no image needed).
function clouds(d) {
  const k = 3 / (d.y + 0.25);
  const x = d.x * k, z = d.z * k;
  const n = Math.sin(x + Math.sin(z * 1.7)) + 0.5 * Math.sin(2.3 * z + x) + 0.25 * Math.sin(5 * x - 4 * z);
  return Math.max(0, n - 0.3) * Math.min(1, Math.max(0, d.y * 6)) * (1 - d.y);
}

const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

const SKIES = {
  dusk: { horizon: [255, 158, 96], zenith: [44, 66, 120], ground: [48, 42, 44], sun: [-0.6, 0.35, -0.5], light: [1, 0.76, 0.52], fog: [0.6, 0.37, 0.28] },
  day: { horizon: [190, 215, 238], zenith: [58, 112, 196], ground: [62, 78, 48], sun: [-0.5, 0.75, -0.4], light: [1, 0.95, 0.86], fog: [0.6, 0.7, 0.8] },
};
let palette = SKIES.dusk;

function skyColor(d) {
  const { horizon, zenith, ground } = palette;
  const color = d.y > 0
    ? mix(horizon, zenith, Math.pow(d.y, 0.45))
    : mix(horizon, ground, Math.min(1, -d.y * 8));
  const sun = Math.max(0, B.Vector3.Dot(d, SUN_DIRECTION));
  const glow = Math.pow(sun, 300) * 255 + Math.pow(sun, 12) * 70;
  // A bright band gives the car paint a clear highlight to reflect.
  const strip = Math.exp(-(((d.y - 0.5) / 0.05) ** 2)) * 60;
  const cloud = clouds(d) * 55;
  const disc = sun > 0.9993 ? 255 : 0;
  // Dark skyline shapes break up the horizon in glossy reflections.
  const a = Math.atan2(d.z, d.x);
  const skyline = d.y > 0 && d.y < 0.03 + 0.025 * Math.sin(a * 13) * Math.sin(a * 7);
  if (skyline && sun < 0.95) return color.map((c) => c * 0.86); // soft distant land, not a dark cut-out
  color[0] += cloud + disc; color[1] += cloud * 0.6 + disc; color[2] += cloud * 0.55 + disc;
  return [color[0] + glow + strip, color[1] + glow * 0.8 + strip, color[2] + glow * 0.5 + strip];
}

function makeSkyFaces() {
  return FACES.map((face) => {
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = new B.Vector3(...face((x + 0.5) / SIZE * 2 - 1, (y + 0.5) / SIZE * 2 - 1)).normalize();
        const [r, g, b] = skyColor(d);
        data.set([Math.min(r, 255), Math.min(g, 255), Math.min(b, 255), 255], (y * SIZE + x) * 4);
      }
    }
    return data;
  });
}

function makeSkyTexture(scene, faces) {
  return new B.RawCubeTexture(scene, faces, SIZE, B.Engine.TEXTUREFORMAT_RGBA,
    B.Engine.TEXTURETYPE_UNSIGNED_BYTE, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
}

// Optional real HDR: add a prefiltered file at assets/environment.env.
// Without it, the generated (not true HDR) sky above stays in use.
async function loadHdrIfPresent(scene, skyMaterial) {
  const url = 'assets/environment.env';
  try {
    if (!(await fetch(url, { method: 'HEAD' })).ok) return;
    const hdr = B.CubeTexture.CreateFromPrefilteredData(url, scene);
    hdr.onLoadObservable.addOnce(() => {
      scene.environmentTexture = hdr;
      const background = hdr.clone();
      background.coordinatesMode = B.Texture.SKYBOX_MODE;
      skyMaterial.reflectionTexture = background;
    });
  } catch { /* offline or blocked: keep the generated sky */ }
}

export function createEnvironment(scene) {
  const faces = makeSkyFaces();
  scene.environmentTexture = makeSkyTexture(scene, faces);
  scene.environmentIntensity = 0.9;

  const box = B.MeshBuilder.CreateBox('sky', { size: 3600 }, scene);
  const material = new B.StandardMaterial('skyMat', scene);
  material.backFaceCulling = false;
  material.disableLighting = true;
  material.reflectionTexture = makeSkyTexture(scene, faces);
  material.reflectionTexture.coordinatesMode = B.Texture.SKYBOX_MODE;
  box.material = material;
  box.infiniteDistance = true;
  box.applyFog = false;

  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0035;
  scene.fogColor = new B.Color3(0.6, 0.37, 0.28);

  const sun = new B.DirectionalLight('sun', SUN_DIRECTION.scale(-1), scene);
  sun.position = SUN_DIRECTION.scale(30);
  sun.diffuse = new B.Color3(1, 0.76, 0.52);
  sun.intensity = 3;
  // Fixed-size shadow box: auto-fitting resized the texels as the car turned (shimmer).
  sun.shadowFrustumSize = 14;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 60;
  // Cool fill from above so shaded sides are not flat black.
  const fill = new B.HemisphericLight('fill', B.Vector3.Up(), scene);
  fill.diffuse = new B.Color3(0.45, 0.55, 0.85);
  fill.groundColor = new B.Color3(0.25, 0.17, 0.12);
  fill.intensity = 0.35;

  loadHdrIfPresent(scene, material);

  let current = 'dusk';
  // AA RealX: photographed HDR skies (assets/sky). The generated textures stay alive underneath.
  let generated = { env: scene.environmentTexture, sky: material.reflectionTexture };
  let hdr = null, wanted = null;
  const SUN_AT = {'dusk': 0.62, 'day': 0.626}; // sun azimuth inside each panorama
  function drop() {
    if (!hdr) return;
    scene.environmentTexture = generated.env;
    material.reflectionTexture = generated.sky;
    hdr.env.dispose(); hdr.sky.dispose();
    hdr = null;
  }
  function useHdr(size, onFail) { // size 0 turns it off
    wanted = size ? { size, onFail } : null;
    drop();
    if (!size) return;
    const url = `assets/sky/${current}.hdr`;
    const turn = SUN_AT[current] - Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x);
    let left = 2;
    const next = hdr = {};
    const loaded = () => {
      if (--left || next !== hdr) return;
      scene.environmentTexture = next.env;
      material.reflectionTexture = next.sky;
    };
    const failed = () => { if (next !== hdr) return; drop(); onFail?.(); };
    next.env = new B.HDRCubeTexture(url, scene, 128, false, true, false, true, loaded, failed);
    next.sky = new B.HDRCubeTexture(url, scene, size, false, false, true, false, loaded, failed);
    next.sky.coordinatesMode = B.Texture.SKYBOX_MODE;
    next.env.rotationY = next.sky.rotationY = turn;
  }
  function setSky(name) {
    if (name === current || !SKIES[name]) return;
    current = name;
    drop();
    palette = SKIES[name];
    SUN_DIRECTION.set(...palette.sun).normalize(); // sky disc and light stay aligned
    sun.direction = SUN_DIRECTION.scale(-1);
    sun.diffuse = new B.Color3(...palette.light);
    scene.fogColor = new B.Color3(...palette.fog);
    const next = makeSkyFaces();
    generated.env.dispose();
    generated.sky.dispose();
    scene.environmentTexture = makeSkyTexture(scene, next);
    material.reflectionTexture = makeSkyTexture(scene, next);
    material.reflectionTexture.coordinatesMode = B.Texture.SKYBOX_MODE;
    generated = { env: scene.environmentTexture, sky: material.reflectionTexture };
    if (wanted) useHdr(wanted.size, wanted.onFail);
  }
  return { sun, setSky, useHdr };
}
