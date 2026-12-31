// Fullscreen on Play / Start, with toggle buttons. A refusal never blocks the launch.
const LAUNCH = '#drive, #start, #qualiBtn, #toRace';
const page = document.documentElement;
const request = page.requestFullscreen || page.webkitRequestFullscreen;
const current = () => document.fullscreenElement || document.webkitFullscreenElement;
let pending = false;

async function enter() {
  if (!request || current() || pending) return;
  pending = true;
  try { await request.call(page, { navigationUI: 'hide' }); } catch { /* denied: carry on in the window */ }
  pending = false;
}
const exit = () => (document.exitFullscreen || document.webkitExitFullscreen).call(document);

if (request) {
  // Capture phase, so the request is made inside the player's own click.
  addEventListener('click', (e) => { if (e.target.closest(LAUNCH)) enter(); }, true);
  const buttons = [document.querySelector('.actions'), document.getElementById('fsSlot')].map((parent) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'fsBtn', textContent: 'Fullscreen' });
    b.addEventListener('click', () => { if (current()) exit(); else enter(); b.blur(); });
    parent.prepend(b);
    return b;
  });
  document.getElementById('fsRow').hidden = false;
  // Only relabel and resize here: never re-enter after the player has left.
  const changed = () => {
    buttons.forEach((b) => { b.textContent = current() ? 'Exit fullscreen' : 'Fullscreen'; });
    requestAnimationFrame(() => dispatchEvent(new Event('resize'))); // renderer, camera and HUD refit
  };
  document.addEventListener('fullscreenchange', changed);
  document.addEventListener('webkitfullscreenchange', changed);
}
// Also refit if the canvas changes size without a window resize.
const canvas = document.getElementById('game');
let size = '';
new ResizeObserver(() => {
  const next = `${canvas.clientWidth}x${canvas.clientHeight}`;
  if (size && next !== size) dispatchEvent(new Event('resize'));
  size = next;
}).observe(canvas);
