import { useEffect, useRef, useState } from "react";
import { createRenderer, videoType } from "./renderer.js";
import { CANVAS, COLORS, PALETTES, SLIDERS, SPEED, coloursOf, fromHash, inverted, shuffleAll, shuffleShades, toHash } from "./settings.js";
import { STOPS, loadOf } from "./states.js";
import ColorList from "./ColorList.jsx";
import lettering from "./lettering.svg?raw";
import SaveSheet, { OPEN_ELSEWHERE, viewerBlocksFiles } from "./SaveSheet.jsx";
import Timeline from "./Timeline.jsx";


// Whether two sets hold the same colours, wherever they are used

const stopAt = (load) => STOPS.find((_, i) => loadOf(i) === load);

function describeLoad(load) {
  if (stopAt(load)) return stopAt(load).note;
  const at = load * (STOPS.length - 1), from = Math.floor(at);
  return `${Math.round((at - from) * 100)}% of the way from ${STOPS[from].name} to ${STOPS[from + 1].name}.`;
}

const fileName = (load) => stopAt(load)?.name.toLowerCase() ?? `load-${load}`;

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

// An SVG that only has a viewBox has no size of its own, and some browsers can't draw it
async function withSize(file) {
  const svg = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  const [, , w, h] = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if (!(w > 0 && h > 0)) return file;
  const scale = 2700 / Math.max(w, h);
  svg.setAttribute("width", w * scale);
  svg.setAttribute("height", h * scale);
  return new File([new XMLSerializer().serializeToString(svg)], file.name, { type: file.type });
}

async function loadMedia(file) {
  const url = URL.createObjectURL(file.type === "image/svg+xml" ? await withSize(file) : file);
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

// `pressed` is for buttons that switch something on and off
function IconButton({ name, pressed, onClick, children }) {
  return (
    <button className="icon" aria-label={name} title={name} aria-pressed={pressed} onClick={onClick}>
      <svg viewBox="0 0 16 16" aria-hidden="true">{children}</svg>
    </button>
  );
}

function Slider({ id, spec: [label, min, max, step, hint], value, onChange, onHint }) {
  return (
    <label className="slider" onPointerEnter={() => onHint?.(hint)} onFocus={() => onHint?.(hint)}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(id, +e.target.value)} />
      <output>{value}{id === "speed" && "×"}</output>
    </label>
  );
}

