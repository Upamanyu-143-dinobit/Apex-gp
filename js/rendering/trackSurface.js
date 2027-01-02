// AA RealX asphalt, kerbs and paint. Edits the existing materials (weather keeps working) and restores them.
const B = window.BABYLON, ROOT = 'assets/track-rx/';

export function createTrackSurface(scene) {
  const undo = [];
  let size = 0, owned = [], road = null;

  const set = (target, values) => {
    const old = Object.fromEntries(Object.keys(values).map((k) => [k, target[k]]));
    undo.push(() => Object.assign(target, old));
    Object.assign(target, values);
  };
  const texture = (file, aniso, scale = 1) => {
    const t = new B.Texture(ROOT + file, scene);
    t.anisotropicFilteringLevel = aniso;
    t.uScale = t.vScale = scale;
    owned.push(t);
    return t;
  };

  // One map for the whole lap: colour drift, rubbered racing line and braking marks. It hides the tiling.
  function lapMap(route, a, q) {
    const W = 128, H = q.roadTex > 512 ? 4096 : 2048;
    const map = new B.DynamicTexture('rxLap', { width: W, height: H }, scene, true);
    const c = map.getContext(), s = route.samples, len = route.length;
    const row = (d) => (d / len) * H;
    const lineAt = (p) => (0.5 + Math.max(-0.55, Math.min(0.55, (p.curve || 0) * 40)) / 2) * W;
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    c.fillStyle = '#ececec';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < Math.round(900 * a.patches); i++) {
      const v = rand() < 0.5 ? 255 : 150;
      c.fillStyle = `rgba(${v},${v},${v},${0.28 * a.surfaceVariation})`;
      c.fillRect(rand() * W - 20, rand() * H, 20 + rand() * 70, 4 + rand() * 30);
    }
    const band = (p, next, offset, width, alpha) => {
      c.strokeStyle = `rgba(10,10,12,${alpha})`;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(lineAt(p) + offset, row(p.s));
      c.lineTo(lineAt(next) + offset, row(p.s + Math.max(next.s - p.s, 0)));
      c.stroke();
    };
    s.forEach((p, i) => {
      const next = s[(i + 1) % s.length];
      const ahead = s[(i + Math.round((90 / len) * s.length)) % s.length];
      const braking = a.brakingMarks.enabled && Math.abs(ahead.curve) > 1 / 180 && Math.abs(p.curve) < 1 / 400;
      const rub = a.rubber.enabled ? a.rubber.intensity * (0.8 + 0.4 * Math.sin(p.s / 47) * Math.sin(p.s / 131)) : 0;
      if (rub) band(p, next, 0, 46, 0.07 * rub);
      for (const d of [-11, 11]) {
        if (rub) band(p, next, d, 11, 0.1 * rub);
        if (braking) band(p, next, d + (rand() - 0.5) * 3, 4, 0.38 * a.brakingMarks.intensity);
      }
    });
    map.update(false); // canvas top = lap start
    map.coordinatesIndex = 1;
    map.wrapU = B.Texture.CLAMP_ADDRESSMODE;
    owned.push(map);
    return map;
  }

  const configs = new Map();
  const json = (url, id) => fetch(url).then((r) => (r.ok ? r.json() : null))
    .catch((e) => { console.warn(`AA RealX [${id}] ${url}: ${e.message}`); return null; });
  const load = (id) => {
    if (!configs.has(id)) configs.set(id, Promise.all([json('assets/tracks/realx-defaults.json', id), json(`assets/tracks/${id}/realx.json`, id)])
      .then(([base, own]) => (base || own ? { ...own, asphalt: asphaltStyle(id, base?.asphalt, own?.asphalt) } : null)));
    return configs.get(id);
  };

  // Shared defaults first, then the circuit's own values. A bad value is reported and skipped.
  function asphaltStyle(id, base, own) {
    const unit = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
    const flag = (v) => typeof v === 'boolean';
    const rules = {
      enabled: flag, baseColor: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
      grain: { intensity: unit, scale: (v) => Number.isFinite(v) && v >= 0.5 && v <= 2, roughness: unit },
      surfaceVariation: unit, patches: unit, paintWear: unit, environmentIntensity: unit,
      rubber: { enabled: flag, intensity: unit }, brakingMarks: { enabled: flag, intensity: unit },
    };
    const read = (out, source, shape, path) => {
      for (const [key, rule] of Object.entries(shape)) {
        const v = source?.[key];
        if (typeof rule === 'object') out[key] = read(out[key] || {}, v, rule, `${path}.${key}`);
        else if (v === undefined) continue;
        else if (rule(v)) out[key] = v;
        else console.warn(`AA RealX [${id}] ${path}.${key}: invalid value ${JSON.stringify(v)}, using fallback`);
      }
      return out;
    };
    return read(read({}, base, rules, 'defaults.asphalt'), own, rules, 'asphalt');
  }

  // Albedo with adjustable grain contrast, composed once per load.
  function grainAlbedo(q, intensity, repeat) {
    const size = q.roadTex;
    const map = new B.DynamicTexture('rxAlbedo', size, scene, true);
    const image = new Image();
    image.onload = () => {
      if (!owned.includes(map)) return; // switched away while loading
      const c = map.getContext();
      c.fillStyle = 'rgb(74,74,74)';
      c.fillRect(0, 0, size, size);
      c.globalAlpha = intensity;
      c.drawImage(image, 0, 0, size, size);
      map.update();
    };
    image.src = `${ROOT}albedo-${size}.jpg`;
    map.anisotropicFilteringLevel = q.anisotropy;
    [map.uScale, map.vScale] = repeat;
    owned.push(map);
    return map;
  }

  function wear(amount) { // faint speckle for painted lines
    const map = new B.DynamicTexture('rxPaint', 256, scene, true);
    const c = map.getContext();
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 256, 256);
    let seed = 3;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2500; i++) {
      c.fillStyle = `rgba(60,58,55,${amount * rand()})`;
      c.fillRect(rand() * 256, rand() * 256, 1 + rand() * 4, 1 + rand() * 3);
    }
    map.update();
    owned.push(map);
    return map;
  }

  // Kerb appearance comes only from the circuit's JSON. Each bad field is reported and replaced on its own.
  function kerbStyles(id, kerbs, length) {
    const warn = (field, why) => console.warn(`AA RealX [${id}] ${field}: ${why}`);
    const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
    const colour = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    const unit = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
    const rules = {
      primaryColor: colour, secondaryColor: colour, scuffColor: colour,
      pattern: (v) => v === 'alternating' || v === 'solid',
      stripeLength: (v) => Number.isFinite(v) && v >= 0.25,
      stripeSpacing: (v) => Number.isFinite(v) && v >= 0,
      stripeWidth: (v) => unit(v) && v > 0,
      roughness: unit, paintWear: unit, bumpStrength: unit, environmentIntensity: unit,
    };
    const read = (source, fallback, where) => {
      const out = { ...fallback };
      for (const [key, ok] of Object.entries(rules)) {
        if (source[key] === undefined) continue;
        if (ok(source[key])) out[key] = source[key];
        else warn(`${where}.${key}`, `invalid value ${JSON.stringify(source[key])}, using fallback`);
      }
      return out;
    };
    if (!isObject(kerbs?.default)) { warn('kerbs.default', 'missing, keeping original kerbs'); return null; }
    // Neutral numeric fallbacks only: there are deliberately no fallback colours.
    const base = read(kerbs.default, { pattern: 'alternating', stripeLength: 4, stripeSpacing: 0, stripeWidth: 1, roughness: 0.8, paintWear: 0, bumpStrength: 0.5, environmentIntensity: 0.7 }, 'kerbs.default');
    const complete = (p) => p.primaryColor && (p.secondaryColor || (p.pattern === 'solid' && p.stripeWidth === 1));
    if (!complete(base)) { warn('kerbs.default', 'needs valid colours, keeping original kerbs'); return null; }
    const sections = [];
    for (const [name, o] of Object.entries(isObject(kerbs.sections) ? kerbs.sections : {})) {
      const where = `kerbs.sections.${name}`;
      if (!isObject(o)) { warn(where, 'not an object, ignored'); continue; }
      if (!(Number.isFinite(o.from) && Number.isFinite(o.to) && o.from >= 0 && o.from < o.to && o.to <= length)) {
        warn(`${where}.from/to`, `need 0 <= from < to <= ${Math.floor(length)}, section ignored`);
        continue;
      }
      const p = read(o, base, where);
      sections.push({ ...(complete(p) ? p : base), from: o.from, to: o.to });
    }
    return { base, sections };
  }

  // Two lap-long maps (paint and roughness), so each section has its own look.
  function kerbs(id, route, cfg, q) {
    const styles = kerbStyles(id, cfg, route.length);
    if (!styles) return;
    const H = Math.min(scene.getEngine().getCaps().maxTextureSize, q.roadTex * 8), W = 64, len = route.length;
    const make = (name) => new B.DynamicTexture(name, { width: W, height: H }, scene, true);
    const map = make('rxKerbs'), rough = make('rxKerbRough');
    const c = map.getContext(), r = rough.getContext();
    const y = (d) => (d / len) * H;
    const paint = (from, to, p) => {
      const fill = (color, a, b, w = W) => { c.fillStyle = color; c.fillRect(0, y(a), w, y(b) - y(a) + 1); };
      r.fillStyle = `rgb(0,${Math.round(p.roughness * 255)},0)`;
      r.fillRect(0, y(from), W, y(to) - y(from) + 1);
      if (p.pattern === 'solid') fill(p.primaryColor, from, to);
      else {
        fill(p.secondaryColor, from, to);
        const period = 2 * p.stripeLength + p.stripeSpacing; // spacing lengthens the secondary stripe
        for (let d = Math.floor(from / period) * period; d < to; d += period) {
          const a = Math.max(d, from), b = Math.min(d + p.stripeLength, to);
          if (b > a) fill(p.primaryColor, a, b);
        }
      }
      if (p.stripeWidth < 1) { // unpainted outer part shows the secondary colour
        c.fillStyle = p.secondaryColor;
        c.fillRect(W * p.stripeWidth, y(from), W, y(to) - y(from) + 1);
      }
      let seed = 5 + Math.round(from);
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; p.scuffColor && i < (to - from) * 6; i++) {
        c.fillStyle = p.scuffColor;
        c.globalAlpha = p.paintWear * rand();
        c.fillRect(rand() * W, y(from + rand() * (to - from)), 1 + rand() * 9, 1 + rand() * 2);
      }
      c.globalAlpha = 1;
    };
    paint(0, len, styles.base);
    for (const p of styles.sections) paint(p.from, p.to, p);
    for (const t of [map, rough]) {
      t.update(false);
      t.coordinatesIndex = 1;
      t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE;
      t.anisotropicFilteringLevel = q.anisotropy;
    }
    const m = new B.PBRMaterial('rxKerb', scene);
    m.albedoTexture = map;
    m.metallicTexture = rough;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.metallic = 0;
    m.roughness = 1;
    m.bumpTexture = texture(`normal-${q.roadTex}.jpg`, q.anisotropy);
    m.bumpTexture.level = styles.base.bumpStrength;
    m.environmentIntensity = styles.base.environmentIntensity;
    m.backFaceCulling = false;
    owned.push(map, rough, m);
    const half = route.samples[0].half;
    for (const k of scene.meshes.filter((x) => x.metadata?.rxKerb)) {
      const uv = k.getVerticesData('uv');
      if (!uv) continue;
      k.setVerticesData('uv2', uv.map((v, i) => (i % 2 ? (v * 4) / len : (Math.abs(uv[i] * 4) - half) / 1.25)));
      m.zOffset = k.material.zOffset;
      set(k, { material: m });
    }
  }

  function gridSlot(route) {
    const s = route.samples, at = s.length - 4;
    const positions = [], indices = [], normals = [];
    const quad = (i, j, a, b) => {
      const n = positions.length / 3;
      for (const [p, o] of [[s[i], a], [s[i], b], [s[j], a], [s[j], b]]) {
        positions.push(p.x + p.nx * o, p.y - o * p.bank + 0.04, p.z + p.nz * o);
        normals.push(0, 1, 0);
      }
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    };
    for (const o of [-1.4, 1.25]) quad(at - 1, at + 1, o, o + 0.15);
    const front = s[at + 1], x = positions.length / 3;
    for (const [d, o] of [[0, -1.4], [0, 1.4], [0.2, -1.4], [0.2, 1.4]]) {
      positions.push(front.x + front.tx * d + front.nx * o, front.y - o * front.bank + 0.04, front.z + front.tz * d + front.nz * o);
      normals.push(0, 1, 0);
    }
    indices.push(x, x + 1, x + 2, x + 1, x + 3, x + 2);
    const mesh = new B.Mesh('rxGrid', scene);
    Object.assign(new B.VertexData(), { positions, indices, normals }).applyToMesh(mesh);
    const m = new B.PBRMaterial('rxGridPaint', scene);
    m.albedoColor = new B.Color3(0.65, 0.64, 0.6);
    m.metallic = 0;
    m.roughness = 0.6;
    m.backFaceCulling = false;
    m.zOffset = -2;
    mesh.material = m;
    mesh.receiveShadows = true;
    owned.push(mesh, m);
  }

  let ticket = 0;
  function release() {
    ticket++;
    while (undo.length) undo.pop()();
    for (const t of owned) t.dispose();
    owned = [];
    road = null;
    size = 0;
  }

  async function apply(q) {
    const mesh = scene.meshes.find((m) => m.metadata?.rxRoad);
    if (mesh === road && size === q.roadTex) return;
    release();
    if (!mesh) return;
    road = mesh;
    size = q.roadTex;
    const mine = ticket;
    const cfg = await load(mesh.metadata.rxId);
    if (!cfg || mine !== ticket || mesh.isDisposed()) return; // unconfigured circuits stay original
    const route = mesh.metadata.rxRoad, m = mesh.material, id = mesh.metadata.rxId;
    if (cfg.kerbs) kerbs(id, route, cfg.kerbs, q);
    if (cfg.markings?.gridSlotAtSpawn) gridSlot(route);
    if (!cfg.asphalt.enabled) return;
    const a = cfg.asphalt;
    const half = route.half ?? route.samples[0].half, [tu, tv] = route.tile ?? [1, 1];
    const uv = mesh.getVerticesData('uv');
    mesh.setVerticesData('uv2', uv.map((v, i) => (i % 2 ? (v * tv * 4) / route.length : (v * tu * 4 - (route.tile ? half : 0)) / (2 * half) + 0.5)));
    const repeat = [tu / a.grain.scale, tv / a.grain.scale];
    const tiled = (file) => {
      const t = texture(file, q.anisotropy);
      [t.uScale, t.vScale] = repeat;
      return t;
    };
    const normal = tiled(`normal-${size}.jpg`);
    normal.level = a.grain.intensity;
    // Tint relative to the texture's mean grey (74), in linear light.
    const linear = B.Color3.FromHexString(a.baseColor).toLinearSpace(), mean = Math.pow(74 / 255, 2.2);
    set(m, {
      albedoTexture: grainAlbedo(q, a.grain.intensity, repeat), bumpTexture: normal,
      albedoColor: linear.scale(1 / mean), roughness: Math.min(1, a.grain.roughness / 0.92), metallic: 0,
      metallicTexture: tiled(`orm-${size}.jpg`),
      useRoughnessFromMetallicTextureAlpha: false, useRoughnessFromMetallicTextureGreen: true,
      useMetallnessFromMetallicTextureBlue: true, useAmbientOcclusionFromMetallicTextureRed: true,
      lightmapTexture: lapMap(route, a, q), useLightmapAsShadowmap: true, environmentIntensity: a.environmentIntensity,
    });
    const paint = wear(a.paintWear);
    for (const other of scene.materials) {
      if (other.name === 'trackPaint') set(other, { albedoTexture: paint });
    }
    for (const strip of scene.meshes) { // the flat rubber strips are replaced by the lap map
      if (strip.material?.name === 'trackRubber') set(strip, { isVisible: false });
    }
  }

  return { apply, release };
}
