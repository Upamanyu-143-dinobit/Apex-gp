// Keyboard and on-screen buttons feed one shared set of controls.
const KEYS = {
  KeyW: 'throttle', ArrowUp: 'throttle', KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake',
};

export function createInput(actions) {
  const keys = new Set();
  const touches = new Map(); // pointerId -> control
  const input = { throttle: false, brake: false, handbrake: false, steer: 0 };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('menu') || document.body.classList.contains('replaying')) return;
    if (e.code === 'KeyR') actions.reset();
    if (!e.repeat) ({ KeyE: actions.ers, KeyQ: actions.mode, KeyF: actions.drs })[e.code]?.();
    if (e.code === 'KeyC') { e.preventDefault(); if (!e.repeat) actions.camera(); }
    if (KEYS[e.code]) { e.preventDefault(); e.target.blur?.(); keys.add(e.code); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); touches.clear(); });

  for (const button of document.querySelectorAll('[data-control]')) {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, button.dataset.control);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (e) => touches.delete(e.pointerId));
    }
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  document.getElementById('reset').addEventListener('click', actions.reset);
  document.getElementById('camera').addEventListener('click', actions.camera);

  return function read() {
    const held = new Set(touches.values());
    for (const code of keys) held.add(KEYS[code]);
    input.throttle = held.has('throttle');
    input.brake = held.has('brake');
    input.handbrake = held.has('handbrake');
    input.steer = held.has('right') - held.has('left');
    return input;
  };
}
