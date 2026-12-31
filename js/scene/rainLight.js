// F1 rear rain light: small lens, time-based 4 Hz flash (same rate at any FPS).
const B = window.BABYLON;

export function addRainLight(scene, root, lens) {
  const m = lens.material;
  m.albedoColor = new B.Color3(0.12, 0, 0);
  m.fogEnabled = false; // stays readable in rain and fog
  const tick = scene.onBeforeRenderObservable.add(() => {
    m.emissiveColor.set((performance.now() % 250) < 125 ? 3 : 0.12, 0, 0);
  });
  root.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(tick));
}
