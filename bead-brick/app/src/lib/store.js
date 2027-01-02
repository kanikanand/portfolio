import { useCallback, useEffect, useRef, useState } from 'react';
import { BOX, coverRows } from './box.js';

const KEY = 'bead-brick-v2', PIC = KEY + '-picture';
export const blank = () => ({ n: 26, size: '8', box: BOX, rows: coverRows(26), src: { kind: 'cover' } });
export const pictures = new Map(); // id -> canvas

/** The design with undo. Changes sharing a tag within a second (a slider drag) undo as one. */
export function useDesign(hot) {
  const [s, set] = useState(() => ({ now: { ...blank(), ...(hot?.doc || {}) }, past: [], next: [] })), last = useRef({});
  const change = useCallback((fn, tag) => set((h) => {
    const now = typeof fn === 'function' ? fn(h.now) : { ...h.now, ...fn }; if (now === h.now) return h;
    const t = Date.now(), join = tag && last.current.tag === tag && t - last.current.t < 1000; last.current = { tag, t };
    return { now, past: join ? h.past : [...h.past.slice(-80), h.now], next: [] };
  }), []);
  const undo = useCallback(() => { last.current = {}; set((h) => (h.past.length ? { now: h.past.at(-1), past: h.past.slice(0, -1), next: [h.now, ...h.next] } : h)); }, []);
  const redo = useCallback(() => { last.current = {}; set((h) => (h.next.length ? { now: h.next[0], past: [...h.past, h.now], next: h.next.slice(1) } : h)); }, []);
  return { doc: s.now, change, undo, redo, canUndo: !!s.past.length, canRedo: !!s.next.length };
}
export function useSave(doc, ui) {
  const now = useRef(); now.current = { doc, ui };
  const keep = useCallback(() => { try { localStorage.setItem(KEY, JSON.stringify(now.current)); } catch { /* private mode or full */ } }, []);
  useEffect(() => { const t = setTimeout(keep, 250); return () => clearTimeout(t); }, [doc, ui, keep]);
  useEffect(() => { addEventListener('pagehide', keep); return () => removeEventListener('pagehide', keep); }, [keep]);
}
export function savePicture(id, url) { try { localStorage.setItem(PIC, JSON.stringify({ id, url })); } catch { /* too big to keep */ } }
const toCanvas = (im, max = 1400) => {
  const w = im.naturalWidth || im.width || 800, h = im.naturalHeight || im.height || 800, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return c;
};
const viaImg = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };
const dataUrl = (f) => new Promise((ok, no) => { const q = new FileReader(); q.onload = () => ok(q.result); q.onerror = () => no(q.error); q.readAsDataURL(f); });
export async function load() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* none */ }
  try { const p = JSON.parse(localStorage.getItem(PIC)); if (p) pictures.set(p.id, toCanvas(await viaImg(p.url))); } catch { /* none */ }
  return saved;
}
/** Opens a photo by several routes, since browsers differ; iPhone HEIC photos are converted. */
export async function openPicture(f, say) {
  const head = new Uint8Array(await f.slice(0, 12).arrayBuffer()), txt = String.fromCharCode(...head.slice(4, 12)), heic = /^ftyp(hei|hev|mif1|msf1)/.test(txt);
  const decode = async () => {
    try { return await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { /* next */ }
    try { return await viaImg(await dataUrl(f)); } catch { /* next */ }
    if (!heic) throw new Error('format');
    say('Converting the iPhone photo. The first one takes a few seconds.');
    const { heicTo } = await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/csp/heic-to.js');
    return viaImg(await dataUrl(await heicTo({ blob: f, type: 'image/jpeg', quality: 0.9 })));
  };
  const c = toCanvas(await decode()), id = 'p' + Date.now(); pictures.set(id, c); savePicture(id, f.type === 'image/png' ? c.toDataURL() : c.toDataURL('image/jpeg', 0.82)); return id;
}
