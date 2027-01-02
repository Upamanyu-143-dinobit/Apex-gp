// Team cars: one shared GLB (geometry reused by all 12), one cached paint material per livery.
import { loadJson } from '../assets/loader.js';
import { createFormulaCar } from './formulaCar.js';
const B = window.BABYLON, ROOT = 'assets/cars/', SCALE = 1.15, LIFT = 0.437;
const defs = new Map(), mats = new Map();
let template = null, grid = [], loading = null;

export function preload(scene) {
  return (loading ||= (async () => {
    const registry = await loadJson('assets/registry.json', { cars: [] });
    for (const id of registry.cars) {
      const def = await loadJson(`${ROOT}${id}/car.json`, null);
      if (def?.builder === 'team') defs.set(id, def);
    }
    grid = await loadJson(`${ROOT}grid.json`, []);
    const box = await B.SceneLoader.LoadAssetContainerAsync(`${ROOT}apex-f1/`, 'apex-f1.glb', scene);
    template = box.meshes.filter((m) => m.getTotalVertices());
    template.forEach((m) => { m.setParent(null); m.bakeCurrentTransformIntoVertices(); m.refreshBoundingInfo(); });
  })().catch((e) => { console.warn('Team car model unavailable', e); loading = null; }));
}
export const ready = () => !!template;
let useOg = true; // the original code-built car; off = shared GLB
export const og = () => useOg;
export const setOg = (on) => (on === useOg ? false : ((useOg = on), true));
export const has = (id) => defs.has(id);
export const teams = () => [...defs.values()];
export const chosen = (id) => { try { return localStorage.getItem(`apex-livery-${id}`); } catch { return null; } };

