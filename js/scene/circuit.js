import { GroundNoise } from './ground.js';
import { surface } from '../materials/library.js';
import { createRoute } from '../track/route.js';
import { createScenery } from './scenery.js';
const B = window.BABYLON;

export function material(scene, hex, roughness = 0.8, metallic = 0) {
  const m = new B.PBRMaterial('circuitMat', scene);
  m.albedoColor = B.Color3.FromHexString(hex).toLinearSpace();
  m.roughness = roughness;
  m.metallic = metallic;
  m.backFaceCulling = false;
  return m;
}

export function buildCircuit(scene, def) {
  const route = createRoute(def);
  const { samples } = route;
  route.stands = def.grandstands?.items; // undefined = automatic placement

  // A band between two edges. Each edge is (sample) => [sideOffset, height].
  function ribbon(a, b, mat, keep = () => true, flat = true) {
    const positions = [], normals = [], uvs = [], indices = [];
    samples.forEach((p, i) => {
      if (!keep(p, i)) return;
      const q = samples[(i + 1) % samples.length];
      const base = positions.length / 3;
      for (const [r, s] of [[p, p.s], [q, i + 1 === samples.length ? route.length : q.s]]) {
        for (const edge of [a, b]) {
          const [off, y] = edge(r);
          positions.push(r.x + r.nx * off, r.y - Math.max(-r.half - 1.2, Math.min(r.half + 1.2, off)) * r.bank + y, r.z + r.nz * off);
          if (flat) normals.push(r.nx * r.bank - r.tx * r.grade, 1, r.nz * r.bank - r.tz * r.grade);
          else normals.push(-r.nx * Math.sign(off), 0, -r.nz * Math.sign(off));
          uvs.push(flat ? off / 4 : y, s / 4); // walls map height
        }
      }
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    });
    const mesh = new B.Mesh('band', scene);
    Object.assign(new B.VertexData(), { positions, normals, uvs, indices }).applyToMesh(mesh);
    mesh.material = mat;
    mesh.receiveShadows = true;
    return mesh;
  }

  const asphalt = material(scene, '#ffffff', 0.8);
  surface(asphalt, 'asphalt');
  asphalt.name = 'road';
  for (const t of [asphalt.albedoTexture, asphalt.bumpTexture]) t.uScale = t.vScale = 1;
  const white = material(scene, '#cfcdc4', 0.72), red = material(scene, '#9c2c23', 0.72);
  white.name = 'trackPaint'; red.name = 'kerbRed';
  white.metadata = red.metadata = { decal: true }; // lines and kerbs win the depth test
  const gravel = material(scene, '#a8936c', 1), rail = material(scene, '#9ea3a6', 0.55, 1);
  const concrete = material(scene, '#b4b0a8', 0.9);

  const mesh = material(scene, '#8c949a', 0.5, 0.8);
  const net = new B.DynamicTexture('net', 128, scene, true);
  const n2 = net.getContext();
  n2.clearRect(0, 0, 128, 128);
  n2.strokeStyle = '#ffffff';
  n2.lineWidth = 4;
  for (let i = -128; i < 256; i += 32) {
    n2.beginPath(); n2.moveTo(i, 0); n2.lineTo(i + 128, 128); n2.moveTo(i + 128, 0); n2.lineTo(i, 128); n2.stroke();
  }
  net.update();
  net.hasAlpha = true;
  net.uScale = net.vScale = 2.5;
  net.anisotropicFilteringLevel = 8;
  mesh.albedoTexture = net;
  // Blended, so distant wire turns into a soft haze instead of vanishing.
  mesh.useAlphaFromAlbedoTexture = true;
  mesh.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
  const edge = (side, extra, y) => (r) => [side * (r.half + extra), y];
  const corner = (p) => Math.abs(p.curve) > 1 / 180;
  const stripe = (p) => Math.floor(p.s / 4) % 2;
  const pitArea = (p) => !route.custom && Math.abs(p.x) < 2 && p.z > -200 && p.z < 300;
  surface(gravel, 'gravel', 1);
  surface(concrete, 'concrete', 1);
  surface(rail, 'metal', 1);
  const roadMesh = ribbon(edge(-1, 0, 0.02), edge(1, 0, 0.02), asphalt);
  roadMesh.metadata = { rxRoad: route, rxId: def.id }; // AA RealX loads this circuit's config
  const rubber = material(scene, '#0c0c0d', 0.8);
  rubber.alpha = 0.22;
  rubber.name = 'trackRubber';
  const line = (d) => (r) => [Math.max(-0.55, Math.min(0.55, (r.curve || 0) * 40)) * r.half + d, 0.033];
  for (const d of [-0.8, 0.8]) ribbon(line(d - 0.3), line(d + 0.3), rubber); // tyre rubber on the racing line
  const m = route.margin;
  for (const side of [-1, 1]) {
    const at = (extra, y) => edge(side, extra, y);
    ribbon(at(-0.55, 0.03), at(-0.3, 0.03), white);
    for (const [mat, odd] of [[red, true], [white, false]]) { // raised kerb profile
      const keep = (p) => corner(p) && !!stripe(p) === odd;
      for (const k of [ribbon(at(0, 0.03), at(0.35, 0.09), mat, keep), ribbon(at(0.35, 0.09), at(0.85, 0.085), mat, keep),
        ribbon(at(0.85, 0.085), at(1.25, 0.025), mat, keep)]) k.metadata = { rxKerb: true };
    }
    ribbon(at(1.2, 0.02), at(m - 1, 0.02), gravel, (p) => corner(p) && Math.sign(p.curve) === -side);
    for (const y of [0.3, 0.68]) { // two corrugated guardrail beams
      ribbon(at(m, y), at(m - 0.09, y + 0.09), rail, (p) => !pitArea(p), false);
      ribbon(at(m - 0.09, y + 0.09), at(m, y + 0.18), rail, (p) => !pitArea(p), false);
      ribbon(at(m, y + 0.18), at(m - 0.07, y + 0.26), rail, (p) => !pitArea(p), false);
    }
    ribbon(at(m + 0.3, 1.1), at(m + 0.3, 2.45), mesh, undefined, false); // catch fence
    for (const y of [1.5, 1.95]) ribbon(at(m + 0.3, y), at(m + 0.3, y + 0.04), rail, undefined, false);
    ribbon(at(m, 0), at(m, 1.1), concrete, pitArea, false);
    ribbon(at(m + 0.3, 2.4), at(m + 0.3, 2.5), rail, undefined, false);
    { // grass shoulder and embankment close the gap to the terrain
      const city = route.theme === 'city';
      const turf = surface(material(scene, city ? '#8b857a' : '#47682c', 1), city ? 'concrete' : 'grass', city ? 1 : 0.5);
      if (!city) new GroundNoise(turf);
      ribbon(at(0, -0.02), at(m + 2, -0.02), turf);
      ribbon(at(m + 2, -0.02), (r) => [side * (r.half + m + 14), -2.2], turf);
    }
  }
  createScenery(scene, route);

  const start = samples.at(-4);
  return {
    surface: route.surface,
    spawn: { x: start.x, z: start.z, heading: Math.atan2(start.tx, start.tz) },
  };
}
