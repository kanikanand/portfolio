export const VERT = `#version 300 es
void main() {                       // one full-screen triangle, no buffers
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMediaSize;
uniform float uPhase, uDistortion, uTrail, uStrain, uSway, uAgitation, uDrain;
uniform float uCols, uRows, uPinch, uSize, uBands, uCore, uFade, uFlips;
uniform vec3 uBg, uInk, uPaper;
uniform int uMode;                  // 0 pattern, 1 media in two tones, 2 media colours
uniform sampler2D uMedia;
uniform sampler2D uCurve;           // over one loop: r response, g strain
out vec4 outColor;

const float PI = 3.14159265, TAU = 6.2831853;
const float WX = 0.18, WY = 0.3;    // width of the pinched zone on each axis

const float K = 4.6;                // how often column width varies across the canvas

float hash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }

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
  float dv = density(p.y, uRows, WY);

  // Where the row's centre sits on screen, -1..1, by Newton's method. An
  // estimate would vary across a row and split its colours.
  float rowY = p.y;
  for (int i = 0; i < 4; i++) rowY -= (warp(rowY, uRows, WY) - row - 0.5) / density(rowY, uRows, WY);


  // Each row shows a moment in time: the centre is now, further out is earlier.
  // A stimulus therefore starts in the middle and travels to the edges.
  vec2 past = texture(uCurve, vec2(uPhase - abs(rowY) * uTrail, 0.5)).rg;
  float level = past.r, strain = past.g * uStrain;
  float now = texture(uCurve, vec2(uPhase, 0.5)).r;

  // Columns: a sine squeezes some and widens others, and the response slides
  // that sine sideways, so column edges meander in the shape of the curve.
  // Keeping the amount under 1 stops columns from folding over.
  float amount = min(0.85, uDistortion * (0.2 + 0.8 * level));
  float side = p.x < 0.0 ? -1.0 : 1.0;              // each half meanders a little differently
  float slide = 3.0 + 0.45 * side - 1.9 * uDistortion * level
              + uSway * 0.9 * side * sin(rowY * 4.0 + uPhase * TAU)
              + uAgitation * strain * 0.5 * sin(row * 2.4 + uPhase * TAU * 24.0);
  float flatN = abs(warp(p.x, uCols, WX)) / extent.x;
  float u = side * extent.x * (flatN + amount * (sin(flatN * K + slide) - sin(slide)) / K);
  float du = density(p.x, uCols, WX) * (1.0 + amount * cos(flatN * K + slide));
  float col = floor(u);
  float colN = (col + 0.5) / extent.x;

  // Where the dot's centre sits on screen, by Newton's method. An estimate
  // would vary across a wide dot and split its colour.
  float colX = abs(p.x), target = abs(col + 0.5);
  for (int i = 0; i < 5; i++) {
    float f = warp(colX, uCols, WX) / extent.x;
    float at = extent.x * (f + amount * (sin(f * K + slide) - sin(slide)) / K);
    float slope = density(colX, uCols, WX) * (1.0 + amount * cos(f * K + slide));
    colX = clamp(colX - (at - target) / slope, 0.0, 1.5);
  }

  // Dots swell with the response and shrink as the state drains
  float drain = uDrain * strain;
  float size = uSize * mix(0.8, 1.0, min(level, 1.0)) * (1.0 - 0.5 * drain);

  // One ellipse per cell, antialiased with the known cell density
  vec2 q = vec2(fract(u), fract(v)) - 0.5;
  float r = max(length(q), 1e-4);
  float aa = length(q / r * vec2(du * px.x, dv * px.y)) * 0.75;
  float cover = 1.0 - smoothstep(size * 0.5 - aa, size * 0.5 + aa, r);

  // Rings around a tall core. They follow the columns halfway, so they bend
  // with the grid but keep an oval outline.
  float ring = length(vec2(mix(abs(colN), abs(colX), 0.5), max(0.0, abs(rowY) - uCore) * 2.4));

  // One colour per cell
  vec3 color;
  if (uMode == 0) {
    float tone = step(0.0, sin((ring + 0.15 - 0.12 * level) * uBands * PI));
    // Small patches misfire, more often at a peak or under stacking strain
    float chance = uFlips * (0.05 + 0.2 * level + 0.25 * uAgitation * strain);
    if (hash(vec2(floor(col / 2.0), floor(row / 3.0))) < chance) tone = 1.0 - tone;
    color = mix(uInk, uPaper, tone);
    // The core dissolves, leaving a dark line whose length is the response now
    if (abs(rowY) < uCore) color = mix(uBg, color, smoothstep(-0.12, 0.2, abs(colX)));
    if (abs(col + 0.5) < 1.0 && abs(rowY) < uCore * (0.25 + 0.75 * now)) color = mix(uBg, uInk, 0.65);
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

  float fade = 1.0 - uFade * smoothstep(0.85, 1.22, length(pow(abs(vec2(colX, rowY)), vec2(1.5))));
  outColor = vec4(mix(bg, color, cover * fade), 1.0);
}`;
