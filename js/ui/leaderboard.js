// Broadcast-style timing tower. Display only: reads the race core, never changes it.
const FLAGS = { yellow: ['Yellow flag', 'Track hazard'], vsc: ['Virtual safety car', 'Reduce speed'], sc: ['Safety car', 'No overtaking'], red: ['Red flag', 'Race suspended'] };
const lapTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`;
const code = (name) => name.slice(0, 3).toUpperCase();
const el = (tag, className, parent) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent?.appendChild(node);
  return node;
};
const write = (node, value) => { if (node.textContent !== value) node.textContent = value; };

export function createLeaderboard(host) {
  let view = null, owner = null, rows = new Map(), trace = [];

  function reset() { host.textContent = ''; view = owner = null; rows = new Map(); trace = []; }

  function create(race) {
    reset();
    owner = race;
    const root = el('section', 'tower', host);
    root.setAttribute('aria-label', 'Race leaderboard');
    const brand = el('header', 'tower-brand', root);
    brand.innerHTML = '<b>APEX<i>GP</i></b>';
    view = { root, lap: el('div', 'tower-lap', root), flag: el('div', 'tower-flag', root), list: el('ol', '', root) };
    view.flagTitle = el('b', '', view.flag);
    view.flagNote = el('small', '', view.flag);
  }

  function row(car, team) {
    const li = el('li', car.ai ? 'enter' : 'enter you', view.list);
    const item = { li, pos: el('span', 'pos', li), team: el('span', 'team', li), name: el('span', 'code', li), gap: el('span', 'gap', li), mark: el('span', 'mark', li), rank: null, move: 0, until: 0 };
    item.team.style.setProperty('--team', team?.color || '#9aa1ad');
    if (team?.logo) {
      const img = el('img', '', item.team);
      img.src = team.logo; img.alt = team.name; img.onerror = () => img.remove();
      item.team.style.setProperty('--logo-bg', team.logoBg || 'transparent');
    }
    item.name.textContent = code(car.name);
    li.title = team ? `${car.name}, ${team.name}` : car.name;
    return item;
  }

  // Time since the front of the field passed this car's distance.
  function behind(race, car) {
    if (!trace.length || car.dist < trace[0][0]) return null;
    let lo = 0, hi = trace.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (trace[mid][0] < car.dist) lo = mid + 1; else hi = mid;
    }
    const b = trace[lo], a = trace[Math.max(0, lo - 1)];
    const at = b[0] > a[0] ? a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (car.dist - a[0]) / (b[0] - a[0]))) : b[1];
    return Math.max(0, race.time - at);
  }

  // Call every frame so gaps stay accurate.
  function sample(race) {
    if (race !== owner || race.quali || race.countdown > 0) return;
    let front = -Infinity;
    for (const c of race.cars) front = Math.max(front, c.dist);
    if (!trace.length || front >= trace[trace.length - 1][0] + 2) trace.push([front, race.time]);
  }

  function gap(race, car, leader, i) {
    if (race.quali) {
      if (!car.best) return 'No time';
      return i ? `+${(car.best - leader.best).toFixed(3)}` : lapTime(car.best);
    }
    if (car.finished) {
      const total = car.finished + car.penalty;
      return i ? `+${(total - leader.finished - leader.penalty).toFixed(1)}` : lapTime(total);
    }
    if (race.countdown > 0) return i ? '' : 'Grid';
    if (!i) return 'Leader';
    if (!leader.finished && leader.dist - car.dist >= race.length) {
      const laps = Math.floor((leader.dist - car.dist) / race.length);
      return `+${laps} lap${laps > 1 ? 's' : ''}`;
    }
    const seconds = behind(race, car);
    return seconds === null ? '' : `+${seconds.toFixed(1)}`;
  }

  function render(race, teams = new Map()) {
    if (race !== owner || !view?.root.isConnected) create(race);
    const order = race.standings(), leader = order[0], now = race.time;
    if (race.quali) {
      const left = Math.max(0, race.quali - race.time);
      write(view.lap, `Qualifying ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`);
    } else write(view.lap, `Lap ${race.lapOf(race.you)} / ${race.laps}`);

    const flag = race.over && !race.quali ? 'finish' : race.control.flag;
    const [title, note] = FLAGS[flag] || (flag === 'finish' ? ['Chequered flag', 'Race complete'] : race.quali && race.you.invalid ? ['Lap invalid', 'Track limits'] : ['', '']);
    view.flag.hidden = !title;
    view.flag.dataset.flag = title ? (FLAGS[flag] || flag === 'finish' ? flag : 'invalid') : '';
    write(view.flagTitle, title);
    write(view.flagNote, note);

    const fastest = Math.min(...race.cars.map((c) => c.best || Infinity));
    order.forEach((car, i) => {
      let item = rows.get(car.name);
      if (!item) { item = row(car, teams.get(car.name)); rows.set(car.name, item); }
      // Arrows only for real racing moves, not the grid or qualifying shuffles.
      if (item.rank !== null && item.rank !== i && race.countdown <= 0 && !race.quali) { item.move = Math.sign(item.rank - i); item.until = now + 3; }
      if (item.rank !== i) {
        item.li.style.setProperty('--i', i);
        item.li.classList.toggle('climbing', item.rank !== null && i < item.rank);
        item.rank = i;
      }
      const moved = now < item.until ? item.move : 0;
      write(item.pos, moved ? (moved > 0 ? '▲' : '▼') : String(i + 1));
      item.pos.className = `pos${moved ? (moved > 0 ? ' up' : ' down') : i ? '' : ' first'}`;
      item.pos.setAttribute('aria-label', `Position ${i + 1}`);
      write(item.gap, gap(race, car, leader, i));
      const mark = car.finished && !race.quali ? 'flag' : car.penalty ? 'penalty' : !race.quali && car.best && car.best === fastest ? 'fastest' : '';
      item.mark.className = `mark ${mark}`;
      write(item.mark, mark === 'penalty' ? `+${car.penalty}` : '');
      item.mark.title = { flag: 'Finished', penalty: 'Time penalty', fastest: 'Fastest lap' }[mark] || '';
    });
    view.list.style.setProperty('--rows', order.length);
    fit(order.indexOf(race.you), order.length);
  }

  // Sits under the info card and shrinks to the free height; on short screens it shows the leader and the cars around you.
  function fit(you, count) {
    const box = host.parentElement, root = view.root;
    const info = document.querySelector('.hud .info')?.getBoundingClientRect();
    const top = Math.round(info?.height ? info.bottom + 8 : 52);
    box.style.top = `${top}px`;
    let bottom = innerHeight - 8;
    const width = root.offsetWidth + 16;
    for (const other of document.querySelectorAll('.pad.left, .dash .cluster')) {
      const r = other.getBoundingClientRect();
      if (r.height && r.left < width && r.top > top) bottom = Math.min(bottom, r.top - 8);
    }
    const button = document.getElementById('restart')?.offsetHeight || 0;
    const room = bottom - top - button - 4;
    const line = parseFloat(getComputedStyle(root).getPropertyValue('--row')) || 22;
    // Heights are worked out from the row count, because the list itself animates.
    const chrome = () => root.offsetHeight - root.querySelector('ol').offsetHeight;
    root.classList.remove('compact');
    const compact = room / (chrome() + count * line) < 0.8;
    root.classList.toggle('compact', compact);
    const shown = new Set();
    const row = parseFloat(getComputedStyle(root).getPropertyValue('--row')) || 20;
    if (compact) {
      const size = Math.max(3, Math.min(count, Math.floor((room / 0.85 - chrome()) / row)));
      shown.add(0);
      for (let d = 0; shown.size < size && d < count; d++) for (const i of [you - d, you + d]) if (i >= 0 && i < count && shown.size < size) shown.add(i);
    }
    const slots = [...shown].sort((a, b) => a - b);
    for (const item of rows.values()) {
      const slot = compact ? slots.indexOf(item.rank) : item.rank;
      item.li.hidden = slot < 0;
      if (slot >= 0) item.li.style.setProperty('--i', slot);
    }
    view.list.style.setProperty('--rows', compact ? slots.length : count);
    const height = chrome() + (compact ? slots.length : count) * row;
    const scale = Math.max(0.6, Math.min(1, room / height));
    box.style.setProperty('--tower', scale.toFixed(3));
  }

  return { render, sample, reset, message: (text) => { reset(); host.textContent = text; } };
}
