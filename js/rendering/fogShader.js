// Ray-marched fog: thicker near the ground, drifting, lit by the sun, track lamps and headlights.
export const fragment = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler, depthSampler;
uniform vec3 camPos, forward, rightT, upT, sunDir, sunColor, fogColor;
uniform vec3 lampPos[6], headPos[3], headDir[3];
uniform float density, ground, time, lamp, head;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec4 base = texture2D(textureSampler, vUV);
  float z = texture2D(depthSampler, vUV).r;
  vec3 ray = forward + rightT * (vUV.x * 2.0 - 1.0) + upT * (vUV.y * 2.0 - 1.0);
  float stretch = length(ray);
  vec3 dir = ray / stretch;
  float far = 260.0;
  float dist = (z <= 0.01 || z > far) ? far : min(z * stretch, far);
  float forwardScatter = 0.25 + 1.5 * pow(max(dot(dir, sunDir), 0.0), 8.0);
  vec3 ambient = fogColor * 0.85 + sunColor * forwardScatter * 0.25;
  float jitter = hash(gl_FragCoord.xy), through = 1.0;
  vec3 light = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float s = (float(i) + jitter) / float(STEPS);
    float t = dist * s * s, span = 2.0 * dist * s / float(STEPS); // finer steps near the camera
    vec3 p = camPos + dir * t;
    float sigma = density * exp(-max(p.y - ground, 0.0) * 0.11) * (0.5 + noise(p.xz * 0.035 + time * 0.06));
    vec3 lit = ambient;
    for (int j = 0; j < 6; j++) {
      vec3 v = p - lampPos[j];
      lit += vec3(1.0, 0.82, 0.55) * lamp * 9.0 / (1.0 + dot(v, v) * 0.06);
    }
    for (int j = 0; j < 3; j++) {
      vec3 v = p - headPos[j];
      float d = max(length(v), 0.1);
      float cone = smoothstep(0.93, 0.99, dot(v / d, headDir[j]));
      lit += vec3(0.85, 0.92, 1.0) * head * cone * 8.0 / (1.0 + d * d * 0.008);
    }
    float keep = exp(-sigma * span);
    light += through * (1.0 - keep) * lit;
    through *= keep;
  }
  gl_FragColor = vec4(base.rgb * through + light, base.a);
}`;
