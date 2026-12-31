// Runs after tone mapping. Every curve keeps black at black and rolls highlights off softly.
export const fragment = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler, lut;
uniform vec3 balance, lift, gamma, gain;
uniform float brightness, contrast, saturation, vibrance, shadows, lutSize;
vec3 lookup(vec3 c) { // 3D LUT stored as slices side by side
  float n = lutSize, blue = c.b * (n - 1.0), low = floor(blue);
  vec2 uv = vec2((c.r * (n - 1.0) + 0.5) / (n * n), (c.g * (n - 1.0) + 0.5) / n);
  vec3 a = texture2D(lut, uv + vec2(low / n, 0.0)).rgb;
  vec3 b = texture2D(lut, uv + vec2(min(low + 1.0, n - 1.0) / n, 0.0)).rgb;
  return mix(a, b, blue - low);
}
void main() {
  vec4 src = texture2D(textureSampler, vUV);
  vec3 c = src.rgb * balance;
  c = c * gain + lift * (1.0 - clamp(c, 0.0, 1.0));
  c = pow(max(c, 0.0), 1.0 / gamma);
  c = pow(c, vec3(1.0 / (1.0 + brightness)));
  // S-curve around mid grey: no clipping at either end.
  vec3 x = clamp(c, 0.0, 1.0);
  vec3 s = mix(0.5 * pow(2.0 * x, vec3(contrast)), 1.0 - 0.5 * pow(2.0 * (1.0 - x), vec3(contrast)), step(0.5, x));
  c = s + max(c - 1.0, 0.0);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += shadows * 0.12 * (1.0 - smoothstep(0.0, 0.45, luma)) * sqrt(max(c, 0.0));
  float spread = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(luma), c, saturation * (1.0 + vibrance * (1.0 - clamp(spread, 0.0, 1.0))));
  c = mix(c, 0.9 + 0.1 * (1.0 - exp(-(c - 0.9) / 0.1)), step(0.9, c)); // highlight shoulder
  c = clamp(c, 0.0, 1.0);
  if (lutSize > 1.0) c = lookup(c);
  gl_FragColor = vec4(c, src.a);
}`;
