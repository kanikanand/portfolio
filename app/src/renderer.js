import { ACID, BLUR, FRAG, VERT } from "./shaders.js";
import { CANVAS, COLORS, loopSeconds } from "./settings.js";
import { CURVE_ROWS, CURVE_SAMPLES, curveData, driftAt, motionAt } from "./states.js";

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
  const { width, height } = CANVAS;
  canvas.width = width;
  canvas.height = height;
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
  const full = target(width, height, 3);
  const [half, wide, forms, lights, broad] = Array.from({ length: 5 }, () => target(Math.round(width / 2), Math.round(height / 2), 1, fine));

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
    gl.uniform2f(blurLoc("uRes"), width, height);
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
    const { load } = settings;                      // 0 is regulated, 1 is fried
    const reach = (0.15 + 0.85 * settings.melt) * (1.15 - 0.15 * load);
    soften(full.textures[1], width, wide, { reach: 0.54, tight: 0 });
    soften(full.textures[1], width, forms, { reach, tight: load });
    soften(full.textures[0], width, lights, { reach, tight: load });
    soften(forms.textures[0], half.w, broad, { fixed: 30 });
    soften(broad.textures[0], half.w, broad, { fixed: 70 });
    gl.useProgram(acid);
    ["uDark", "uLight", "uBroad", "uFused"].forEach((name, i) => gl.uniform1i(acidLoc(name), 2 + i));
    gl.uniform2f(acidLoc("uRes"), width, height);
    gl.uniform1f(acidLoc("uPhase"), phase);
    gl.uniform1f(acidLoc("uContours"), settings.contours);
    gl.uniform1f(acidLoc("uLand"), settings.land);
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
  let recording = null;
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

  function render() {
    const settings = current(0);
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

  function tick(now) {
    const state = getState();
    const { settings, playing } = state;
    const seconds = (now - last) / 1000, step = playing ? seconds / loopSeconds(settings) : 0;
    last = now;
    phase = (phase + step) % 1;
    if (step) {
      current(seconds);
      onPhase(phase, loadNow);
    }

    // A recording needs every frame, even when nothing moves
    if (changed(state) || recording) render();
    if (recording) {
      recording.loops += step;
      recording.seconds += seconds;
      recording.onSecond(Math.floor(recording.seconds));
      if ((recording.loops >= 1 && !recording.open) || recording.seconds >= LONGEST) recording.stop();
    }
    frame = requestAnimationFrame(tick);
  }
  current(0);
  onPhase(phase, loadNow);
  frame = requestAnimationFrame(tick);

  return {
    seek(t) { phase = t; gap = 0; current(0); onPhase(t, loadNow); },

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

    // Records the canvas live, so whatever changes meanwhile is in the video. Left
    // alone it stops after exactly one loop. After keepRecording() it goes on until
    // stopRecording(). `onSecond` gets the length so far.
    record(onSecond) {
      return new Promise((resolve, reject) => {
        const mimeType = videoType();
        const stream = canvas.captureStream(60);
        const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: matchMedia("(pointer: coarse)").matches ? 12_000_000 : 20_000_000 });
        const chunks = [];
        const finish = () => {
          recording = null;
          stream.getTracks().forEach((t) => t.stop());
        };
        recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => { finish(); resolve(new Blob(chunks, { type: mimeType.split(";")[0] })); };
        recorder.onerror = () => { finish(); reject(new Error("The video could not be recorded.")); };
        recorder.start(1000);
        recording = {
          onSecond, loops: 0, seconds: 0, open: false,
          stop: () => { if (recorder.state === "recording") recorder.stop(); },
        };
      });
    },

    keepRecording() { if (recording) recording.open = true; },
    stopRecording() { recording?.stop(); },

    destroy() {
      cancelAnimationFrame(frame);
      recording?.stop();
      gl.deleteTexture(texture);
      gl.deleteTexture(curve);
      for (const { framebuffer, textures } of [full, half, wide, forms, lights, broad]) {
        gl.deleteFramebuffer(framebuffer);
        textures.forEach((image) => gl.deleteTexture(image));
      }
      [program, blur, acid].forEach((p) => gl.deleteProgram(p));
    },
  };
}
