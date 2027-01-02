// One loading overlay for the whole game. Tasks are counted; it hides when all are done and the scene can draw.
const el = document.getElementById('loading'), $ = (s) => el.querySelector(s);
const TIPS = ['Brake in a straight line, then turn in.', 'Press C or Camera to change your view.', 'E deploys ERS. Q changes the energy mode.', 'F opens DRS when the rules allow it.', 'Escape pauses the session.'];
const tasks = new Set();
let ready = async () => {}, shownAt = performance.now(), timer, tips, tip = 0, blocked = [], failed = false;
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

function paint() {
  const all = [...tasks], p = all.find((t) => t.total);
  $('h2').textContent = (p || all.at(-1))?.message || $('h2').textContent;
  $('progress').hidden = $('small').hidden = !p;
  if (p) { $('progress').max = p.total; $('progress').value = p.done; $('small').textContent = `Step ${p.done} of ${p.total}`; }
}
function show() {
  clearTimeout(timer);
  if (el.hidden || el.classList.contains('out')) shownAt = performance.now();
  el.hidden = false; el.classList.remove('out');
  if (!blocked.length) {
    blocked = [...document.body.children].filter((n) => n !== el && n.id !== 'splash' && !n.inert && n.tagName !== 'SCRIPT');
    blocked.forEach((n) => { n.inert = true; });
    dispatchEvent(new Event('blur')); // release held driving controls
  }
  tips ||= setInterval(() => { $('p').textContent = TIPS[++tip % TIPS.length]; }, 3500);
}
function hide() {
  clearInterval(tips); tips = null;
  blocked.forEach((n) => { n.inert = false; }); blocked = [];
  el.classList.add('out');
  timer = setTimeout(() => { el.hidden = true; }, 250);
}
async function settle() {
  await ready().catch((e) => console.warn(e));
  if (tasks.size || failed) return;
  // Stay up briefly so it never flashes, and long enough for a follow-on task to join.
  timer = setTimeout(() => { if (!tasks.size && !failed) hide(); }, Math.max(80, 450 - (performance.now() - shownAt)));
}
function fail(message, retry, restore) {
  failed = true; show();
  el.classList.add('error');
  $('h2').textContent = `${message} failed`;
  const button = (label, act) => Object.assign(document.createElement('button'), { textContent: label, onclick: () => { failed = false; el.classList.remove('error'); $('nav').replaceChildren(); hide(); act?.(); } });
  $('nav').replaceChildren(...[retry && button('Try again', retry), restore && button('Restore last circuit', restore), button('Close', null)].filter(Boolean));
  $('nav button').focus();
}

// Capture phase, registered first: no shortcut reaches the game while loading.
for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => {
  if (!el.hidden && !el.classList.contains('out') && !failed && e.code !== 'F5') e.stopImmediatePropagation();
}, true);

export const loading = {
  get busy() { return !el.hidden && !el.classList.contains('out'); },
  setReady(fn) { ready = fn; },
  dismiss: hide,
  // Paints the overlay first, then runs work(progress). Rejects if the work fails.
  async run(message, work, { retry, restore, timeout = 60000 } = {}) {
    const task = { message, done: 0, total: 0 };
    tasks.add(task); show(); paint();
    let limit;
    try {
      await frame();
      return await Promise.race([
        work((done, total) => { Object.assign(task, { done, total }); paint(); return frame(); }),
        new Promise((_, no) => { limit = setTimeout(() => no(new Error('Timed out')), timeout); }),
      ]);
    } catch (err) {
      console.error(err);
      fail(message, retry, restore);
      throw err;
    } finally {
      clearTimeout(limit); tasks.delete(task);
      if (tasks.size) paint(); else if (!failed) settle();
    }
  },
};
