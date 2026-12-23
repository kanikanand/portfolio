export const VERT = `#version 300 es
void main() {                       // one full-screen triangle, no buffers
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMediaSize;
uniform float uPhase, uSpeed, uDetail, uDistortion, uSpread;
uniform float uCols, uRows, uPinch, uSize, uShine, uBands, uCore, uFade, uShift, uBend, uGlow, uMany;
uniform vec3 uBg, uInk, uPaper, uAccent;
uniform float uRound, uRings, uStack, uDissolve, uPile, uCross, uFlow, uFine, uChaos, uAllover;   // see STILL in states.js
uniform int uShape;                 // 0 circle, 1 rib, 2 block, 3 diamond
uniform int uMode;                  // 0 pattern, 1 media in two tones, 2 media colours
uniform sampler2D uMedia;
uniform sampler2D uCurve;           // see curveData() in states.js
out vec4 outColor;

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
  // A second, slower run follows in the same direction. Where the two overlap they cancel, so the
  // pile keeps splitting into thick and thin instead of filling up.
  vec4 two = curve(uPhase - 1.5 * outward(away) + 0.37, 4);
  float other = 0.9 * uPile * (first ? two.g : two.r);
  reach = reach + other - 2.0 * reach * other;
  float dissolved = 2.0 * smoothstep(0.03, 0.2, away) * (1.0 - smoothstep(0.45, 0.9, away));
  return reach * mix(1.0, dissolved, uDissolve);
}

// The same hits as broad stripes, for Fried
float stripe(float away, bool first) {
  vec4 one = curve(uPhase - 0.62 * outward(away), 4);
  return smoothstep(0.5, 0.56, first ? one.r : one.g);
}

// Whole turns per loop, so every layer meets itself at the loop point
float spin(int k) { return (k % 2 == 0 ? 1.0 : -1.0) * float(1 + k % 3) * uSpeed * uPhase * TAU; }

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
    sum += weights[k] * 0.5 * sin(wave + spin(k));
  }
  return sum;
}

// Rings: every high of the graph is a light ring with a dark one behind it. The
// further out it gets the higher the graph has to be to show, so a ring starts
// broad, thins out and is gone, and a bigger high carries further. Only colour
// travels. The grid stays flat and still.
float rings(vec2 pos) {
  if (uRings == 0.0) return 0.0;
  float r = length(pos * vec2(1.0, uRes.y / uRes.x)), t = timeAt(r);
  float needed = mix(0.03, 1.25, smoothstep(0.1, 1.45, r));
  float light = smoothstep(needed, needed + 0.06, curve(t, 0).r);
  float dark = smoothstep(needed, needed + 0.06, curve(t + 0.13, 0).r) * (1.0 - light) * (1.0 - smoothstep(0.7, 0.8, r));
  return uRings * (light - dark);
}

// Below 0 is dark, above 0 is light. With no layers on this is clean ovals
// around a tall core. Every layer adds a finer wave that cuts across them.
float tone(vec2 pos, float level, float flare) {
  vec2 a = abs(pos);
  float ring = length(vec2(a.x, max(0.0, a.y - uCore) * 2.0));
  float circle = max(0.0, length(pos * vec2(1.0, uRes.y / uRes.x)) * 0.85 + (0.5 - uCore) * 0.4);
  ring = mix(ring, circle, uRound);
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

// The colours in use here: the chosen ones, or the glow in their place
vec3 paper, ground;

vec3 ramp(float d, vec3 a, vec3 b, vec3 c, vec3 e) {
  return mix(mix(mix(a, b, smoothstep(0.12, 0.3, d)), c, smoothstep(0.36, 0.6, d)), e, smoothstep(0.62, 0.95, d));
}

// Soft halos, each running through its own colours. One sits in the middle, and
// the others join as the load rises.
vec3 glowAt(vec2 pos) {
  vec2 p = abs(pos) * vec2(1.0, uRes.y / uRes.x);
  float middle = length(p), side = length(p - vec2(0.95, 0.0)), top = length(p - vec2(0.0, 0.8)), corner = length(p - vec2(0.5, 0.85));
  vec3 c = ramp(middle * mix(0.72, 1.15, uMany), vec3(1.0, 0.78, 0.9), vec3(1.0, 0.95, 0.16), vec3(0.08, 0.72, 0.6), vec3(0.95, 0.34, 0.46));
  c = mix(c, vec3(0.45, 0.42, 0.95), smoothstep(0.85, 1.5, middle));
  float first = smoothstep(0.1, 0.45, uMany), second = smoothstep(0.4, 0.75, uMany), third = smoothstep(0.65, 1.0, uMany);
  c = mix(c, ramp(side * 1.25, vec3(0.1, 0.62, 0.25), vec3(0.4, 0.25, 0.95), vec3(0.82, 0.22, 0.62), vec3(1.0, 0.38, 0.46)), first * (1.0 - smoothstep(0.3, 0.85, side)));
  c = mix(c, ramp(top * 1.5, vec3(0.1, 0.42, 1.0), vec3(0.06, 0.68, 0.45), vec3(0.76, 0.52, 0.96), vec3(0.4, 0.55, 0.95)), second * (1.0 - smoothstep(0.25, 0.7, top)));
  c = mix(c, ramp(corner * 1.9, vec3(1.0, 0.5, 0.05), vec3(1.0, 0.55, 0.2), vec3(0.35, 0.55, 0.95), vec3(0.45, 0.5, 0.95)), third * (1.0 - smoothstep(0.12, 0.5, corner)));
  return c;
}

vec3 turnHue(vec3 c, float angle) {
  vec3 axis = vec3(0.57735);
  return c * cos(angle) + cross(axis, c) * sin(angle) + axis * dot(axis, c) * (1.0 - cos(angle));
}

// An image form's colour: only ever the pure colours, never a tint. The line marks
// the forms that a passing wave picks out.
vec3 mediaColor(vec2 pos, float lodCells, float line, out float light) {
  float ratio = (uRes.x / uRes.y) / (uMediaSize.x / uMediaSize.y);
  vec2 uv = vec2(pos.x, -pos.y) * (ratio > 1.0 ? vec2(1.0, 1.0 / ratio) : vec2(ratio, 1.0));   // cover
  vec4 m = textureLod(uMedia, uv * 0.5 + 0.5, log2(max(1.0, uMediaSize.y / lodCells)));
  light = step(0.5, dot(m.rgb, vec3(0.299, 0.587, 0.114)));
  vec3 c = uMode == 2 ? mix(m.rgb, clamp(turnHue(m.rgb, 2.1) * 1.25, 0.0, 1.0), line)
                      : mix(mix(uInk, paper, light), uAccent, line);
  return mix(ground, c, m.a);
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
  float flare = mix(0.34, 0.62, uPile * (1.0 - 0.4 * uCross)) * uDistortion * mix(0.6 * level * (1.0 - uRound), reach, uStack) * mix(1.0, uStack, uRound);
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
    bendAmp[i] = w * 0.17;
    bendPhase[i] = n * 1.9 + abs(rowY) * (2.0 + 1.5 * n) * uDetail + spin(i) + uChaos * side * n;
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
  if (uShape == 1 && split.x < 2.0) split.x = 2.0;   // ribs are slim, so two to a cell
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
    sum *= (1.0 - 2.0 * uCross * down) * (1.0 - 2.0 * uCross * across);
  }
  float cover = 1.0 - smoothstep(radius - aa, radius + aa, r);

  // The other shapes are measured in pixels, so corners stay true in any cell
  vec2 box = cellPx / split;
  float small = min(box.x, box.y);
  if (uShape > 0) {
    vec2 at = abs(q) * box, half_ = box * radius;
    float d;
    if (uShape == 1) {
      // Upright bars with a gap at each end, so each one is seen to move
      d = max(at.x - half_.x * 0.62, at.y - half_.y * 0.94);
    } else if (uShape == 3) {
      d = (at.x / half_.x + at.y / half_.y - 1.0) * half_.x * half_.y / length(half_);
    } else {
      float corner = 0.2 * min(half_.x, half_.y);
      vec2 e = at - half_ * 0.92 + corner;
      d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - corner;
    }
    cover = 1.0 - smoothstep(-0.7, 0.7, d);
    r = length(at) / small;                         // receptors stay round
    aa = 0.75 / small;
  }

  // Light forms take the glow of the place they are in, and a dim glow lies behind
  paper = mix(uPaper, glowAt(pos), uGlow);
  float lit = 1.0 - smoothstep(0.85, 1.4, length(pow(abs(p), vec2(1.5))));
  ground = mix(uBg, glowAt(p), 0.34 * lit * uGlow);

  vec3 color;
  float light;
  if (uMode == 0) {
    // Dark and light change over through the background colour, never in one jump
    light = step(0.0, sum);
    color = mix(ground, light > 0.5 ? paper : uInk, smoothstep(0.0, 0.06, abs(sum)));
    if (hash(dotId + 31.0) < uChaos * 0.09) color = uAccent;

    // Receptors: dots with a ring and a pupil
    if (hash(dotId + 53.0) < uChaos * 0.4 && min(restPx.x / split.x, restPx.y / split.y) > 11.0) {
      color = mix(mix(paper, uInk, light), color, smoothstep(radius * 0.66 - aa, radius * 0.66 + aa, r));
      color = mix(uAccent, color, smoothstep(radius * 0.3 - aa, radius * 0.3 + aa, r));
    }

    // The calm core dissolves around a dark line
    float calm = (1.0 - uChaos) * (1.0 - 0.7 * uGlow);
    float tall = abs(rowY) < uCore ? smoothstep(-0.12, 0.2, abs(pos.x)) : 1.0;
    float round_ = smoothstep(-0.12, 0.25, length(pos * vec2(1.0, uRes.y / uRes.x)));
    color = mix(ground, color, mix(1.0, mix(tall, round_, uRound), calm));
    if (abs(col + 0.5) < 1.0 && abs(rowY) < uCore * 0.6) color = mix(color, mix(ground, uInk, 0.65), calm * (1.0 - uRound));
  } else {
    // Thin lines where the wave crosses set heights, like contours on a map
    float step_ = uBands * 0.5, crossing = abs(fract(stirred * step_) - 0.5) / step_;
    color = mediaColor(pos, 2.0 * extent.y * split.y, 1.0 - step(0.09 * uShift, crossing), light);

    // Receptors: a ring and a pupil in the opposite colour
    if (uMode == 1 && hash(dotId + 53.0) < uChaos * 0.3 * uShift && min(restPx.x / split.x, restPx.y / split.y) > 11.0) {
      color = mix(mix(paper, uInk, light), color, smoothstep(radius * 0.66 - aa, radius * 0.66 + aa, r));
      color = mix(uAccent, color, smoothstep(radius * 0.3 - aa, radius * 0.3 + aa, r));
    }
  }

  // Shine: edges turn away from the light, with a glint on each form
  vec2 g = abs(q) / radius;
  float glint = exp(-g.x * g.x * 9.0) * (1.0 - smoothstep(0.25, 0.75, g.y));
  color = mix(color, ground, uShine * 0.6 * light * min(1.0, g.x * g.x));
  color = mix(color, mix(paper, vec3(1.0), 0.6), uShine * glint);

  // Edge fade closes in from the corners. Fried holds out longer than the rest.
  float amount = max(0.0, uFade - 0.35 * uAllover) / (1.0 - 0.35 * uAllover);
  float away = length(pow(abs(vec2(colX, rowY)), vec2(1.5)));
  float fade = 1.0 - smoothstep(0.0, 0.15, amount) * smoothstep(mix(1.15, 0.2, amount), mix(1.55, 0.95, amount), away);
  outColor = vec4(mix(ground, color, cover * fade), 1.0);
}`;
