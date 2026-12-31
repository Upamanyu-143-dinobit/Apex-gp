// Event-driven render diagnostics (no GPU polling). In the console: apexDiagnostics()
const B = window.BABYLON;
const KEY = 'apex-render-log';

export function createDiagnostics(engine, onRestored) {
  let log = [];
  try { log = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* no storage */ }
  const state = { lost: false };
  function record(type, detail = '') {
    const last = log[log.length - 1];
    detail = String(detail).slice(0, 600);
    if (last?.type === type && last.detail === detail) last.count = (last.count || 1) + 1;
    else log.push({ time: new Date().toISOString(), type, detail, scale: engine.getHardwareScalingLevel(), heapMB: performance.memory && Math.round(performance.memory.usedJSHeapSize / 1048576) });
    log = log.slice(-200);
    try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* full or blocked */ }
    if (type !== 'frame-spike') console.warn('[render]', type, detail);
  }
  // Babylon calls preventDefault and rebuilds GPU resources itself. We pause, log, then re-apply settings.
  engine.onContextLostObservable.add(() => { state.lost = true; record('context-lost'); });
  engine.onContextRestoredObservable.add(() => {
    record('context-restored');
    try { onRestored(); } catch (e) { record('restore-error', e.stack || e); }
    state.lost = false;
  });
  // Shader compile/link failures and engine errors arrive through Babylon's logger.
  const previous = B.Logger.OnNewCacheEntry;
  B.Logger.OnNewCacheEntry = (entry) => { previous?.(entry); if (/error|unable|fail/i.test(entry)) record('engine', entry.replace(/<[^>]+>/g, '')); };
  addEventListener('error', (e) => record('exception', e.error?.stack || e.message));
  addEventListener('unhandledrejection', (e) => record('rejection', e.reason?.stack || e.reason));
  let last = performance.now();
  state.tick = () => {
    const now = performance.now();
    if (now - last > 250 && !document.hidden) record('frame-spike', `${Math.round((now - last) / 250) * 250} ms`);
    last = now;
  };
  state.record = record;
  window.apexDiagnostics = () => { console.table(log); return log; };
  return state;
}
