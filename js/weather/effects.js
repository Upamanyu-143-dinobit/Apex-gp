// Rain, tyre spray and cloud cover.
const B = window.BABYLON;

function sprite(scene, w, h, paint) {
  const t = new B.DynamicTexture('wx', { width: w, height: h }, scene, true);
  paint(t.getContext(), w, h);
  t.update();
  t.hasAlpha = true;
  return t;
}
export function soft(ctx, w, h, rgb = '255,255,255') {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function particles(scene, capacity, texture, alpha) {
  const p = new B.ParticleSystem('wx', capacity, scene);
  p.particleTexture = texture;
  p.emitter = new B.Vector3();
  p.color1 = p.color2 = new B.Color4(0.78, 0.84, 0.92, alpha);
  p.colorDead = new B.Color4(0.78, 0.84, 0.92, 0);
  p.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
  p.updateSpeed = 1 / 60;
  p.emitRate = 0;
  p.start();
  return p;
}

export function createEffects(scene, camera) {
  const rain = particles(scene, 3000, sprite(scene, 32, 32, soft), 0.55);
  rain.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED;
  rain.minScaleX = rain.maxScaleX = 0.045;
  rain.minScaleY = rain.maxScaleY = 0.9;
  rain.minLifeTime = rain.maxLifeTime = 0.65;
  rain.minEmitPower = 17;
  rain.maxEmitPower = 22;
  rain.minEmitBox.set(-18, -2, -18);
  rain.maxEmitBox.set(18, 2, 18);

  const puff = sprite(scene, 64, 64, soft);
  const spray = [-0.9, 0.9].map((x) => {
    const p = particles(scene, 350, puff, 0.2);
    p.minLifeTime = 0.25;
    p.maxLifeTime = 0.7;
    p.minSize = 0.4;
    p.maxSize = 1.4;
    p.minEmitBox.set(-0.2, 0, -0.2);
    p.maxEmitBox.set(0.2, 0.2, 0.2);
    p.side = x;
    return p;
  });

  // One spray plume per rival, created when first needed.
  const trails = [];
  function rivalSpray(w, models, density) {
    const now = performance.now() / 1000, at = camera.globalPosition;
    for (let i = 0; i < Math.max(models.length, trails.length); i++) {
      const root = models[i]?.root;
      if (!root) { if (trails[i]) trails[i].p.emitRate = 0; continue; }
      if (!trails[i]) {
        const p = particles(scene, 300, puff, 0.2);
        p.minLifeTime = 0.25;
        p.maxLifeTime = 0.7;
        p.minSize = 0.4;
        p.maxSize = 1.4;
        trails[i] = { p, x: root.position.x, z: root.position.z, time: now, speed: 0 };
      }
      const t = trails[i], { x, z } = root.position, passed = now - t.time;
      // Speed comes from how far the model moved, so it works live and in replays.
      if (passed > 0.05) {
        const speed = Math.hypot(x - t.x, z - t.z) / passed;
        t.speed = speed < 130 ? speed : 0; // a jump (restart or seek) is not speed
        t.x = x; t.z = z; t.time = now;
      }
      const fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y), v = t.speed;
      t.p.emitter.set(x - 1.8 * fx, root.position.y + 0.25, z - 1.8 * fz);
      t.p.minEmitBox.set(-0.9 * Math.abs(fz) - 0.2, 0, -0.9 * Math.abs(fx) - 0.2);
      t.p.maxEmitBox.set(0.9 * Math.abs(fz) + 0.2, 0.2, 0.9 * Math.abs(fx) + 0.2);
      t.p.direction1.set(-fx * v * 0.12 - 0.8, 0.6, -fz * v * 0.12 - 0.8);
      t.p.direction2.set(-fx * v * 0.2 + 0.8, 2.2, -fz * v * 0.2 + 0.8);
      const near = Math.hypot(x - at.x, z - at.z) < 180;
      t.p.emitRate = near && w.wet > 0.15 ? w.wet * Math.min(1, v / 55) * (0.6 + w.rain) * 600 * density : 0;
    }
  }

  const dome = B.MeshBuilder.CreateSphere('clouds', { diameter: 3400, segments: 16 }, scene);
  const cover = new B.StandardMaterial('cloudMat', scene);
  cover.emissiveTexture = sprite(scene, 512, 256, (ctx) => {
    ctx.fillStyle = '#8c939d';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 260; i++) {
      ctx.save();
      ctx.translate(Math.random() * 512, Math.random() * 200);
      ctx.globalAlpha = 0.25;
      soft(ctx, 90, 34, i % 2 ? '190,196,204' : '72,80,94');
      ctx.restore();
    }
  });
  cover.disableLighting = true;
  cover.backFaceCulling = false;
  cover.disableDepthWrite = true;
  dome.material = cover;
  dome.infiniteDistance = true;
  dome.applyFog = false;
  dome.alphaIndex = 0;

  return function update(w, car, speed, density, dt, models = []) {
    rivalSpray(w, models, density);
    cover.alpha = w.cloud * 0.97;
    cover.emissiveTexture.level = 1 - 0.4 * w.rain;
    dome.setEnabled(w.cloud > 0.01);
    dome.rotation.y += dt * 0.004;

    const at = camera.globalPosition, yaw = car.root.rotation.y;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    rain.emitter.set(at.x + fx * speed * 0.3, at.y + 8, at.z + fz * speed * 0.3);
    rain.direction1.set(w.wind - 0.03, -1, -0.03);
    rain.direction2.set(w.wind + 0.03, -1, 0.03);
    rain.emitRate = w.rain * 3600 * density;

    const amount = w.wet > 0.15 ? w.wet * Math.min(1, Math.abs(speed) / 55) * (0.6 + w.rain) : 0;
    for (const p of spray) {
      p.emitter.set(car.root.position.x + p.side * fz - 1.8 * fx, car.root.position.y + 0.25, car.root.position.z - p.side * fx - 1.8 * fz);
      p.direction1.set(-fx * speed * 0.12 - 0.8, 0.6, -fz * speed * 0.12 - 0.8);
      p.direction2.set(-fx * speed * 0.2 + 0.8, 2.2, -fz * speed * 0.2 + 0.8);
      p.emitRate = amount * 420 * density;
    }
  };
}
