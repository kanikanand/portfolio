import { useEffect, useRef, useState } from "react";
import { createRenderer, videoType } from "./renderer.js";
import { COLORS, MAGENTA, RATIOS, SLIDERS, fromHash, shuffleGrid, toHash } from "./settings.js";
import { STATES } from "./states.js";
import Timeline from "./Timeline.jsx";

const FILLS = { 1: "Two tones", 2: "Original colours" };

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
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

export default function App() {
  const [settings, setSettings] = useState(() => fromHash(location.hash));
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [media, setMedia] = useState(null);
  const [mode, setMode] = useState(1);
  const [progress, setProgress] = useState(null);     // 0..1 while recording
  const [message, setMessage] = useState("");

  const canvasRef = useRef(null);
  const renderer = useRef(null);
  const live = useRef(null);
  const playhead = useRef(null);
  const ratio = RATIOS[settings.ratio];
  const recording = progress !== null;

  // The render loop reads this, so changing a control never restarts it
  useEffect(() => { live.current = { settings, playing, mode, ratio }; });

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
    const id = setTimeout(() => history.replaceState(null, "", toHash(settings)), 200);
    return () => clearTimeout(id);
  }, [settings]);

  useEffect(() => {
    const onHash = () => setSettings(fromHash(location.hash));
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  const set = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const chooseState = (state) => {
    setSettings((s) => {
      const graphColors = s.bg === STATES[s.state].colors.bg;
      return { ...s, ...(graphColors && STATES[state].colors), loop: STATES[state].loop, state };
    });
    renderer.current?.seek(0);
  };

  async function attempt(action) {
    setMessage("");
    try { await action(); } catch (e) { setMessage(e.message); }
  }

  const openFile = (file) => file && attempt(async () => setMedia(await loadMedia(file)));

  const savePng = () => attempt(async () => download(await renderer.current.png(), `dope-${settings.state}.png`));

  const saveVideo = () => attempt(async () => {
    setProgress(0);
    try {
      const blob = await renderer.current.record(setProgress);
      download(blob, `dope-${settings.state}.${blob.type.split("/")[1]}`);
    } finally {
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
        <canvas ref={canvasRef} role="img" aria-label="Grid of dots distorted by the response curve of the chosen state"
          style={{ "--w": ratio[0], "--h": ratio[1] }} />
      </main>

      <aside className="panel">
        <header>
          <h1>Dope</h1>
          <button onClick={() => setPlaying(!playing)} disabled={recording}>{playing ? "Pause" : "Play"}</button>
        </header>

        <fieldset disabled={recording}>
          <section className="states">
            {Object.entries(STATES).map(([key, state]) => (
              <button key={key} aria-pressed={settings.state === key} onClick={() => chooseState(key)}>
                <strong>{state.number} {state.name}</strong>
                <span>{state.note}</span>
              </button>
            ))}
          </section>

          <Timeline stateKey={settings.state} playhead={playhead} onSeek={(t) => renderer.current?.seek(t)} />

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
              {Object.entries(sliders).map(([key, [label, min, max, step]]) => (
                <label key={key} className="slider">
                  <span>{label}</span>
                  <input type="range" min={min} max={max} step={step} value={settings[key]}
                    disabled={(!!media && ["bands", "core", "flips"].includes(key)) || (key === "strain" && !STATES[settings.state].strainType)}
                    onChange={(e) => set(key, +e.target.value)} />
                  <output>{settings[key]}{key === "loop" && "s"}</output>
                </label>
              ))}
              {group === "Grid" && <button className="wide" onClick={() => setSettings(shuffleGrid)}>Shuffle grid</button>}
            </section>
          ))}

          <section>
            <h2>Colour</h2>
            <div className="segments">
              {[["Magenta", MAGENTA], ["Graph colours", STATES[settings.state].colors]].map(([name, colors]) => (
                <button key={name} aria-pressed={Object.keys(COLORS).every((k) => settings[k] === colors[k])}
                  onClick={() => setSettings((s) => ({ ...s, ...colors }))}>{name}</button>
              ))}
            </div>
            <div className="colors">
              {Object.entries(COLORS).map(([key, label]) => (
                <label key={key}>
                  <input type="color" value={settings[key]} onChange={(e) => set(key, e.target.value)} />
                  {label}
                </label>
              ))}
            </div>
          </section>

          <section>
            <h2>Format</h2>
            <div className="segments">
              {Object.keys(RATIOS).map((r) => (
                <button key={r} aria-pressed={settings.ratio === r} onClick={() => set("ratio", r)}>{r}</button>
              ))}
            </div>
          </section>
        </fieldset>

        <footer>
          <button onClick={savePng} disabled={recording}>Save PNG</button>
          {videoType() && (
            <button onClick={saveVideo} disabled={recording}>
              {recording ? `Recording ${Math.round(progress * 100)}%` : "Save video loop"}
            </button>
          )}
          <button onClick={copyLink} disabled={recording}>Copy link</button>
          <p role="status">{recording ? "Keep this tab open and in front." : message}</p>
        </footer>
      </aside>
    </div>
  );
}
