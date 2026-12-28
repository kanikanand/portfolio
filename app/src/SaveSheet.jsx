import { useEffect, useRef, useState } from "react";

export const canShareFiles = (file) => !!navigator.canShare?.({ files: [file] });

// Apps that show the page in a viewer of their own often keep its files from reaching
// the phone. They have no save sheet, though the page isn't on a plain http address.
export const viewerBlocksFiles = () =>
  !canShareFiles(new File(["x"], "x.png", { type: "image/png" })) && (window.top !== window || location.protocol !== "http:");

export const OPEN_ELSEWHERE = "This viewer doesn't let the sketch save files. Open it in Safari or Chrome instead.";

// Shows a finished picture or video on a phone, with a button for the phone's own
// save sheet. Where the browser has none, a plain download link takes its place.
export default function SaveSheet({ file, onClose }) {
  const dialog = useRef(null);
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");
  const isVideo = file.type.startsWith("video/");
  const canShare = canShareFiles(file);
  const [stuck, setStuck] = useState(false);         // the viewer refuses the file

  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);

  async function share() {
    setProblem("");
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e.name !== "AbortError") setProblem("The save sheet could not be opened. Try Download instead.");
    }
  }

  return (
    <dialog className="sheet" ref={dialog} onClose={onClose}>
      <h2>Your {isVideo ? "video" : "picture"} is ready</h2>
      {url && !stuck && (isVideo
        ? <video src={url} controls playsInline muted loop autoPlay onError={() => setStuck(true)} />
        : <img src={url} alt="The finished picture" onError={() => setStuck(true)} />)}
      <div className="actions">
        {canShare && <button className="main" onClick={share}>Save to phone</button>}
        {url && !stuck && <a className={canShare ? undefined : "main"} href={url} download={file.name}>Download</a>}
        <button onClick={() => dialog.current.close()}>Close</button>
      </div>
      <p role="status">{problem || (stuck ? OPEN_ELSEWHERE : canShare
        ? `Choose Save ${isVideo ? "Video" : "Image"} for Photos, or Save to Files.`
        : `Downloads go to your Files or Downloads app.${isVideo ? "" : " You can also touch and hold the picture to save it."}`)}</p>
    </dialog>
  );
}
