import { ACID, BLUR, FRAG, FUSE, VERT } from "./shaders.js";
import { CANVAS, SHAPES } from "./settings.js";
import { CURVE_ROWS, CURVE_SAMPLES, curveData, motionAt, tempoAt } from "./states.js";

const FLOATS = ["Distortion", "Spread", "Cols", "Rows", "Pinch", "Size", "Shine", "Bands", "Core", "Fade", "Bend"];
const MOTIONS = ["Round", "Rings", "Stack", "Push", "Dissolve", "Pile", "Cross", "Flow", "Speed", "Detail", "Fine", "Chaos", "Allover"];
const COLORS = ["Bg", "Ink", "Paper", "Accent"];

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

// Draws the effect. `getState()` is read every frame and returns
// { settings, playing, mode }. `onPhase` gets the loop position, 0..1.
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
  const fuse = createProgram(gl, FUSE), fuseLoc = locate(fuse);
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

  // Off-screen images: the picture with its dark forms, the finished picture, and
  // half-size ones to blur forms in. They use texture unit 2 and up.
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
  const plain = target(width, height, 1);
  const [half, tight, wide, forms, lights, broad] = Array.from({ length: 6 }, () => target(Math.round(width / 2), Math.round(height / 2), 1, fine));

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
  function soften(image, from, to, { reach = 0, tight: isTight = true, fixed = 0 }) {
    gl.useProgram(blur);
    gl.uniform1i(blurLoc("uImage"), 2);
    gl.uniform1i(blurLoc("uCell"), 3);
    bind(3, full.textures[2]);
    gl.uniform2f(blurLoc("uRes"), width, height);
    gl.uniform1f(blurLoc("uReach"), reach);
    gl.uniform1f(blurLoc("uFixed"), fixed);
    gl.uniform1i(blurLoc("uTight"), isTight ? 1 : 0);
    bind(2, image);
    gl.uniform1f(blurLoc("uScale"), from / half.w);
    gl.uniform2f(blurLoc("uAxis"), 1, 0);
    draw(half);
    bind(2, half.textures[0]);
    gl.uniform1f(blurLoc("uScale"), 1);
    gl.uniform2f(blurLoc("uAxis"), 0, 1);
    draw(to);
  }

  // Joins the dark forms
  function fuseDarks(amount, to) {
    soften(full.textures[1], width, tight, { reach: 0.9 * amount });
    soften(full.textures[1], width, wide, { reach: 0.9 * amount, tight: false });
    gl.useProgram(fuse);
    gl.uniform1i(fuseLoc("uImage"), 2);
    gl.uniform1i(fuseLoc("uTightDark"), 3);
    gl.uniform1i(fuseLoc("uWideDark"), 4);
    gl.uniform2f(fuseLoc("uRes"), width, height);
    gl.uniform1f(fuseLoc("uFuse"), amount);
    bind(2, full.textures[0]);
    bind(3, tight.textures[0]);
    bind(4, wide.textures[0]);
    draw(to);
  }

  // Melts the forms and colours them by height
  function dissolve(settings) {
    const motion = motionAt(settings.load);
    const reach = Math.min(1.3, (0.1 + 0.9 * settings.melt) * motion.melt);
    soften(full.textures[1], width, forms, { reach });
    soften(full.textures[0], width, lights, { reach });
    soften(forms.textures[0], half.w, broad, { fixed: 30 });
    soften(broad.textures[0], half.w, broad, { fixed: 70 });
    gl.useProgram(acid);
    ["uImage", "uDark", "uLight", "uBroad"].forEach((name, i) => gl.uniform1i(acidLoc(name), 2 + i));
    gl.uniform2f(acidLoc("uRes"), width, height);
    gl.uniform1f(acidLoc("uPhase"), phase);
    gl.uniform1f(acidLoc("uAcid"), settings.acid);
    gl.uniform1f(acidLoc("uContours"), settings.contours);
    gl.uniform1f(acidLoc("uLand"), settings.land);
    gl.uniform1i(acidLoc("uCurve"), 1);
    gl.uniform1f(acidLoc("uSpread"), settings.spread);
    for (const name of ["Round", "Flow", "Churn", "Sway"]) gl.uniform1f(acidLoc("u" + name), motion[name.toLowerCase()]);
    for (const name of COLORS) gl.uniform3fv(acidLoc("u" + name), rgb(settings[name.toLowerCase()]));
    [plain, forms, lights, broad].forEach((image, i) => bind(2 + i, image.textures[0]));
    draw(null);
  }

  function finish(settings) {
    fuseDarks(settings.fuse, settings.acid > 0 ? plain : null);
    if (settings.acid > 0) dissolve(settings);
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
  let drawn = {};                     // what the last frame showed

  function upload(source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function render() {
    const { settings, mode } = getState();
    gl.useProgram(program);
    if (media instanceof HTMLVideoElement && media.readyState >= 2) upload(media);
    useCurve(settings);
    const motion = motionAt(settings.load);
    for (const name of MOTIONS) gl.uniform1f(loc("u" + name), motion[name.toLowerCase()]);
    gl.uniform2f(loc("uRes"), width, height);
    gl.uniform2f(loc("uMediaSize"), ...mediaSize);
    gl.uniform1i(loc("uMode"), media ? mode : 0);
    gl.uniform1i(loc("uShape"), Object.keys(SHAPES).indexOf(settings.shape));
    gl.uniform1f(loc("uPhase"), phase);
    for (const name of FLOATS) gl.uniform1f(loc("u" + name), settings[name.toLowerCase()]);
    for (const name of COLORS) gl.uniform3fv(loc("u" + name), rgb(settings[name.toLowerCase()]));
    draw(full);
    finish(settings);
  }

  function changed({ settings, mode }) {
    const next = { settings, mode, media, phase };
    const same = Object.keys(next).every((k) => next[k] === drawn[k]);
    drawn = next;
    return !same || media instanceof HTMLVideoElement;
  }

  function tick(now) {
    const state = getState();
    const { settings, playing } = state;
    const step = playing || recording ? ((now - last) / 1000 / settings.loop) * tempoAt(settings.load, phase) : 0;
    last = now;
    phase = (phase + step) % 1;
    if (step) onPhase(phase);

    if (changed(state)) render();
    if (recording) {
      recording.progress += step;
      recording.onProgress(Math.min(1, recording.progress));
      if (recording.progress >= 1) recording.stop();
    }
    frame = requestAnimationFrame(tick);
  }
  onPhase(phase);
  frame = requestAnimationFrame(tick);

  return {
    seek(t) { phase = t; onPhase(t); },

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

    // Records exactly one loop, in real time
    record(onProgress) {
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
        recorder.start();
        recording = {
          onProgress, progress: 0,
          stop: () => { if (recorder.state === "recording") recorder.stop(); },
        };
      });
    },

    destroy() {
      cancelAnimationFrame(frame);
      recording?.stop();
      gl.deleteTexture(texture);
      gl.deleteTexture(curve);
      for (const { framebuffer, textures } of [full, plain, half, tight, wide, forms, lights, broad]) {
        gl.deleteFramebuffer(framebuffer);
        textures.forEach((image) => gl.deleteTexture(image));
      }
      [program, blur, fuse, acid].forEach((p) => gl.deleteProgram(p));
    },
  };
}
