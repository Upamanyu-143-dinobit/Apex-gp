// Transitions for the car selection screen. Only opacity and transform are animated, which the
// browser keeps running even while JavaScript is busy, so a slow step never shows a frozen fade.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const frame = () => new Promise((r) => requestAnimationFrame(r));

export function createStage() {
  const veil = document.createElement('div'), spinner = document.createElement('div');
  veil.className = 'stageVeil'; veil.setAttribute('aria-hidden', 'true');
  spinner.className = 'stageSpinner'; spinner.setAttribute('role', 'status'); spinner.hidden = true;
  spinner.innerHTML = '<i></i><span>Loading car</span>';
  document.getElementById('menu').before(veil);
  document.body.append(spinner);
  let fade = null, seq = 0, running = Promise.resolve();

  function to(opacity, ms) {
    const from = getComputedStyle(veil).opacity;
    fade?.cancel();
    veil.style.opacity = opacity;
    fade = veil.animate([{ opacity: from }, { opacity }], { duration: reduced() ? 1 : ms, easing: 'ease-in-out' });
    return fade.finished.catch(() => {});
  }

  // Waits until the car's shaders and textures are usable (4 s cap), so it never appears in pieces.
  async function drawable(meshes) {
    const end = performance.now() + 4000;
    do { await frame(); } while (performance.now() < end && !meshes().every((m) => !m.isEnabled() || m.isReady(true)));
    await frame();
  }

  return {
    get covered() { return veil.style.opacity === '1'; },
    // Covers the 3D view, runs work, and reveals once the car is drawable. The latest call wins.
    async swap(work, meshes, reveal) {
      const mine = ++seq;
      const wait = setTimeout(() => { spinner.hidden = false; }, 300);
      try {
        veil.classList.remove('full');
        to(1, 160);
        // Every request runs, in order (a livery change may depend on the car load before it),
        // and only once the newest fade has finished.
        await (running = running.catch(() => {}).then(async () => {
          while (fade?.playState === 'running') await fade.finished.catch(() => {});
          await frame(); // let the covered frame reach the screen before any heavy work
          await work();
        }));
        if (mine !== seq) return;
        await drawable(meshes);
        if (mine !== seq) return;
        reveal?.();
        to(0, 340);
      } catch (err) {
        if (mine === seq) to(0, 200);
        throw err;
      } finally {
        clearTimeout(wait);
        if (mine === seq) spinner.hidden = true;
      }
    },
    // Fades the whole screen out, ahead of leaving.
    out() { seq++; spinner.hidden = true; veil.classList.add('full'); return to(1, 180); },
    // Starts covered and fades in once the new view is drawable.
    async enter(meshes, ms = 420) {
      const mine = ++seq;
      spinner.hidden = true;
      fade?.cancel();
      veil.style.opacity = 1;
      await drawable(meshes);
      if (mine === seq) to(0, ms);
    },
  };
}