function flat(scene, name, hex, metallic, roughness) {
  if (!mats.has(name)) {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(hex).toLinearSpace();
    m.metallic = metallic; m.roughness = roughness; m.backFaceCulling = false;
    mats.set(name, m);
  }
  return mats.get(name);
}
function paint(scene, def, id) {
  const livery = def.liveries.find((l) => l.id === id) || def.liveries.find((l) => l.id === def.defaultLivery);
  const key = `team_${def.id}_${livery.id}`;
  if (mats.has(key)) return mats.get(key);
  const m = flat(scene, key, '#ffffff', 0.25, 0.32);
  const load = (l) => {
    const t = new B.Texture(`${ROOT}${def.id}/${l.texture}`, scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE, null, () => {
      console.warn(`Missing livery ${def.id}/${l.texture}`);
      t.dispose(); m.albedoTexture = null;
      if (l.id !== def.defaultLivery) load(def.liveries.find((x) => x.id === def.defaultLivery));
      else m.albedoColor = B.Color3.FromHexString(def.color).toLinearSpace();
    });
    m.albedoTexture = t;
  };
  load(livery);
  return m;
}
// Original car: its own textures, laid out for its own UVs. `part` is the material it replaces.
function ogPaint(scene, def, id, part, source) {
  const livery = def.liveries.find((l) => l.id === id) || def.liveries[0];
  const key = `og_${def.id}_${livery.id}_${part}`;
  if (mats.has(key)) return mats.get(key);
  const m = source.clone(key);
  const wing = part === 'paintFront' || part === 'paintRear';
  // clone() also copies the DynamicTextures, and those copies stay blank and never become ready,
  // so Babylon skips every mesh using them. Share the source's surface texture instead.
  const own = new Set(source.getActiveTextures()), copies = m.getActiveTextures().filter((t) => !own.has(t));
  m.bumpTexture = source.bumpTexture;
  m.albedoTexture = m.metallicTexture = null;
  copies.forEach((t) => t.dispose());
  m.metallic = 0.25; m.roughness = 0.3;
  m.albedoColor = wing ? B.Color3.FromHexString(livery.og.wing).toLinearSpace() : B.Color3.White();
  if (!wing) {
    const path = `${ROOT}${def.id}/${livery.og[part === 'paintSide' ? 'side' : 'body']}`;
    m.albedoTexture = new B.Texture(path, scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE, null, () => {
      console.warn(`Missing livery ${path}`);
      m.albedoTexture = null; m.albedoColor = B.Color3.FromHexString(def.color).toLinearSpace();
    });
  }
  mats.set(key, m);
  return m;
}
function buildOg(scene, def, liveryId) {
  const car = createFormulaCar(scene), fresh = new Set(), own = [];
  car.root.name = 'teamCar';
  for (const mesh of car.root.getChildMeshes()) {
    const source = mesh.material, name = source.name;
    if (name === 'brakeDisc') { own.push(source); continue; } // glows per car
    fresh.add(source);
    if (name.startsWith('paint')) {
      mesh.metadata = { ...mesh.metadata, paint: name, source };
      mesh.material = ogPaint(scene, def, liveryId, name, source);
      mesh.metadata.source = mesh.material;
      continue;
    }
    const key = name.startsWith('og_') ? name : `og_${name}`; // materials can be reused between builds
    if (!mats.has(key)) { source.name = key; mats.set(key, source); }
    mesh.material = mats.get(key);
  }
  const kept = new Set(mats.values());
  for (const m of fresh) {
    if (kept.has(m)) continue;
    const shared = new Set([...kept].flatMap((k) => k.getActiveTextures()));
    m.getActiveTextures().forEach((t) => { if (t instanceof B.DynamicTexture && !shared.has(t)) t.dispose(); });
    m.dispose();
  }
  return { ...car, dispose: () => { car.root.dispose(false, false); own.forEach((m) => m.dispose()); } };
}
export function repaint(root, scene, teamId, liveryId) {
  root.getChildMeshes().filter((x) => x.metadata?.paint).forEach((x) => { x.material = ogPaint(scene, defs.get(teamId), liveryId, x.metadata.paint, x.metadata.source); });
  if (useOg) return;
  const m = paint(scene, defs.get(teamId), liveryId);
  root.getChildMeshes().filter((x) => x.metadata?.role === 'body').forEach((x) => { x.material = m; });
}
export function build(scene, teamId, liveryId) {
  const def = defs.get(teamId) || teams()[0];
  if (useOg) return buildOg(scene, def, liveryId);
  const root = new B.TransformNode('teamCar', scene), wheels = [], spins = {};
  const other = { carbon: ['#17181b', 0.4, 0.45], metal: ['#8b9097', 0.9, 0.35], tyre: ['#0d0d0e', 0, 0.9], light: ['#ff2a20', 0, 0.4] };
  for (const source of template) {
    const [, corner, part] = source.name.match(/^(?:wheel_(\w\w)_)?(\w+?)(?:_primitive\d+)?$/) || [null, null, 'carbon'];
    const mesh = source.clone(source.name, null);
    mesh.metadata = { role: part };
    mesh.material = part === 'body' ? paint(scene, def, liveryId) : flat(scene, `team_${part}`, ...(other[part] || other.carbon));
    mesh.scaling.setAll(SCALE);
    if (!corner) { mesh.parent = root; mesh.position.set(0, LIFT, 0); mesh.position.z = 2.97 * SCALE; continue; }
    const c = source.getBoundingInfo().boundingBox.center;
    if (!spins[corner]) {
      const pivot = new B.TransformNode('pivot', scene), spin = new B.TransformNode('spin', scene);
      pivot.parent = root; spin.parent = pivot;
      pivot.position.set(c.x * SCALE, c.y * SCALE + LIFT, (c.z + 2.97) * SCALE);
      spins[corner] = { spin, centre: c.clone() };
      wheels.push({ pivot, spin, front: corner[0] === 'f' });
    }
    mesh.parent = spins[corner].spin;
    mesh.position = spins[corner].centre.scale(-SCALE);
  }
  // Materials are shared, so disposal must leave them alone.
  return { root, wheels, dispose: () => root.dispose(false, false) };
}
// The 12 grid entries minus the player's own gives 11 rivals.
export function rival(scene, k, playerTeam) {
  const mine = `${playerTeam}:${chosen(playerTeam) || 'default'}`;
  const list = grid.filter((e) => e !== mine);
  return build(scene, ...list[k % list.length].split(':'));
}
// Name, colour and logo for the leaderboard: rival k, or the player's own team when k is omitted.
export function identity(playerTeam, k) {
  const mine = `${playerTeam}:${chosen(playerTeam) || 'default'}`;
  const list = grid.filter((e) => e !== mine);
  const def = defs.get(k === undefined ? playerTeam : list[k % list.length]?.split(':')[0]);
  return def ? { name: def.name, color: def.color, logo: def.logo && `${ROOT}${def.id}/${def.logo}`, logoBg: def.logoBg } : null;
}
// Shows the selected team's logo in the menus, HUD info card and loading screen.
export function badge(id) {
  const def = defs.get(id);
  for (const [host, name] of [['body', 'teamBadge'], ['.hud .info', 'hudLogo'], ['#loading', 'loadLogo']]) {
    let img = document.getElementById(name);
    if (!img) { img = Object.assign(new Image(), { id: name, className: 'teamLogo' }); document.querySelector(host).prepend(img); }
    img.hidden = !def?.logo;
    if (img.hidden) continue;
    img.src = `${ROOT}${id}/${def.logo}`; img.alt = def.name; img.style.background = def.logoBg;
  }
}
// Creates every livery's material and starts its texture loading, so a first visit does not wait.
export function warm(scene, root) {
  for (const def of teams()) for (const l of def.liveries) repaint(root, scene, def.id, l.id);
}
