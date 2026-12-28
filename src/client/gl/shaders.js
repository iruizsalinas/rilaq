export const vertex = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 tangent;
layout(location = 3) in vec2 uv;
layout(location = 4) in vec4 joints;
layout(location = 5) in vec4 weights;

// 16 KiB is the minimum uniform block size in WebGL 2.
layout(std140) uniform Skin { mat4 bones[256]; };
uniform mat4 view;
uniform mat4 toMesh;
uniform mat4 modelView;
uniform mat4 projection;
uniform vec4 transform;

out vec2 st;
out vec3 eye;
out mat3 basis;

void main() {
  ivec4 j = ivec4(joints);
  mat4 skin = weights.x * bones[j.x] + weights.y * bones[j.y]
            + weights.z * bones[j.z] + weights.w * bones[j.w];
  // Project in mesh space to keep subpixel coverage stable along narrow edges.
  vec4 local = toMesh * (skin * vec4(position, 1.0));
  vec4 point = modelView * vec4(local.xyz, 1.0);
  gl_Position = projection * point;
  eye = -point.xyz;
  st = uv * transform.xy + transform.zw;

  mat3 frame = mat3(view) * mat3(skin);
  vec3 n = normalize(frame * normal);
  vec3 t = normalize(frame * tangent.xyz);
  basis = mat3(t, tangent.w * normalize(cross(n, t)), n);
}
`;

export const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp samplerCube;

uniform sampler2D paint;
uniform sampler2D detail;
uniform sampler2D orm;
uniform sampler2D surfaceMap;
uniform samplerCube studio;
uniform sampler2D brdf;
uniform mat4 view;
uniform float intensity;
uniform vec4 factor;
uniform bool blend;

in vec2 st;
in vec3 eye;
in mat3 basis;
out vec4 pixel;

float peak(vec3 v) {
  return max(v.x, max(v.y, v.z));
}

// Integrated GGX with multiple scattering. The geometric series includes the first bounce.
vec3 reflectance(vec3 f0, vec2 lut) {
  vec3 average = (20.0 * f0 + 1.0) / 21.0;
  return (f0 * lut.x + lut.y) / (1.0 - average * (1.0 - lut.x - lut.y));
}

// GTAO polynomial for light reflected into crevices.
vec3 occlusion(vec3 color, float a) {
  float dark = (0.6417 - 0.3324 * a) * a + 0.6903;
  float bounce = (2.0404 * a - 4.7951) * a + 2.7552;
  return max(vec3(a), a * (dark + color * bounce));
}

// Khronos PBR Neutral, then the sRGB transfer function.
vec3 displayColor(vec3 light) {
  float toe = max(0.08 + peak(-light), 0.0);
  vec3 color = light - 0.04 + 6.25 * toe * toe;
  float high = peak(color);
  if (high > 0.76) {
    float mapped = 1.0 - 0.0576 / (high - 0.52);
    float saturation = 1.0 / (1.0 + 0.15 * (high - mapped));
    color = mapped * mix(vec3(1.0), color / high, saturation);
  }
  vec3 curve = 1.055 * pow(max(color, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(curve, 12.92 * color, lessThanEqual(color, vec3(0.0031308)));
}

void main() {
  vec4 base = texture(paint, st) * factor;
  vec3 surface = texture(surfaceMap, st).rgb;
  vec3 normal = normalize(basis[2]);
  vec3 slope = max(abs(dFdx(normal)), abs(dFdy(normal)));
  float r = min(1.0, max(0.045, texture(orm, st).g) + peak(slope));
  float metal = surface.b;
  vec3 bump = texture(detail, st).xyz * 2.0 - 1.0;
  mat3 frame = mat3(normalize(basis[0]), normalize(basis[1]), normal);
  vec3 n = normalize(frame * bump);
  vec3 v = normalize(eye);
  float facing = clamp(dot(n, v), 0.0, 1.0);

  vec2 lut = texture(brdf, vec2(r, facing)).rg;
  vec3 dielectric = vec3(0.04);
  vec3 gloss = reflectance(dielectric, lut);
  vec3 pigment = base.rgb * (1.0 - metal);
  vec3 diffuse = pigment * (1.0 - gloss);
  vec3 specular = mix(gloss, reflectance(base.rgb, lut), metal);

  // A little stronger than in the file, as in the rendered pictures.
  float ao = surface.r * 1.25 - 0.25;
  float visibility = ao - 1.0 + pow(max(0.0, facing + ao), exp2(-16.0 * r - 1.0));
  diffuse *= occlusion(pigment, ao);
  specular *= occlusion(mix(dielectric, base.rgb, metal), clamp(visibility, 0.0, 1.0));

  vec3 ray = mix(reflect(-v, n), n, r * r * r * r);
  float ambient = textureLod(studio, n * mat3(view), 5.0).r;
  float reflected = textureLod(studio, ray * mat3(view), 5.0 * r * (2.0 - r)).r;
  vec3 light = intensity * (ambient * diffuse + reflected * specular);
  pixel = vec4(displayColor(light), blend ? base.a : 1.0);
}
`;
