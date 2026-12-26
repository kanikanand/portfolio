import { useEffect, useRef, useState } from "react";
import { createRenderer, videoType } from "./renderer.js";
import { CANVAS, COLORS, IMAGE_SLIDERS, PALETTES, SHAPES, SLIDERS, fromHash, shuffleGrid, toHash } from "./settings.js";
import { STOPS, colorsAt, loopSeconds } from "./states.js";
import ColorField from "./ColorField.jsx";
import SaveSheet from "./SaveSheet.jsx";
import Timeline from "./Timeline.jsx";

const FILLS = { 1: "Two tones", 2: "Original colours" };

const sameColors = (a, b) => Object.keys(COLORS).every((k) => a[k] === b[k]);

function describeLoad(load) {
  if (Number.isInteger(load)) return STOPS[load].note;
  const [from, to] = [STOPS[Math.floor(load)], STOPS[Math.ceil(load)]];
  return `${Math.round((load % 1) * 100)}% of the way from ${from.name} to ${to.name}.`;
}

const fileName = (load) => (Number.isInteger(load) ? STOPS[load].name.toLowerCase().replaceAll(" ", "-") : `load-${load}`);

const onPhone = matchMedia("(pointer: coarse)").matches;

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

function loadMedia(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const fail = () => { URL.revokeObjectURL(url); reject(new Error(`${file.name} could not be opened.`)); };
    if (file.type.startsWith("video/")) {
      const video = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true });
      video.onloadeddata = () => { video.play().catch(() => {}); resolve({ el: video, url, name: file.name }); };
      video.onerror = fail;
      video.src = url;
    } else {
      const img = new Image();
      img.onload = () => resolve({ el: img, url, name: file.name });
      img.onerror = fail;
      img.src = url;
    }
  });
}

function Slider({ id, spec: [label, min, max, step], value, onChange }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(id, +e.target.value)} />
      <output>{value}{id === "loop" && "s"}</output>
    </label>
  );
}

