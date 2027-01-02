// Right-hand car status panel: damage zones and tyre compound. Display only.
// The game has one value per damage part (not per corner) and no tyre wear or temperature.
import { PARTS } from '../damage/model.js';

const wheel = (x, y) => `<rect x="${x}" y="${y}" width="24" height="40" rx="5"/>`;
const mirror = (d) => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 240 0)"/>`;
const ZONES = {
  chassis: mirror('M101 112 L88 128 L89 142 L108 130 L110 112 Z') + mirror('M91 148 L107 146 L103 172 L105 192 L113 206 L112 216 L95 214 L89 184 Z'),
  steering: '<path d="M116 40 h8 v84 h-8 Z"/>',
  frontWing: mirror('M117 12 L92 14 L80 44 L110 40 L117 24 Z'),
  suspension: mirror('M91 60 h23 v6 h-23 Z') + mirror('M91 214 h20 v8 h-20 Z'),
  wheels: wheel(66, 42) + wheel(150, 42) + wheel(66, 192) + wheel(150, 192),
  rearWing: '<path d="M92 236 h56 v14 h-22 v7 h-12 v-7 H92 Z"/>',
};
const CORNERS = [['FL', 2, 44], ['FR', 190, 44], ['RL', 2, 194], ['RR', 190, 194]];
const SHORT = { Slick: 'SLK', Intermediate: 'INT', Wet: 'WET' };
const level = (v) => (v <= 0 ? 'ok' : v < 0.6 ? 'light' : 'heavy');

export function createCarStatus(host) {
  host.innerHTML = `<section class="carpanel" aria-label="Car damage and tyres">
    <header><b>Car status</b><output></output></header>
    <svg viewBox="-8 0 256 266" role="img" aria-label="Damage by car zone">
      <path class="frame" d="M114 16 h12 l2 34 h-3 v10 h22 v10 h-22 v40 l8 12 l20 14 l10 22 v8 l-10 4 l-4 44 l-6 22 h-46 l-6 -22 l-4 -44 l-10 -4 v-8 l10 -22 l20 -14 l8 -12 V70 H93 V60 h22 V50 h-3 Z"/>
      ${Object.entries(ZONES).map(([k, shapes]) => `<g class="zone ok" data-part="${k}">${shapes}</g>`).join('')}
      <g class="cockpit"><path d="M120 128 l4 14 l12 10 v18 h-32 v-18 l12 -10 Z"/><rect x="112" y="150" width="16" height="24" rx="7"/></g>
      ${CORNERS.map(([id, x, y]) => `<g class="tyre" transform="translate(${x} ${y})"><rect width="48" height="26" rx="13"/><text x="24" y="17.5" class="compound"></text><text x="24" y="39">${id} wear —</text></g>`).join('')}
    </svg>
    <ul>${Object.entries(PARTS).map(([k, name]) => `<li data-part="${k}"><span>${name}</span><small></small><b></b></li>`).join('')}</ul>
    <p>Tyre wear and temperature are not simulated.</p>
  </section>`;
  const root = host.firstElementChild;
  const total = root.querySelector('output');
  const parts = Object.keys(PARTS).map((key) => ({
    key, zone: root.querySelector(`g[data-part="${key}"]`), line: root.querySelector(`li[data-part="${key}"]`), value: 0, until: 0,
  }));
  const compounds = [...root.querySelectorAll('.compound')];
  let seen = '', next = 0;

  // Sits under the camera buttons and shrinks to the height left above the touch pedals.
  function fit() {
    const box = (s) => document.querySelector(s)?.getBoundingClientRect();
    const actions = box('.hud .actions');
    const top = Math.round(actions?.height ? actions.bottom + 8 : 52);
    host.style.top = `${top}px`;
    root.style.zoom = 1;
    root.classList.remove('compact');
    const width = Math.min(root.offsetWidth, innerWidth * 0.34) + 8;
    let bottom = innerHeight - 8;
    for (const s of ['.pad.right', '.dash .cluster']) {
      const r = box(s);
      if (r?.height && r.right > innerWidth - width && r.top > top) bottom = Math.min(bottom, r.top - 8);
    }
    const room = bottom - top;
    const compact = innerWidth < 600 || room / root.offsetHeight < 0.8;
    root.classList.toggle('compact', compact);
    root.style.zoom = Math.max(0.5, Math.min(1, room / root.offsetHeight)).toFixed(3);
  }

  return function update(values, enabled, tyre) {
    const now = performance.now();
    const key = `${enabled}|${tyre}|${parts.map((p) => values[p.key])}|${parts.map((p) => p.until > now)}`;
    if (key !== seen) {
      seen = key;
      root.classList.toggle('off', !enabled);
      for (const p of parts) {
        const value = values[p.key], percent = Math.round(value * 100), added = percent - Math.round(p.value * 100);
        if (added > 0) { p.added = added; p.until = now + 5000; } else if (added < 0) p.until = 0;
        p.value = value;
        const state = enabled ? level(value) : 'none';
        p.zone.setAttribute('class', `zone ${state}`);
        p.line.className = state;
        p.line.querySelector('b').textContent = enabled ? `${percent}%` : '—';
        p.line.querySelector('small').textContent = enabled && p.until > now ? `+${p.added}` : '';
      }
      const average = parts.reduce((sum, p) => sum + values[p.key], 0) / parts.length;
      total.textContent = enabled ? `Damage ${Math.round(average * 100)}%` : 'Damage off';
      for (const c of compounds) { c.textContent = SHORT[tyre] || '—'; c.parentNode.dataset.tyre = tyre || ''; }
    }
    if (now >= next && host.getClientRects().length) { next = now + 250; fit(); }
  };
}
