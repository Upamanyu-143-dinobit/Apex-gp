// Five-step race setup built around the existing menu controls.
import * as team from '../cars/teamCar.js';

const STEPS = [['mode', 'Mode'], ['cars', 'Team'], ['tracks', 'Circuit'], ['conditions', 'Race'], ['review', 'Grid']];

export function createWizard(scene, go) {
  const $ = (id) => document.getElementById(id), menu = $('menu'), setup = menu.querySelector('.setup');
  const panel = (name, html) => {
    const d = document.createElement('div');
    d.className = `tab ${name}`; d.innerHTML = html;
    setup.insertBefore(d, setup.querySelector('footer'));
    return d;
  };
  setup.querySelector('nav').innerHTML = STEPS.map(([id, n], i) => `<button data-tab="${id}">${i + 1}. ${n}</button>`).join('');
  const mode = panel('mode', '<div class="cards"><button type="button" data-ai="1"><b>Quick race</b><small>Race against AI rivals</small></button><button type="button" data-ai=""><b>Time trial</b><small>Just you and the clock</small></button></div>');
  const review = panel('review', '<dl></dl>');
  const teams = document.createElement('div');
  teams.className = 'cards teams';
  setup.querySelector('.tab.cars').prepend(teams);

  const pick = (box, key, value) => box.querySelectorAll('button').forEach((b) => b.classList.toggle('selected', b.dataset[key] === value));
  mode.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $('aiOn').checked = !!b.dataset.ai;
    $('aiOn').dispatchEvent(new Event('change'));
    pick(mode, 'ai', b.dataset.ai);
  });
  function fill() {
    if (teams.childElementCount) return;
    for (const def of team.teams()) {
      const box = document.createElement('div');
      box.className = 'team'; box.style.setProperty('--team', def.color);
      if (def.logo) box.append(Object.assign(new Image(), { src: `assets/cars/${def.id}/${def.logo}`, alt: '', style: `background:${def.logoBg}` }));
      box.append(Object.assign(document.createElement('b'), { textContent: def.name }),
        ...def.liveries.map((l) => Object.assign(document.createElement('button'), { type: 'button', textContent: l.name, value: `${def.id}:${l.id}` })));
      teams.append(box);
    }
  }
  const selected = () => pick(teams, 'key', `${$('car').value}:${team.chosen($('car').value) || 'default'}`);
  teams.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const [id, livery] = b.value.split(':'), same = $('car').value === id;
    try { localStorage.setItem(`apex-livery-${id}`, livery); } catch { /* not saved */ }
    const root = scene.getTransformNodeByName('carRig').getChildren((n) => n.name === 'teamCar')[0];
    if (same && root) team.repaint(root, scene, id, livery); // live, no rebuild
    else { $('car').value = id; $('car').dispatchEvent(new Event('change')); }
    go('setup', 'cars'); // updates cards, review and saved car
  });
  const foot = setup.querySelector('footer');
  foot.innerHTML = '<button type="button" data-go="home">Cancel</button><button type="button" id="prev">Back</button><button type="button" class="primary" id="next">Continue</button>';
  const start = Object.assign(document.createElement('button'), { id: 'start', className: 'primary', textContent: 'Start race' });
  foot.append(start);
  const at = () => Math.max(0, STEPS.findIndex(([id]) => id === menu.dataset.tab));
  $('prev').addEventListener('click', () => go('setup', STEPS[at() - 1][0]));
  $('next').addEventListener('click', () => go('setup', STEPS[at() + 1][0]));

  function refresh() {
    fill(); selected();
    const i = at(), text = (id) => $(id).selectedOptions[0]?.textContent || '';
    $('prev').disabled = i === 0;
    $('next').hidden = i === STEPS.length - 1;
    start.hidden = !$('next').hidden;
    pick(mode, 'ai', $('aiOn').checked ? '1' : '');
    const ai = $('aiOn').checked;
    const rows = [['Car', $('carCards').querySelector('.selected b')?.textContent], ['Circuit', $('trackName').textContent], ['Session', ai ? `${text('aiLaps')} lap race` : 'Time trial'],
      ['Rivals', ai ? `${text('aiCount')}, ${text('aiLevel')}` : 'None'], ['Weather', text('weather')], ['Tyres', text('tyre')]];
    review.firstChild.replaceChildren(...rows.flatMap(([k, v]) => [Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v || '' })]));
  }
  return { refresh, start };
}
