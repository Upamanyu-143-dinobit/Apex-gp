// Keyboard and on-screen buttons feed one shared set of controls.
const KEYS = {
  KeyW: 'throttle', ArrowUp: 'throttle', KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake',
};

// Acts on press, so a second finger works while another holds a pedal (no click fires then).
// click is kept only for keyboard activation (detail 0), so nothing fires twice.
export function onPress(el, action) {
  el.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); action(); } });
  el.addEventListener('click', (e) => { if (e.detail === 0) action(); });
}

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
  const body = document.body;
  const clear = () => {
    keys.clear(); touches.clear();
    for (const b of document.querySelectorAll('.held')) b.classList.remove('held');
  };
  for (const type of ['blur', 'pagehide', 'orientationchange']) addEventListener(type, clear);
  for (const type of ['visibilitychange', 'fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, clear);
  new MutationObserver(() => { if (/\b(menu|replaying|no-touch)\b/.test(body.className)) clear(); })
    .observe(body, { attributes: true, attributeFilter: ['class'] });

  // Large touch controls only on touch hardware, or once a finger is actually used.
  if (matchMedia('(pointer: coarse)').matches) body.classList.add('touchdev');
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || body.classList.contains('touchdev')) return;
    body.classList.add('touchdev'); dispatchEvent(new Event('resize'));
  }, true);

  // Standard-mapping gamepad, polled once per frame. Buttons act on the press edge.
  const PAD = { 1: actions.mode, 2: actions.ers, 3: actions.drs, 5: actions.camera, 8: actions.reset,
    9: () => document.getElementById('pause').click() };
  let was = [];
  const gamepad = () => {
    const pad = document.hasFocus() && [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) { was = []; return null; }
    const down = pad.buttons.map((b) => b.pressed), before = was;
    was = down;
    for (const i in PAD) if (down[i] && !before[i]) PAD[i]();
    const x = pad.axes[0] || 0;
    return {
      throttle: pad.buttons[7]?.value > 0.15, brake: pad.buttons[6]?.value > 0.15, handbrake: !!down[0],
      steer: down[15] - down[14] || (Math.abs(x) > 0.12 ? (x - Math.sign(x) * 0.12) / 0.88 : 0),
    };
  };

  for (const button of document.querySelectorAll('[data-control]')) {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, button.dataset.control);
      button.classList.add('held');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (e) => { touches.delete(e.pointerId); button.classList.remove('held'); });
    }
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  onPress(document.getElementById('reset'), actions.reset);
  onPress(document.getElementById('camera'), actions.camera);

  return function read() {
    const held = new Set(touches.values());
    for (const code of keys) held.add(KEYS[code]);
    input.throttle = held.has('throttle');
    input.brake = held.has('brake');
    input.handbrake = held.has('handbrake');
    input.steer = held.has('right') - held.has('left');
    const g = gamepad();
    if (g) {
      input.throttle ||= g.throttle;
      input.brake ||= g.brake;
      input.handbrake ||= g.handbrake;
      input.steer ||= g.steer;
    }
    return input;
  };
}
