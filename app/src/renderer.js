import { FPS, movieScales, writeMovie } from "./movie.js";
import { ACID, BLUR, FRAG, VERT } from "./shaders.js";
import { CANVAS, COLORS, loopSeconds } from "./settings.js";
import { CURVE_ROWS, CURVE_SAMPLES, curveData, driftAt, liquidAt, motionAt } from "./states.js";

const FLOATS = ["Distortion", "Spread", "Cols", "Rows", "Pinch", "Size", "Bands", "Core", "Fade"];
const MOTIONS = ["Round", "Rings", "Stack", "Push", "Pile", "Cross", "Flow", "Speed", "Detail", "Fine", "Chaos", "Allover"];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function createProgram(gl, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function videoType() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

const LONGEST = 200;                  // seconds in a recording, a little over the slowest loop

// Draws the effect. `getState()` is read every frame and returns
// { settings, playing }. `onPhase` gets the loop position, 0..1, and the load.
export function createRenderer(canvas, getState, onPhase) {
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("WebGL 2 is not available in this browser.");
  let { width, height } = CANVAS;
  const locate = (program) => {
    const uniforms = {};
    return (name) => (uniforms[name] ??= gl.getUniformLocation(program, name));
  };
  const program = createProgram(gl, FRAG), loc = locate(program);
  const blur = createProgram(gl, BLUR), blurLoc = locate(blur);
  const acid = createProgram(gl, ACID), acidLoc = locate(acid);
  gl.useProgram(program);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const curve = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, curve);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(loc("uCurve"), 1);

  // Off-screen images: the light and dark forms at full size, and half-size ones to
  // blur them in. They use texture unit 2 and up.
  // Finer steps than 8 bits, where the browser has them, keep gradients smooth.
  const fine = gl.getExtension("EXT_color_buffer_float") ? gl.RGBA16F : gl.RGBA8;
  function target(w, h, count, format = gl.RGBA8) {
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.activeTexture(gl.TEXTURE2);
    const textures = Array.from({ length: count }, (_, i) => {
      const image = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, image, 0);
      return image;
    });
    gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    gl.activeTexture(gl.TEXTURE0);
    return { framebuffer, textures, w, h };
  }
  let full, half, wide, forms, lights, broad, targets = [];

  function freeTargets() {
    for (const { framebuffer, textures } of targets) {
      gl.deleteFramebuffer(framebuffer);
      textures.forEach((image) => gl.deleteTexture(image));
    }
    targets = [];
  }

  // Everything is measured in canvas pixels, so a larger scale only adds detail
  function resize(scale) {
    freeTargets();
    canvas.width = width = CANVAS.width * scale;
    canvas.height = height = CANVAS.height * scale;
    full = target(width, height, 3);
    [half, wide, forms, lights, broad] = Array.from({ length: 5 }, () => target(width / 2, height / 2, 1, fine));
    targets = [full, half, wide, forms, lights, broad];
  }
  resize(1);

  function draw(to) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.framebuffer ?? null);
    gl.viewport(0, 0, to?.w ?? width, to?.h ?? height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function bind(unit, image) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, image);
  }

  // Blurs one image into a half-size one. `from` is the size of the source.
  function soften(image, from, to, { reach = 0, tight: tightness = 1, fixed = 0 }) {
    gl.useProgram(blur);
    gl.uniform1i(blurLoc("uImage"), 2);
    gl.uniform1i(blurLoc("uCell"), 3);
    bind(3, full.textures[2]);
    gl.uniform2f(blurLoc("uRes"), CANVAS.width, CANVAS.height);
    gl.uniform1f(blurLoc("uReach"), reach);
    gl.uniform1f(blurLoc("uFixed"), fixed);
    gl.uniform1f(blurLoc("uTight"), tightness);
    bind(2, image);
    gl.uniform1f(blurLoc("uScale"), from / half.w);
    gl.uniform2f(blurLoc("uAxis"), 1, 0);
    draw(half);
    bind(2, half.textures[0]);
    gl.uniform1f(blurLoc("uScale"), 1);
    gl.uniform2f(blurLoc("uAxis"), 0, 1);
    draw(to);
  }

  // Melts the forms and colours them by height
  function dissolve(settings) {
    const { load } = settings;                      // 0 is Hit, 1 is Fried
    const { melt, land, contours } = liquidAt(load);
    const reach = (0.15 + 0.85 * melt) * (1.15 - 0.15 * load);
    soften(full.textures[1], width, wide, { reach: 0.54, tight: 0 });
    soften(full.textures[1], width, forms, { reach, tight: load });
    soften(full.textures[0], width, lights, { reach, tight: load });
    soften(forms.textures[0], half.w, broad, { fixed: 30 });
    soften(broad.textures[0], half.w, broad, { fixed: 70 });
    gl.useProgram(acid);
    ["uDark", "uLight", "uBroad", "uFused"].forEach((name, i) => gl.uniform1i(acidLoc(name), 2 + i));
    gl.uniform2f(acidLoc("uRes"), width, height);
    gl.uniform1i(acidLoc("uImage"), media ? 1 : 0);
    gl.uniform1i(acidLoc("uCurve"), 1);
    gl.uniform1f(acidLoc("uFlow"), motionAt(load).flow);
    gl.uniform1f(acidLoc("uSpread"), settings.spread);
    gl.uniform1f(acidLoc("uPhase"), phase);
    gl.uniform1f(acidLoc("uContours"), contours);
    gl.uniform1f(acidLoc("uLand"), land);
    gl.uniform1f(acidLoc("uLoad"), load);
    for (const key of Object.keys(COLORS)) gl.uniform3fv(acidLoc("u" + key[0].toUpperCase() + key.slice(1)), rgb(settings[key]));
    [forms, lights, broad, wide].forEach((image, i) => bind(2 + i, image.textures[0]));
    draw(null);
    gl.activeTexture(gl.TEXTURE0);
  }

  let curveKey = null;
  function useCurve({ load, complexity }) {
    const key = `${load} ${complexity}`;
    if (key === curveKey) return;
    curveKey = key;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, CURVE_SAMPLES, CURVE_ROWS, 0, gl.RGBA, gl.FLOAT, curveData(load, complexity));
    gl.activeTexture(gl.TEXTURE0);
  }

  let media = null, mediaSize = [1, 1];
  let phase = 0.35, last = performance.now(), frame = 0;
  let recording = null, saving = null;
  let loadNow = null, gap = 0;        // the load on screen, and how far it still is from the drift
  let drawn = {};                     // what the last frame showed

  function upload(source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  // The settings to draw with. On auto the load follows the loop. Switching that on
  // glides over from wherever the load was.
  let wasAuto = null;
  function current(seconds) {
    const { settings } = getState();
    if (settings.auto && wasAuto === false) gap = loadNow - driftAt(phase);
    wasAuto = settings.auto;
    gap = settings.auto ? gap * Math.exp(-seconds / 0.9) : 0;
    if (Math.abs(gap) < 0.002) gap = 0;
    loadNow = settings.auto ? Math.min(1, Math.max(0, driftAt(phase) + gap)) : settings.load;
    return { ...settings, load: loadNow };
  }

  function render(settings = current(0)) {
    gl.useProgram(program);
    if (media instanceof HTMLVideoElement && media.readyState >= 2) upload(media);
    useCurve(settings);
    const motion = motionAt(settings.load);
    for (const name of MOTIONS) gl.uniform1f(loc("u" + name), motion[name.toLowerCase()]);
    gl.uniform2f(loc("uRes"), width, height);
    gl.uniform2f(loc("uMediaSize"), ...mediaSize);
    gl.uniform1i(loc("uImage"), media ? 1 : 0);
    gl.uniform1f(loc("uPhase"), phase);
    for (const name of FLOATS) gl.uniform1f(loc("u" + name), settings[name.toLowerCase()]);
    draw(full);
    dissolve(settings);
  }

  function changed({ settings }) {
    const next = { settings, media, phase, loadNow };
    const same = Object.keys(next).every((k) => next[k] === drawn[k]);
    drawn = next;
    return !same || media instanceof HTMLVideoElement;
  }

  // How things are right now, to draw again later
  const snapshot = () => ({
    at: recording.seconds, phase, media, mediaSize, settings: current(0), jumped: recording.jumped,
    mediaTime: media instanceof HTMLVideoElement ? media.currentTime : 0,
  });

  // The recorded moment at a time in seconds. Between two of them the movement is filled in.
  function momentAt(log, time, from) {
    let i = from;
    while (i < log.length - 1 && log[i + 1].at <= time) i++;
    const a = log[i], b = log[i + 1];
    if (!b) return [a, i];
    const f = (time - a.at) / (b.at - a.at), moved = (b.phase - a.phase + 1) % 1, turned = b.settings.load - a.settings.load;
    const load = a.settings.load + (Math.abs(turned) < 0.25 ? turned * f : 0);
    return [{
      ...a, settings: { ...a.settings, load },
      phase: moved < 0.25 && !b.jumped ? (a.phase + moved * f) % 1 : a.phase,
      mediaTime: b.mediaTime > a.mediaTime ? a.mediaTime + (b.mediaTime - a.mediaTime) * f : a.mediaTime,
    }, i];
  }

  // One loop from a moment on, spread evenly over the frames, so its ends meet exactly
  function loopMoment(start, share) {
    const at = (start.phase + share) % 1, { settings } = start;
    return {
      ...start, phase: at, settings: { ...settings, load: settings.auto ? driftAt(at) : settings.load },
      mediaTime: start.mediaTime + share * loopSeconds(settings),
    };
  }

  function showVideoAt(video, time) {
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); video.removeEventListener("seeked", done); resolve(); };
      const timer = setTimeout(done, 1000);
      video.addEventListener("seeked", done);
      video.currentTime = time % (video.duration || 1);
    });
  }

  async function drawMoment(moment) {
    phase = moment.phase;
    if (moment.media instanceof HTMLVideoElement) await showVideoAt(moment.media, moment.mediaTime);
    else if (moment.media && moment.media !== media) upload(moment.media);
    ({ media, mediaSize } = moment);
    render(moment.settings);
  }

  // Draws a recording again, frame by frame, at the sharpest size that works
  async function redraw({ log, seconds, open }, scales, onSaving) {
    const before = { phase, media, mediaSize }, resume = media instanceof HTMLVideoElement && !media.paused;
    const total = Math.max(1, Math.round((open ? seconds : loopSeconds(log[0].settings)) * FPS));
    saving = { cancelled: false };
    media?.pause?.();
    try {
      for (const [i, { scale, config }] of scales.entries()) {
        try {
          resize(scale);
          let place = 0;
          const drawFrame = (n) => {
            if (!open) return drawMoment(loopMoment(log[0], n / total));
            const [moment, found] = momentAt(log, n / FPS, place);
            place = found;
            return drawMoment(moment);
          };
          return await writeMovie(canvas, config, total, drawFrame, onSaving, () => saving.cancelled);
        } catch (e) {
          if (i === scales.length - 1) throw new Error("The video could not be saved.");
        }
      }
    } finally {
      ({ phase, media, mediaSize } = before);
      if (media && !(media instanceof HTMLVideoElement)) upload(media);
      if (resume) media.play().catch(() => {});
      resize(1);
      saving = null;
      drawn = {};
      last = performance.now();
    }
  }

  function tick(now) {
    if (saving) { frame = requestAnimationFrame(tick); return; }
    const state = getState();
    const { settings, playing } = state;
    const seconds = (now - last) / 1000, step = playing ? seconds / loopSeconds(settings) : 0;
    last = now;
    phase = (phase + step) % 1;
    if (step) {
      current(seconds);
      onPhase(phase, loadNow);
    }

    // The simple recorder needs every frame, even when nothing moves
    if (changed(state) || (recording && !recording.log)) render();
    if (recording) {
      recording.loops += step;
      recording.seconds += seconds;
      if (recording.log) recording.log.push(snapshot());
      recording.jumped = false;
      recording.onSecond(Math.floor(recording.seconds));
      if ((recording.loops >= 1 && !recording.open) || recording.seconds >= LONGEST) recording.stop();
    }
    frame = requestAnimationFrame(tick);
  }
  current(0);
  onPhase(phase, loadNow);
  frame = requestAnimationFrame(tick);

  // For browsers that can't write a movie themselves: films the canvas as it plays
  function recordScreen(start) {
    return new Promise((resolve, reject) => {
      const mimeType = videoType();
      const stream = canvas.captureStream(60);
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 20_000_000 });
      const chunks = [];
      const finish = () => {
        recording = null;
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => { finish(); resolve(new Blob(chunks, { type: mimeType.split(";")[0] })); };
      recorder.onerror = () => { finish(); reject(new Error("The video could not be recorded.")); };
      recorder.start(1000);
      recording = { ...start, stop: () => { if (recorder.state === "recording") recorder.stop(); } };
    });
  }

  return {
    seek(t) { phase = t; gap = 0; if (recording) recording.jumped = true; current(0); onPhase(t, loadNow); },

    // An <img> or <video> that has finished loading, or null for the pattern
    setMedia(source) {
      media = source;
      if (!source) return;
      drawn = {};
      mediaSize = [source.naturalWidth || source.videoWidth, source.naturalHeight || source.videoHeight];
      upload(source);
    },

    png() {
      render();
      return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image could not be saved."))), "image/png"));
    },

    // Records live, so whatever changes meanwhile is in the video. Left alone it stops
    // after exactly one loop. After keepRecording() it goes on until stopRecording().
    // Only what happens is noted down while it runs. The frames are drawn afterwards,
    // large and without hurry. `onSecond` gets the length so far, `onSaving` the
    // progress of that drawing, 0..1. Resolves to null if it was cancelled.
    async record(onSecond, onSaving) {
      const scales = await movieScales(CANVAS);
      const start = { onSecond, loops: 0, seconds: 0, open: false, jumped: false };
      if (!scales.length) return recordScreen(start);
      const done = await new Promise((resolve) => {
        recording = { ...start, log: [], stop: () => { const r = recording; recording = null; resolve(r); } };
        recording.log.push(snapshot());
      });
      onSaving(0);
      return redraw(done, scales, onSaving);
    },

    cancelSaving() { if (saving) saving.cancelled = true; },
    keepRecording() { if (recording) recording.open = true; },
    stopRecording() { recording?.stop(); },

    destroy() {
      cancelAnimationFrame(frame);
      recording?.stop();
      if (saving) saving.cancelled = true;
      gl.deleteTexture(texture);
      gl.deleteTexture(curve);
      freeTargets();
      [program, blur, acid].forEach((p) => gl.deleteProgram(p));
    },
  };
}
