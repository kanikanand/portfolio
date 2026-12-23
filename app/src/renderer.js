import { FRAG, VERT } from "./shaders.js";
import { CANVAS, SHAPES } from "./settings.js";
import { CURVE_ROWS, CURVE_SAMPLES, curveData, letGo, motionAt } from "./states.js";

const FLOATS = ["Distortion", "Complexity", "Trail", "Cols", "Rows", "Pinch", "Size", "Shine", "Bands", "Core", "Fade", "Blend"];
const MOTIONS = ["Round", "Stack", "Speed", "Detail", "Breath", "Lean", "Chase", "Sag"];
const COLORS = ["Bg", "Ink", "Paper", "Accent"];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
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

// The middle grey of an image and half its range, so dark, pale and flat images
// all split into light and dark areas. Ignores the most extreme 4%.
function readLevels(source) {
  const size = 64;
  const ctx = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d");
  ctx.drawImage(source, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const greys = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 127) greys.push((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255);
  }
  if (!greys.length) return [0.5, 0.5];
  greys.sort((a, b) => a - b);
  const at = (share) => greys[Math.round(share * (greys.length - 1))];
  const low = at(0.02), high = at(0.98);
  return [(at(0.5) + (low + high) / 2) / 2, Math.max(0.08, (high - low) / 2)];
}

export function videoType() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/mp4;codecs=avc1.640028", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

// Draws the effect. `getState()` is read every frame and returns
// { settings, playing, mode }. `onPhase` gets the loop position, 0..1.
export function createRenderer(canvas, getState, onPhase) {
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("WebGL 2 is not available in this browser.");
  const { width, height } = CANVAS;
  canvas.width = width;
  canvas.height = height;
  const program = createProgram(gl);
  gl.useProgram(program);
  const uniforms = {};
  const loc = (name) => (uniforms[name] ??= gl.getUniformLocation(program, name));

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const curve = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, curve);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(loc("uCurve"), 1);

  let curveLoad = null;
  function useCurve(load) {
    if (load === curveLoad) return;
    curveLoad = load;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, CURVE_SAMPLES, CURVE_ROWS, 0, gl.RGBA, gl.FLOAT, curveData(load));
    gl.activeTexture(gl.TEXTURE0);
  }

  let media = null, mediaSize = [1, 1], mediaLevels = [0.5, 0.5];
  let phase = 0.35, last = performance.now(), frame = 0;
  let recording = null;
  let drawn = {};                     // what the last frame showed

  function upload(source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function render() {
    const { settings, mode } = getState();
    if (media instanceof HTMLVideoElement && media.readyState >= 2) upload(media);
    useCurve(settings.load);
    const motion = motionAt(settings.load, phase);
    for (const name of MOTIONS) gl.uniform1f(loc("u" + name), motion[name.toLowerCase()]);
    gl.uniform2fv(loc("uRipples"), motion.ripples.flat());
    gl.uniform2fv(loc("uTarget"), motion.target);
    gl.uniform2fv(loc("uPull"), motion.pull);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(loc("uRes"), width, height);
    gl.uniform2f(loc("uMediaSize"), ...mediaSize);
    gl.uniform2f(loc("uMediaLevels"), ...mediaLevels);
    gl.uniform1i(loc("uMode"), media ? mode : 0);
    gl.uniform1i(loc("uShape"), Object.keys(SHAPES).indexOf(settings.shape));
    gl.uniform1f(loc("uPhase"), phase);
    gl.uniform1f(loc("uLetGo"), letGo(phase));
    for (const name of FLOATS) gl.uniform1f(loc("u" + name), settings[name.toLowerCase()]);
    for (const name of COLORS) gl.uniform3fv(loc("u" + name), rgb(settings[name.toLowerCase()]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    const step = playing || recording ? (now - last) / 1000 / settings.loop : 0;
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
      mediaLevels = readLevels(source);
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
        const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 20_000_000 });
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
      gl.deleteProgram(program);
    },
  };
}
