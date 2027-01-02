// Speed blur for AA RealX. Blur comes only from travel speed, never from camera shake or rotation,
// and cars are masked out. There is no frame history, so nothing to reset on a camera change.
const B = window.BABYLON;
const SHUTTER = 1 / 90; // seconds of travel smeared: the same at any frame rate
let subjects = () => [];
export const keepSharp = (get) => { subjects = get; };

B.Effect.ShadersStore.apexSpeedBlurFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler, maskSampler;
uniform mat4 viewProj, invViewProj;
uniform vec3 eye, travel;
uniform float ground;
uniform vec2 texel;
float car(vec2 uv) { // grown by a texel or two so edges stay crisp
  vec2 o = texel * 1.5;
  return max(texture2D(maskSampler, uv).r, max(max(texture2D(maskSampler, uv + o).r, texture2D(maskSampler, uv - o).r),
    max(texture2D(maskSampler, uv + vec2(o.x, -o.y)).r, texture2D(maskSampler, uv + vec2(-o.x, o.y)).r)));
}
void main() {
  vec4 colour = texture2D(textureSampler, vUV);
  gl_FragColor = colour;
  if (car(vUV) > 0.5) return;
  // Assume the scenery is the ground plane, or 80 m away above the horizon. No depth pass needed.
  vec4 far = invViewProj * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);
  vec3 ray = normalize(far.xyz / far.w - eye);
  float d = ray.y < -0.001 ? clamp((ground - eye.y) / ray.y, 0.0, 80.0) : 80.0;
  vec4 was = viewProj * vec4(eye + ray * d + travel, 1.0);
  if (was.w < 0.1) return;
  vec2 v = vUV - (was.xy / was.w * 0.5 + 0.5);
  float len = length(v);
  if (len < 0.001) return;
  v *= min(len, 0.03) / len;
  vec3 sum = colour.rgb;
  float total = 1.0;
  for (int i = 0; i < 10; i++) {
    vec2 uv = vUV + v * ((float(i) + 0.5) / 10.0 - 0.5);
    float w = 1.0 - car(uv); // never drag car colour onto the road
    sum += texture2D(textureSampler, uv).rgb * w;
    total += w;
  }
  gl_FragColor = vec4(sum / total, colour.a);
}`;

export function createSpeedBlur(scene, camera) {
  const engine = scene.getEngine();
  const mask = new B.RenderTargetTexture('carMask', { ratio: 0.5 }, scene, false);
  mask.clearColor = new B.Color4(0, 0, 0, 0);
  mask.activeCamera = camera;
  const white = new B.StandardMaterial('carMaskMat', scene);
  white.emissiveColor = B.Color3.White();
  white.disableLighting = true; white.fogEnabled = false; white.backFaceCulling = false;

  const last = camera.position.clone(), velocity = B.Vector3.Zero(), step = B.Vector3.Zero();
  const travel = B.Vector3.Zero(), inverse = new B.Matrix();
  let ground = 0, on = false, fresh = true;
  const listed = new Set();

  const observer = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
    if (scene.activeCamera !== camera || dt <= 0) { fresh = true; velocity.setAll(0); travel.setAll(0); }
    else {
      camera.globalPosition.subtractToRef(last, step).scaleInPlace(1 / dt);
      if (fresh || step.length() > 140) velocity.setAll(0); // first frame or a camera cut
      else B.Vector3.LerpToRef(velocity, step, 1 - Math.exp(-7 * dt), velocity);
      fresh = false;
    }
    last.copyFrom(camera.globalPosition);
    const speed = velocity.length(), k = Math.max(0, Math.min(1, (speed - 12) / 68));
    velocity.scaleToRef(SHUTTER * k * k * (3 - 2 * k), travel);
    const roots = subjects().filter(Boolean);
    ground = roots[0]?.position.y ?? 0;

    if (k > 0) {
      const meshes = roots.filter((r) => r.isEnabled()).flatMap((r) => r.getChildMeshes(false))
        .filter((m) => m.isEnabled() && m.isVisible && m.name !== 'contactPatch');
      for (const m of meshes) if (!listed.has(m)) { mask.setMaterialForRendering(m, white); listed.add(m); }
      mask.renderList = meshes;
    }
    if (on !== k > 0) {
      on = k > 0;
      if (on) scene.customRenderTargets.push(mask);
      else scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(mask), 1);
    }
  });

  const pass = new B.PostProcess('rxBlur', 'apexSpeedBlur', ['viewProj', 'invViewProj', 'eye', 'travel', 'ground', 'texel'], ['maskSampler'], 1, camera);
  pass.onApply = (effect) => {
    scene.getTransformMatrix().invertToRef(inverse);
    effect.setMatrix('viewProj', scene.getTransformMatrix());
    effect.setMatrix('invViewProj', inverse);
    effect.setVector3('eye', camera.globalPosition);
    effect.setVector3('travel', travel);
    effect.setFloat('ground', ground);
    effect.setFloat2('texel', 1 / mask.getSize().width, 1 / mask.getSize().height);
    effect.setTexture('maskSampler', mask);
  };

  return {
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      if (on) scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(mask), 1);
      pass.dispose(camera); mask.dispose(); white.dispose();
    },
  };
}
