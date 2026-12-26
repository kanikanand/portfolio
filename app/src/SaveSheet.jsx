import { useEffect, useRef, useState } from "react";

// Shows a finished picture or video on a phone, with a button for the phone's own
// save sheet. Where the browser has none, a plain download link takes its place.
export default function SaveSheet({ file, onClose }) {
  const dialog = useRef(null);
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");
  const isVideo = file.type.startsWith("video/");
  const canShare = !!navigator.canShare?.({ files: [file] });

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
      {url && (isVideo
        ? <video src={url} controls playsInline muted loop autoPlay />
        : <img src={url} alt="The finished picture" />)}
      <div className="actions">
        {canShare && <button className="main" onClick={share}>Save to phone</button>}
        {url && <a className={canShare ? undefined : "main"} href={url} download={file.name}>Download</a>}
        <button onClick={() => dialog.current.close()}>Close</button>
      </div>
      <p role="status">{problem || (canShare
        ? `Choose Save ${isVideo ? "Video" : "Image"} for Photos, or Save to Files.`
        : "Downloads go to your Files or Downloads app.")}</p>
    </dialog>
  );
}
