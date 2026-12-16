import Phaser from 'phaser';
import { Ctx, add, canvas, circle } from './canvasUtil';

/**
 * Glifos (iconos de una sola tinta) para logros, cosméticos y retos. Se dibujan en blanco, por código, y se tiñen con `setTint`.
 * Se generan la primera vez que se usan (no se cargan junto con el menú).
 */
const S = 64;
const poly = (g: Ctx, pts: number[]): void => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[i], pts[i + 1])); g.closePath(); };
const star = (g: Ctx, cx: number, cy: number, r: number, n = 5, k = 0.45): void => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r * k : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
const ln = (g: Ctx, x1: number, y1: number, x2: number, y2: number, w: number): void => { g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };

const DRAW: Record<string, (g: Ctx) => void> = {
  sword: g => { poly(g, [32, 4, 38, 10, 38, 40, 26, 40, 26, 10]); g.fill(); g.fillRect(16, 40, 32, 6); g.fillRect(29, 46, 6, 12); },
  shield: g => { g.beginPath(); g.moveTo(10, 10); g.lineTo(54, 10); g.lineTo(54, 32); g.quadraticCurveTo(54, 50, 32, 60); g.quadraticCurveTo(10, 50, 10, 32); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; ln(g, 32, 18, 32, 48, 5); ln(g, 20, 28, 44, 28, 5); g.globalCompositeOperation = 'source-over'; },
  crown: g => { poly(g, [8, 48, 6, 16, 20, 30, 32, 10, 44, 30, 58, 16, 56, 48]); g.fill(); g.fillRect(8, 50, 48, 7); },
  skull: g => { circle(g, 32, 28, 21); g.fill(); g.fillRect(21, 40, 22, 16); g.globalCompositeOperation = 'destination-out'; circle(g, 23, 30, 6); g.fill(); circle(g, 41, 30, 6); g.fill(); ln(g, 28, 46, 28, 55, 2); ln(g, 36, 46, 36, 55, 2); g.globalCompositeOperation = 'source-over'; },
  flame: g => { g.beginPath(); g.moveTo(32, 3); g.quadraticCurveTo(52, 22, 50, 40); g.quadraticCurveTo(48, 60, 32, 60); g.quadraticCurveTo(14, 60, 14, 42); g.quadraticCurveTo(14, 30, 24, 22); g.quadraticCurveTo(24, 34, 30, 36); g.quadraticCurveTo(26, 20, 32, 3); g.fill(); },
  star: g => { star(g, 32, 33, 28); g.fill(); },
  laurel: g => { g.lineCap = 'round'; for (const s of [-1, 1]) { g.save(); g.translate(32, 36); g.scale(s, 1); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 24, Math.PI * 0.55, Math.PI * 1.4); g.stroke(); for (let i = 0; i < 6; i++) { const a = Math.PI * 0.6 + i * 0.15; g.beginPath(); g.ellipse(Math.cos(a) * 24 + 3, Math.sin(a) * 24, 7, 3.5, a + Math.PI / 2 + 0.4, 0, Math.PI * 2); g.fill(); } g.restore(); } },
  bow: g => { g.lineCap = 'round'; g.lineWidth = 5; g.beginPath(); g.arc(18, 32, 28, -1.2, 1.2); g.stroke(); g.lineWidth = 2; ln(g, 18 + Math.cos(-1.2) * 28, 32 + Math.sin(-1.2) * 28, 18 + Math.cos(1.2) * 28, 32 + Math.sin(1.2) * 28, 2); g.lineWidth = 4; ln(g, 12, 32, 58, 32, 4); poly(g, [60, 32, 50, 26, 50, 38]); g.fill(); },
  staff: g => { g.lineCap = 'round'; ln(g, 18, 56, 40, 20, 6); circle(g, 44, 16, 11); g.fill(); g.globalCompositeOperation = 'destination-out'; circle(g, 44, 16, 5); g.fill(); g.globalCompositeOperation = 'source-over'; },
  dagger: g => { poly(g, [50, 6, 54, 10, 30, 38, 24, 32]); g.fill(); g.lineCap = 'round'; ln(g, 18, 26, 36, 44, 6); ln(g, 22, 40, 10, 54, 7); },
  axe: g => { g.lineCap = 'round'; ln(g, 14, 56, 44, 12, 6); g.beginPath(); g.moveTo(38, 14); g.quadraticCurveTo(54, 4, 60, 22); g.quadraticCurveTo(58, 40, 40, 34); g.closePath(); g.fill(); },
  bolt: g => { poly(g, [36, 2, 12, 36, 28, 36, 22, 62, 52, 24, 34, 24]); g.fill(); },
  eye: g => { g.beginPath(); g.moveTo(4, 32); g.quadraticCurveTo(32, 2, 60, 32); g.quadraticCurveTo(32, 62, 4, 32); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; circle(g, 32, 32, 11); g.fill(); g.globalCompositeOperation = 'source-over'; circle(g, 32, 32, 5); g.fill(); },
  heart: g => { g.beginPath(); g.moveTo(32, 58); g.bezierCurveTo(-8, 30, 14, 2, 32, 20); g.bezierCurveTo(50, 2, 72, 30, 32, 58); g.fill(); },
  medal: g => { poly(g, [16, 4, 28, 4, 34, 26, 22, 26]); g.fill(); poly(g, [48, 4, 36, 4, 30, 26, 42, 26]); g.fill(); circle(g, 32, 42, 16); g.fill(); g.globalCompositeOperation = 'destination-out'; star(g, 32, 42, 9); g.fill(); g.globalCompositeOperation = 'source-over'; },
  trophy: g => { g.beginPath(); g.moveTo(14, 8); g.lineTo(50, 8); g.quadraticCurveTo(50, 36, 32, 40); g.quadraticCurveTo(14, 36, 14, 8); g.fill(); g.lineWidth = 4; g.beginPath(); g.arc(14, 18, 8, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(50, 18, 8, -Math.PI * 0.5, Math.PI * 0.5); g.stroke(); g.fillRect(28, 40, 8, 10); g.fillRect(18, 50, 28, 8); },
  fist: g => { g.beginPath(); g.moveTo(14, 28); g.lineTo(14, 18); g.quadraticCurveTo(14, 12, 20, 12); g.lineTo(46, 12); g.quadraticCurveTo(54, 12, 54, 22); g.lineTo(54, 40); g.quadraticCurveTo(54, 56, 38, 56); g.lineTo(26, 56); g.quadraticCurveTo(14, 56, 14, 44); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const x of [26, 36, 46]) ln(g, x, 14, x, 26, 2); g.globalCompositeOperation = 'source-over'; },
  arrowUp: g => { poly(g, [32, 4, 56, 32, 40, 32, 40, 60, 24, 60, 24, 32, 8, 32]); g.fill(); },
  boot: g => { poly(g, [18, 6, 38, 6, 38, 32, 58, 42, 58, 56, 12, 56, 12, 40, 18, 40]); g.fill(); },
  scroll: g => { g.fillRect(14, 8, 36, 48); g.globalCompositeOperation = 'destination-out'; for (const y of [18, 28, 38, 48]) ln(g, 20, y, 44, y, 3); g.globalCompositeOperation = 'source-over'; circle(g, 14, 10, 6); g.fill(); circle(g, 50, 54, 6); g.fill(); },
  gem: g => { poly(g, [8, 22, 20, 6, 44, 6, 56, 22, 32, 58]); g.fill(); g.globalCompositeOperation = 'destination-out'; ln(g, 8, 22, 56, 22, 2); ln(g, 20, 6, 26, 22, 2); ln(g, 44, 6, 38, 22, 2); g.globalCompositeOperation = 'source-over'; },
  tower: g => { g.fillRect(16, 20, 32, 40); for (const x of [14, 26, 38]) g.fillRect(x, 8, 12, 12); g.globalCompositeOperation = 'destination-out'; g.fillRect(28, 38, 8, 22); g.globalCompositeOperation = 'source-over'; },
  masks: g => { for (const [x, y] of [[22, 26], [42, 38]]) { g.beginPath(); g.ellipse(x, y, 15, 19, 0, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'destination-out'; circle(g, x - 5, y - 4, 3.2); g.fill(); circle(g, x + 5, y - 4, 3.2); g.fill(); g.globalCompositeOperation = 'source-over'; } },
  coin: g => { circle(g, 32, 32, 28); g.fill(); g.globalCompositeOperation = 'destination-out'; circle(g, 32, 32, 21); g.lineWidth = 3; g.stroke(); ln(g, 32, 17, 32, 47, 5); ln(g, 24, 25, 40, 25, 3); ln(g, 24, 39, 40, 39, 3); g.globalCompositeOperation = 'source-over'; },
  lock: g => { g.fillRect(14, 28, 36, 30); g.lineWidth = 6; g.beginPath(); g.arc(32, 28, 11, Math.PI, 0); g.stroke(); },
  check: g => { g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(12, 34); g.lineTo(26, 48); g.lineTo(52, 14); g.stroke(); },
  user: g => { circle(g, 32, 20, 13); g.fill(); g.beginPath(); g.moveTo(8, 58); g.quadraticCurveTo(10, 36, 32, 36); g.quadraticCurveTo(54, 36, 56, 58); g.closePath(); g.fill(); },
  gear: g => { for (let i = 0; i < 8; i++) { g.save(); g.translate(32, 32); g.rotate((i * Math.PI) / 4); g.fillRect(-5, -30, 10, 14); g.restore(); } circle(g, 32, 32, 20); g.fill(); g.globalCompositeOperation = 'destination-out'; circle(g, 32, 32, 8); g.fill(); g.globalCompositeOperation = 'source-over'; },
  chart: g => { g.fillRect(8, 36, 12, 22); g.fillRect(26, 22, 12, 36); g.fillRect(44, 8, 12, 50); },
  book: g => { g.fillRect(10, 8, 44, 48); g.globalCompositeOperation = 'destination-out'; ln(g, 32, 8, 32, 56, 3); for (const y of [20, 30, 40]) { ln(g, 15, y, 28, y, 2); ln(g, 36, y, 49, y, 2); } g.globalCompositeOperation = 'source-over'; },
};
export const GLYPH_IDS = Object.keys(DRAW);
/** Textura del glifo (blanca; se tiñe al mostrarla). */
export function glyphKey(scene: Phaser.Scene, name: string): string {
  const key = `gl_${DRAW[name] ? name : 'star'}`;
  if (!scene.textures.exists(key)) {
    const [c, g] = canvas(S, S);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff';
    (DRAW[name] ?? DRAW.star)(g);
    add(scene, key, c);
  }
  return key;
}
