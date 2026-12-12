// Cloth, skin and hair detail for the character. The model has no UVs, so the pattern is
// painted in the shader from the bind-pose position: it sticks to the body as it moves.
// Position space: x across the body, y front to back, z up; the body is about 1.9 units tall.
import { Color } from 'three';

export const KIND = { plain: 0, check: 1, stripe: 2, lungi: 3, khaki: 4, skin: 5, hair: 6 };

const COMMON = /* glsl */ `
uniform float uKind;
uniform vec3 uColor2;
uniform vec3 uRim;
varying vec3 vCloth;
float clothHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float clothNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(clothHash(i), clothHash(i + vec3(1, 0, 0)), f.x), mix(clothHash(i + vec3(0, 1, 0)), clothHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(clothHash(i + vec3(0, 0, 1)), clothHash(i + vec3(1, 0, 1)), f.x), mix(clothHash(i + vec3(0, 1, 1)), clothHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float band(float x, float width) { float f = fract(x); return smoothstep(0.0, 0.04, f) * (1.0 - smoothstep(width, width + 0.04, f)); }
`;

const PATTERN = /* glsl */ `
{
  vec3 p = vCloth;
  float u = p.x + p.y * 0.8;
  float v = p.z;
  vec3 base = diffuseColor.rgb;
  vec3 c = base;
  int kind = int(uKind + 0.5);
  if (kind == 1) {
    // gingham shirt
    float a = band(u * 9.0, 0.5), b = band(v * 9.0, 0.5);
    c = mix(base, uColor2, 0.45 * (a + b));
  } else if (kind == 2) {
    // striped shirt
    c = mix(base, uColor2, band(u * 11.0, 0.22));
  } else if (kind == 3) {
    // lungi: wide checks with thin lines across
    float a = band(u * 4.0, 0.42), b = band(v * 4.0, 0.42);
    float thin = max(band(u * 16.0, 0.08), band(v * 16.0, 0.08));
    c = mix(base, uColor2, 0.55 * max(a, b) + 0.25 * a * b);
    c = mix(c, vec3(0.92, 0.88, 0.78), 0.35 * thin);
  } else if (kind == 4) {
    // khaki twill
    c = base * (0.93 + 0.07 * sin((u + v) * 260.0));
  } else if (kind == 5) {
    // skin: faint blotches, warmer where the blood is
    c = base * (0.95 + 0.1 * clothNoise(p * 18.0));
    c = mix(c, c * vec3(1.08, 0.94, 0.9), clothNoise(p * 5.0 + 3.0) * 0.35);
  } else if (kind == 6) {
    // hair: strands
    c = base * (0.8 + 0.4 * clothNoise(vec3(u * 60.0, v * 6.0, p.y * 60.0)));
  }
  // woven grain on all cloth
  if (kind != 5 && kind != 6) c *= 0.9 + 0.12 * clothNoise(p * 140.0) + 0.05 * clothNoise(p * 12.0);
  // folds and dirt collect low on the clothes
  if (kind != 5 && kind != 6) c *= 0.88 + 0.12 * clothNoise(vec3(u * 7.0, v * 22.0, 1.0));
  diffuseColor.rgb = c;
}
`;

const RIM = /* glsl */ `
{
  float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
  totalEmissiveRadiance += uRim * pow(1.0 - facing, 3.0);
}
`;

// Make a material of the character patterned. Returns uniforms that can be changed later.
export function dress(material) {
  const uniforms = {
    uKind: { value: KIND.plain },
    uColor2: { value: new Color('#ffffff') },
    uRim: { value: new Color('#ffbe7a').multiplyScalar(0.35) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PATTERN}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${RIM}`);
  };
  material.customProgramCacheKey = () => 'cloth';
  material.needsUpdate = true;
  return uniforms;
}