function SaveMenu({ actions }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector("button").focus(); } };
    addEventListener("pointerdown", outside);
    addEventListener("keydown", escape);
    return () => { removeEventListener("pointerdown", outside); removeEventListener("keydown", escape); };
  }, [open]);
  return (
    <div className="save" ref={box}>
      <button className="icon" aria-label="Save or share" title="Save or share" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8M4.8 7L8 10.2 11.2 7M2.5 13.5h11" /></svg>
      </button>
      {open && (
        <div className="menu">
          {actions.map(([name, act]) => <button key={name} onClick={() => { setOpen(false); act(); }}>{name}</button>)}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [settings, setSettings] = useState(() => fromHash(location.hash));
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [media, setMedia] = useState(null);
  const [hint, setHint] = useState(null);            // what the slider in use does
  const [elapsed, setElapsed] = useState(null);       // seconds so far while recording
  const [saving, setSaving] = useState(null);         // 0..1 while the video is drawn
  const [openEnded, setOpenEnded] = useState(false);  // whether that goes on past one loop
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(null);           // a finished file, on phones

  const [drift, setDrift] = useState(0);              // the load on screen while it drifts
  const load = settings.auto ? drift : settings.load;

  const canvasRef = useRef(null);
  const renderer = useRef(null);
  const live = useRef(null);
  const playhead = useRef(null);
  const recording = elapsed !== null, busy = saving !== null;

  // The render loop reads this, so changing a control never restarts it
  useEffect(() => { live.current = { settings, playing: playing && !saved }; });

  useEffect(() => {
    try {
      renderer.current = createRenderer(canvasRef.current, () => live.current, (t, load) => {
        if (playhead.current) playhead.current.value = t;
        setDrift(Math.round(load * 100) / 100);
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

  // Choosing a load by hand stops the drift
  const setLoad = (load) => setSettings((s) => ({ ...s, load, auto: false }));
  const startAuto = () => {
    stopGlide();
    setPlaying(true);
    if (settings.auto) return;
    setDrift(load);
    setSettings((s) => ({ ...s, load, auto: true }));
  };

  // Clicking a state glides there through everything in between
  const glide = useRef(0);
  const [goal, setGoal] = useState(null);             // where a glide is heading, so its button lights up at once
  const stopGlide = () => { cancelAnimationFrame(glide.current); setGoal(null); };
  useEffect(() => () => cancelAnimationFrame(glide.current), []);

  function glideTo(target) {
    stopGlide();
    const from = load, length = 2000 * Math.abs(target - from) ** 0.6;
    if (!length || matchMedia("(prefers-reduced-motion: reduce)").matches) return setLoad(target);
    setGoal(target);
    let start;
    const step = (now) => {
      start ??= now;
      const x = Math.min(1, (now - start) / length);
      setLoad(x === 1 ? target : +(from + (target - from) * x * x * (3 - 2 * x)).toFixed(3));
      if (x < 1) glide.current = requestAnimationFrame(step); else setGoal(null);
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

  // It opens with the lettering, unless something else was picked in the meantime
  useEffect(() => {
    let gone = false;
    loadMedia(new File([lettering], "Dopamine lettering", { type: "image/svg+xml" }))
      .then((own) => { if (!gone) setMedia((m) => m ?? { ...own, own: true }); }).catch(() => {});
    return () => { gone = true; };
  }, []);

  const openFile = (file) => file && attempt(async () => setMedia(await loadMedia(file)));

  const savePng = () => attempt(async () => deliver(await renderer.current.png(), `dopamine-${fileName(load)}.png`));

  // Changing anything while it records turns one loop into an open-ended recording
  const recorded = useRef(null);                      // how things were at the start
  const goOn = () => { setOpenEnded(true); if (recorded.current) recorded.current.live = true; renderer.current?.keepRecording(); };
  useEffect(() => {
    const start = recorded.current;
    if (recording && start && (settings !== start.settings || media !== start.media || !playing)) goOn();
  }, [recording, settings, media, playing]);

  const warned = useRef(false);
  const saveVideo = () => attempt(async () => {
    // Better said before the recording than after it. A second press records anyway.
    if (onPhone && !warned.current && viewerBlocksFiles()) {
      warned.current = true;
      throw new Error(`${OPEN_ELSEWHERE} Press again to record anyway.`);
    }
    stopGlide();
    // Keeps a phone from going to sleep halfway. Not every browser has it.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    recorded.current = { settings, media };
    setPlaying(true);
    setOpenEnded(false);
    setElapsed(0);
    try {
      const blob = await renderer.current.record(setElapsed, (share) => { setElapsed(null); setSaving(Math.floor(share * 100) / 100); });
      if (blob) deliver(blob, `dopamine-${recorded.current.live ? "live" : settings.auto ? "all" : fileName(load)}.${blob.type.split("/")[1]}`);
    } finally {
      awake?.release();
      recorded.current = null;
      setElapsed(null);
      setSaving(null);
    }
  });

  const copyLink = () => attempt(async () => {
    const url = location.href.split("#")[0] + toHash(settings);
    try { await navigator.clipboard.writeText(url); } catch { throw new Error("The link could not be copied. Copy it from the address bar."); }
    setMessage(media && !media.own ? "Link copied. It keeps the settings, not your file." : "Link copied.");
  });

  const status = busy ? "Drawing every frame in high resolution. Keep this tab open and in front." : recording
    ? openEnded ? "Recording live. Press Stop when you're done." : "Recording live. Stops after one loop, unless you change something."
    : message;

  return (
    <div className="app">
      <main className="stage" onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); if (!busy) openFile(e.dataTransfer.files[0]); }}>
        <canvas ref={canvasRef} role="img" aria-label="Grid of dots distorted by the response curve of a dopamine state"
          style={{ "--w": CANVAS.width, "--h": CANVAS.height }} />
      </main>

      {saved && <SaveSheet file={saved} onClose={() => setSaved(null)} />}

      <aside className="panel">
        <header>
          <label className="upload">
            Image
            <input type="file" accept="image/*,video/*" disabled={busy} aria-label="Upload an image or video"
              onChange={(e) => { openFile(e.target.files[0]); e.target.value = ""; }} />
          </label>
          <button onClick={() => setSettings(shuffleAll)} disabled={busy}>Shuffle</button>
          <button className="play" onClick={() => setPlaying(!playing)} disabled={busy}>{playing ? "Pause" : "Play"}</button>
          {busy || recording ? (
            <button className={busy ? undefined : "recording"} onClick={busy ? () => renderer.current.cancelSaving() : () => renderer.current.stopRecording()}>
              {busy ? `Cancel ${Math.round(saving * 100)}%` : `Stop ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`}
            </button>
          ) : (
            <SaveMenu actions={[
              ["Save PNG", savePng],
              (videoType() || typeof VideoEncoder !== "undefined") && ["Save video", saveVideo],
              ["Copy link", copyLink],
            ].filter(Boolean)} />
          )}
        </header>

        <fieldset disabled={busy}>
          {media && (
            <div className="file">
              <span>{media.name}</span>
              <button onClick={() => setMedia(null)}>Remove</button>
            </div>
          )}

          <section className="load">
            <input id="load" type="range" min="0" max="1" step="0.01" value={load} aria-label="Dopamine load"
              aria-valuetext={describeLoad(load)} onChange={(e) => { stopGlide(); setLoad(+e.target.value); }} />
            <div className="stops">
              {STOPS.map((stop, i) => (
                <button key={stop.name} aria-pressed={!settings.auto && (goal ?? load) === loadOf(i)} title={stop.note} onClick={() => glideTo(loadOf(i))}>{stop.name}</button>
              ))}
              <IconButton name={`Drift from ${STOPS[0].name} to ${STOPS.at(-1).name} and back`} pressed={settings.auto} onClick={startAuto}>
                <path d="M3 7a5 5 0 0 1 8.6-2.6L13 6M13 2.8V6H9.8M13 9a5 5 0 0 1-8.6 2.6L3 10M3 13.2V10h3.2" />
              </IconButton>
            </div>
          </section>

          <section className="time">
            <Timeline load={load} complexity={settings.complexity} playhead={playhead} onSeek={(t) => { renderer.current?.seek(t); if (recording) goOn(); }} />
            <Slider id="speed" spec={SPEED} value={settings.speed} onChange={set} />
          </section>

          <section>
            <div className="heading">
              <h2>Colours</h2>
              <IconButton name="Shuffle shades" onClick={() => setSettings(shuffleShades)}>
                <path d="M2 4.5h2.5l6 7H14M2 11.5h2.5l1.8-2.1M8.7 6.6l1.8-2.1H14M12 2.5l2 2-2 2M12 9.5l2 2-2 2" />
              </IconButton>
              <IconButton name="Invert colours" pressed={settings.invert}
                onClick={() => setSettings((s) => ({ ...s, ...inverted(s), invert: !s.invert }))}>
                <circle cx="8" cy="8" r="5.8" /><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="currentColor" />
              </IconButton>
            </div>
            <div className="palettes">
              {Object.entries(PALETTES).map(([name, plain]) => {
                const colors = settings.invert ? inverted(plain) : plain, active = coloursOf(settings).every((c) => coloursOf(plain).includes(c));
                return (
                  <button key={name} aria-pressed={active} onClick={() => setSettings((s) => ({ ...s, ...colors }))}>
                    <span className="chip" aria-hidden="true">
                      {Object.keys(COLORS).map((c) => <i key={c} style={{ background: (active ? settings : colors)[c] }} />)}
                    </span>
                    {name}
                  </button>
                );
              })}
            </div>
            <ColorList colors={settings} onChange={(colors) => setSettings((s) => ({ ...s, ...colors }))} />
          </section>

          {Object.entries(SLIDERS).map(([group, sliders]) => {
            // Bands and the core belong to the pattern, so an image has none
            const shown = Object.entries(sliders).filter(([key]) => !(media && (key === "bands" || key === "core")));
            return (
              <section key={group}>
                <h2>{group}{group === "Effect" && hint && <span className="hint">{hint}</span>}</h2>
                <div className="sliders">
                  {shown.map(([key, spec]) => <Slider key={key} id={key} spec={spec} value={settings[key]} onChange={set} onHint={setHint} />)}
                </div>
              </section>
            );
          })}
        </fieldset>

        {status && <p className="message" role="status">{status}</p>}
      </aside>
    </div>
  );
}
