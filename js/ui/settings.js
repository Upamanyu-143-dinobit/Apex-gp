// Settings screen: category tabs, value readouts and reset. The controls themselves keep their own listeners.
export function createSettings({ saved, emit, apply, save }) {
  const $ = (id) => document.getElementById(id);
  const root = document.querySelector('.settings');
  const tabs = [...root.querySelectorAll('[role=tab]')];
  const current = () => root.querySelector('.panel:not([hidden])');
  let defaults = {};

  const percent = (v) => `${Math.round(v * 100)}%`;
  const FORMAT = { volMaster: percent, volEngine: percent, volEffects: percent, volAmbience: percent, sensitivity: percent,
    distance: (v) => `${v.toFixed(1)} m`, height: (v) => `${v.toFixed(1)} m` };
  function paint() {
    for (const input of root.querySelectorAll('input[type=range]')) {
      const v = Number(input.value);
      input.style.setProperty('--fill', percent((v - input.min) / (input.max - input.min)));
      input.nextElementSibling.textContent = (FORMAT[input.id] || ((n) => n.toFixed(input.step.split('.')[1]?.length || 0)))(v);
    }
  }

  function select(tab) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    root.querySelector('.panels').scrollTop = 0;
    disarm();
  }
  tabs.forEach((t) => t.addEventListener('click', () => select(t)));
  root.querySelector('[role=tablist]').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length];
    select(next); next.focus();
  });

  function reset(scope) {
    if (scope.querySelector('#gradeReset')) $('gradeReset').click(); // grading and LUT
    const values = { ...defaults, sun: $('sun').dataset.default ?? defaults.sun };
    for (const el of scope.querySelectorAll('input, select')) {
      const v = values[el.id];
      if (v === undefined || el.disabled && el.id === 'aiLevel') continue;
      const key = el.type === 'checkbox' ? 'checked' : 'value';
      if (String(el[key]) === String(v)) continue;
      el[key] = v;
      emit(el.id);
    }
    apply(); paint(); save();
  }
  // Reset buttons ask for a second press.
  let armed = null, timer;
  function disarm() {
    clearTimeout(timer);
    if (armed) armed.button.textContent = armed.label;
    armed = null;
  }
  for (const [id, scope] of [['resetTab', current], ['resetAll', () => root]]) {
    $(id).addEventListener('click', () => {
      const button = $(id);
      if (armed?.button === button) { disarm(); reset(scope()); return; }
      disarm();
      armed = { button, label: button.textContent };
      button.textContent = 'Press again to reset';
      timer = setTimeout(disarm, 3000);
    });
  }

  for (const type of ['input', 'change']) root.addEventListener(type, () => { paint(); save(); });
  $('gradeReset').addEventListener('click', () => { paint(); save(); });

  return {
    captureDefaults() {
      for (const id of [...saved, 'sun']) {
        const el = $(id);
        if (root.contains(el)) defaults[id] = el.type === 'checkbox' ? el.checked : el.value;
      }
    },
    refresh(paused) {
      // A new difficulty rebuilds the grid, so it cannot change during a paused session.
      $('aiLevel').disabled = paused;
      $('levelNote').textContent = paused ? 'Return to the main menu to change difficulty.' : '';
      disarm(); paint();
    },
  };
}
