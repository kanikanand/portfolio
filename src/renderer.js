import { FRAG, VERT } from "./shaders.js";
import { CURVE_SAMPLES, STATES, curveData } from "./states.js";

const FLOATS = ["Distortion", "Trail", "Strain", "Sway", "Cols", "Rows", "Pinch", "Size", "Bands", "Core", "Fade", "Flips"];
const COLORS = ["Bg", "Ink", "Paper"];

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

export function videoType() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/mp4;codecs=avc1.640028", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

// Draws the effect. `getState()` is read every frame and returns
// { settings, playing, mode, ratio: [w, h] }. `onPhase` gets the loop position, 0..1.
export function createRenderer(canvas, getState, onPhase) {
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("WebGL 2 is not available in this browser.");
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
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(loc("uCurve"), 1);

  let curveState = null;
  function useCurve(name) {
    if (name === curveState) return;
    curveState = name;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, CURVE_SAMPLES, 1, 0, gl.RG, gl.FLOAT, curveData(STATES[name]));
    gl.activeTexture(gl.TEXTURE0);
  }

  let media = null, mediaSize = [1, 1];
  let phase = 0.35, last = performance.now(), frame = 0;
  let recording = null;

  function upload(source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function render(width, height) {
    const { settings, mode } = getState();
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    if (media instanceof HTMLVideoElement && media.readyState >= 2) upload(media);
    useCurve(settings.state);
    const { strainType } = STATES[settings.state];
    gl.uniform1f(loc("uAgitation"), strainType === "agitation" ? 1 : 0);
    gl.uniform1f(loc("uDrain"), strainType === "drain" ? 1 : 0);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(loc("uRes"), width, height);
    gl.uniform2f(loc("uMediaSize"), ...mediaSize);
    gl.uniform1i(loc("uMode"), media ? mode : 0);
    gl.uniform1f(loc("uPhase"), phase);
    for (const name of FLOATS) gl.uniform1f(loc("u" + name), settings[name.toLowerCase()]);
    for (const name of COLORS) gl.uniform3fv(loc("u" + name), rgb(settings[name.toLowerCase()]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Pixel size for exports, given the length of the short side
  function exportSize(short) {
    const [w, h] = getState().ratio;
    const k = short / Math.min(w, h);
    return [w, h].map((n) => Math.round((n * k) / 2) * 2);
  }

  function tick(now) {
    const { settings, playing } = getState();
    const step = playing || recording ? (now - last) / 1000 / settings.loop : 0;
    last = now;
    phase = (phase + step) % 1;
    onPhase(phase);

    if (recording) {
      render(...recording.size);
      recording.progress += step;
      recording.onProgress(Math.min(1, recording.progress));
      if (recording.progress >= 1) recording.stop();
    } else {
      const dpr = Math.min(window.devicePixelRatio, 2);
      render(Math.max(1, Math.round(canvas.clientWidth * dpr)), Math.max(1, Math.round(canvas.clientHeight * dpr)));
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  return {
    seek(t) { phase = t; },

    // An <img> or <video> that has finished loading, or null for the pattern
    setMedia(source) {
      media = source;
      if (!source) return;
      mediaSize = [source.naturalWidth || source.videoWidth, source.naturalHeight || source.videoHeight];
      upload(source);
    },

    png(short = 2160) {
      render(...exportSize(short));
      return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image could not be saved."))), "image/png"));
    },

    // Records exactly one loop, in real time
    record(onProgress) {
      return new Promise((resolve, reject) => {
        const mimeType = videoType();
        const size = exportSize(1080);
        render(...size);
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
          size, onProgress, progress: 0,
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
