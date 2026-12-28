import { ArrayBufferTarget, Muxer } from "mp4-muxer";

export const FPS = 60;
const LARGEST = 5e9;                  // bits in a file, so long recordings stay manageable
const CODECS = ["avc1.640034", "avc1.640033"];

// The sizes this browser can write, sharpest first, as multiples of the canvas
export async function movieScales({ width, height }) {
  if (typeof VideoEncoder === "undefined") return [];
  const found = [];
  for (const scale of [2, 1]) {
    for (const codec of CODECS) {
      const config = { codec, width: width * scale, height: height * scale, framerate: FPS, bitrate: 6e7 };
      const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
      if (supported) { found.push({ scale, config }); break; }
    }
  }
  return found;
}

// Writes `total` frames to an MP4. `drawFrame(n)` puts frame n on the canvas. Resolves
// to null if `cancelled()` turns true on the way.
export async function writeMovie(canvas, config, total, drawFrame, onProgress, cancelled) {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target, fastStart: "in-memory",
    video: { codec: "avc", width: config.width, height: config.height, frameRate: FPS },
  });
  let problem = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { problem = e; },
  });
  try {
    encoder.configure({ ...config, bitrate: Math.min(config.bitrate, (LARGEST * FPS) / total) });
    for (let n = 0; n < total; n++) {
      if (cancelled()) return null;
      await drawFrame(n);
      const image = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(image, { keyFrame: n % (FPS * 2) === 0 });
      image.close();
      onProgress((n + 1) / total);
      // Lets the page breathe, and the encoder catch up
      do { await new Promise((resolve) => setTimeout(resolve)); } while (encoder.encodeQueueSize > 4 && !problem);
      if (problem) throw problem;
    }
    await encoder.flush();
    if (problem) throw problem;
    muxer.finalize();
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
