import Phaser from 'phaser';
export type Ctx = CanvasRenderingContext2D;

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
export function add(scene: Phaser.Scene, key: string, c: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, c);
}
export function make(scene: Phaser.Scene, key: string, w: number, h: number, fn: (g: Ctx, w: number, h: number) => void): void {
  const [c, g] = canvas(w, h);
  fn(g, w, h);
  add(scene, key, c);
}
export const radial = (g: Ctx, x: number, y: number, r0: number, r1: number, stops: [number, string][]): CanvasGradient => {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  return gr;
};
export const linear = (g: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  return gr;
};
export function ellipse(g: Ctx, x: number, y: number, rx: number, ry: number): void { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
export function circle(g: Ctx, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }
export function rrect(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

