// One-line popups stacked directly above the dashboard. Inside .dash, so they follow it on any screen.
// Styles live here so a cached stylesheet can never leave the popups unstyled.
const CSS = `
#notes{display:flex;flex-direction:column;align-items:center;gap:4px;margin-bottom:4px;pointer-events:none}
#notes .note{display:flex;align-items:center;gap:8px;padding:2px 12px 2px 2px;border-radius:99px;border:1px solid var(--c);
 background:linear-gradient(90deg,color-mix(in srgb,var(--c) 45%,#0b0d12),#0b0d12e6 75%);box-shadow:0 0 10px color-mix(in srgb,var(--c) 55%,transparent);
 color:#fff;font:800 .7rem/1.2 system-ui,sans-serif;letter-spacing:.06em;white-space:nowrap;text-shadow:none;animation:noteIn .25s cubic-bezier(.2,1.4,.4,1)}
#notes .note::before{content:attr(data-icon);display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--c);color:#06080b;font-size:.7rem}
#notes .brief{animation:noteIn .25s cubic-bezier(.2,1.4,.4,1),noteOut .4s 2.1s forwards}
#notes [hidden]{display:none}
#notes button{pointer-events:auto;min-height:32px}
@keyframes noteIn{from{opacity:0;transform:translateY(8px) scale(.92)}}
@keyframes noteOut{to{opacity:0;transform:translateY(-6px)}}
.no-dash .dash{display:grid}.no-dash .dash>:not(#notes){display:none}`;
const ICONS = { '#22d3ee': '»', '#22e06b': '▲', '#ffd21f': '⚑', '#ff2d3d': '!', '#ff9f1a': '!', '#b36bff': '★' };

export function createNotify() {
  document.head.appendChild(document.createElement('style')).textContent = CSS;
  const dash = document.querySelector('.dash');
  const stack = dash.insertBefore(document.createElement('div'), dash.firstChild);
  stack.id = 'notes';
  const paint = (n, color) => { n.style.setProperty('--c', color); n.dataset.icon = ICONS[color] || 'i'; };
  const add = (color = '#22e06b') => {
    const n = stack.appendChild(document.createElement('div'));
    n.className = 'note';
    paint(n, color);
    return n;
  };
  const shown = new Map();
  return {
    // Persistent line: visible while text is non-empty.
    chip(color) {
      const n = add(color);
      n.hidden = true;
      return (text, next) => { if (next) paint(n, next); n.hidden = !text; if (text && n.textContent !== text) n.textContent = text; };
    },
    // Brief popup with a per-message cooldown; at most two at once.
    toast(text, color) {
      const now = performance.now();
      if (now - (shown.get(text) ?? -1e9) < 4000) return;
      shown.set(text, now);
      const old = stack.querySelectorAll('.brief');
      if (old.length > 1) old[0].remove();
      const n = add(color);
      n.classList.add('brief');
      n.textContent = text;
      setTimeout(() => n.remove(), 2500);
    },
    button(label, click) {
      const b = stack.appendChild(document.createElement('button'));
      b.textContent = label; b.hidden = true; b.onclick = click;
      return b;
    },
  };
}
