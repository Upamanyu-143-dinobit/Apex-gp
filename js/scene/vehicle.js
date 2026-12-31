import { addRainLight } from './rainLight.js';
// Temporary car made of simple shapes. Milestone 3 replaces this file with a GLB model.
const B = window.BABYLON;

export function createVehicle(scene) {
  const root = new B.TransformNode('car', scene);

  const paint = new B.PBRMaterial('paint', scene);
  paint.albedoColor = new B.Color3(0.55, 0.015, 0.02);
  paint.metallic = 0.8;
  paint.roughness = 0.32;
  paint.clearCoat.isEnabled = true;
  paint.clearCoat.roughness = 0.03;

  const metal = new B.PBRMaterial('metal', scene);
  metal.albedoColor = new B.Color3(0.75, 0.73, 0.7);
  metal.metallic = 1;
  metal.roughness = 0.25;

  const glass = new B.PBRMaterial('glass', scene);
  glass.albedoColor = new B.Color3(0.08, 0.12, 0.16);
  glass.metallic = 0;
  glass.roughness = 0.04;
  glass.alpha = 0.35;

  const carbon = new B.PBRMaterial('carbon', scene);
  carbon.albedoColor = new B.Color3(0.02, 0.02, 0.022);
  carbon.metallic = 0.3;
  carbon.roughness = 0.45;

  const rubber = new B.PBRMaterial('rubber', scene);
  rubber.albedoColor = new B.Color3(0.015, 0.015, 0.015);
  rubber.metallic = 0;
  rubber.roughness = 0.85;

  const add = (mesh, material, x, y, z) => {
    mesh.material = material;
    mesh.position.set(x, y, z);
    mesh.parent = root;
    mesh.receiveShadows = true;
    return mesh;
  };
  const box = (w, h, d, material, x, y, z) =>
    add(B.MeshBuilder.CreateBox('part', { width: w, height: h, depth: d }, scene), material, x, y, z);

  box(1.5, 0.08, 3.4, carbon, 0, 0.18, 0);          // floor
  box(0.75, 0.38, 2.2, paint, 0, 0.42, -0.3);       // body
  box(0.38, 0.2, 1.7, paint, 0, 0.38, 1.6);         // nose
  for (const x of [-0.56, 0.56]) box(0.4, 0.32, 1.3, paint, x, 0.38, -0.35);
  box(0.3, 0.35, 0.9, paint, 0, 0.75, -0.9);        // engine cover
  box(0.42, 0.12, 0.6, carbon, 0, 0.64, 0.05);      // cockpit
  add(B.MeshBuilder.CreateSphere('helmet', { diameter: 0.3 }, scene), paint, 0, 0.78, 0);
  box(0.46, 0.2, 0.025, glass, 0, 0.77, 0.34).rotation.x = -0.6; // windscreen
  box(1.9, 0.07, 0.45, carbon, 0, 0.2, 2.4);        // front wing
  box(1.3, 0.08, 0.4, paint, 0, 1.0, -1.85);        // rear wing
  for (const x of [-0.65, 0.65]) box(0.05, 0.6, 0.55, carbon, x, 0.75, -1.85);

  const red = new B.PBRMaterial('rainLight', scene);
  red.metallic = 0;
  red.roughness = 0.3;
  addRainLight(scene, root, box(0.11, 0.08, 0.05, red, 0, 0.4, -2.08));

  const wheels = [];
  for (const x of [-0.95, 0.95]) {
    for (const z of [1.55, -1.45]) {
      const width = z < 0 ? 0.46 : 0.36;
      const tyre = add(B.MeshBuilder.CreateCylinder('tyre',
        { diameter: 0.72, height: width, tessellation: 40 }, scene), rubber, x, 0.36, z);
      tyre.rotation.z = Math.PI / 2;
      const rim = add(B.MeshBuilder.CreateCylinder('rim',
        { diameter: 0.4, height: width + 0.02, tessellation: 24 }, scene), metal, x, 0.36, z);
      rim.rotation.z = Math.PI / 2;
      const pivot = new B.TransformNode('pivot', scene);
      pivot.parent = root;
      pivot.position.set(x, 0.36, z);
      const spin = new B.TransformNode('spin', scene);
      spin.parent = pivot;
      for (const part of [tyre, rim]) { part.parent = spin; part.position.setAll(0); }
      const spoke = box(width + 0.04, 0.34, 0.06, carbon, 0, 0, 0);
      spoke.parent = spin;
      wheels.push({ pivot, spin, front: z > 0 });
      box(0.6, 0.05, 0.08, carbon, x * 0.6, 0.38, z); // suspension arm
    }
  }
  // Contact shading: a soft dark patch where the car meets the road.
  const soft = new B.DynamicTexture('contact', 128, scene, true);
  const ctx = soft.getContext();
  const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,0.75)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  soft.update();
  soft.hasAlpha = true;
  const shade = new B.StandardMaterial('contactMat', scene);
  shade.diffuseColor = shade.specularColor = B.Color3.Black();
  shade.opacityTexture = soft;
  const patch = B.MeshBuilder.CreateGround('contactPatch', { width: 2.8, height: 5.6 }, scene);
  patch.material = shade;
  patch.position.y = 0.015;
  patch.parent = root;
  return { root, wheels };
}
