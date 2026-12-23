export const VERT = `#version 300 es
void main() {                       // one full-screen triangle, no buffers
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMediaSize;
uniform float uPhase, uSpeed, uDetail, uDistortion, uComplexity, uTrail, uLetGo;
uniform float uCols, uRows, uPinch, uSize, uShine, uBands, uCore, uFade, uShift, uBend;
uniform vec3 uBg, uInk, uPaper, uAccent;
uniform vec2 uRipples[4];           // age and strength
uniform vec2 uTarget, uPull;        // what is chased, and where the grid is drawn to
uniform float uRound, uStack, uBreath, uLean, uChase, uSag;   // see motionAt() in states.js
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

// Rows for the centred grid. Stacking's rows instead start tall at the bottom
// and tighten towards the top, as its stimuli do.
vec2 rowAt(float y) {
  vec2 centred = vec2(warp(y, uRows, WY), density(y, uRows, WY));
  if (uStack == 0.0) return centred;
  float s = max(0.0, y * 0.5 + 0.5), c = uPinch * 0.33;
  float n = 2.4 * warp(1.0, uRows, WY) / (1.0 + c);
  vec2 climbing = vec2(n * (y * 0.5 + 0.5 + c * pow(s, 2.2)) - 1.2 * warp(1.0, uRows, WY), 0.5 * n * (1.0 + 2.2 * c * pow(s, 1.2)));
  return mix(centred, climbing, uStack);
}

// Water around the centre: height (z) and how far it pushes a point (xy).
// Each ripple is a few soft waves behind an expanding front.
vec3 water(vec2 p) {
  float aspect = uRes.y / uRes.x;
  vec2 q = p * vec2(1.0, aspect);
  float r = length(q), height = 0.0, push = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uRipples[i].x;
    float behind = age / (0.07 + uTrail) - r;       // distance to the front
    float spread = 0.32 + 1.2 * age;
    float body = uRipples[i].y * exp(-pow((behind - 0.3) / spread, 2.0)) / (1.0 + 0.35 * r);
    height += body * sin(behind * 14.0);
    push += body * cos(behind * 14.0);
  }
  vec2 dir = q / max(r, 1e-4) * smoothstep(0.0, 0.25, r);
  return vec3(dir * push * 0.034 * uDistortion / vec2(1.0, aspect), height * uComplexity);
}

// The other ways the grid moves: breathing, leaning in, chasing and sagging.
// Unlike water these carry the pattern along with the cells.
vec2 drift(vec2 p) {
  vec2 aspect = vec2(1.0, uRes.y / uRes.x), q = p * aspect;
  float r2 = dot(q, q);
  vec2 move = p * (0.09 * uBreath + 0.42 * uLean * exp(-0.35 * r2));
  vec2 away = q - uPull * aspect;
  move += uChase * 0.62 * away * exp(-2.2 * dot(away, away)) / aspect;
  move.y += uSag * 0.42 * (1.0 - 0.8 * min(1.0, p.x * p.x));
  return move * uDistortion;
}

vec2 moveAt(vec2 p) { return water(p).xy + drift(p); }

vec4 curve(float t, int line) {
  float y = (float(line) + 0.5) / 4.0;
  return mix(texture(uCurve, vec2(t, y)), texture(uCurve, vec2(0.0, y)), uLetGo);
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
float layersAt(vec2 pos, float chaos) {
  vec2 a = abs(pos);
  float sum = 0.0;
  for (int k = 0; k < LAYERS; k++) {
    float n = float(k), angle = n * 2.4 + 0.5;
    float wave = dot(a, vec2(cos(angle), 1.25 * sin(angle))) * (4.0 + 1.7 * n) * uDetail;
    // Mirrored left to right and top to bottom until chaos pulls it apart
    wave += chaos * 2.2 * sin(pos.x * 1.7 + pos.y * 2.3 + n);
    sum += weights[k] * 0.5 * sin(wave + spin(k));
  }
  return sum;
}

// Below 0 is dark, above 0 is light. With no layers on this is clean ovals
// around a tall core. Every layer adds a finer wave that cuts across them.
float tone(vec2 pos, float level, float chaos, float flare) {
  vec2 a = abs(pos);
  float ring = length(vec2(a.x, max(0.0, a.y - uCore) * 2.0));
  // Still water rests in circles, so ripples pass through without a clash
  float circle = max(0.0, length(pos * vec2(1.0, uRes.y / uRes.x)) * 0.85 + (0.5 - uCore) * 0.4);
  ring = mix(ring, circle, uRound);
  float sum = 1.15 * sin((ring + 0.15 - 0.12 * level - flare) * uBands * PI);
  return sum + layersAt(pos, chaos);
}

// How strongly the current state stirs one form of an image, -1..1. This is the
// states' motion without the pattern's own bands.
float stir(vec2 pos, vec2 form, float level, float chaos, float flare, float swell) {
  vec2 aspect = vec2(1.0, uRes.y / uRes.x);
  float r = length(pos * aspect), near = length((pos - uTarget) * aspect);
  float f = 0.75 * layersAt(form, chaos) + 1.7 * swell;
  f += uBreath * 0.9 * cos(r * 3.0) + uLean * 1.3 * cos(r * 5.0) * exp(-0.5 * r * r);
  f += uChase * 2.0 * exp(-7.0 * near * near) + 5.0 * flare;
  f += uSag * 1.4 * sin(form.y * 7.0 + form.x * 2.0) + 0.5 * level * (1.0 - uRound);
  return f / (1.0 + abs(f));
}

vec3 turnHue(vec3 c, float angle) {
  vec3 axis = vec3(0.57735);
  return c * cos(angle) + cross(axis, c) * sin(angle) + axis * dot(axis, c) * (1.0 - cos(angle));
}

// An image form's colour. Dark forms stay darker than light ones, so the
// picture still reads while its colours shift.
vec3 mediaColor(vec2 pos, float lodCells, float shift) {
  float ratio = (uRes.x / uRes.y) / (uMediaSize.x / uMediaSize.y);
  vec2 uv = vec2(pos.x, -pos.y) * (ratio > 1.0 ? vec2(1.0, 1.0 / ratio) : vec2(ratio, 1.0));   // cover
  vec4 m = textureLod(uMedia, uv * 0.5 + 0.5, log2(max(1.0, uMediaSize.y / lodCells)));
  // Crisp steps, so forms change colour one by one instead of fading in patches
  float amount = abs(shift);
  float first = smoothstep(0.24, 0.27, amount), second = smoothstep(0.46, 0.49, amount);
  vec3 c;
  if (uMode == 2) {
    c = clamp(turnHue(m.rgb, shift * 2.4) * (1.0 + 0.35 * shift), 0.0, 1.0);
  } else if (dot(m.rgb, vec3(0.299, 0.587, 0.114)) < 0.5) {
    c = mix(uInk, mix(uInk, uBg, 0.4), first);
    c = mix(c, mix(uInk, uBg, 0.75), second);
  } else {
    c = mix(uPaper, mix(uPaper, uBg, 0.45), first);
    c = mix(c, shift > 0.0 ? uAccent : mix(uPaper, uBg, 0.75), second);
  }
  return mix(uBg, c, m.a);
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes;   // -1..1
  vec2 px = 2.0 / uRes;
  vec2 extent = vec2(warp(1.0, uCols, WX), warp(1.0, uRows, WY));   // cells from centre to edge

  // Movement shifts the whole grid. Everything below works on the still grid.
  p += moveAt(p);

  // Rows: straight, squeezed towards the middle
  float v = rowAt(p.y).x;
  float row = floor(v);
  float rowY = p.y;                                 // the row's centre on screen, by Newton's method
  for (int i = 0; i < 4; i++) {
    vec2 at = rowAt(rowY);
    rowY -= (at.x - row - 0.5) / at.y;
  }

  // Read the graph. Outer rows lag behind, so a hit spreads from the middle.
  float t = max(0.0, uPhase - abs(rowY) * uTrail);
  vec4 state = curve(t, 0);

  // In Stacking a row's height is its place on the graph. Rows wait for the
  // playhead, then keep their high and gather layers as later hits land.
  float reached = 1.0, height = rowY * 0.5 + 0.5, flare = 0.0;
  state.r *= mix(1.0, 0.2, uRound);
  if (uStack > 0.0) {
    reached = smoothstep(-0.02, 0.012, uPhase - height);
    vec4 graph = curve(height, 0);
    float kick = curve(max(0.0, uPhase - max(0.0, uPhase - height) * uTrail * 2.0), 0).r;
    float high = reached * pow(graph.a, 1.3);
    vec4 stacked = mix(graph, state, 0.4) * reached;
    stacked.r = high * (0.75 + 0.4 * kick);
    flare = 0.34 * uDistortion * stacked.r * uStack;
    state = mix(state, stacked, uStack);
  }
  float level = state.r, fine = state.g * uComplexity, chaos = state.b * uComplexity;
  for (int k = 0; k < LAYERS; k += 4) {
    vec4 w = curve(t, 1 + k / 4);
    if (uStack > 0.0) w = mix(w, mix(curve(height, 1 + k / 4), w, 0.4) * reached * 0.7, uStack);
    w *= uComplexity;
    weights[k] = w.x; weights[k + 1] = w.y; weights[k + 2] = w.z; weights[k + 3] = w.w;
  }

  // Columns: one calm bend is always there and swells with the response.
  // Active layers add quicker bends on top. The amounts stay under 1 in total,
  // which stops columns from folding over.
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float twitch = chaos * 0.45 * sin(row * 2.4 + side + uPhase * TAU * 24.0);
  bendFreq[0] = 4.6;
  bendAmp[0] = 0.3 + 0.55 * level;
  bendPhase[0] = 3.0 - 1.6 * level + 0.25 * sin(rowY * 2.5 + uPhase * TAU) + twitch;
  float total = bendAmp[0];
  for (int i = 1; i <= BENDS; i++) {
    float n = float(i), w = weights[i - 1];
    bendFreq[i] = 3.0 + 2.1 * n;
    bendAmp[i] = w * (0.16 + 0.2 * level);
    bendPhase[i] = n * 1.9 + abs(rowY) * (2.0 + 1.5 * n) * uDetail + spin(i) + chaos * side * n + twitch;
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

  // Some cells split into smaller dots, where there is room for them
  vec2 id = vec2(col, row);
  float pick = hash(id + 7.0);
  vec2 split = vec2(1.0);
  if (pick < fine) {
    split = vec2(cellPx.x > 2.0 * cellPx.y ? 4.0 : 2.0, 2.0);
    if (pick < fine * 0.35 && min(cellPx.x, cellPx.y) > 21.0) split = vec2(3.0);
    if (min(cellPx.x / split.x, cellPx.y / split.y) < 5.0) split = vec2(cellPx.x > 2.0 * cellPx.y ? 2.0 : 1.0, 1.0);
  }
  if (uShape == 1 && split.x < 2.0) split.x = 2.0;  // ribs are slim, so two to a cell
  vec2 inCell = vec2(fract(u), fract(v)) * split;
  vec2 sub = min(floor(inCell), split - 1.0);
  vec2 q = inCell - sub - 0.5;
  vec2 pos = vec2(side * colX, rowY) + ((sub + 0.5) / split - 0.5) / cells;
  vec2 still = pos;                                 // back to where the movement carried it
  for (int i = 0; i < 9; i++) pos = still - moveAt(pos);
  vec2 form = pos + drift(pos);                     // the point of the pattern this cell shows
  float swell = water(pos).z;
  vec2 dotId = id * 5.0 + sub;

  // Every form of an image keeps its own piece of the picture: the piece it
  // covers when nothing moves. The state then acts on the form itself.
  vec2 home = pos;
  float stirred = 0.0;
  if (uMode != 0) {
    for (int i = 1; i <= BENDS; i++) bendAmp[i] = 0.0;
    bendAmp[0] = 0.3 * uDistortion / bendFreq[0];
    bendPhase[0] = 3.0;
    bendRest[0] = sin(3.0);
    vec2 rest = columnCentre(target, colX, extent.x);
    home = vec2(side * rest.x, rowY) + ((sub + 0.5) / split - 0.5) / vec2(rest.y, cells.y);
    stirred = stir(pos, form, level, chaos, flare, swell);
    float s = stirred * uBend;
    q.x += 0.75 * s * q.y;                                              // lean
    q /= vec2(1.0 - 0.8 * max(0.0, -s), 1.0 - 0.65 * max(0.0, s));      // go thin, or go short
  }

  // The ellipse, antialiased with the known density
  float r = max(length(q), 1e-4);
  float aa = length(q / r * split * vec2(here.y * px.x, rowAt(p.y).y * px.y)) * 0.75;
  float radius = 0.5 * uSize * mix(0.9, 1.0, min(level, 1.0));
  float sum = 1.8 * swell + tone(form, level, chaos, flare);

  // Water has no hard edges: dots shrink where light turns to dark
  if (uMode == 0) radius *= mix(1.0, mix(0.4, 1.0, smoothstep(0.0, 0.7, abs(sum))), uRound);
  // A crash hollows out the middle
  vec2 fromCentre = pos * vec2(1.0, uRes.y / uRes.x);
  radius *= 1.0 - 0.8 * clamp(uSag, 0.0, 1.0) * exp(-1.6 * dot(fromCentre, fromCentre));
  radius *= 1.0 + 0.1 * min(0.0, uBreath);
  float cover = 1.0 - smoothstep(radius - aa, radius + aa, r);

  // The other shapes are measured in pixels, so corners stay true in any cell
  vec2 box = cellPx / split;
  float small = min(box.x, box.y);
  if (uShape > 0) {
    vec2 at = abs(q) * box, half_ = box * radius;
    float d;
    if (uShape == 1) {
      // Ribs join up down a column, until something shortens them
      d = max(at.x - half_.x * 0.86, at.y - 0.51 * box.y);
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

  vec3 color;
  if (uMode == 0) {
    float light = smoothstep(-0.05, 0.05, sum);
    color = mix(uInk, uPaper, light);
    if (hash(dotId + 31.0) < chaos * 0.09) color = uAccent;

    // Polished metal: edges turn away from the light, with a glint on each row
    if (uShape == 1) {
      vec2 g = abs(q) / radius;
      float glint = exp(-g.x * g.x * 9.0) * (1.0 - smoothstep(0.25, 0.75, g.y));
      color = mix(color, uBg, uShine * 0.6 * light * g.x * g.x);
      color = mix(color, mix(uPaper, vec3(1.0), 0.6), uShine * glint);
    }

    // Receptors: dots with a ring and a pupil
    if (hash(dotId + 53.0) < chaos * 0.4 && min(cellPx.x / split.x, cellPx.y / split.y) > 11.0) {
      color = mix(mix(uPaper, uInk, light), color, smoothstep(radius * 0.66 - aa, radius * 0.66 + aa, r));
      color = mix(uAccent, color, smoothstep(radius * 0.3 - aa, radius * 0.3 + aa, r));
    }

    // The calm core dissolves around a dark line as long as the response now
    float now = curve(uPhase, 0).r;
    float calm = 1.0 - chaos;
    float tall = abs(rowY) < uCore ? smoothstep(-0.12, 0.2, abs(form.x)) : 1.0;
    float round_ = smoothstep(-0.12, 0.25, length(form * vec2(1.0, uRes.y / uRes.x)));
    color = mix(uBg, color, mix(1.0, mix(tall, round_, uRound), calm));
    if (abs(col + 0.5) < 1.0 && abs(rowY) < uCore * (0.25 + 0.75 * now)) color = mix(color, mix(uBg, uInk, 0.65), calm * (1.0 - uRound));

    // The target itself, always out of reach
    if (length((pos - uTarget) * vec2(1.0, uRes.y / uRes.x)) < 0.13 * uChase) color = uAccent;
  } else {
    color = mediaColor(home, 2.0 * extent.y * split.y, stirred * uShift * (0.55 + 0.9 * hash(dotId + 71.0)));
  }

  // Calm states leave the corners empty. Chaos fills the frame.
  float fade = 1.0 - uFade * (1.0 - min(1.0, 1.7 * chaos)) * smoothstep(0.85, 1.22, length(pow(abs(vec2(colX, rowY)), vec2(1.5))));
  outColor = vec4(mix(uBg, color, cover * fade), 1.0);
}`;
