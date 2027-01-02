// Editor-only camera on the game's scene. The racing camera is never read or changed.
import { depth, span, at } from '../track/stands.js';
import { createRoute } from '../track/route.js';
const B = window.BABYLON;

export function createViewport(scene, el, { stands, selected, select, mode, zones, def, transform }) {
  let cam, previous, fog, box, free = false, speed = 60, drag = null, tool = 'select', bands = [];
  const keys = new Set(), orbit = { t: new B.Vector3(), a: -1.57, b: 0.9, r: 500 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function frame() {
    const c = scene.getEngine().getRenderingCanvas().getBoundingClientRect(), r = el.getBoundingClientRect();
    cam.viewport = new B.Viewport((r.left - c.left) / c.width, (c.bottom - r.bottom) / c.height, r.width / c.width, r.height / c.height);
    scene.fogDensity = 0.0002;
    if (free) {
      const d = cam.getDirection(B.Axis.Z), side = cam.getDirection(B.Axis.X);
      const k = (a, b) => keys.has(a) - keys.has(b);
      const move = d.scale(k('KeyW', 'KeyS')).add(side.scale(k('KeyD', 'KeyA')));
      move.y += k('KeyE', 'KeyQ');
      const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3 : 1;
      if (move.lengthSquared()) cam.position.addInPlace(move.normalize().scale(speed * fast * Math.min(scene.getEngine().getDeltaTime(), 100) / 1000));
    } else {
      const { t, a, b, r: d } = orbit;
      cam.position.set(t.x + d * Math.sin(b) * Math.cos(a), t.y + d * Math.cos(b), t.z + d * Math.sin(b) * Math.sin(a));
      cam.setTarget(t);
    }
  }
  function highlight() {
    box?.dispose(false, true); box = null;
    bands.forEach((m) => m.dispose(false, true)); bands = [];
    if (cam) {
      const route = createRoute(def()), S = route.samples;
      for (const zone of zones()) {
        const from = zone.start * route.length, len = ((zone.end - zone.start + 1) % 1) * route.length;
        const part = S.map((p) => ({ p, d: (p.s - from + route.length) % route.length })).filter((o) => o.d <= len).sort((a, b) => a.d - b.d);
        if (part.length < 2) continue;
        const edge = (side) => part.map(({ p }) => new B.Vector3(p.x + p.nx * p.half * side, p.y + 0.6 + Math.abs(p.bank) * p.half, p.z + p.nz * p.half * side));
        const band = B.MeshBuilder.CreateRibbon('edDrs', { pathArray: [edge(-1), edge(1)], sideOrientation: B.Mesh.DOUBLESIDE }, scene);
        const paint = band.material = new B.StandardMaterial('edDrs', scene);
        paint.emissiveColor = new B.Color3(0.1, 0.8, 0.55); paint.disableLighting = true; paint.alpha = 0.7;
        bands.push(band);
      }
    }
    const s = stands()[selected()];
    if (!cam || !s) return;
    const [x, z] = at(s, depth(s) / 2, 0);
    box = B.MeshBuilder.CreateBox('edSelect', { width: span(s), height: 13 * s.scale, depth: depth(s) }, scene);
    box.position.set(x, s.position[1] + 6.5 * s.scale, z);
    box.rotation.y = (s.rotation * Math.PI) / 180;
    const m = box.material = new B.StandardMaterial('edSelect', scene);
    m.emissiveColor = new B.Color3(1, 0.8, 0.1); m.disableLighting = true; m.alpha = 0.22; m.fogEnabled = false;
    box.enableEdgesRendering(); box.edgesWidth = 60; box.edgesColor = new B.Color4(1, 0.85, 0.1, 1);
    box.isPickable = false;
  }
  // Ray against each stand's footprint box, nearest first.
  function ground(e, y) {
    const c = el.getBoundingClientRect();
    const ray = B.Ray.CreateNew(e.clientX - c.left, e.clientY - c.top, c.width, c.height, B.Matrix.Identity(), cam.getViewMatrix(), cam.getProjectionMatrix());
    const t = (y - ray.origin.y) / ray.direction.y;
    return [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t];
  }
  function pick(e) {
    const c = scene.getEngine().getRenderingCanvas().getBoundingClientRect(), r = el.getBoundingClientRect();
    const ray = B.Ray.CreateNew(e.clientX - r.left, e.clientY - r.top, r.width, r.height, B.Matrix.Identity(), cam.getViewMatrix(), cam.getProjectionMatrix());
    let best = -1, near = Infinity;
    stands().forEach((s, i) => {
      const [x, z] = at(s, depth(s) / 2, 0), h = (s.rotation * Math.PI) / 180, y = s.position[1] + 6.5 * s.scale;
      const local = (vx, vy, vz) => new B.Vector3(vx * Math.cos(h) - vz * Math.sin(h), vy, vx * Math.sin(h) + vz * Math.cos(h));
      const o = ray.origin, q = new B.Ray(local(o.x - x, o.y - y, o.z - z), local(ray.direction.x, ray.direction.y, ray.direction.z), 5000);
      const half = new B.Vector3(span(s) / 2, 6.5 * s.scale, depth(s) / 2);
      if (!q.intersectsBoxMinMax(half.scale(-1), half)) return;
      const dist = Math.hypot(o.x - x, o.y - y, o.z - z);
      if (dist < near) { near = dist; best = i; }
    });
    if (best >= 0) select(best);
  }
  function preset(name, route) {
    setFree(false);
    if (route) {
      const xs = route.map((p) => p[0]), zs = route.map((p) => p[1]);
      orbit.t.set((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2);
      orbit.r = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 1.15;
    }
    [orbit.a, orbit.b] = { top: [-1.5708, 0.02], side: [0, 1.4], perspective: [-1.9, 0.9] }[name];
  }
  function setFree(on) {
    if (on === free || !cam) return;
    free = on; keys.clear();
    if (on) { el.focus(); el.requestPointerLock?.()?.catch?.(() => {}); }
    else if (document.pointerLockElement === el) document.exitPointerLock();
    mode(free, speed);
  }
  addEventListener('keydown', (e) => {
    if (!free) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') setFree(false); else keys.add(e.code);
  }, true);
  addEventListener('keyup', (e) => keys.delete(e.code), true);
  addEventListener('blur', () => keys.clear());
  el.addEventListener('blur', () => keys.clear());
  // The browser consumes Escape while locked, so losing the lock also leaves Free Camera.
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) setFree(false); });
  document.addEventListener('mousemove', (e) => {
    if (!free || document.pointerLockElement !== el) return;
    cam.rotation.y += e.movementX * 0.0025;
    cam.rotation.x = clamp(cam.rotation.x + e.movementY * 0.0025, -1.5, 1.5);
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    if (free) return;
    el.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: 0, pan: e.button !== 0 || e.shiftKey };
    const s = stands()[selected()];
    if (s && box && tool !== 'select' && !drag.pan) drag.edit = { from: ground(e, s.position[1]), x: e.clientX, y: e.clientY, home: box.position.clone(), yaw: box.rotation.y };
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || !cam) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.edit) {
      const g = drag.edit, s = stands()[selected()];
      if (tool === 'move') { const [x, z] = ground(e, s.position[1]); g.args = [Math.round(x - g.from[0]), Math.round(z - g.from[1]), 0, 1]; box.position.set(g.home.x + g.args[0], g.home.y, g.home.z + g.args[1]); }
      else if (tool === 'rotate') { g.args = [0, 0, Math.round((e.clientX - g.x) / 2), 1]; box.rotation.y = g.yaw + (g.args[2] * Math.PI) / 180; }
      else { g.args = [0, 0, 0, Math.max(0.5, 1 - (e.clientY - g.y) / 200)]; box.scaling.setAll(g.args[3]); }
    } else if (drag.pan) {
      const k = orbit.r / el.clientHeight, s = Math.sin(orbit.a), c = Math.cos(orbit.a);
      orbit.t.x += (dx * s - dy * c) * k; orbit.t.z += (-dx * c - dy * s) * k;
    } else { orbit.a -= dx * 0.006; orbit.b = clamp(orbit.b - dy * 0.006, 0.02, 1.52); }
  });
  el.addEventListener('pointerup', (e) => { if (drag?.edit?.args) transform(...drag.edit.args); else if (drag && drag.moved < 5 && !drag.pan) pick(e); drag = null; });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (free) { speed = clamp(speed * (e.deltaY < 0 ? 1.2 : 0.83), 5, 400); mode(free, speed); }
    else orbit.r = clamp(orbit.r * (e.deltaY < 0 ? 0.88 : 1.14), 15, 3000);
  }, { passive: false });

  return {
    enter(points) {
      if (cam) return;
      previous = scene.activeCamera; fog = scene.fogDensity;
      cam = new B.UniversalCamera('editorCamera', new B.Vector3(0, 300, -300), scene);
      cam.inputs.clear(); cam.minZ = 1; cam.maxZ = 8000;
      scene.activeCamera = cam;
      scene.onBeforeRenderObservable.add(frame);
      preset('perspective', points); frame(); highlight(); mode(false, speed);
    },
    leave() {
      if (!cam) return;
      setFree(false);
      scene.onBeforeRenderObservable.removeCallback(frame);
      scene.activeCamera = previous; scene.fogDensity = fog;
      cam.dispose(); cam = null; box?.dispose(false, true); box = null;
      bands.forEach((m) => m.dispose(false, true)); bands = [];
    },
    preset, highlight, setFree, toggleFree: () => setFree(!free),
    setSpeed(v) { speed = v; },
    tool(t) { tool = t; },
    zoom(k) { orbit.r = clamp(orbit.r * k, 15, 3000); },
    focus() { const s = stands()[selected()]; if (s) { setFree(false); orbit.t.set(...s.position); orbit.r = 90; orbit.b = 1.1; } },
    mode: () => (free ? 'Free camera' : 'Orbit'),
    position: () => cam?.position.asArray(),
  };
}
