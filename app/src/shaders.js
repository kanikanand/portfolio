export const VERT = `#version 300 es
void main() {                       // one full-screen triangle, no buffers
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMediaSize;
uniform float uPhase, uSpeed, uDetail, uDistortion, uSpread;
uniform float uCols, uRows, uPinch, uSize, uShine, uBands, uCore, uFade, uBend;
uniform vec3 uBg, uInk, uPaper, uAccent;
uniform float uRound, uRings, uStack, uPush, uDissolve, uPile, uCross, uFlow, uFine, uChaos, uAllover;   // see STILL in states.js
uniform int uShape;                 // 0 circle, 1 diamond
uniform int uMode;                  // 0 pattern, 1 media in two tones, 2 media colours
uniform sampler2D uMedia;
uniform sampler2D uCurve;           // see curveData() in states.js
layout(location = 0) out vec4 outColor;   // the image, and in alpha what fused forms must not cover
layout(location = 1) out vec4 outDark;    // the dark forms alone, for fusing
layout(location = 2) out vec4 outCell;    // width and height of the cells here, in units of 128 pixels

const float PI = 3.14159265, TAU = 6.2831853;
const float WX = 0.18, WY = 0.3;    // width of the pinched zone on each axis
const int LAYERS = 12, BENDS = 6;   // all layers shape the colour, the first six bend columns

float weights[LAYERS];
float bendAmp[BENDS + 1], bendFreq[BENDS + 1], bendPhase[BENDS + 1], bendRest[BENDS + 1];

float hash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }

// Position to cell number, and its derivative. Cells are narrowest at 0.
float warp(float x, float n, float w) { return n * (x + uPinch * w * atan(x / w)); }
float density(float x, float n, float w) { return n * (1.0 + uPinch / (1.0 + x * x / (w * w))); }

// Rows are finest at the centre. Stacking's rows instead start tall there and
// tighten towards the top and bottom, as its stimuli do.
vec2 rowAt(float y) {
  vec2 centred = vec2(warp(y, uRows, WY), density(y, uRows, WY));
  if (uStack == 0.0) return centred;
  float s = abs(y), c = uPinch * 0.12;
  float n = 1.75 * warp(1.0, uRows, WY) / (1.0 + c);
  vec2 stacked = vec2(sign(y) * n * (s + c * pow(s, 2.2)), n * (1.0 + 2.2 * c * pow(s, 1.2)));
  return mix(centred, stacked, uStack);
}

// The graph at a time in the loop. It repeats, so any time will do.
vec4 curve(float t, int line) { return texture(uCurve, vec2(t, (float(line) + 0.5) / 5.0)); }

// The time shown at a distance from the centre. The graph flows outwards, broad at
// the core, and slows down and tightens towards the edge.
float outward(float away) { return away * (0.45 + 0.65 * away) * uFlow * uSpread; }
float timeAt(float away) { return uPhase - outward(away); }

// How far bands reach at a distance from the centre. The flag picks which half of
// the hits this side gets.
float bandsAt(float away, bool first) {
  vec4 one = curve(timeAt(away), 4);
  float reach = first ? one.r : one.g;
  // A second run moves at its own pace. Where the two overlap they cancel, so the
  // pile keeps splitting into thick and thin instead of filling up.
  vec4 two = curve(2.0 * uPhase - 1.5 * outward(away) + 0.37, 4);
  float other = 0.9 * uPile * max(0.0, first ? two.g : two.r);
  float high = max(0.0, reach);
  reach = min(0.0, reach) + high + other - 2.0 * high * other;
  float dissolved = 2.0 * smoothstep(0.03, 0.2, away) * (1.0 - smoothstep(0.45, 0.9, away));
  return reach * mix(1.0, dissolved, uDissolve);
}

// The same hits as broad stripes, for Fried. They start thin and widen.
float stripe(float away, bool first) {
  vec4 one = curve(uPhase - 0.62 * outward(away), 4);
  return smoothstep(mix(1.0, 0.5, uCross), mix(1.06, 0.56, uCross), first ? one.r : one.g);
}

// Each layer's phase, and how strongly it shows. It makes whole turns per loop, so
// it meets itself at the loop point. Between two speeds both are blended, which
// keeps that true and never snaps from one to the other.
vec2 spin(int k) {
  float turn = (k % 2 == 0 ? 1.0 : -1.0) * float(1 + k % 3) * uPhase * TAU;
  float slow = turn * floor(uSpeed), part = fract(uSpeed);
  if (part == 0.0) return vec2(slow, 1.0);
  vec2 both = mix(vec2(cos(slow), sin(slow)), vec2(cos(slow + turn), sin(slow + turn)), part);
  return vec2(atan(both.y, both.x + 1e-6), length(both));
}

// Distance from the centre line to column number (x) and its slope (y)
vec2 columnAt(float x, float extent) {
  float f = warp(x, uCols, WX) / extent;
  float at = f, slope = 1.0;
  for (int i = 0; i <= BENDS; i++) {
    float a = f * bendFreq[i] + bendPhase[i];
    at += bendAmp[i] * (sin(a) - bendRest[i]);
    slope += bendAmp[i] * bendFreq[i] * cos(a);
  }
  return vec2(extent * at, density(x, uCols, WX) * slope);
}

// The screen position of a column number, and the density there: Newton's
// method, kept inside a bracket
vec2 columnCentre(float target, float x, float extent) {
  float lo = 0.0, hi = 1.8;
  vec2 found = columnAt(x, extent);
  for (int i = 0; i < 8; i++) {
    if (abs(found.x - target) < 0.002) break;
    if (found.x > target) hi = x; else lo = x;
    float next = x - (found.x - target) / found.y;
    x = next > lo && next < hi ? next : 0.5 * (lo + hi);
    found = columnAt(x, extent);
  }
  return vec2(x, found.y);
}

// The layers of motion that are switched on, as finer and finer waves
float layersAt(vec2 pos) {
  vec2 a = abs(pos);
  float sum = 0.0;
  for (int k = 0; k < LAYERS; k++) {
    float n = float(k), angle = n * 2.4 + 0.5;
    float wave = dot(a, vec2(cos(angle), 1.25 * sin(angle))) * (4.0 + 1.7 * n) * uDetail;
    // Mirrored left to right and top to bottom until uChaos pulls it apart
    wave += uChaos * 2.2 * sin(pos.x * 1.7 + pos.y * 2.3 + n);
    vec2 turn = spin(k);
    sum += weights[k] * 0.5 * turn.y * sin(wave + turn.x);
  }
  return sum;
}

// Rings: each hit sends out one thick band and then thinner and thinner ones, which
// weaken until only the resting shape is left. Only colour travels. The grid stays
// flat and still.
float rings(vec2 pos) {
  if (uRings == 0.0) return 0.0;
  float r = length(pos * vec2(1.0, uRes.y / uRes.x));
  return uRings * (1.0 - smoothstep(0.7, 1.6, r)) * curve(timeAt(r), 0).g;
}

// Below 0 is dark, above 0 is light. With no layers on this is clean ovals
// around a tall core. Every layer adds a finer wave that cuts across them.
float tone(vec2 pos, float level, float flare) {
  vec2 a = abs(pos);
  float ring = length(vec2(a.x, max(0.0, a.y - uCore) * 2.0));
  float circle = max(0.0, length(pos * vec2(1.0, uRes.y / uRes.x)) * 0.85 + (0.5 - uCore) * 0.4);
  // A high opens the form up a little. Below baseline it closes in.
  float graph = curve(timeAt(length(pos * vec2(1.0, uRes.y / uRes.x))), 0).r;
  circle -= uDistortion * (0.1 * max(0.0, graph) + 0.75 * min(0.0, graph));
  ring = mix(ring, max(0.0, circle), uRound);
  float sum = 1.15 * sin((ring + 0.15 - 0.12 * level - flare) * uBands * PI);
  return sum + 2.3 * rings(pos) + layersAt(pos);
}

// How strongly the current state stirs one form of an image, -1..1. This is the
// states' motion without the pattern's own bands. The core stays calm.
float stir(vec2 pos, float level, float flare) {
  float f = 0.75 * layersAt(pos) + 1.1 * rings(pos) + 5.0 * flare + 0.6 * level * (1.0 - uRound);
  if (uCross > 0.0) f += 1.6 * uCross * (stripe(abs(pos.x) * 1.15, pos.x > 0.0) - 0.4);
  f *= smoothstep(uCore * 0.3 - 0.01, uCore * 0.9, length(pos * vec2(1.0, uRes.y / uRes.x)));
  return f / (1.0 + abs(f));
}

// An image form shows the picture's own light and dark, or its own colour, and
// nothing else. Colour moves because the forms travel across the picture.
vec3 mediaColor(vec2 pos, float lodCells, out float light) {
  float ratio = (uRes.x / uRes.y) / (uMediaSize.x / uMediaSize.y);
  vec2 uv = vec2(pos.x, -pos.y) * (ratio > 1.0 ? vec2(1.0, 1.0 / ratio) : vec2(ratio, 1.0));   // cover
  vec4 m = textureLod(uMedia, uv * 0.5 + 0.5, log2(max(1.0, uMediaSize.y / lodCells)));
  light = step(0.5, dot(m.rgb, vec3(0.299, 0.587, 0.114)));
  vec3 c = uMode == 2 ? m.rgb : mix(uInk, uPaper, light);
  return mix(uBg, c, m.a);
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes;   // -1..1
  vec2 px = 2.0 / uRes;
  vec2 extent = vec2(warp(1.0, uCols, WX), warp(1.0, uRows, WY));   // cells from centre to edge

  // Rows: straight, squeezed towards the middle
  float v = rowAt(p.y).x;
  float row = floor(v);
  float rowY = p.y;                                 // the row's centre on screen, by Newton's method
  for (int i = 0; i < 4; i++) {
    vec2 at = rowAt(rowY);
    rowY -= (at.x - row - 0.5) / at.y;
  }

  // Read the graph at this row's distance from the centre. Bands are hits that
  // land above and below the centre in turn.
  float t = timeAt(abs(rowY));
  float reach = bandsAt(abs(rowY), rowY > 0.0);
  float level = mix(curve(t, 0).r * mix(1.0, 0.15, uRound), reach, uStack);
  float flare = uPush * uDistortion * mix(0.6 * level * (1.0 - uRound), reach, uStack) * mix(1.0, uStack, uRound);
  for (int k = 0; k < LAYERS; k += 4) {
    vec4 w = curve(t, 1 + k / 4);
    weights[k] = w.x; weights[k + 1] = w.y; weights[k + 2] = w.z; weights[k + 3] = w.w;
  }

  // Columns: one calm bend is always there. A passing high only nudges it, so the
  // grid stays settled and the high shows as colour.
  // Active layers add quicker bends on top. The amounts stay under 1 in total,
  // which stops columns from folding over.
  float side = p.x < 0.0 ? -1.0 : 1.0;
  bendFreq[0] = 4.6;
  bendAmp[0] = 0.3 + 0.15 * level;
  bendPhase[0] = 3.0 - 0.4 * level + 0.25 * sin(rowY * 2.5 + uPhase * TAU);
  float total = bendAmp[0];
  for (int i = 1; i <= BENDS; i++) {
    float n = float(i), w = weights[i - 1];
    bendFreq[i] = 3.0 + 2.1 * n;
    vec2 turn = spin(i);
    bendAmp[i] = w * 0.17 * turn.y;
    bendPhase[i] = n * 1.9 + abs(rowY) * (2.0 + 1.5 * n) * uDetail + turn.x + uChaos * side * n;
    total += bendAmp[i];
  }
  float scale = uDistortion * min(1.0, 0.88 / total);
  for (int i = 0; i <= BENDS; i++) {
    bendAmp[i] *= scale / bendFreq[i];
    bendRest[i] = sin(bendPhase[i]);
  }

  vec2 here = columnAt(abs(p.x), extent.x);
  float u = side * here.x;
  float col = floor(u);

  float target = abs(col + 0.5);
  vec2 found = columnCentre(target, abs(p.x), extent.x);   // where the column sits, and its density
  float colX = found.x;
  vec2 cells = vec2(found.y, rowAt(rowY).y);   // density at the centre
  vec2 cellPx = uRes * 0.5 / cells;

  // Some cells split into smaller ones, where there is room for them. That goes by
  // the size of the cell at rest, so nothing pops while the columns move.
  float restX = colX;
  for (int i = 0; i < 5; i++) restX = clamp(restX - (warp(restX, uCols, WX) - target) / density(restX, uCols, WX), 0.0, 1.8);
  vec2 restPx = uRes * 0.5 / vec2(density(restX, uCols, WX), cells.y);
  vec2 id = vec2(col, row);
  float pick = hash(id + 7.0);
  vec2 split = vec2(1.0);
  if (pick < uFine) {
    split = vec2(restPx.x > 2.0 * restPx.y ? 4.0 : 2.0, 2.0);
    if (pick < uFine * 0.35 && min(restPx.x, restPx.y) > 21.0) split = vec2(3.0);
    if (min(restPx.x / split.x, restPx.y / split.y) < 5.0) split = vec2(restPx.x > 2.0 * restPx.y ? 2.0 : 1.0, 1.0);
  }
  vec2 inCell = vec2(fract(u), fract(v)) * split;
  vec2 sub = min(floor(inCell), split - 1.0);
  vec2 q = inCell - sub - 0.5;
  vec2 pos = vec2(side * colX, rowY) + ((sub + 0.5) / split - 0.5) / cells;
  vec2 dotId = id * 5.0 + sub;

  // The forms of an image travel across the picture, so its colours pass through
  // them. The state also acts on each form itself.
  float stirred = 0.0;
  if (uMode != 0) {
    stirred = stir(pos, level, flare);
    float s = stirred * uBend;
    q.x += 0.75 * s * q.y;                                              // lean
    q /= vec2(1.0 - 0.6 * max(0.0, -s), 1.0 - 0.5 * max(0.0, s));      // go thin, or go short
  }

  // The ellipse, antialiased with the known density
  float r = max(length(q), 1e-4);
  float aa = length(q / r * split * vec2(here.y * px.x, rowAt(p.y).y * px.y)) * 0.75;
  float radius = 0.5 * uSize;
  float sum = tone(pos, level, flare);

  // Fried: broad vertical and horizontal stripes of the same hits run through the
  // pile, and light and dark swap wherever they pass
  if (uCross > 0.0) {
    float torn = 0.035 * layersAt(pos);
    float across = stripe(abs(pos.y) + torn, pos.y > 0.0), down = stripe(abs(pos.x) * 1.15 + torn, pos.x > 0.0);
    sum *= (1.0 - 2.0 * down) * (1.0 - 2.0 * across);
  }
  // Rings have no hard edges: forms shrink where light turns to dark
  if (uMode == 0) radius *= mix(1.0, mix(0.4, 1.0, smoothstep(0.0, 0.7, abs(sum))), uRound);
  float cover = 1.0 - smoothstep(radius - aa, radius + aa, r);

  // Diamonds are measured in pixels, so their edges stay crisp in any cell
  vec2 box = cellPx / split;
  float small = min(box.x, box.y);
  if (uShape > 0) {
    vec2 at = abs(q) * box, half_ = box * radius;
    float d = (at.x / half_.x + at.y / half_.y - 1.0) * half_.x * half_.y / length(half_);
    cover = 1.0 - smoothstep(-0.7, 0.7, d);
    r = length(at) / small;                         // receptors stay round
    aa = 0.75 / small;
  }

  vec3 color;
  float light, detail = 0.0;                        // detail: marks that stay on top of a dark form
  if (uMode == 0) {
    light = smoothstep(-0.05, 0.05, sum);
    color = mix(uInk, uPaper, light);
    if (hash(dotId + 31.0) < uChaos * 0.09) { color = uAccent; detail = 1.0; }

    // Receptors: dots with a ring and a pupil
    if (hash(dotId + 53.0) < uChaos * 0.4 && min(restPx.x / split.x, restPx.y / split.y) > 11.0) {
      color = mix(mix(uPaper, uInk, light), color, smoothstep(radius * 0.66 - aa, radius * 0.66 + aa, r));
      color = mix(uAccent, color, smoothstep(radius * 0.3 - aa, radius * 0.3 + aa, r));
      detail = max(detail, 1.0 - smoothstep(radius * 0.66 - aa, radius * 0.66 + aa, r));
    }

    // The calm core dissolves around a dark line
    float calm = 1.0 - uChaos;
    float tall = abs(rowY) < uCore ? smoothstep(-0.12, 0.2, abs(pos.x)) : 1.0;
    float round_ = smoothstep(-0.12, 0.25, length(pos * vec2(1.0, uRes.y / uRes.x)));
    color = mix(uBg, color, mix(1.0, mix(tall, round_, uRound), calm));
    if (abs(col + 0.5) < 1.0 && abs(rowY) < uCore * 0.6) color = mix(color, mix(uBg, uInk, 0.65), calm * (1.0 - uRound));
  } else {
    color = mediaColor(pos, 2.0 * extent.y * split.y, light);
  }

  // Shine: edges turn away from the light, with a glint on each form
  vec2 g = abs(q) / radius;
  float glint = exp(-g.x * g.x * 9.0) * (1.0 - smoothstep(0.25, 0.75, g.y));
  color = mix(color, uBg, uShine * 0.6 * light * min(1.0, g.x * g.x));
  color = mix(color, mix(uPaper, vec3(1.0), 0.6), uShine * glint);

  // Edge fade closes in from the corners. Fried holds out longer than the rest.
  float amount = max(0.0, uFade - 0.35 * uAllover) / (1.0 - 0.35 * uAllover);
  float away = length(pow(abs(vec2(colX, rowY)), vec2(1.5)));
  float fade = 1.0 - smoothstep(0.0, 0.15, amount) * smoothstep(mix(1.15, 0.2, amount), mix(1.55, 0.95, amount), away);
  float seen = cover * fade, dark = (1.0 - light) * (1.0 - detail);
  outColor = vec4(mix(uBg, color, seen), cover * (1.0 - dark));
  outDark = vec4(color, 1.0) * dark * seen;
  outCell = vec4(uRes * 0.5 / vec2(here.y, rowAt(p.y).y) / 128.0, 0.0, 1.0);
}`;

