// Unofficial GT safety car inspired by the Mercedes-AMG GT: long bonnet, rear-set cabin, amber light bar.
const B = window.BABYLON;

export function createSafetyCar(scene) {
  const root = new B.TransformNode('safetyCar', scene);
  const mat = (hex, metal = 0, rough = 0.5) => {
    const m = new B.PBRMaterial('sc_mat', scene);
    m.albedoColor = B.Color3.FromHexString(hex).toLinearSpace(); m.metallic = metal; m.roughness = rough;
    m.backFaceCulling = false;
    return m;
  };
  const silver = mat('#b9bec4', 0.8, 0.28), black = mat('#0c0d0f', 0.2, 0.4), glass = mat('#111a22', 0.8, 0.08), chrome = mat('#e4e7ea', 1, 0.15);
  const glow = (hex) => { const m = mat('#111111'); m.emissiveColor = B.Color3.FromHexString(hex); return m; };
  const add = (mesh, m, x = 0, y = 0, z = 0) => { mesh.material = m; mesh.parent = root; mesh.position.set(x, y, z); return mesh; };
  const box = (w, h, d, m, x, y, z) => add(B.MeshBuilder.CreateBox('sc', { width: w, height: h, depth: d }, scene), m, x, y, z);
  // Lofted shell from cross-sections: [z, half width, bottom, top]
  const loft = (sections, m) => add(B.MeshBuilder.CreateRibbon('sc', { cap: B.Mesh.CAP_ALL, pathArray: sections.map(([z, w, lo, hi]) =>
    [[-w * 0.92, lo], [-w, (lo + hi) / 2], [-w * 0.8, hi], [0, hi + 0.03], [w * 0.8, hi], [w, (lo + hi) / 2], [w * 0.92, lo], [-w * 0.92, lo]]
      .map(([x, y]) => new B.Vector3(x, y, z))) }, scene), m);
  loft([[-2.25, 0.82, 0.35, 0.85], [-1.6, 0.99, 0.28, 0.98], [-0.6, 0.93, 0.25, 0.9], [0.5, 0.92, 0.25, 0.86], [1.5, 0.97, 0.25, 0.78], [2.3, 0.82, 0.25, 0.6]], silver);
  loft([[-1.7, 0.6, 0.9, 0.95], [-0.9, 0.7, 0.88, 1.3], [-0.2, 0.68, 0.88, 1.32], [0.55, 0.72, 0.84, 0.9]], glass);
  box(1.05, 0.28, 0.05, black, 0, 0.43, 2.31);
  for (let x = -0.45; x <= 0.46; x += 0.15) box(0.025, 0.27, 0.02, chrome, x, 0.43, 2.345);
  add(B.MeshBuilder.CreateTorus('sc', { diameter: 0.16, thickness: 0.018, tessellation: 20 }, scene), chrome, 0, 0.43, 2.37).rotation.x = Math.PI / 2;
  box(1.75, 0.05, 0.3, black, 0, 0.23, 2.22);
  for (const x of [-0.6, 0.6]) { box(0.32, 0.08, 0.06, glow('#dfefff'), x, 0.58, 2.29); box(0.4, 0.06, 0.04, glow('#b00000'), x, 0.72, -2.27); }
  for (let x = -0.5; x <= 0.5; x += 0.25) box(0.03, 0.18, 0.35, black, x, 0.3, -2.15);
  box(1.7, 0.05, 0.36, black, 0, 1.18, -1.98);
  for (const x of [-0.55, 0.55]) box(0.06, 0.32, 0.12, black, x, 1.01, -1.93);
  const label = new B.DynamicTexture('scText', { width: 256, height: 48 }, scene, true);
  label.drawText('SAFETY CAR', null, 36, 'bold 32px sans-serif', '#111111', '#f4d000');
  const decal = mat('#ffffff'); decal.albedoTexture = label;
  for (const side of [-1, 1]) add(B.MeshBuilder.CreatePlane('sc', { width: 1.2, height: 0.22 }, scene), decal, side * 0.975, 0.66, 0).rotation.y = -side * Math.PI / 2;
  box(1.15, 0.06, 0.24, black, 0, 1.36, -0.45);
  const amber = [glow('#ff9a00'), glow('#ff9a00')];
  for (let i = 0; i < 6; i++) box(0.14, 0.09, 0.18, amber[i < 3 ? 0 : 1], (i - 2.5) * 0.18, 1.43, -0.45);
  const wheels = [];
  for (const [x, z] of [[-0.9, 1.45], [0.9, 1.45], [-0.9, -1.4], [0.9, -1.4]]) {
    const pivot = new B.TransformNode('sc', scene), spin = new B.TransformNode('sc', scene);
    pivot.parent = root; pivot.position.set(x, 0.36, z); spin.parent = pivot;
    for (const [d, w, m] of [[0.72, 0.3, black], [0.48, 0.32, chrome], [0.14, 0.34, black]]) {
      const c = B.MeshBuilder.CreateCylinder('sc', { diameter: d, height: w, tessellation: d < 0.5 ? 10 : 20 }, scene);
      c.material = m; c.parent = spin; c.rotation.z = Math.PI / 2;
    }
    wheels.push({ spin, pivot, front: z > 0 });
  }
  // Two banks alternate with a double flash.
  root.flash = () => { const t = performance.now() / 1000 * 8, k = Math.floor(t / 2) % 2; amber.forEach((m, i) => { const on = i === k && t % 1 < 0.6; m.emissiveColor.set(on ? 1.6 : 0.08, on ? 0.75 : 0.04, 0); }); };
  return { root, wheels };
}
