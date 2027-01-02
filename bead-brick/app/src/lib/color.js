const LUT = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const linear = (v) => LUT[v];
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const toHex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

/** OKLab from linear-light rgb: distances in it roughly match how different colours look. */
export function lab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export const hexLab = (h) => lab(...rgb(h).map(linear));
export const dist = (p, q, wL = 1, wC = 1) => wL * (p[0] - q[0]) ** 2 + wC * ((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
export const mix = (h, to, k) => { const a = rgb(h), b = rgb(to); return toHex(a.map((v, i) => v + (b[i] - v) * k)); };
export const textOn = (h) => (hexLab(h)[0] < 0.64 ? '#ffffff' : '#1a1a1a');
