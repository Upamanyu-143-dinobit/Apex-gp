// Colour grading controls and .cube LUT loading.
import { fragment } from './gradeShader.js';
const B = window.BABYLON;

export const LOOKS = {
  neutral: { balance: 0, contrast: 1, saturation: 1, lift: [0, 0, 0], gain: [1, 1, 1] },
  cinematic: { balance: 0.05, contrast: 1.12, saturation: 0.96, lift: [0, 0.006, 0.016], gain: [1.03, 1, 0.97] },
  golden: { balance: 0.35, contrast: 1.08, saturation: 1.03, lift: [0.008, 0.002, 0], gain: [1.04, 1.01, 0.95] },
  cold: { balance: -0.3, contrast: 1.1, saturation: 0.88, lift: [0, 0.004, 0.014], gain: [0.97, 1, 1.03] },
};

// Reads the standard .cube text format (sizes 2 to 33).
export function parseCube(text) {
  const size = Number(text.match(/LUT_3D_SIZE\s+(\d+)/)?.[1]);
  const rows = text.split('\n').map((l) => l.trim()).filter((l) => /^[\d.+-]/.test(l)).map((l) => l.split(/\s+/).map(Number));
  if (!(size >= 2 && size <= 33) || rows.length !== size ** 3 || rows.some((r) => r.length < 3 || r.some(Number.isNaN))) return null;
  const data = new Uint8Array(size ** 3 * 4);
  rows.forEach((rgb, i) => {
    const r = i % size, g = Math.floor(i / size) % size, b = Math.floor(i / size / size);
    const at = (g * size * size + b * size + r) * 4;
    data.set([...rgb.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)), 255], at);
  });
  return { size, data };
}

const LUT_KEY = 'apex-lut';
const forget = () => { try { localStorage.removeItem(LUT_KEY); } catch { /* ignore */ } };

export function createGrading(scene, camera, weather) {
  const $ = (id) => document.getElementById(id);
  let pass = null, lut = null, lutSize = 0;
  const num = (id) => Number($(id).value);

  function build() {
    pass?.dispose(camera);
    B.Effect.ShadersStore.gradeFragmentShader = fragment;
    pass = new B.PostProcess('grade', 'grade', ['balance', 'lift', 'gamma', 'gain', 'brightness', 'contrast', 'saturation', 'vibrance', 'shadows', 'lutSize'],
      ['lut'], 1, camera, B.Texture.BILINEAR_SAMPLINGMODE, scene.getEngine());
    pass.onApply = (effect) => {
      const look = LOOKS[$('look').value] || LOOKS.cinematic;
      // Overcast and rain lean blue, so warm them slightly to stay consistent.
      const warm = look.balance + num('temperature') + (weather()?.model.cloud || 0) * 0.12;
      const tint = num('tint');
      effect.setFloat3('balance', 1 + warm * 0.08 + tint * 0.03, 1 - tint * 0.05, 1 - warm * 0.08 + tint * 0.03);
      effect.setFloat3('lift', ...look.lift.map((v) => v + num('lift')));
      effect.setFloat3('gamma', num('gamma'), num('gamma'), num('gamma'));
      effect.setFloat3('gain', ...look.gain.map((v) => v * num('gain')));
      effect.setFloat('brightness', num('brightness'));
      effect.setFloat('contrast', look.contrast * num('contrast'));
      effect.setFloat('saturation', look.saturation * num('saturation'));
      effect.setFloat('vibrance', num('vibrance'));
      effect.setFloat('shadows', num('shadowLift'));
      effect.setFloat('lutSize', lutSize);
      if (lut) effect.setTexture('lut', lut);
    };
  }

  function setLut(cube) {
    lut?.dispose();
    lut = null;
    lutSize = 0;
    if (!cube) return;
    lut = B.RawTexture.CreateRGBATexture(cube.data, cube.size * cube.size, cube.size, scene, false, false, B.Texture.BILINEAR_SAMPLINGMODE);
    lut.wrapU = lut.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    lutSize = cube.size;
  }
  $('lutFile').addEventListener('change', async () => {
    const file = $('lutFile').files[0];
    if (!file) return;
    const text = await file.text(), cube = parseCube(text);
    setLut(cube);
    let kept = true;
    if (cube) try { localStorage.setItem(LUT_KEY, JSON.stringify({ name: file.name, text })); } catch { kept = false; forget(); }
    else forget();
    $('lutNote').textContent = cube ? `LUT loaded: ${file.name}${kept ? '' : ' (too large to save)'}` : 'That is not a 3D .cube file (size 2–33).';
  });
  $('gradeReset').addEventListener('click', () => {
    for (const input of document.querySelectorAll('#grade input[type=range]')) input.value = input.defaultValue;
    $('look').value = 'cinematic';
    $('lutFile').value = '';
    $('lutNote').textContent = '';
    setLut(null);
    forget();
  });
  try { // bring back the last loaded LUT
    const stored = JSON.parse(localStorage.getItem(LUT_KEY)), cube = stored && parseCube(stored.text);
    if (cube) { setLut(cube); $('lutNote').textContent = `LUT loaded: ${stored.name}`; }
  } catch { /* none saved */ }
  return { build };
}
