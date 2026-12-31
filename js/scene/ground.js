// World-space fractal variation for turf: patches and dirt that never repeat with the tile.
const B = window.BABYLON;

export class GroundNoise extends B.MaterialPluginBase {
  constructor(material) {
    super(material, 'GroundNoise', 210, { GROUNDNOISE: false });
    this._enable(true);
  }
  getClassName() { return 'GroundNoise'; }
  prepareDefines(defines) { defines.GROUNDNOISE = true; }
  getCustomCode(type) {
    return type !== 'fragment' ? null : {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float gNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0)), f.x), f.y);
        }`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        vec2 gp = mat2(0.8, -0.6, 0.6, 0.8) * vPositionW.xz;
        float gWide = gNoise(gp / 47.0), gMid = gNoise(gp / 11.0 + 19.0);
        float gNear = 1.0 - smoothstep(30.0, 120.0, distance(vPositionW.xz, vEyePosition.xz));
        float gFine = mix(0.5, gNoise(gp / 1.3 + 7.0), gNear);
        surfaceAlbedo *= mix(vec3(0.78, 0.88, 0.8), vec3(1.18, 1.08, 0.82), gWide) * (0.86 + 0.28 * gMid) * (0.9 + 0.2 * gFine);
        float gDirt = smoothstep(0.62, 0.82, gNoise(gp / 23.0 + 41.0) * 0.6 + gMid * 0.25 + gFine * 0.15);
        surfaceAlbedo = mix(surfaceAlbedo, vec3(0.16, 0.10, 0.052) * (0.7 + 0.6 * gFine), gDirt * 0.8);`,
    };
  }
}
