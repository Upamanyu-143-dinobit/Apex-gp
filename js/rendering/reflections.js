// Planar reflections: the scene is rendered again from a camera mirrored in the road plane.
import { vertex, fragment } from './reflectionShader.js';
const B = window.BABYLON;
const SETTINGS = { low: null, performance: null, medium: { ratio: 0.25, refresh: 1, range: 160 }, high: { ratio: 0.35, refresh: 1, range: 240 }, ultra: { ratio: 0.6, refresh: 1, range: 1e9 } };
// Never mirrored: the road layers themselves, the ground under the plane, and tiny clutter.
const SKIP = /^(road|reflection|park|ground|verge|puddle|contactPatch|shade|soil|clump|tuft|groove)/;

export function createReflections(scene, camera, car, weather) {
  let mirror = null, layer = null, material = null, road = null, quality = '', wait = 0, time = 0, flat = true;
  const up = new B.Vector3(), tilt = new B.Matrix();

  function release() {
    if (mirror) {
      const at = scene.customRenderTargets.indexOf(mirror);
      if (at >= 0) scene.customRenderTargets.splice(at, 1);
      mirror.dispose();
    }
    layer?.dispose();
    material?.dispose();
    mirror = layer = material = road = null;
  }

  function build(source, setting) {
    mirror = new B.MirrorTexture('reflectionMirror', { ratio: setting.ratio }, scene, true);
    mirror.refreshRate = setting.refresh;
    mirror.renderParticles = false;
    material = new B.ShaderMaterial('reflectionLayer', scene, { vertexSource: vertex, fragmentSource: fragment }, {
      attributes: ['position'], uniforms: ['world', 'viewProjection', 'eye', 'centre', 'wet', 'rain', 'time', 'fade', 'texel'],
      samplers: ['mirror'], needAlphaBlending: true,
    });
    material.setTexture('mirror', mirror);
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.zOffset = -4;
    layer = source.clone('reflectionLayer');
    layer.material = material;
    layer.alphaIndex = 1; // after the cloud cover
    layer.alwaysSelectAsActiveMesh = true;
    const box = source.getBoundingInfo().boundingBox;
    flat = box.maximumWorld.y - box.minimumWorld.y < 0.3;
    scene.customRenderTargets.push(mirror);
    wait = 0;
  }

  return (dt, preset) => {
    const { wet, rain } = weather.model;
    const setting = document.getElementById('reflections').checked ? SETTINGS[preset] : null;
    const current = setting && wet > 0.1 ? scene.getMaterialByName('road') : null;
    if (current !== road || preset !== quality) {
      release();
      quality = preset;
      const source = current && scene.meshes.find((m) => m.material === current);
      if (source) { build(source, setting); road = current; }
    }
    if (!mirror) return; // dry road or Low preset: no extra rendering

    // The mirror plane sits under the car and tilts with the road (exact on flat tracks).
    const root = car.root;
    B.Matrix.RotationYawPitchRollToRef(root.rotation.y, root.rotation.x, root.rotation.z, tilt);
    B.Vector3.TransformNormalFromFloatsToRef(0, -1, 0, tilt, up);
    mirror.mirrorPlane = B.Plane.FromPositionAndNormal(root.position.add(new B.Vector3(0, 0.02, 0)), up);

    if ((wait -= dt) <= 0) {
      wait = 0.5;
      mirror.renderList = scene.meshes.filter((m) => m.isEnabled() && !SKIP.test(m.name) && m.material?.name !== 'road' && m !== layer
        && B.Vector3.Distance(m.getBoundingInfo().boundingSphere.centerWorld, root.position) - m.getBoundingInfo().boundingSphere.radiusWorld < SETTINGS[preset].range);
    }
    time += dt;
    material.setVector3('eye', camera.globalPosition);
    material.setVector3('centre', root.position);
    material.setFloat('wet', wet);
    material.setFloat('rain', rain);
    material.setFloat('time', time);
    material.setFloat('fade', flat ? 220 : 70);
    material.setFloat('texel', 1 / mirror.getSize().height);
  };
}
