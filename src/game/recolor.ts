import type { BodyRecolor } from '../shop/looks';

/** Misma regla de recoloreo que la GPU (teams.ts), aplicada en CPU sobre una imagen pequeña (retratos y vistas previas de la tienda). */
const rgb2hsv = (r: number, g: number, b: number): [number, number, number] => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d > 0) { h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, mx === 0 ? 0 : d / mx, mx];
};
const hsv2rgb = (h: number, s: number, v: number): [number, number, number] => {
  h = ((h % 360) + 360) % 360 / 60; const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6] as [number, number, number];
};
const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };

export function recolorImageData(d: ImageData, rc: BodyRecolor): void {
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 6) continue;
    const [h, s, v] = rgb2hsv(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
    const dh = Math.abs(((h - rc.hue[0] + 540) % 360) - 180);
    const w = (1 - ss(rc.hue[1], rc.hue[1] + 14, dh)) * ss(rc.sat[0] - 0.04, rc.sat[0], s) * (1 - ss(rc.sat[1], rc.sat[1] + 0.04, s)) * ss(rc.val[0] - 0.05, rc.val[0], v) * (1 - ss(rc.val[1], rc.val[1] + 0.05, v));
    if (w <= 0) continue;
    const nh = rc.setHue ?? (h + (rc.shiftHue ?? 0));
    const [r, g, b] = hsv2rgb(nh, Math.min(1, Math.max(0, s * (rc.satMul ?? 1) + (rc.satAdd ?? 0))), Math.min(1, Math.max(0, v * (rc.valMul ?? 1))));
    px[i] += (r * 255 - px[i]) * w; px[i + 1] += (g * 255 - px[i + 1]) * w; px[i + 2] += (b * 255 - px[i + 2]) * w;
  }
}
