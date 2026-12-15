import Phaser from 'phaser';
import { RANKS } from '../meta/ranks';
import { Ctx, add, canvas, circle, linear, radial } from './canvasUtil';

/**
 * Insignias de rango originales (v0.6). Cada rango tiene una SILUETA y un emblema propios, no el mismo escudo con otro color:
 * Bronce medallón redondo · Plata placa hexagonal con espada · Oro escudo con laurel y estrella · Platino emblema alado ·
 * Diamante cristal facetado · Maestro corona sobre escudo con puntas · Leyenda sol llameante con espadas cruzadas y alas.
 * Dibujadas por código (Canvas 2D); sin recursos de terceros.
 */
type RGB = [number, number, number];
const hex = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = (c: RGB, k = 1, a = 1): string => `rgba(${Math.min(255, Math.round(c[0] * k))},${Math.min(255, Math.round(c[1] * k))},${Math.min(255, Math.round(c[2] * k))},${a})`;
const metal = (g: Ctx, c: RGB, x0: number, y0: number, x1: number, y1: number): CanvasGradient => linear(g, x0, y0, x1, y1, [[0, css(c, 1.4)], [0.45, css(c, 0.95)], [1, css(c, 0.5)]]);
const poly = (g: Ctx, pts: [number, number][]): void => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const star = (g: Ctx, cx: number, cy: number, r: number, n = 5, inner = 0.45): void => {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r * inner : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath();
};
const outline = (g: Ctx, c: RGB, lw = 3): void => { g.strokeStyle = css(c, 0.3); g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); };
const shine = (g: Ctx, x: number, y: number, r: number): void => { g.fillStyle = radial(g, x, y, 1, r, [[0, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]); };
function wing(g: Ctx, cx: number, cy: number, side: number, c: RGB, feathers: number, len: number): void {
  g.fillStyle = css(c, 0.85);
  for (let i = 0; i < feathers; i++) {
    g.save(); g.translate(cx + side * 14, cy - 10 + i * 5.5); g.rotate(side * (-0.65 + i * 0.2));
    g.beginPath(); g.ellipse(side * len * 0.5, 0, len * 0.5, 3.6, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
}
const sword = (g: Ctx, x: number, y: number, ang: number, len: number, w: number, blade: string, hilt: string): void => {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.fillStyle = blade; poly(g, [[len, 0], [6, -w], [6, w]]); g.fill();
  g.fillStyle = hilt; g.fillRect(2, -w * 1.9, 5, w * 3.8); g.fillRect(-10, -w * 0.45, 12, w * 0.9);
  g.restore();
};

function drawBadge(g: Ctx, S: number, tier: number, col: number): void {
  const c = hex(col), cx = S / 2, cy = S / 2 + 2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,0.4)'; // sombra suave común (no es parte de la forma)
  switch (tier) {
    case 0: { // BRONCE: medallón redondo con remaches y un galón
      circle(g, cx + 2, cy + 4, 34); g.fill();
      g.fillStyle = metal(g, c, cx - 30, cy - 30, cx + 30, cy + 30); circle(g, cx, cy, 34); g.fill(); outline(g, c, 3);
      g.fillStyle = 'rgba(30,16,6,0.85)'; circle(g, cx, cy, 26); g.fill();
      g.fillStyle = metal(g, c, cx, cy - 26, cx, cy + 26); circle(g, cx, cy, 22); g.fill();
      g.fillStyle = css(c, 0.4); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; circle(g, cx + Math.cos(a) * 29.5, cy + Math.sin(a) * 29.5, 1.8); g.fill(); }
      g.strokeStyle = 'rgba(40,20,8,0.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx - 12, cy + 7); g.lineTo(cx, cy - 6); g.lineTo(cx + 12, cy + 7); g.stroke();
      shine(g, cx - 10, cy - 14, 26); circle(g, cx, cy, 34); g.fill();
      break;
    }
    case 1: { // PLATA: placa hexagonal con espada vertical
      const hx = (r: number): [number, number][] => [0, 1, 2, 3, 4, 5].map(i => [cx + Math.sin((i * Math.PI) / 3) * r, cy - Math.cos((i * Math.PI) / 3) * r] as [number, number]);
      poly(g, hx(37).map(([x, y]) => [x + 2, y + 4] as [number, number])); g.fill();
      g.fillStyle = metal(g, c, cx - 30, cy - 36, cx + 30, cy + 36); poly(g, hx(37)); g.fill(); outline(g, c, 3);
      g.fillStyle = 'rgba(24,28,36,0.9)'; poly(g, hx(29)); g.fill();
      g.fillStyle = metal(g, c, cx, cy - 26, cx, cy + 26); poly(g, hx(26)); g.fill();
      sword(g, cx, cy + 20, -Math.PI / 2, 40, 5.5, '#f4f8ff', '#5a6676');
      g.strokeStyle = 'rgba(30,40,56,0.9)'; g.lineWidth = 2; poly(g, hx(26)); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.55)'; star(g, cx, cy + 22, 4.2); g.fill();
      break;
    }
    case 2: { // ORO: escudo de armas con laurel y estrella
      g.strokeStyle = css(c, 0.95); g.lineWidth = 3.5;
      for (const s of [-1, 1]) { g.beginPath(); g.arc(cx, cy + 2, 38, s < 0 ? Math.PI * 0.62 : Math.PI * 0.38 - 0.0, s < 0 ? Math.PI * 1.35 : -Math.PI * 0.35, s > 0); g.stroke();
        g.fillStyle = css(c, 1.15); for (let i = 0; i < 5; i++) { const a = (s < 0 ? Math.PI * 0.75 + i * 0.13 : Math.PI * 0.25 - i * 0.13) + (s < 0 ? 0 : 0); g.beginPath(); g.ellipse(cx + Math.cos(a) * 38 * (s < 0 ? 1 : 1), cy + 2 + Math.sin(a) * 38, 6, 3, a + Math.PI / 2, 0, Math.PI * 2); g.fill(); } }
      const sh = (k: number, dx = 0, dy = 0): void => { g.beginPath(); g.moveTo(cx - 25 * k + dx, cy - 24 * k + dy); g.lineTo(cx + 25 * k + dx, cy - 24 * k + dy); g.lineTo(cx + 25 * k + dx, cy + 2 * k + dy); g.quadraticCurveTo(cx + 25 * k + dx, cy + 24 * k + dy, cx + dx, cy + 34 * k + dy); g.quadraticCurveTo(cx - 25 * k + dx, cy + 24 * k + dy, cx - 25 * k + dx, cy + 2 * k + dy); g.closePath(); };
      g.fillStyle = 'rgba(0,0,0,0.4)'; sh(1, 2, 4); g.fill();
      g.fillStyle = metal(g, c, cx - 25, cy - 24, cx + 25, cy + 34); sh(1); g.fill(); outline(g, c, 3);
      g.fillStyle = 'rgba(40,24,4,0.88)'; sh(0.78); g.fill();
      g.fillStyle = css(c, 1.5); star(g, cx, cy + 2, 15, 5, 0.42); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; star(g, cx - 2, cy, 6, 5, 0.45); g.fill();
      break;
    }
    case 3: { // PLATINO: gema hexagonal con alas
      wing(g, cx, cy, -1, c, 4, 32); wing(g, cx, cy, 1, c, 4, 32);
      const gem: [number, number][] = [[cx, cy - 26], [cx + 18, cy - 12], [cx + 18, cy + 12], [cx, cy + 26], [cx - 18, cy + 12], [cx - 18, cy - 12]];
      g.fillStyle = 'rgba(0,0,0,0.4)'; poly(g, gem.map(([x, y]) => [x + 2, y + 3] as [number, number])); g.fill();
      g.fillStyle = metal(g, c, cx - 18, cy - 26, cx + 18, cy + 26); poly(g, gem); g.fill(); outline(g, c, 3);
      g.fillStyle = 'rgba(255,255,255,0.35)'; poly(g, [[cx, cy - 26], [cx - 18, cy - 12], [cx, cy - 2]]); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)'; poly(g, [[cx, cy - 2], [cx + 18, cy + 12], [cx, cy + 26]]); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.3; poly(g, [[cx, cy - 26], [cx + 18, cy - 12], [cx + 18, cy + 12], [cx, cy + 26], [cx - 18, cy + 12], [cx - 18, cy - 12]]); g.stroke();
      g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx, cy + 26); g.moveTo(cx - 18, cy - 12); g.lineTo(cx + 18, cy + 12); g.moveTo(cx + 18, cy - 12); g.lineTo(cx - 18, cy + 12); g.stroke();
      break;
    }
    case 4: { // DIAMANTE: cristal facetado grande con destellos
      const top = cy - 22, gy = cy - 5, bot = cy + 36;
      const d: [number, number][] = [[cx - 38, gy], [cx - 22, top], [cx + 22, top], [cx + 38, gy], [cx, bot]];
      g.fillStyle = 'rgba(0,0,0,0.4)'; poly(g, d.map(([x, y]) => [x + 2, y + 4] as [number, number])); g.fill();
      g.fillStyle = metal(g, c, cx - 38, top, cx + 38, bot); poly(g, d); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; poly(g, [[cx - 22, top], [cx - 8, top], [cx - 14, gy]]); g.fill(); poly(g, [[cx + 8, top], [cx + 22, top], [cx + 14, gy]]); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)'; poly(g, [[cx - 38, gy], [cx - 14, gy], [cx, bot]]); g.fill();
      g.fillStyle = 'rgba(0,0,40,0.28)'; poly(g, [[cx + 38, gy], [cx + 14, gy], [cx, bot]]); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.5; poly(g, d); g.stroke();
      g.beginPath(); g.moveTo(cx - 38, gy); g.lineTo(cx + 38, gy); g.moveTo(cx - 22, top); g.lineTo(cx - 14, gy); g.lineTo(cx, bot); g.moveTo(cx + 22, top); g.lineTo(cx + 14, gy); g.lineTo(cx, bot); g.moveTo(cx - 8, top); g.lineTo(cx - 14, gy); g.moveTo(cx + 8, top); g.lineTo(cx + 14, gy); g.stroke();
      g.fillStyle = '#fff'; star(g, cx + 32, cy - 30, 7, 4, 0.25); g.fill(); star(g, cx - 34, cy + 18, 4.5, 4, 0.25); g.fill();
      break;
    }
    case 5: { // MAESTRO: corona de picos sobre escudo con puntas
      const sp: [number, number][] = [[cx, cy + 38], [cx + 16, cy + 22], [cx + 32, cy + 16], [cx + 26, cy - 2], [cx + 34, cy - 14], [cx + 16, cy - 10], [cx, cy - 24], [cx - 16, cy - 10], [cx - 34, cy - 14], [cx - 26, cy - 2], [cx - 32, cy + 16], [cx - 16, cy + 22]];
      g.fillStyle = 'rgba(0,0,0,0.4)'; poly(g, sp.map(([x, y]) => [x + 2, y + 4] as [number, number])); g.fill();
      g.fillStyle = metal(g, c, cx - 34, cy - 24, cx + 34, cy + 38); poly(g, sp); g.fill(); outline(g, c, 3);
      g.fillStyle = 'rgba(26,10,40,0.9)'; poly(g, sp.map(([x, y]) => [cx + (x - cx) * 0.72, cy + 4 + (y - cy) * 0.72] as [number, number])); g.fill();
      g.fillStyle = css(c, 1.5);
      poly(g, [[cx - 16, cy + 14], [cx - 18, cy - 8], [cx - 8, cy + 1], [cx, cy - 14], [cx + 8, cy + 1], [cx + 18, cy - 8], [cx + 16, cy + 14]]); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)'; for (const [x, y] of [[-18, -9], [0, -15], [18, -9]]) { circle(g, cx + x, cy + y, 2.4); g.fill(); }
      g.fillStyle = css(c, 0.6); g.fillRect(cx - 16, cy + 14, 32, 4);
      break;
    }
    default: { // LEYENDA: sol llameante, espadas cruzadas y alas
      wing(g, cx, cy, -1, c, 5, 36); wing(g, cx, cy, 1, c, 5, 36);
      g.fillStyle = radial(g, cx, cy, 4, 46, [[0, 'rgba(255,230,160,0.95)'], [0.5, css(c, 1.2, 0.55)], [1, css(c, 1, 0)]]); circle(g, cx, cy, 46); g.fill();
      g.fillStyle = css(c, 1.3);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r0 = 24, r1 = i % 2 ? 36 : 44; poly(g, [[cx + Math.cos(a - 0.12) * r0, cy + Math.sin(a - 0.12) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1], [cx + Math.cos(a + 0.12) * r0, cy + Math.sin(a + 0.12) * r0]]); g.fill(); }
      g.fillStyle = metal(g, c, cx - 24, cy - 24, cx + 24, cy + 24); circle(g, cx, cy, 25); g.fill(); outline(g, c, 3);
      g.fillStyle = 'rgba(40,10,4,0.9)'; circle(g, cx, cy, 19); g.fill();
      for (const s of [-1, 1]) { sword(g, cx - s * 15, cy + 15, -Math.PI / 2 - s * 0.75 + (s < 0 ? 0 : 0), 36, 3.6, '#fff4e0', '#e0b050'); }
      g.fillStyle = '#fff2b0'; star(g, cx, cy - 2, 8, 5, 0.45); g.fill();
      break;
    }
  }
}

export function makeBadges(scene: Phaser.Scene): void {
  RANKS.forEach((r, i) => {
    const [c, g] = canvas(96, 96);
    drawBadge(g, 96, i, r.color);
    add(scene, `rank_${r.id}`, c);
  });
}
