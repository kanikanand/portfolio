export const VERT = `#version 300 es
void main() {                       // one full-screen triangle, no buffers
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMediaSize;
uniform float uPhase, uSpeed, uDetail, uDistortion, uSpread;
uniform float uCols, uRows, uPinch, uSize, uBands, uCore, uFade;
uniform float uRound, uRings, uStack, uPush, uPile, uCross, uFlow, uFine, uChaos, uAllover;   // see STILL in states.js
uniform bool uImage;                // an image decides light and dark, not the pattern
uniform sampler2D uMedia;
uniform sampler2D uCurve;           // see curveData() in states.js
layout(location = 0) out vec4 outLight;   // the light forms
layout(location = 1) out vec4 outDark;    // the dark forms
layout(location = 2) out vec4 outCell;    // width and height of the cells here, in units of 128 pixels, and the hits

const float PI = 3.14159265, TAU = 6.2831853;
const vec2 SHEET = vec2(1080.0, 1350.0);   // sizes count in these pixels, however large it is drawn
const float WX = 0.18, WY = 0.3;    // width of the pinched zone on each axis
const int LAYERS = 12, BENDS = 6;   // all layers shape the colour, the first six bend columns

float weights[LAYERS];
float bendAmp[BENDS + 1], bendFreq[BENDS + 1], bendPhase[BENDS + 1], bendRest[BENDS + 1];

float hash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }

// Position to cell number, and its derivative. Cells are narrowest at 0.
float warp(float x, float n, float w) { return n * (x + uPinch * w * atan(x / w)); }
float density(float x, float n, float w) { return n * (1.0 + uPinch / (1.0 + x * x / (w * w))); }

// Rows are finest at the centre. Fried's rows instead start tall there and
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
  return reach;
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
  return uRings * (1.0 - smoothstep(0.35, 0.85, r)) * curve(timeAt(r), 0).g;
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

// Whether the image is light (1) or dark (0) here. Colour moves because the forms
// travel across the picture.
float imageLight(vec2 pos, float lodCells) {
  float ratio = (uRes.x / uRes.y) / (uMediaSize.x / uMediaSize.y);
  vec2 uv = vec2(pos.x, -pos.y) * (ratio > 1.0 ? vec2(1.0, 1.0 / ratio) : vec2(ratio, 1.0));   // cover
  vec4 m = textureLod(uMedia, uv * 0.5 + 0.5, log2(max(1.0, uMediaSize.y / lodCells)));
  // Anything see-through counts as white paper
  return step(0.5, mix(1.0, dot(m.rgb, vec3(0.299, 0.587, 0.114)), m.a));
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

  // Some cells split into smaller ones, where there is room for them. That goes by
  // the size of the cell at rest, so nothing pops while the columns move.
  float restX = colX;
  for (int i = 0; i < 5; i++) restX = clamp(restX - (warp(restX, uCols, WX) - target) / density(restX, uCols, WX), 0.0, 1.8);
  vec2 restPx = SHEET * 0.5 / vec2(density(restX, uCols, WX), cells.y);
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
  if (uImage) {
    stirred = stir(pos, level, flare);
    float s = stirred * 0.5;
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
  if (!uImage) radius *= mix(1.0, mix(0.4, 1.0, smoothstep(0.0, 0.7, abs(sum))), uRound);
  float cover = 1.0 - smoothstep(radius - aa, radius + aa, r);

  float light, detail = 0.0;                        // detail: marks that stay out of a dark form
  if (uImage) {
    light = imageLight(pos, 2.0 * extent.y * split.y);
  } else {
    light = smoothstep(-0.05, 0.05, sum);
    if (hash(dotId + 31.0) < uChaos * 0.09) detail = 1.0;
    // Receptors: dots with a ring and a pupil
    if (hash(dotId + 53.0) < uChaos * 0.4 && min(restPx.x / split.x, restPx.y / split.y) > 11.0) {
      detail = max(detail, 1.0 - smoothstep(radius * 0.66 - aa, radius * 0.66 + aa, r));
    }
  }

  // Edge fade closes in from the corners. Fried holds out longer than the rest.
  float amount = max(0.0, uFade - 0.35 * uAllover) / (1.0 - 0.35 * uAllover);
  float away = length(pow(abs(vec2(colX, rowY)), vec2(1.5)));
  float fade = 1.0 - smoothstep(0.0, 0.15, amount) * smoothstep(mix(1.15, 0.2, amount), mix(1.55, 0.95, amount), away);
  float seen = cover * fade, dark = (1.0 - light) * (1.0 - detail);
  outLight = vec4(cover * (1.0 - dark));
  outDark = vec4(dark * seen);
  // The hits on their way outwards, for the inside of an image's dark forms
  float far = length(p * vec2(1.0, uRes.y / uRes.x));
  far += 0.09 * sin(p.x * 3.4 + 1.6 * sin(p.y * 2.3 + uPhase * TAU)) + 0.07 * sin(p.y * 4.3 + p.x * 1.7 - uPhase * TAU);
  far += uDistortion * 0.12 * curve(timeAt(abs(p.y)), 0).r * sin(p.x * 9.0);
  // Calm rings keep going between the hits, so no letter is ever left blank
  float pulse = 0.7 * curve(timeAt(max(0.0, far)), 0).g + 0.6 * sin((1.15 * far * uSpread - 2.0 * uPhase) * TAU);
  outCell = vec4(SHEET * 0.5 / vec2(here.y, rowAt(p.y).y) / 128.0, 0.5 + 0.5 * clamp(pulse, -1.0, 1.0), 1.0);
}`;

// Blurs forms by a share of their cell, or by a fixed amount. With uTight at 0 the
// blur follows the width and height of the cells, so forms join sideways as readily
// as up and down.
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

