// Player-only livery: canvas textures on the body and sidepods, flat colour on the wings.
const B = window.BABYLON, KEY = 'apex.livery';
const F = ['primary', 'secondary', 'accent', 'sidepod', 'cover', 'frontWing', 'rearWing', 'numberColor'];
const preset = (c, pattern, finish) => ({ ...Object.fromEntries(F.map((k, i) => [k, c[i]])), pattern, finish });
const PRESETS = {
  Scarlet: preset(['#b5101a', '#ffffff', '#111111', '#b5101a', '#b5101a', '#111111', '#b5101a', '#ffffff'], 'stripe', 'gloss'),
  Midnight: preset(['#0b1f4d', '#18c6d9', '#ffcc00', '#0b1f4d', '#07122d', '#18c6d9', '#0b1f4d', '#ffffff'], 'twin', 'metallic'),
  Papaya: preset(['#ff7a00', '#101418', '#21b8e8', '#101418', '#ff7a00', '#101418', '#ff7a00', '#ffffff'], 'band', 'gloss'),
  Stealth: preset(['#17191c', '#4a4f55', '#c8ff2e', '#17191c', '#17191c', '#202327', '#202327', '#c8ff2e'], 'twin', 'matte'),
};
const DEFAULT = { ...PRESETS.Scarlet, number: '7', driver: 'DRIVER' };
let state = { ...DEFAULT };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* storage unavailable */ }

function draw(mat, side) {
  const scene = mat.getScene(), W = 512, H = 1024;
  const t = mat.albedoTexture || (mat.albedoTexture = new B.DynamicTexture(`livery_${mat.name}`, { width: W, height: H }, scene, true));
  const c = t.getContext();
  const Y = (z) => H * (1 - (z + 2) / 4.6); // car z to canvas row
  const rect = (col, u, w, y = 0, h = H) => { c.fillStyle = col; c.fillRect(u * W, y, w * W, h); };
  rect(side ? state.sidepod : state.primary, 0, 1);
  if (!side) rect(state.cover, 0, 1, Y(-0.44));
  if (state.pattern === 'stripe') { rect(state.secondary, 0.46, 0.08); rect(state.accent, 0.445, 0.012); rect(state.accent, 0.543, 0.012); }
  if (state.pattern === 'twin') for (const u of [0.42, 0.54]) rect(state.secondary, u, 0.04);
  if (state.pattern === 'band') rect(state.secondary, 0, 1, Y(side ? -0.5 : 1.5), 80);
  for (const u of [0.12, 0.86]) rect(state.accent, u, 0.02);
  // Text on both flanks, mirrored so it reads correctly from outside.
  for (const [u, dir] of [[0.25, -1], [0.75, 1]]) {
    const text = (s, z, size, col) => {
      c.setTransform(0, dir, dir, 0, u * W, Y(z));
      c.fillStyle = col; c.font = `italic 900 ${size}px sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 0);
      c.setTransform(1, 0, 0, 1, 0, 0);
    };
    if (side) text('VELOCE', -0.1, 46, state.numberColor);
    else { text(state.number, 0.95, 90, state.numberColor); text(state.driver.toUpperCase(), 0.15, 30, state.numberColor); text('APEX', -0.95, 60, state.secondary); }
  }
  t.update();
}

const team = (p, s, a, number, driver) => ({ ...preset([p, s, a, p, p, a, p, '#ffffff'], 'stripe', 'gloss'), number, driver });
export const TEAMS = {
  McLaren: team('#ff8000', '#111418', '#47c7fc', '4', 'Hale'), Ferrari: team('#c4000f', '#ffffff', '#111111', '16', 'Moretti'),
  'Red Bull Racing': team('#101b45', '#d5001c', '#ffc400', '1', 'Visser'), Mercedes: team('#b8bfc4', '#111111', '#00d2be', '63', 'Brandt'),
  'Aston Martin': team('#00594f', '#cedc00', '#101010', '14', 'Ward'),
};
let syncUi = () => {};
export function setTeam(scene, name) {
  state = { ...TEAMS[name] };
  applyLivery(scene); syncUi();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

export function applyLivery(scene) {
  const finish = { gloss: [0.25, 0.3, 1], metallic: [0.75, 0.28, 1], matte: [0.15, 0.7, 0] }[state.finish];
  for (const [name, key] of [['paint'], ['paintSide'], ['paintFront', 'frontWing'], ['paintRear', 'rearWing']]) {
    const m = scene.getMaterialByName(name);
    if (!m) continue;
    m.metallicTexture = null;
    [m.metallic, m.roughness, m.clearCoat.intensity] = finish;
    if (key) m.albedoColor = B.Color3.FromHexString(state[key]).toLinearSpace();
    else { m.albedoColor = B.Color3.White(); draw(m, name === 'paintSide'); }
  }
}

export function createLiveryUi(scene, box) {
  const label = { primary: 'Body', secondary: 'Secondary', accent: 'Accent', sidepod: 'Sidepods', cover: 'Engine cover', frontWing: 'Front wing', rearWing: 'Rear wing', numberColor: 'Number colour' };
  const options = (list) => list.map((v) => `<option>${v}</option>`).join('');
  box.innerHTML = `<label>Livery <select data-k="preset">${options(['Custom', ...Object.keys(PRESETS)])}</select></label>
    ${F.map((k) => `<label>${label[k]} <input type="color" data-k="${k}"></label>`).join('')}
    <label>Pattern <select data-k="pattern">${options(['stripe', 'twin', 'band', 'plain'])}</select></label>
    <label>Finish <select data-k="finish">${options(['gloss', 'metallic', 'matte'])}</select></label>
    <label>Number <input data-k="number" inputmode="numeric" maxlength="2"></label>
    <label>Driver <input data-k="driver" maxlength="10"></label><button type="button">Reset livery</button>`;
  const sync = () => box.querySelectorAll('[data-k]').forEach((e) => { e.value = state[e.dataset.k] ?? 'Custom'; });
  const save = () => { applyLivery(scene); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } };
  box.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (k === 'preset') { Object.assign(state, PRESETS[e.target.value]); sync(); } else state[k] = e.target.value;
    save();
  });
  box.querySelector('button').addEventListener('click', () => { state = { ...DEFAULT }; sync(); save(); });
  syncUi = sync;
  sync();
}
