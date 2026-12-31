// One Babylon camera serves every view, so post-processing stays attached.
import { VIEWS, TRANSITION_SECONDS } from './cameraConfig.js';
import { MODES } from './cameraModes.js';
import { CAR } from '../vehicle/config.js';
const B = window.BABYLON;

export function createCameraManager(camera, canvas, root, motion) {
  const eye = new B.Vector3(), target = new B.Vector3();
  const fromEye = new B.Vector3(), fromTarget = new B.Vector3();
  const c = { position: root.position, motion, settings: { distance: 7, height: 2.4 },
    heading: 0, chaseHeading: 0, tvHeading: 0, ratio: 0, pitch: 0 };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let index = 0, blend = 1, time = 0, lastSpeed = motion.forward;
  const listeners = [];

  // Model-specific attachment points, read once.
  let nodes = [];
  const views = [];
  const attach = () => {
  root.computeWorldMatrix(true);
  const inverse = B.Matrix.Invert(root.getWorldMatrix());
  nodes = root.getDescendants(false);
  VIEWS.forEach((view, i) => {
    const node = nodes.find((n) => n.name === `cam_${view.id}`);
    if (!node) { views[i] = view; return; }
    node.computeWorldMatrix(true);
    const p = B.Vector3.TransformCoordinates(node.getAbsolutePosition(), inverse);
    views[i] = { ...view, eye: [p.x, p.y, p.z] };
  });
  };

  const show = (view, visible) => (view.hide || []).forEach((name) =>
    nodes.find((n) => n.name === name)?.setEnabled(visible));

  attach();

  function set(id) {
    const next = views.findIndex((v) => v.id === id);
    if (next < 0 || next === index) return;
    show(views[index], true);
    if (views[index].type === 'orbit') camera.detachControl();
    // Remember the current shot relative to the car, then blend away from it.
    fromTarget.copyFrom(camera.target).subtractInPlace(root.position);
    const r = camera.radius, sb = Math.sin(camera.beta);
    fromEye.set(r * Math.cos(camera.alpha) * sb, r * Math.cos(camera.beta), r * Math.sin(camera.alpha) * sb)
      .addInPlace(fromTarget);
    index = next;
    blend = 0;
    const view = views[index];
    show(view, false);
    c.chaseHeading = c.tvHeading = root.rotation.y;
    if (view.type === 'orbit') {
      camera.lowerRadiusLimit = 4.5;
      camera.upperRadiusLimit = 18;
      camera.upperBetaLimit = 1.5;
      camera.radius = 8;
      camera.beta = 1.3;
      camera.fov = view.fov;
      camera.attachControl(canvas, true);
    } else {
      camera.lowerRadiusLimit = camera.upperRadiusLimit = null;
      camera.upperBetaLimit = Math.PI - 0.01;
    }
    listeners.forEach((f) => f(view.id));
  }

  camera.detachControl();
  camera.lowerRadiusLimit = camera.upperRadiusLimit = null;
  camera.upperBetaLimit = Math.PI - 0.01;

  return {
    views,
    refreshAttachments() { attach(); show(views[index], false); },
    settings: c.settings,
    set,
    next() { set(views[(index + 1) % views.length].id); },
    onChange(f) { listeners.push(f); },
    reset() {
      c.chaseHeading = c.tvHeading = root.rotation.y;
      c.pitch = lastSpeed = 0;
      blend = 1;
    },
    update(dt) {
      const view = views[index];
      if (view.type === 'orbit') { camera.target.set(root.position.x, root.position.y + 0.5, root.position.z); return; }
      time += dt;
      c.heading = root.rotation.y;
      c.tilt = root.rotation.x;
      c.ratio = Math.min(1, Math.abs(motion.forward) / CAR.maxSpeed);
      const accel = dt > 0 ? (motion.forward - lastSpeed) / dt : 0;
      lastSpeed = motion.forward;
      const lean = Math.max(-0.018, Math.min(0.012, accel * 0.0006));
      c.pitch += (lean - c.pitch) * (1 - Math.exp(-8 * dt));

      MODES[view.type](view, c, eye, target, dt);
      if (!calm) { // road vibration grows with speed
        const shake = view.shake * c.ratio * c.ratio;
        eye.y += shake * (Math.sin(time * 47) + 0.5 * Math.sin(time * 83));
        target.y += shake * 2 * Math.sin(time * 31);
      }
      if (blend < 1) {
        blend = Math.min(1, blend + dt / TRANSITION_SECONDS);
        const k = blend * blend * (3 - 2 * blend);
        const p = root.position;
        eye.set(p.x + fromEye.x + (eye.x - p.x - fromEye.x) * k,
          p.y + fromEye.y + (eye.y - p.y - fromEye.y) * k + Math.sin(Math.PI * k) * 0.6,
          p.z + fromEye.z + (eye.z - p.z - fromEye.z) * k);
        target.set(p.x + fromTarget.x + (target.x - p.x - fromTarget.x) * k,
          p.y + fromTarget.y + (target.y - p.y - fromTarget.y) * k,
          p.z + fromTarget.z + (target.z - p.z - fromTarget.z) * k);
      }
      const x = eye.x - target.x, y = eye.y - target.y, z = eye.z - target.z;
      const radius = Math.hypot(x, y, z);
      camera.target.copyFrom(target);
      camera.alpha = Math.atan2(z, x);
      camera.beta = Math.acos(y / radius);
      camera.radius = radius;
      camera.fov += (view.fov + view.boost * c.ratio - camera.fov) * (1 - Math.exp(-8 * dt));
    },
  };
}