export default function App() {
  const [settings, setSettings] = useState(() => fromHash(location.hash));
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [media, setMedia] = useState(null);
  const [mode, setMode] = useState(1);
  const [progress, setProgress] = useState(null);     // 0..1 while recording
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(null);           // a finished file, on phones

  const canvasRef = useRef(null);
  const renderer = useRef(null);
  const live = useRef(null);
  const playhead = useRef(null);
  const recording = progress !== null;

  // The render loop reads this, so changing a control never restarts it
  useEffect(() => { live.current = { settings, playing: playing && !saved, mode }; });

  useEffect(() => {
    try {
      renderer.current = createRenderer(canvasRef.current, () => live.current, (t) => {
        if (playhead.current) playhead.current.value = t;
      });
    } catch (e) {
      setMessage(e.message);
    }
    return () => { renderer.current?.destroy(); renderer.current = null; };
  }, []);

  useEffect(() => {
    renderer.current?.setMedia(media?.el ?? null);
    return () => {
      if (!media) return;
      media.el.pause?.();
      URL.revokeObjectURL(media.url);
    };
  }, [media]);

  useEffect(() => {
    const id = setTimeout(() => {
      // Previews may not change their address. There the settings just aren't kept in it.
      try { history.replaceState(null, "", toHash(settings)); } catch { /* not allowed here */ }
    }, 200);
    return () => clearTimeout(id);
  }, [settings]);

  useEffect(() => {
    const onHash = () => setSettings(fromHash(location.hash));
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  const set = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  // The graph colours follow the load if they are in use
  const setLoad = (load) => setSettings((s) => ({
    ...s, ...(sameColors(s, colorsAt(s.load)) && colorsAt(load)), load,
  }));

  // Clicking a state glides there through everything in between
  const glide = useRef(0);
  const stopGlide = () => cancelAnimationFrame(glide.current);
  useEffect(() => stopGlide, []);

  function glideTo(target) {
    stopGlide();
    const from = settings.load, length = 2500 * Math.abs(target - from) ** 0.6;
    if (!length || matchMedia("(prefers-reduced-motion: reduce)").matches) return setLoad(target);
    let start;
    const step = (now) => {
      start ??= now;
      const x = Math.min(1, (now - start) / length);
      setLoad(x === 1 ? target : +(from + (target - from) * x * x * (3 - 2 * x)).toFixed(3));
      if (x < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }

  // Phones only open their save sheet straight from a tap, and by the time a file is
  // ready that tap is long gone. So there the file is shown first, with a button.
  function deliver(blob, name) {
    if (onPhone) setSaved(new File([blob], name, { type: blob.type }));
    else download(blob, name);
  }

  async function attempt(action) {
    setMessage("");
    try { await action(); } catch (e) { setMessage(e.message); }
  }

  const openFile = (file) => file && attempt(async () => setMedia(await loadMedia(file)));

  const savePng = () => attempt(async () => deliver(await renderer.current.png(), `dope-${fileName(settings.load)}.png`));

  const saveVideo = () => attempt(async () => {
    stopGlide();
    // Keeps a phone from going to sleep halfway. Not every browser has it.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    setProgress(0);
    try {
      const blob = await renderer.current.record(setProgress);
      deliver(blob, `dope-${fileName(settings.load)}.${blob.type.split("/")[1]}`);
    } finally {
      awake?.release();
      setProgress(null);
    }
  });

  const copyLink = () => attempt(async () => {
    const url = location.href.split("#")[0] + toHash(settings);
    try { await navigator.clipboard.writeText(url); } catch { throw new Error("The link could not be copied. Copy it from the address bar."); }
    setMessage(media ? "Link copied. It keeps the settings, not your file." : "Link copied.");
  });

  return (
    <div className="app">
      <main className="stage" onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); if (!recording) openFile(e.dataTransfer.files[0]); }}>
        <canvas ref={canvasRef} role="img" aria-label="Grid of dots distorted by the response curve at the chosen dopamine load"
          style={{ "--w": CANVAS.width, "--h": CANVAS.height }} />
      </main>

      {saved && <SaveSheet file={saved} onClose={() => setSaved(null)} />}

      <aside className="panel">
        <header>
          <h1>Dope</h1>
          <button onClick={() => setPlaying(!playing)} disabled={recording}>{playing ? "Pause" : "Play"}</button>
        </header>

        <fieldset disabled={recording}>
          <section className="load">
            <h2><label htmlFor="load">Dopamine load</label></h2>
            <input id="load" type="range" min="0" max={STOPS.length - 1} step="0.01" value={settings.load}
              aria-valuetext={describeLoad(settings.load)} onChange={(e) => { stopGlide(); setLoad(+e.target.value); }} />
            <div className="stops">
              {STOPS.map((stop, i) => (
                <button key={stop.name} aria-pressed={settings.load === i}
                  onClick={() => glideTo(i)}><span>{stop.number}</span> {stop.name}</button>
              ))}
            </div>
            <p>{describeLoad(settings.load)}</p>
          </section>

          <Timeline load={settings.load} complexity={settings.complexity} playhead={playhead} onSeek={(t) => renderer.current?.seek(t)} />

          <section>
            <h2>Shape</h2>
            <div className="shapes">
              {Object.entries(SHAPES).map(([key, label]) => (
                <button key={key} aria-pressed={settings.shape === key} onClick={() => set("shape", key)}>{label}</button>
              ))}
            </div>
          </section>

          <section>
            <h2>Colours</h2>
            <div className="palettes">
              {Object.entries({ ...PALETTES, Graph: colorsAt(settings.load) }).map(([name, colors]) => (
                <button key={name} aria-pressed={sameColors(settings, colors)}
                  onClick={() => setSettings((s) => ({ ...s, ...colors }))}>
                  <span className="chip" aria-hidden="true">
                    {Object.keys(COLORS).map((c) => <i key={c} style={{ background: colors[c] }} />)}
                  </span>
                  {name}
                </button>
              ))}
            </div>
            <div className="colors">
              {Object.entries(COLORS).map(([key, label]) => (
                <ColorField key={key} label={label} value={settings[key]} onChange={(v) => set(key, v)} />
              ))}
            </div>
          </section>

          <section>
            <h2>Your image or video</h2>
            {media ? (
              <>
                <p className="file">{media.name}</p>
                <div className="segments">
                  {Object.entries(FILLS).map(([value, label]) => (
                    <button key={value} aria-pressed={mode === +value} onClick={() => setMode(+value)}>{label}</button>
                  ))}
                </div>
                {Object.entries(IMAGE_SLIDERS).map(([key, spec]) => (
                  <Slider key={key} id={key} spec={spec} value={settings[key]} onChange={set} />
                ))}
                <button className="wide" onClick={() => setMedia(null)}>Remove file</button>
              </>
            ) : (
              <label className="upload">
                Choose or drop a file
                <input type="file" accept="image/*,video/*" onChange={(e) => openFile(e.target.files[0])} />
              </label>
            )}
          </section>

          {Object.entries(SLIDERS).map(([group, sliders]) => (
            <section key={group}>
              <h2>{group}</h2>
              {/* Bands belong to the pattern, so an image has none */}
              {Object.entries(sliders).filter(([key]) => !(media && key === "bands")).map(([key, spec]) => (
                <Slider key={key} id={key} spec={spec} value={settings[key]} onChange={set} />
              ))}
              {group === "Grid" && <button className="wide" onClick={() => setSettings(shuffleGrid)}>Shuffle grid</button>}
            </section>
          ))}
        </fieldset>

        <footer>
          <button onClick={savePng} disabled={recording}>Save PNG</button>
          {videoType() && (
            <button onClick={saveVideo} disabled={recording}>
              {recording ? `Recording ${Math.round(progress * 100)}%` : `Save video (${Math.round(loopSeconds(settings.load, settings.loop))}s)`}
            </button>
          )}
          <button onClick={copyLink} disabled={recording}>Copy link</button>
          <p role="status">{recording ? "Keep this tab open and in front." : message}</p>
        </footer>
      </aside>
    </div>
  );
}
