import { QUALITY } from '../config/quality.js';
import { createRealX, REALX } from './realx.js';
const B = window.BABYLON;

export function createRendering(engine, scene, camera, sun, casters, atmosphere, grading, useHdr) {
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
  const realx = createRealX(scene, camera);
  const $ = (id) => document.getElementById(id);
  const wantsRealX = () => $('gfxEngine').value === 'realx';
  const settingsFor = (name) => (wantsRealX() ? REALX[$('rxQuality').value] : QUALITY[name]);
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
    if (wantsRealX()) realx.materials(q);
  }

  // Rebuilt only when the preset changes. SSAO must be created first.
  function teardown() {
    realx.release();
    useHdr(0);
    pipeline?.dispose();
    ssao?.dispose(true);
    if (ssao) scene.postProcessRenderPipelineManager.removePipeline('ssao');
    shadows?.dispose();
    pipeline = ssao = shadows = null;
    current = null;
  }

  function build(q) {
    teardown();
    const rx = wantsRealX();
    if (rx && engine.webGLVersion < 2) throw new Error('WebGL 2 is required');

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
    if (rx) {
      realx.post(q);
      useHdr(q.sky, () => alertBar('HDR sky could not load. Using the built-in sky.'));
    }

    shadows = (rx && realx.shadows(q, sun)) || new B.ShadowGenerator(q.shadowSize, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = q.shadowFilter === 2 ? B.ShadowGenerator.QUALITY_HIGH
      : q.shadowFilter === 1 ? B.ShadowGenerator.QUALITY_MEDIUM : B.ShadowGenerator.QUALITY_LOW;
    shadows.bias = 0.002;
    shadows.normalBias = 0.02;
    refresh(q);
    engine.resize();
  }

  function applyQuality(name) {
    const fail = (e) => {
      console.error('AA RealX failed', e);
      $('gfxEngine').value = 'default';
      $('gfxEngine').dispatchEvent(new Event('input', { bubbles: true })); // repaint and save
      $('rxNote').textContent = `AA RealX could not start (${e.message}). Default Engine is active.`;
      alertBar($('rxNote').textContent);
      teardown();
    };
    const key = () => (wantsRealX() ? `rx-${$('rxQuality').value}-${$('rxBlur').checked}` : name);
    let q = settingsFor(name);
    if (key() !== current) {
      try { build(q); } catch (e) { if (!wantsRealX()) throw e; fail(e); q = QUALITY[name]; build(q); }
      current = key();
    }
    const low = wantsRealX() ? q.detail === 'low' : ['low', 'performance'].includes(name);
    pipeline.depthOfFieldEnabled = dof.checked && !low;
    dof.disabled = low;
    pipeline.depthOfField.focalLength = 50;
    pipeline.depthOfField.fStop = 2.8;
    $('quality').disabled = wantsRealX();
    $('rxQuality').disabled = $('rxBlur').disabled = !wantsRealX();
    for (const b of document.querySelectorAll('[data-gfx]')) b.setAttribute('aria-checked', b.dataset.gfx === $('gfxEngine').value);
  }
  function alertBar(text) {
    const bar = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'gfx-toast', textContent: text }));
    bar.setAttribute('role', 'alert');
    setTimeout(() => bar.remove(), 6000);
  }
  applyQuality.refresh = () => refresh(settingsFor($('quality').value));
  applyQuality.settings = () => settingsFor($('quality').value);
  applyQuality.detail = () => (wantsRealX() ? REALX[$('rxQuality').value].detail : $('quality').value);
  return applyQuality;
}
