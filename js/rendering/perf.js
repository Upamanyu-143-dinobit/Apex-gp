// Adaptive resolution, plus a measurement overlay (press F3).
import { QUALITY } from '../config/quality.js';
const B = window.BABYLON;

export function createPerf(engine, scene, preset) {
  const sm = new B.SceneInstrumentation(scene), em = new B.EngineInstrumentation(engine);
  sm.captureFrameTime = sm.captureRenderTime = em.captureGPUFrameTime = true;
  const box = document.body.appendChild(document.createElement('pre'));
  box.style.cssText = 'position:fixed;left:8px;top:40%;z-index:99;background:#000b;color:#fff;padding:8px;font:12px monospace;pointer-events:none';
  box.hidden = true;
  addEventListener('keydown', (e) => { if (e.key === 'F3') { e.preventDefault(); box.hidden = !box.hidden; } });
  let last = performance.now(), sum = 0, frames = 0, spikes = 0, good = 0, scale = 1, name = '', pending = 0;

  const frame = () => {
    const now = performance.now(), ms = now - last;
    last = now;
    if (ms > 250) return; // tab switch or loading
    sum += ms; frames++;
    if (ms > 33) spikes++;
    if (sum < 2000) return;
    const avg = sum / frames, auto = document.getElementById('autoRes').checked;
    const before = scale, changed = name !== preset();
    if (changed || !auto) { name = preset(); scale = 1; good = 0; }
    else if (avg > 20) { scale = Math.max(0.6, scale - 0.1); good = 0; }
    else if (avg < 17.5) { if (++good >= 4) { scale = Math.min(1, scale + 0.05); good = 0; } }
    else good = 0;
    if (scale !== before || changed) pending = (1 / (Math.min(devicePixelRatio || 1, QUALITY[name].pixelRatio) * scale));
    if (!box.hidden) {
      const gpu = em.gpuFrameTimeCounter.lastSecAverage;
      box.textContent = [`FPS ${(1000 / avg).toFixed(1)}  frame ${avg.toFixed(1)} ms`,
        `scene CPU ${sm.frameTimeCounter.lastSecAverage.toFixed(1)} ms  render ${sm.renderTimeCounter.lastSecAverage.toFixed(1)} ms`,
        `GPU ${gpu > 0 ? (gpu / 1e6).toFixed(1) + ' ms' : 'n/a'}`,
        `draws ${sm.drawCallsCounter.current}  meshes ${scene.getActiveMeshes().length}  particles ${scene.getActiveParticles()}`,
        `render targets ${scene.customRenderTargets.length}  scale ${scale.toFixed(2)}`,
        `frames >33 ms: ${spikes}`,
        performance.memory ? `JS heap ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'heap n/a'].join('\n');
    }
    sum = frames = 0;
  };
  // Resizing clears the canvas, so apply it BEFORE drawing a frame, never after.
  frame.apply = () => { if (pending) { engine.setHardwareScalingLevel(pending); pending = 0; } };
  return frame;
}