// Acid: the forms are melted into a height map, a broad landscape is laid under it,
// and the height picks a colour. Steep edges turn into thin contour lines and flat
// areas into pools. As the pattern moves, the colours run.
export const ACID = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uDark, uLight, uBroad;   // blurred forms
uniform vec2 uRes;
uniform sampler2D uFused;            // dark forms, blurred as for fusing
uniform sampler2D uCells;
uniform bool uImage;
uniform float uContours, uLand, uLoad, uPhase;
uniform vec3 uBg, uInk, uPaper, uAccent, uSoft, uWarm, uSpark;
out vec4 outColor;

const float TAU = 6.2831853;

vec3 ramp(float x, float load) {
  // Heights at which each colour is reached. Fried shows the full sequence. Regulated
  // goes from light forms, over one thin line, into a single pool: the other layers
  // lie out of reach, below 0 and above 1, or squeezed together at the pool's edge.
  // On the way they slide into place, so layers arrive as moving contours, and no
  // area ever fades from one colour to another.
  float calm[14] = float[14](-0.4, -0.3, -0.2, 0.13, 0.27, 0.36, 0.42, 0.42, 0.46, 0.51, 0.56, 1.05, 1.15, 1.25);
  // The dark forms of an image hold several layers, so there the pool is spread out
  if (uImage) calm = float[14](-0.4, -0.3, -0.2, 0.13, 0.27, 0.36, 0.43, 0.56, 0.58, 0.6, 0.63, 0.82, 0.9, 1.1);
  float full[14] = float[14](0.0, 0.06, 0.13, 0.13, 0.27, 0.36, 0.42, 0.56, 0.6, 0.66, 0.74, 0.86, 0.93, 1.0);
  vec3 colors[14] = vec3[14](uInk, uWarm, uInk, uInk, uPaper, uAccent, uSoft, uSoft, uAccent, uPaper, uBg, uBg, uSpark, uBg);
  // While they are squeezed together, the pool's second line and halo stay hidden
  float apart = smoothstep(0.0, 0.2, load);
  colors[8] = mix(mix(uSoft, uBg, 0.2), colors[8], apart);
  colors[9] = mix(mix(uSoft, uBg, 0.7), colors[9], apart);
  vec3 c = colors[0];
  float from = mix(calm[0], full[0], load);
  for (int i = 1; i < 14; i++) {
    float to = mix(calm[i], full[i], load);
    c = mix(c, colors[i], smoothstep(from, max(to, from + 1e-4), x));
    from = to;
  }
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
  float away = length(p * vec2(1.0, uRes.y / uRes.x)) + 0.05 * sin(p.x * 1.7 + p.y * 1.3 + t);
  // The change starts in the middle and spreads outwards with a wavy front, so even
  // where the liquid is flat it crosses as moving lines, not all at once
  float reach = 0.62 * away + 0.1 * sin(atan(p.y, p.x) * 3.0 + away * 4.0 - t) * smoothstep(0.0, 0.5, away) + 0.04 * sin(p.y * 9.0 + t);
  float load = smoothstep(0.0, 1.0, clamp(uLoad * 1.7 - 0.7 * clamp(reach, 0.0, 1.0), 0.0, 1.0));
  // Waves belong to the calm end: there they run round every form and bend its edge.
  // Fried has its own detail, so they die down on the way.
  float turn = atan(p.y, p.x), calmness = 1.0 - load;
  float wave = sin(turn * 9.0 + away * 7.0 - t) + 0.5 * sin(turn * 5.0 - away * 11.0 - t);
  uv += normalize(p + 1e-5) * 0.009 * uLand * uLand * calmness * calmness * wave * smoothstep(0.05, 0.8, away);
  vec2 bend = 0.035 * vec2(sin(p.y * 4.1 + t) + 0.6 * sin(p.y * 9.3 - t), sin(p.x * 3.7 - t) + 0.7 * sin(p.x * 8.1 + t));
  float broad = heightAt(uBroad, uv + bend);
  float form = heightAt(uDark, uv) - 0.5 * heightAt(uLight, uv);
  // Wide swells that drift up and down through the image
  float land = sin(p.y * 3.4 + 0.9 * sin(p.x * 1.9 + t) + 0.35 * sin(p.x * 5.3 - t) + t)
             + 0.45 * sin(p.y * 1.7 - p.x * 1.3 - t);
  float height = 0.42 + uLand * 0.12 * land + 0.5 * (broad - 0.45) + 0.3 * form;

  // Regulated: one smooth wave runs outwards in near circles, under solid dark forms
  float solid = smoothstep(0.4, 0.56, heightAt(uFused, uv));
  float dark = max(heightAt(uDark, uv), 0.9 * solid);
  float inside = 0.0, swell = 0.1;
  if (uImage) {
    // The forms of an image are too solid to show rings by themselves. So each hit runs
    // through them as layers of colour, and the ground behind keeps quieter.
    float hit = texture(uCells, uv).b * 2.0 - 1.0;
    // Only from their edges inwards, so the outline stays whole
    inside = smoothstep(0.5, 0.88, dark) * (hit < 0.0 ? 0.37 * hit - 0.1 : 0.21 * hit - 0.1);
    swell = 0.05;
  }
  float calm = 0.27 + uLand * swell * sin(away * 5.0 - t) * (1.0 - dark) + 0.6 * dark + inside - 0.12 * heightAt(uLight, uv);

  height = mix(calm, height, load);
  // Contours above 1 fold the ramp back on itself, for more lines
  float x = height * uContours;
  x = abs(mod(x + 1.0, 2.0) - 1.0);
  outColor = vec4(ramp(x, load), 1.0);
}`;
