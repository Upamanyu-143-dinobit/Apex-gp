// Wet-road layer: shows the mirrored render, stronger at grazing angles (Fresnel).
export const vertex = `precision highp float;
attribute vec3 position;
uniform mat4 world, viewProjection;
varying vec3 vWorld;
varying vec4 vClip;
void main() {
  vec4 p = world * vec4(position, 1.0);
  p.y += 0.006;
  vWorld = p.xyz;
  vClip = viewProjection * p;
  gl_Position = vClip;
}`;

export const fragment = `precision highp float;
uniform sampler2D mirror;
uniform vec3 eye, centre;
uniform float wet, rain, time, fade, texel;
varying vec3 vWorld;
varying vec4 vClip;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float standing = smoothstep(0.35, 0.75, noise(vWorld.xz * 0.23) * 0.6 + noise(vWorld.xz * 0.061) * 0.4);
  vec2 ripple = vec2(noise(vWorld.xz * 5.0 + time * 3.0), noise(vWorld.zx * 5.0 - time * 3.0)) - 0.5;
  vec2 grain = vec2(noise(vWorld.xz * 14.0), noise(vWorld.zx * 14.0)) - 0.5;
  vec2 uv = vClip.xy / vClip.w * 0.5 + 0.5 + ripple * rain * 0.012 + grain * 0.014 * (1.0 - standing);
  float blur = texel * mix(6.0, 1.0, standing * wet);
  vec3 colour = texture2D(mirror, uv).rgb * 0.28;
  colour += (texture2D(mirror, uv + vec2(0.0, blur)).rgb + texture2D(mirror, uv - vec2(0.0, blur)).rgb) * 0.22;
  colour += (texture2D(mirror, uv + vec2(0.0, blur * 2.5)).rgb + texture2D(mirror, uv - vec2(0.0, blur * 2.5)).rgb) * 0.14;
  float facing = clamp(normalize(eye - vWorld).y, 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 4.0);
  float amount = smoothstep(0.1, 0.8, wet) * clamp(0.12 + fresnel, 0.0, 0.85) * mix(0.55, 1.0, standing);
  amount *= 1.0 - smoothstep(fade * 0.5, fade, distance(vWorld.xz, centre.xz));
  gl_FragColor = vec4(colour, amount);
}`;
