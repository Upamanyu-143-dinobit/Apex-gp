import { QUALITY } from '../config/quality.js';
const B = window.BABYLON;

export function createRendering(engine, scene, camera, sun, casters, atmosphere, grading) {
  const image = scene.imageProcessingConfiguration;
  image.toneMappingEnabled = true;
  image.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  image.exposure = 1.1;
  image.contrast = 1; // contrast and colour are set in the grading pass
  image.vignetteEnabled = true;
  image.vignetteWeight = 2;

  let pipeline = null;
  let ssao = null;
  let shadows = null;
  let current = null;
  const dof = document.getElementById('dof');

  scene.onBeforeRenderObservable.add(() => {
    if (pipeline?.depthOfFieldEnabled) pipeline.depthOfField.focusDistance = camera.radius * 1000;
  });

  // Also called after a car or track is swapped.
  function refresh(q) {
    const list = shadows.getShadowMap().renderList;
    list.length = 0;
    scene.meshes.forEach((m) => {
      if (m.metadata?.instances) m.thinInstanceCount = Math.max(1, Math.floor(m.metadata.instances * q.density));
    });
    casters.filter((m) => !m.material || m.material.alpha === 1).forEach((m) => list.push(m));
    const paint = scene.getMaterialByName('paint');
    if (paint) paint.clearCoat.isEnabled = q.clearCoat;
    const road = scene.getMaterialByName('road');
    if (road?.albedoTexture) road.albedoTexture.anisotropicFilteringLevel = q.anisotropy;
  }

  // Rebuilt only when the preset changes. SSAO must be created first.
  function build(q) {
    pipeline?.dispose();
    ssao?.dispose(true);
    shadows?.dispose();
    pipeline = ssao = shadows = null;

    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, q.pixelRatio));

    if (q.ssao && B.SSAO2RenderingPipeline.IsSupported) {
      ssao = new B.SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [camera]);
      ssao.radius = 0.6;
      ssao.totalStrength = 1;
      ssao.samples = q.ssao;
      ssao.maxZ = 60;
    }

    atmosphere?.build(q); // fog goes before bloom and tone mapping

    pipeline = new B.DefaultRenderingPipeline('pipeline', true, scene, [camera]);
    pipeline.fxaaEnabled = true;
    pipeline.samples = q.samples;
    pipeline.bloomEnabled = q.bloom;
    pipeline.bloomThreshold = 0.75;
    pipeline.bloomWeight = 0.35;
    pipeline.bloomKernel = 64;
    pipeline.bloomScale = q.bloomScale;
    atmosphere?.attach(pipeline);
    grading?.build(); // last: grades the finished, tone-mapped image

    shadows = new B.ShadowGenerator(q.shadowSize, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = q.shadowFilter === 2 ? B.ShadowGenerator.QUALITY_HIGH
      : q.shadowFilter === 1 ? B.ShadowGenerator.QUALITY_MEDIUM : B.ShadowGenerator.QUALITY_LOW;
    shadows.bias = 0.002;
    shadows.normalBias = 0.02;
    refresh(q);
    engine.resize();
  }

  function applyQuality(name) {
    const q = QUALITY[name];
    if (name !== current) { build(q); current = name; }
    pipeline.depthOfFieldEnabled = dof.checked && !['low', 'performance'].includes(name);
    dof.disabled = ['low', 'performance'].includes(name);
    pipeline.depthOfField.focalLength = 50;
    pipeline.depthOfField.fStop = 2.8;
  }
  applyQuality.refresh = () => refresh(QUALITY[current]);
  return applyQuality;
}
