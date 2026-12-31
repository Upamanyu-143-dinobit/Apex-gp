import { addRainLight } from '../scene/rainLight.js';
import { surface } from '../materials/library.js';
// Fictional open-wheel car. +Z forward, ground at y = 0, wheel radius 0.36.
import { loft, tube, wing, V } from './shapes.js';
const B = window.BABYLON;

export function createFormulaCar(scene) {
  const root = new B.TransformNode('formulaCar', scene);
  const node = (name, parent, x = 0, y = 0, z = 0) => {
    const n = new B.TransformNode(name, scene);
    n.parent = parent;
    n.position.set(x, y, z);
    return n;
  };
  const body = node('body', root);
  // Separate groups so damaged parts can move or come off.
  const frontL = node('frontWingL', body), frontR = node('frontWingR', body);
  const rearMain = node('rearWing', body), rearFlap = node('rearFlap', body);
  const mat = (name, rgb, metallic, roughness) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = new B.Color3(...rgb);
    m.metallic = metallic;
    m.roughness = roughness;
    m.backFaceCulling = false;
    return m;
  };
  const paint = mat('paint', [0.55, 0.015, 0.02], 0.7, 0.3);
  paint.clearCoat.isEnabled = true;
  const carbon = mat('carbon', [1, 1, 1], 0.4, 0.38);
  const rubber = mat('rubber', [0.015, 0.015, 0.016], 0, 0.82);
  const metal = mat('metal', [0.6, 0.58, 0.55], 1, 0.28);
  const white = mat('trim', [0.75, 0.75, 0.72], 0.2, 0.35);
  const suit = mat('suit', [0.04, 0.06, 0.16], 0, 0.75);
  const visor = mat('visor', [0.02, 0.04, 0.08], 0.9, 0.05);
  const disc = mat('brakeDisc', [0.12, 0.11, 0.1], 0.8, 0.5);

  const coat = (name) => { const m = mat(name, [0.55, 0.015, 0.02], 0.7, 0.3); m.clearCoat.isEnabled = true; return m; };
  const side = coat('paintSide'), front = coat('paintFront'), rear = coat('paintRear');
  surface(paint, 'paint', 6);
  surface(carbon, 'carbon', 6);
  surface(rubber, 'rubber', 4);
  surface(metal, 'metal', 2);
  for (const m of [visor, white]) m.indexOfRefraction = 1.5;

  // Parts are collected, then merged by parent and material to save draw calls.
  const groups = [];
  // "fine" parts are small detail that is hidden on distant cars.
  const add = (mesh, material, parent = body, fine = false) => {
    let g = groups.find((x) => x.parent === parent && x.material === material && x.fine === fine);
    if (!g) groups.push((g = { parent, material, fine, meshes: [] }));
    g.meshes.push(mesh);
    return mesh;
  };
  const box = (w, h, d, x, y, z) => {
    const m = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z);
    return m;
  };
  const ball = (d, x, y, z, sy = 1) => {
    const m = B.MeshBuilder.CreateSphere('s', { diameter: d, segments: 20 }, scene);
    m.position.set(x, y, z);
    m.scaling.y = sy;
    return m;
  };

  // One continuous shell from nose to tail, open over the cockpit.
  add(loft(scene, [[2.55, 0.045, 0.035, 0.27], [2.25, 0.11, 0.07, 0.31], [1.7, 0.17, 0.11, 0.38], [1.1, 0.25, 0.17, 0.43], [0.55, 0.32, 0.21, 0.43], [0.45, 0.33, 0.22, 0.43], [0.1, 0.35, 0.23, 0.43], [-0.42, 0.34, 0.23, 0.44], [-0.46, 0.27, 0.36, 0.63], [-0.8, 0.23, 0.29, 0.61], [-1.35, 0.15, 0.19, 0.49], [-1.95, 0.06, 0.08, 0.39]], 2.6, 48,
    (z, prev, u) => prev <= 0.45 && z >= -0.42 && u > 0.1 && u < 0.4), paint);
  add(loft(scene, [[0.5, 0.29, 0.08, 0.33], [-0.45, 0.3, 0.08, 0.33]], 4), carbon); // cockpit floor
  for (const s of [-1, 1]) {
    add(loft(scene, [[0.4, 0.2, 0.15, 0.4, s * 0.48], [0.1, 0.27, 0.17, 0.39, s * 0.49], [-0.6, 0.21, 0.14, 0.35, s * 0.5], [-1.35, 0.08, 0.08, 0.3, s * 0.3]], 3), side);
    add(loft(scene, [[0.425, 0.15, 0.09, 0.43, s * 0.55], [0.39, 0.16, 0.1, 0.43, s * 0.55]]), carbon); // inlet
    add(tube(scene, [[s * 0.33, 0.63, 0.35], [s * 0.53, 0.68, 0.33]], 0.012), carbon); // mirror stalk
    add(box(0.15, 0.07, 0.05, s * 0.58, 0.69, 0.33), paint);
  }
  add(loft(scene, [[-0.38, 0.09, 0.09, 0.87], [-0.42, 0.11, 0.11, 0.86]]), carbon); // air intake
  add(tube(scene, [[0.07, 0.16, 2.3], [0.06, 0.3, 2.35]], 0.018), carbon); // front wing pylons
  add(tube(scene, [[-0.07, 0.16, 2.3], [-0.06, 0.3, 2.35]], 0.018), carbon);
  add(box(0.015, 0.22, 0.7, 0, 0.86, -1.05), white); // shark fin

  // Floor, diffuser and wings.
  add(loft(scene, [[0.85, 0.35, 0.02, 0.14], [0.35, 0.8, 0.02, 0.14], [-1.1, 0.62, 0.02, 0.14], [-1.9, 0.5, 0.02, 0.16]], 8), carbon);
  for (let x = -0.4; x <= 0.41; x += 0.16) {
    const fin = add(box(0.012, 0.14, 0.45, x, 0.22, -1.92), carbon);
    fin.rotation.x = 0.28;
  }
  [[0.4, 0.14, 2.48, 0.08], [0.24, 0.2, 2.3, 0.22], [0.18, 0.27, 2.17, 0.38]].forEach(([chord, y, z, a], i) =>
    [[frontL, -1], [frontR, 1]].forEach(([part, s]) => {
      const half = wing(scene, 0.95, chord, y, z, a);
      half.position.x = s * 0.475;
      add(half, i === 2 ? front : carbon, part);
    }));
  [[0.34, 0.9, -1.92, 0.15], [0.22, 1.03, -2.07, 0.45]].forEach(([chord, y, z, a], i) =>
    add(wing(scene, 1.15, chord, y, z, a), i ? rear : carbon, i ? rearFlap : rearMain));
  add(wing(scene, 1.0, 0.2, 0.46, -2.05, 0.2), carbon); // beam wing
  for (const s of [-1, 1]) {
    add(loft(scene, [[2.62, 0.012, 0.05, 0.16, s * 0.96], [2.35, 0.012, 0.13, 0.24, s * 0.97], [2.1, 0.012, 0.15, 0.26, s * 0.96]], 5), front, s < 0 ? frontL : frontR);
    add(loft(scene, [[-1.72, 0.012, 0.18, 0.93, s * 0.59], [-2.0, 0.012, 0.3, 0.81, s * 0.59], [-2.24, 0.012, 0.18, 0.95, s * 0.59]], 5), rear, rearMain);
  }
  add(tube(scene, [[0, 0.35, -1.95], [0, 0.9, -1.95]], 0.03), carbon); // wing pylon

  // Rain light, exhaust, camera pod, mirror glass and aerodynamic vanes.
  const lamp = mat('rainLight', [0.2, 0, 0], 0, 0.3);
  lamp.emissiveColor = new B.Color3(0.35, 0, 0);
  const leds = new B.DynamicTexture('leds', 64, scene, true);
  const dots = leds.getContext();
  dots.fillStyle = '#202020';
  dots.fillRect(0, 0, 64, 64);
  dots.fillStyle = '#ffffff';
  for (let i = 0; i < 16; i++) dots.fillRect((i % 4) * 16 + 3, Math.floor(i / 4) * 16 + 3, 10, 10);
  leds.update();
  lamp.emissiveTexture = leds; // emissive map: LED grid
  add(box(0.11, 0.08, 0.05, 0, 0.34, -2.17), lamp, body);
  add(tube(scene, [[0, 0.5, -1.8], [0, 0.52, -2.08]], 0.065), metal, body, true);
  add(tube(scene, [[0, 0.5, -2.07], [0, 0.521, -2.09]], 0.048), rubber, body, true);
  add(box(0.04, 0.12, 0.06, 0, 1.02, -0.55), carbon, body, true);
  add(box(0.34, 0.035, 0.1, 0, 1.1, -0.55), metal, body, true);
  for (const s of [-1, 1]) {
    add(box(0.13, 0.05, 0.008, s * 0.58, 0.69, 0.304), visor, body, true);
    for (let i = 0; i < 3; i++) {
      const vane = box(0.012, 0.2 - i * 0.03, 0.4 - i * 0.07, s * (0.5 + i * 0.08), 0.27, 0.62 + i * 0.05);
      vane.rotation.y = s * (0.1 + i * 0.07);
      add(vane, carbon, body, true);
    }
    for (let i = 0; i < 4; i++) add(box(0.14, 0.012, 0.22, s * 0.55, 0.56 - i * 0.012, -0.25 - i * 0.24), carbon, body, true); // cooling louvres
  }

  // Halo: centre pillar and hoop around the driver.
  add(tube(scene, [[0, 0.6, 0.68], [0, 0.8, 0.58], [0, 0.95, 0.46]], 0.028), carbon);
  const hoop = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    hoop.push([Math.cos(a) * 0.34, 0.95 - 0.05 * (1 - Math.sin(a)), -0.34 + Math.sin(a) * 0.8]);
  }
  add(tube(scene, hoop, 0.035), carbon);
  for (const s of [-1, 1]) add(tube(scene, [[s * 0.34, 0.9, -0.34], [s * 0.27, 0.66, -0.45]], 0.03), carbon);

  // Driver, seat and steering wheel.
  add(loft(scene, [[-0.38, 0.19, 0.2, 0.52], [-0.18, 0.2, 0.17, 0.48], [0.1, 0.14, 0.09, 0.43], [0.45, 0.12, 0.07, 0.4]]), suit);
  add(loft(scene, [[-0.47, 0.22, 0.24, 0.55], [-0.4, 0.22, 0.24, 0.55]], 4), carbon); // seat back
  const helmet = node('helmet', body);
  add(ball(0.29, 0, 0.82, -0.2, 0.95), white, helmet);
  add(tube(scene, [-1.1, -0.55, 0, 0.55, 1.1].map((a) => [Math.sin(a) * 0.14, 0.83, -0.2 + Math.cos(a) * 0.14]), 0.035), visor, helmet);
  add(tube(scene, [[0, 0.89, -0.33], [0, 0.965, -0.2], [0, 0.89, -0.07]], 0.014), paint, helmet);
  const steering = node('steering', body, 0, 0.64, 0.27);
  add(tube(scene, [[-0.13, 0.05, 0], [-0.15, -0.05, 0], [-0.08, -0.08, 0], [0.08, -0.08, 0], [0.15, -0.05, 0], [0.13, 0.05, 0], [0.06, 0.07, 0], [-0.06, 0.07, 0], [-0.13, 0.05, 0]], 0.018), carbon, steering);
  add(box(0.22, 0.11, 0.025, 0, 0, 0), carbon, steering);
  for (const s of [-1, 1]) {
    add(tube(scene, [[s * 0.17, 0.62, -0.25], [s * 0.21, 0.54, 0], [s * 0.14, 0.63, 0.25]], 0.045), suit);
    add(ball(0.09, s * 0.14, 0, -0.01), rubber, steering); // gloves turn with the wheel
  }
  const screen = new B.DynamicTexture('dash', { width: 128, height: 64 }, scene, true);
  screen.drawText('APEX', null, 44, 'bold 36px monospace', '#5cffb0', '#05080a');
  const dash = mat('dashScreen', [0, 0, 0], 0, 0.3);
  dash.emissiveTexture = screen;
  dash.emissiveColor = B.Color3.White();
  const display = B.MeshBuilder.CreatePlane('display', { width: 0.11, height: 0.055 }, scene);
  display.position.set(0, 0.01, -0.016);
  add(display, dash, steering);

  // Wheels: pivot steers, spin rotates; calipers stay still.
  const wheels = [];
  for (const [x, z, width] of [[-0.9, 1.55, 0.34], [0.9, 1.55, 0.34], [-0.88, -1.45, 0.44], [0.88, -1.45, 0.44]]) {
    const side = Math.sign(x), h = width / 2;
    const pivot = node('pivot', root, x, 0.36, z), spin = node('spin', pivot);
    const tyre = B.MeshBuilder.CreateLathe('tyre', { tessellation: 48, shape: [
      V(0.23, -h, 0), V(0.31, -h, 0), V(0.35, -h + 0.03, 0), V(0.36, -h + 0.08, 0),
      V(0.36, h - 0.08, 0), V(0.35, h - 0.03, 0), V(0.31, h, 0), V(0.23, h, 0)] }, scene);
    tyre.rotation.z = Math.PI / 2;
    add(tyre, rubber, spin);
    const ring = (d, t, off, material) => {
      const r = B.MeshBuilder.CreateTorus('ring', { diameter: d, thickness: t, tessellation: 36 }, scene);
      r.rotation.z = Math.PI / 2;
      r.position.x = off;
      add(r, material, spin);
    };
    ring(0.46, 0.035, side * h, metal);
    ring(0.6, 0.008, side * (h + 0.002), white); // sidewall stripe
    for (const [off, d] of [[-0.09, 0.722], [0, 0.723], [0.09, 0.722]]) {
      const groove = B.MeshBuilder.CreateTorus('groove', { diameter: d, thickness: 0.006, tessellation: 40 }, scene);
      groove.rotation.z = Math.PI / 2;
      groove.position.x = off;
      add(groove, carbon, spin, true);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(ball(0.028, side * (h + 0.025), Math.cos(a) * 0.075, Math.sin(a) * 0.075), carbon, spin, true); // wheel nuts
    }
    add(box(0.09, 0.2, 0.12, side * (h - 0.16), -0.02, 0.15), carbon, pivot, true); // brake duct
    add(tube(scene, [[side * 0.2, z > 0 ? 0.55 : 0.45, z], [x - side * h, 0.25, z]], 0.022), metal, body, true); // push rod
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(tube(scene, [[side * (h - 0.02), 0, 0], [side * h, Math.cos(a) * 0.22, Math.sin(a) * 0.22]], 0.016), metal, spin);
    }
    add(ball(0.09, side * h, 0, 0), paint, spin);
    const brake = B.MeshBuilder.CreateCylinder('disc', { diameter: 0.38, height: 0.04, tessellation: 28 }, scene);
    brake.rotation.z = Math.PI / 2;
    brake.position.x = side * (h - 0.09);
    add(brake, disc, spin);
    add(box(0.06, 0.1, 0.16, side * (h - 0.09), 0.1, -0.13), paint, pivot);
    const arms = node(`arms${wheels.length}`, body);
    for (const [y, dz] of [[0.48, 0.3], [0.48, -0.3], [0.24, 0.28], [0.24, -0.28]]) {
      add(tube(scene, [[side * 0.18, y, z + dz], [x - side * h, y, z]], 0.017), carbon, arms);
    }
    wheels.push({ pivot, spin, front: z > 0 });
  }

  for (const g of groups) {
    const merged = B.Mesh.MergeMeshes(g.meshes, true, true);
    merged.name = 'carPart';
    merged.material = g.material;
    merged.parent = g.parent;
    merged.receiveShadows = true;
    if (g.fine) merged.metadata = { fine: true };
  }

  addRainLight(scene, root, { material: lamp });

  // Camera attachment points (CameraManager reads their positions).
  node('cam_eye', root, 0, 0.87, -0.12);
  node('cam_halo', root, 0, 1.14, -0.4);
  node('cam_nose', root, 0, 0.68, 1.5);
  node('cam_rear', root, 0, 1.52, -3.0);

  const soft = new B.DynamicTexture('contact', 128, scene, true);
  const c = soft.getContext();
  const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.7)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  soft.update();
  soft.hasAlpha = true;
  const shade = new B.StandardMaterial('contactMat', scene);
  shade.diffuseColor = shade.specularColor = B.Color3.Black();
  shade.opacityTexture = soft;
  const patch = B.MeshBuilder.CreateGround('contactPatch', { width: 2.8, height: 5.8 }, scene);
  patch.material = shade;
  patch.position.y = 0.045;
  patch.parent = root;

  // Visual-only animation; reads physics state and never changes it.
  let last = 0, pitch = 0, heat = 0;
  function animate(state, input, dt) {
    if (dt <= 0) return;
    const accel = (state.forward - last) / dt;
    last = state.forward;
    const target = Math.max(-0.008, Math.min(0.012, -accel * 0.0004));
    const ease = 1 - Math.exp(-8 * dt);
    pitch += (target - pitch) * ease;
    body.rotation.x = pitch;
    body.rotation.z += (state.steer * Math.min(1, Math.abs(state.forward) / 40) * 0.012 - body.rotation.z) * ease;
    steering.rotation.z = -state.steer * 1.8;
    heat = Math.max(0, Math.min(1, heat + (input.brake && state.forward > 25 ? 1.2 : -0.7) * dt));
    disc.emissiveColor.set(heat * 1.8, heat * 0.4, 0);
  }
  return { root, wheels, animate };
}