// Fusing: the dark forms are blurred, and wherever enough of that blur gathers the
// gap is filled. So neighbours grow together and notches between them close, while
// a form on its own stays as it is. Two blurs are used together:
// a tight one that joins thin strands, and one that follows the width and height of
// the cells, so forms join sideways as readily as up and down.
export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uImage, uCell;
uniform float uScale;               // size of the source against the target
uniform float uReach;               // one standard deviation, as a share of a cell
uniform vec2 uAxis;
uniform float uTight;               // 1: the shorter side of a cell counts both ways
uniform float uFixed;               // above 0: the same reach everywhere, in pixels
uniform vec2 uRes;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uImage, 0)) * uScale;
  vec2 cell = texture(uCell, uv).rg * 128.0;
  cell = mix(cell, vec2(min(cell.x, cell.y)), uTight);
  vec2 reach = uFixed > 0.0 ? vec2(uFixed) : clamp(cell * uReach, 2.0, 32.0);
  vec2 step_ = uAxis * reach / uRes;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -10; i <= 10; i++) {
    float x = float(i) * 0.25, w = exp(-0.5 * x * x);
    sum += w * texture(uImage, uv + x * step_);
    total += w;
  }
  outColor = sum / total;
}`;

export const FUSE = `#version 300 es
precision highp float;
uniform sampler2D uImage, uTightDark, uWideDark;
uniform vec2 uRes;
uniform float uFuse;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec4 image = texture(uImage, uv), dark = texture(uTightDark, uv), wide = texture(uWideDark, uv);
  if (wide.a > dark.a) dark = wide;
  float fused = smoothstep(0.4, 0.56, dark.a) * smoothstep(0.0, 0.08, uFuse) * (1.0 - image.a);
  outColor = vec4(mix(image.rgb, dark.rgb / max(dark.a, 1e-3), fused), 1.0);
}`;

// Acid: the forms are melted into a height map, a broad landscape is laid under it,
// and the height picks a colour. Steep edges turn into thin contour lines and flat
// areas into pools. As the pattern moves, the colours run.
export const ACID = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uImage, uDark, uLight, uBroad;   // the finished image, then blurred forms
uniform vec2 uRes;
uniform sampler2D uCurve;
uniform sampler2D uFused;            // dark forms, blurred as for fusing
uniform float uAcid, uContours, uRich, uFuse, uPhase;
uniform vec3 uBg, uInk, uPaper, uAccent;
out vec4 outColor;

const float TAU = 6.2831853;

vec3 ramp(float x) {
  vec3 soft = mix(uAccent, uPaper, 0.45);
  vec3 warm = mix(uInk, 1.0 - uBg, 0.22);          // the odd one out, opposite the background
  vec3 colors[13] = vec3[13](uInk, warm, uInk, uPaper, uAccent, soft, soft, uAccent, uPaper, uBg, uBg, mix(uBg, 1.0 - uBg, 0.6), uBg);
  float stops[13] = float[13](0.0, 0.06, 0.13, 0.27, 0.36, 0.42, 0.56, 0.6, 0.66, 0.74, 0.86, 0.93, 1.0);
  // The full sequence is for Fried. Before that the liquid goes straight from light
  // forms, over one thin line, into a single pool. Layers join one at a time.
  float pool = smoothstep(0.0, 0.33, uRich), more = smoothstep(0.6, 1.0, uRich);
  colors[1] = mix(uInk, colors[1], more);
  colors[6] = mix(uBg, colors[6], pool);
  colors[7] = mix(uBg, colors[7], pool);
  colors[8] = mix(uBg, colors[8], more);
  colors[11] = mix(uBg, colors[11], more);
  vec3 c = colors[0];
  for (int i = 1; i < 13; i++) c = mix(c, colors[i], smoothstep(stops[i - 1], stops[i], x));
  return c;
}

// Smooth enlarging of a half-size image: four samples in place of sixteen
float heightAt(sampler2D image, vec2 uv) {
  vec2 size = vec2(textureSize(image, 0)), at = uv * size - 0.5, f = fract(at), i = floor(at);
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - 0.5 + w1 / g0) / size, b = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * texture(image, a).a + g1.x * texture(image, vec2(b.x, a.y)).a)
       + g1.y * (g0.x * texture(image, vec2(a.x, b.y)).a + g1.x * texture(image, b).a);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes, p = uv * 2.0 - 1.0;
  // The landscape bends slowly. Whole turns, so the loop still joins.
  float t = uPhase * TAU;
  vec2 bend = 0.035 * vec2(sin(p.y * 4.1 + t) + 0.6 * sin(p.y * 9.3 - t), sin(p.x * 3.7 - t) + 0.7 * sin(p.x * 8.1 + t));
  float broad = heightAt(uBroad, uv + bend);
  // In the calmer states fused dark forms count as solid, so they make one even pool
  float solid = smoothstep(0.4, 0.56, heightAt(uFused, uv)) * smoothstep(0.0, 0.08, uFuse);
  float dark = heightAt(uDark, uv);
  dark = mix(max(dark, 0.9 * solid), dark, uRich);
  float form = dark - mix(0.33, 0.5, uRich) * heightAt(uLight, uv);
  // Fried only: wide swells that drift through the image, in the shape of the graph
  float along = p.y + 0.26 * sin(p.x * 1.9 + t) + 0.1 * sin(p.x * 5.3 - t);
  float land = 0.75 * texture(uCurve, vec2(uPhase + 0.5 * along, 0.1)).b;
  float height = mix(0.365, 0.42, uRich) + smoothstep(0.6, 1.0, uRich) * 0.24 * land
               + mix(0.15, 0.5, uRich) * (broad - 0.45) + mix(0.6, 0.3, uRich) * form;
  // Contours above 1 fold the ramp back on itself, for more lines
  float x = height * uContours;
  x = abs(mod(x + 1.0, 2.0) - 1.0);
  outColor = vec4(mix(texture(uImage, uv).rgb, ramp(x), uAcid), 1.0);
}`;
