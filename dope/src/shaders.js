export const VERT = `#version 300 es
void main() {                       // one full-screen triangle, no buffers
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMediaSize;
uniform float uPhase, uDistortion, uTrail, uStrain, uSway, uAgitation, uDrain;
uniform float uCols, uRows, uPinch, uSize, uBands, uCore, uFade;
uniform vec3 uBg, uInk, uPaper;
uniform int uMode;                  // 0 pattern, 1 media in two tones, 2 media colours
uniform sampler2D uMedia;
uniform sampler2D uCurve;           // over one loop: r response, g strain
out vec4 outColor;

const float PI = 3.14159265, TAU = 6.2831853;
const float WX = 0.18, WY = 0.3;    // width of the pinched zone on each axis

// Position to cell number, and its derivative. Cells are narrowest at 0.
float warp(float x, float n, float w) { return n * (x + uPinch * w * atan(x / w)); }
float density(float x, float n, float w) { return n * (1.0 + uPinch / (1.0 + x * x / (w * w))); }

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes;   // -1..1
  vec2 px = 2.0 / uRes;
  vec2 extent = vec2(warp(1.0, uCols, WX), warp(1.0, uRows, WY));   // cells from centre to edge

  // Rows: straight, squeezed towards the middle
  float v = warp(p.y, uRows, WY);
  float row = floor(v);
  float rowN = (row + 0.5) / extent.y;              // -1..1

  // Each row shows a moment in time: the centre is now, further out is earlier.
  // A stimulus therefore starts in the middle and travels to the edges.
  vec2 past = texture(uCurve, vec2(uPhase - abs(rowN) * uTrail, 0.5)).rg;
  float level = past.r, strain = past.g * uStrain;
  float now = texture(uCurve, vec2(uPhase, 0.5)).r;

  // Columns: the response pushes them outwards, so they trace the curve itself.
  // Displacement grows with the square of the distance from the centre, and
  // keeping the total under 0.5 stops columns from folding over.
  float push = uDistortion * 0.36 * level;
  float side = uSway * 0.12 * sin(rowN * 5.0 + uPhase * TAU)
             + uAgitation * strain * 0.09 * sin(row * 2.4 + uPhase * TAU * 24.0);
  float limit = 0.48 / max(0.48, push + abs(side));
  float flatN = warp(p.x, uCols, WX) / extent.x;
  float bend = (side - push * sign(flatN)) * limit;
  float u = extent.x * (flatN + bend * flatN * flatN);
  float du = density(p.x, uCols, WX) * (1.0 + 2.0 * bend * flatN);
  float col = floor(u);
  float colN = (col + 0.5) / extent.x;

  // Dots swell with the response and shrink as the state drains
  float drain = uDrain * strain;
  float size = uSize * mix(0.8, 1.0, min(level, 1.0)) * (1.0 - 0.5 * drain);

  // One ellipse per cell, antialiased with the known cell density
  vec2 q = vec2(fract(u), fract(v)) - 0.5;
  float r = max(length(q), 1e-4);
  float aa = length(q / r * vec2(du * px.x, density(p.y, uRows, WY) * px.y)) * 0.75;
  float cover = 1.0 - smoothstep(size * 0.5 - aa, size * 0.5 + aa, r);

  // One colour per cell
  vec3 color;
  if (uMode == 0) {
    float ring = max(abs(colN), abs(rowN) * 0.9);
    float tone = step(0.0, sin((ring - 0.25 * level) * uBands * PI));
    color = mix(uInk, uPaper, tone);
    if (abs(colN) < 0.2 && abs(rowN) < uCore * (0.3 + 0.7 * now)) color = mix(uBg, uInk, 0.3);
  } else {
    vec2 uv = vec2(colN, -rowN);                    // media bends with the grid
    float ratio = (uRes.x / uRes.y) / (uMediaSize.x / uMediaSize.y);
    uv *= ratio > 1.0 ? vec2(1.0, 1.0 / ratio) : vec2(ratio, 1.0);   // cover
    float lod = log2(max(1.0, uMediaSize.y / (2.0 * extent.y)));
    vec4 m = textureLod(uMedia, uv * 0.5 + 0.5, lod);
    color = uMode == 2 ? m.rgb : mix(uInk, uPaper, step(0.5, dot(m.rgb, vec3(0.299, 0.587, 0.114))));
    color = mix(uBg, color, m.a);
  }

  // Draining also takes the colour out
  vec3 bg = mix(uBg, vec3(dot(uBg, vec3(0.299, 0.587, 0.114))) * 0.45, drain);
  color = mix(color, bg, 0.45 * drain);

  float fade = 1.0 - uFade * smoothstep(0.65, 1.1, length(p * vec2(0.8, 0.95)));
  outColor = vec4(mix(bg, color, cover * fade), 1.0);
}`;
