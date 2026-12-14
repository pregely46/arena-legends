import Phaser from 'phaser';
import { RANKS } from './profile';
import { Ctx, add, canvas, circle, linear, radial } from './canvasUtil';

/** Insignias de rango originales (escudo con metal, adorno y emblema distintos por rango). */
function hex(c: number): [number, number, number] { return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; }
const css = (c: [number, number, number], k = 1, a = 1): string => `rgba(${Math.min(255, Math.round(c[0] * k))},${Math.min(255, Math.round(c[1] * k))},${Math.min(255, Math.round(c[2] * k))},${a})`;

function shield(g: Ctx, cx: number, cy: number, w: number, h: number): void {
  g.beginPath();
  g.moveTo(cx - w / 2, cy - h / 2 + 6); g.quadraticCurveTo(cx, cy - h / 2 - 8, cx + w / 2, cy - h / 2 + 6);
  g.lineTo(cx + w / 2, cy + h * 0.1); g.quadraticCurveTo(cx + w / 2, cy + h * 0.38, cx, cy + h / 2);
  g.quadraticCurveTo(cx - w / 2, cy + h * 0.38, cx - w / 2, cy + h * 0.1); g.closePath();
}

function drawBadge(g: Ctx, S: number, tier: number, col: number): void {
  const c = hex(col), cx = S / 2, cy = S / 2 + 2;
  // alas / laureles según rango alto
  if (tier >= 3) {
    g.fillStyle = css(c, 0.8);
    for (const side of [-1, 1]) for (let i = 0; i < 3 + (tier >= 5 ? 2 : 0); i++) {
      g.save(); g.translate(cx + side * 30, cy - 8 + i * 5); g.rotate(side * (-0.5 + i * -0.12));
      g.beginPath(); g.ellipse(side * 12, 0, 16, 4, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  // sombra y cuerpo del escudo
  g.fillStyle = 'rgba(0,0,0,0.45)'; shield(g, cx + 2, cy + 4, 56, 66); g.fill();
  g.fillStyle = linear(g, cx - 28, cy - 33, cx + 28, cy + 33, [[0, css(c, 1.35)], [0.5, css(c, 0.95)], [1, css(c, 0.55)]]); shield(g, cx, cy, 56, 66); g.fill();
  g.strokeStyle = css(c, 0.35); g.lineWidth = 3; g.stroke();
  g.fillStyle = 'rgba(20,12,6,0.85)'; shield(g, cx, cy, 44, 54); g.fill();
  g.fillStyle = linear(g, cx, cy - 27, cx, cy + 27, [[0, css(c, 0.5)], [1, css(c, 0.2)]]); shield(g, cx, cy, 40, 50); g.fill();
  g.strokeStyle = css(c, 1.2, 0.9); g.lineWidth = 1.5; shield(g, cx, cy, 40, 50); g.stroke();
  // emblema
  g.fillStyle = css(c, 1.45); g.strokeStyle = css(c, 1.45); g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  const chev = (y: number, w = 13): void => { g.beginPath(); g.moveTo(cx - w, y + 5); g.lineTo(cx, y - 4); g.lineTo(cx + w, y + 5); g.stroke(); };
  if (tier === 0) { chev(cy + 2); }
  else if (tier === 1) { chev(cy - 5); chev(cy + 7); }
  else if (tier === 2) { chev(cy - 10); chev(cy + 1); chev(cy + 12); }
  else if (tier === 3) { // gema con alas
    g.beginPath(); g.moveTo(cx, cy - 14); g.lineTo(cx + 11, cy); g.lineTo(cx, cy + 14); g.lineTo(cx - 11, cy); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.moveTo(cx, cy - 14); g.lineTo(cx - 11, cy); g.lineTo(cx, cy); g.closePath(); g.fill();
  } else if (tier === 4) { // diamante facetado
    g.beginPath(); g.moveTo(cx - 14, cy - 5); g.lineTo(cx - 7, cy - 14); g.lineTo(cx + 7, cy - 14); g.lineTo(cx + 14, cy - 5); g.lineTo(cx, cy + 14); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 14, cy - 5); g.lineTo(cx + 14, cy - 5); g.moveTo(cx - 7, cy - 14); g.lineTo(cx - 3, cy - 5); g.lineTo(cx, cy + 14); g.moveTo(cx + 7, cy - 14); g.lineTo(cx + 3, cy - 5); g.lineTo(cx, cy + 14); g.stroke();
  } else if (tier === 5) { // corona
    g.beginPath(); g.moveTo(cx - 14, cy + 9); g.lineTo(cx - 15, cy - 9); g.lineTo(cx - 7, cy - 1); g.lineTo(cx, cy - 12); g.lineTo(cx + 7, cy - 1); g.lineTo(cx + 15, cy - 9); g.lineTo(cx + 14, cy + 9); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)'; for (const x of [-15, 0, 15]) { circle(g, cx + x, cy - (x === 0 ? 12 : 9) - 1, 2); g.fill(); }
  } else { // espadas cruzadas + casco
    g.lineWidth = 4;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx - s * 15, cy - 15); g.lineTo(cx + s * 15, cy + 15); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(cx + s * 9, cy + 7); g.lineTo(cx + s * 19, cy + 3); g.stroke(); g.lineWidth = 4; }
    g.fillStyle = 'rgba(255,240,200,0.95)'; circle(g, cx, cy, 6); g.fill();
    g.fillStyle = css(c, 1.45); circle(g, cx, cy, 3.5); g.fill();
  }
  // estrellas de rango alto
  if (tier >= 5) { g.fillStyle = '#fff2b0'; for (const x of [-22, 22]) { circle(g, cx + x, cy - 28, 2.4); g.fill(); } }
  // brillo
  g.fillStyle = radial(g, cx - 12, cy - 22, 1, 28, [[0, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]); shield(g, cx, cy, 56, 66); g.fill();
}

export function makeBadges(scene: Phaser.Scene): void {
  RANKS.forEach((r, i) => {
    const [c, g] = canvas(96, 96);
    drawBadge(g, 96, i, r.color);
    add(scene, `rank_${r.id}`, c);
  });
}
