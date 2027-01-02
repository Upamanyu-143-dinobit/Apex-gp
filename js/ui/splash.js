// Publisher intro. A classic script so it starts before the engine downloads.
// Plays once per page load. The video path is data-src on #splash in index.html.
(() => {
  const root = document.getElementById('splash');
  if (!root) return;
  const video = root.querySelector('video'), button = root.querySelector('button');
  const STALL = 20000; // give up only after this long with no progress at all
  let done = false, watchdog;

  const alive = () => {
    clearTimeout(watchdog);
    if (!done && !document.hidden) watchdog = setTimeout(() => finish('stalled'), STALL);
  };
  function finish(reason) {
    if (done) return;
    done = true;
    clearTimeout(watchdog);
    if (reason) console.warn(`Intro skipped: ${reason}.`);
    root.classList.add('out'); // fades over whatever is ready: loading screen or menu
    setTimeout(() => {
      video.pause(); video.removeAttribute('src'); video.load(); // release the decoder and buffer
      root.remove();
      removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVisible);
    }, 600);
  }
  const ask = (text) => { button.textContent = text; button.hidden = false; };

  // With sound first; muted if the browser refuses; a tap if it refuses that too.
  function play() {
    if (done) return;
    video.play().then(() => { if (!video.muted) button.hidden = true; }).catch((e) => {
      if (done || e.name !== 'NotAllowedError') return;
      if (!video.muted) { video.muted = true; ask('Tap for sound'); play(); }
      else { clearTimeout(watchdog); ask('Tap to play'); }
    });
  }
  function gesture() {
    if (done || button.hidden) return;
    video.muted = false; button.hidden = true; alive(); play();
  }
  // Keys must not reach the menu hidden behind the intro. Browser shortcuts still work.
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key !== 'Escape') gesture();
  }
  const onVisible = () => { alive(); if (!document.hidden && button.hidden) play(); };

  addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', onVisible);
  root.addEventListener('click', gesture);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  video.addEventListener('ended', () => finish());
  video.addEventListener('error', () => finish('the video is missing or cannot be decoded'));
  for (const type of ['progress', 'timeupdate', 'loadeddata', 'playing']) video.addEventListener(type, alive);
  video.disablePictureInPicture = true;
  video.src = root.dataset.src;
  alive(); play();
})();
