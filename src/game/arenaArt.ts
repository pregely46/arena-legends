import { ARENA } from '../sim/config';
import { makeRng } from '../sim/geometry';
import { Ctx, circle, ellipse, linear, radial, rrect } from './canvasUtil';

/**
 * El Coliseo Antiguo, dibujado por código en proyección oblicua: el suelo se ve tal cual lo calcula la simulación
 * (círculos son círculos) y todo lo que tiene altura (muro del fondo, columnas, estandartes, antorchas) se levanta
 * hacia arriba de la pantalla. Así hay profundidad sin tocar las coordenadas de colisión.
 */

const F = ARENA.floor;
const PALETTE = ['#b5a487', '#a99a7c', '#9c8d73', '#b9a98c', '#c1b190', '#a39279', '#ad9e80'];

function hexToRgb(h: string): [number, number, number] { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToCss(r: number, g: number, b: number, a = 1): string { return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`; }

function crowd(g: Ctx, x0: number, y0: number, x1: number, y1: number, rng: () => number, rowH: number, dim: number): void {
  const cols = ['#8a2a22', '#2c4a8a', '#c0a050', '#4a6a3a', '#7a4a8a', '#b86a2a', '#d8c8a8', '#5a3a28'];
  for (let y = y0; y < y1; y += rowH) {
    const rowDim = dim * (0.7 + 0.3 * ((y - y0) / (y1 - y0)));
    // grada
    g.fillStyle = `rgba(30,22,16,${0.9})`; g.fillRect(x0, y + rowH * 0.55, x1 - x0, rowH * 0.5);
    for (let x = x0 + 4; x < x1; x += 7 + rng() * 5) {
      const c = hexToRgb(cols[Math.floor(rng() * cols.length)]);
      const hy = y + rng() * 3;
      g.fillStyle = rgbToCss(c[0] * rowDim, c[1] * rowDim, c[2] * rowDim);            // cuerpo
      g.fillRect(x - 3, hy + rowH * 0.34, 6.5, rowH * 0.5);
      g.fillStyle = rgbToCss(200 * rowDim, 160 * rowDim, 124 * rowDim);              // cabeza
      circle(g, x, hy + rowH * 0.26, 2.7); g.fill();
      if (rng() < 0.12) { g.fillStyle = rgbToCss(c[0], c[1], c[2], 0.9 * dim); g.fillRect(x + 2, hy - 4, 1.6, 8); g.fillRect(x + 2, hy - 4, 7, 4); } // banderín
    }
  }
}

function stoneBlocks(g: Ctx, x0: number, y0: number, x1: number, y1: number, rng: () => number, bw: number, bh: number, base: string, vary: number): void {
  const [br, bg, bb] = hexToRgb(base);
  let row = 0;
  for (let y = y0; y < y1; y += bh, row++) {
    let x = x0 - (row % 2 ? bw / 2 : 0);
    while (x < x1) {
      const w = bw * (0.8 + rng() * 0.4), v = (rng() - 0.5) * vary;
      const cx0 = Math.max(x, x0), cx1 = Math.min(x + w, x1);
      if (cx1 > cx0) {
        g.fillStyle = rgbToCss(br + v, bg + v, bb + v); g.fillRect(cx0 + 1, y + 1, cx1 - cx0 - 2, Math.min(bh, y1 - y) - 2);
        g.fillStyle = 'rgba(255,240,210,0.16)'; g.fillRect(cx0 + 1, y + 1, cx1 - cx0 - 2, 2);
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(cx0 + 1, y + Math.min(bh, y1 - y) - 3, cx1 - cx0 - 2, 2);
      }
      x += w;
    }
  }
}

export function drawArena(g: Ctx): void {
  const W = ARENA.w, H = ARENA.h;
  const rng = makeRng(777);
  g.fillStyle = '#0b0705'; g.fillRect(0, 0, W, H);

  // ---- gradas (público) arriba y a los lados
  crowd(g, 0, 4, W, 46, rng, 11, 0.62);
  crowd(g, 0, 46, 112, H - 70, rng, 13, 0.55);
  crowd(g, W - 112, 46, W, H - 70, rng, 13, 0.55);
  // oscurecer las gradas para que no compitan con el combate
  g.fillStyle = 'rgba(10,6,4,0.38)'; g.fillRect(0, 0, W, H);

  // ---- muro del fondo (norte): cornisa, sillares y arcos
  g.fillStyle = linear(g, 0, 40, 0, F.y0, [[0, '#6b5b49'], [1, '#4b3f33']]); g.fillRect(0, 44, W, F.y0 - 44);
  stoneBlocks(g, 0, 56, W, F.y0, rng, 64, 18, '#7b6a56', 26);
  // cornisa con relieve
  g.fillStyle = linear(g, 0, 40, 0, 58, [[0, '#a08c72'], [1, '#6a5a48']]); g.fillRect(0, 40, W, 16);
  g.fillStyle = 'rgba(255,240,210,0.3)'; g.fillRect(0, 40, W, 2);
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 56, W, 3);
  for (let x = 12; x < W; x += 28) { g.fillStyle = 'rgba(40,28,18,0.45)'; g.fillRect(x, 46, 12, 7); }
  // arcos con hueco oscuro
  for (const cx of [240, 640, 1040]) {
    const aw = 120, top = 66, bottom = F.y0;
    g.fillStyle = '#17100b'; g.beginPath(); g.moveTo(cx - aw / 2, bottom); g.lineTo(cx - aw / 2, top + 30); g.quadraticCurveTo(cx - aw / 2, top, cx, top); g.quadraticCurveTo(cx + aw / 2, top, cx + aw / 2, top + 30); g.lineTo(cx + aw / 2, bottom); g.closePath(); g.fill();
    g.strokeStyle = '#a69078'; g.lineWidth = 6; g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - aw / 2 + 5, bottom); g.lineTo(cx - aw / 2 + 5, top + 30); g.quadraticCurveTo(cx - aw / 2 + 5, top + 5, cx, top + 5); g.stroke();
    // reja
    g.strokeStyle = 'rgba(90,80,70,0.8)'; g.lineWidth = 2;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * 20, top + 10); g.lineTo(cx + i * 20, bottom); g.stroke(); }
    g.beginPath(); g.moveTo(cx - aw / 2 + 4, top + 44); g.lineTo(cx + aw / 2 - 4, top + 44); g.stroke();
  }
  // sombra de la cornisa sobre el muro
  g.fillStyle = linear(g, 0, 56, 0, 86, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 56, W, 30);

  // ---- muros laterales: parapeto visto en escorzo
  for (const side of [-1, 1]) {
    const xi = side < 0 ? F.x0 : F.x1, xo = side < 0 ? F.x0 - 24 : F.x1 + 24;
    g.fillStyle = linear(g, xo, 0, xi, 0, side < 0 ? [[0, '#3a3026'], [1, '#6a5a48']] : [[0, '#6a5a48'], [1, '#3a3026']]);
    g.fillRect(Math.min(xo, xi), F.y0 - 20, 24, F.y1 - F.y0 + 40);
    // piedra del parapeto
    stoneBlocks(g, Math.min(xo, xi), F.y0 - 20, Math.max(xo, xi), F.y1 + 20, rng, 22, 22, '#6d5d4b', 22);
    g.fillStyle = side < 0 ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0.38)';
    g.fillRect(Math.min(xo, xi), F.y0 - 20, 24, F.y1 - F.y0 + 40);
    g.fillStyle = 'rgba(255,240,210,0.22)'; g.fillRect(xo - side * 4, F.y0 - 20, 4, F.y1 - F.y0 + 40);
  }

  // ---- suelo de losas
  g.fillStyle = '#3d3125'; g.fillRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
  g.save(); g.beginPath(); g.rect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0); g.clip();
  let y = F.y0, row = 0;
  while (y < F.y1) {
    const rh = 48 + rng() * 20;
    let x = F.x0 - rng() * 60;
    while (x < F.x1) {
      const w = 78 + rng() * 64;
      const base = hexToRgb(PALETTE[Math.floor(rng() * PALETTE.length)]);
      const tone = (rng() - 0.5) * 18;
      const sx = x + 1.5, sy = y + 1.5, sw = w - 3, sh = rh - 3;
      // cuerpo de la losa con degradado suave
      g.fillStyle = linear(g, sx, sy, sx + sw * 0.4, sy + sh, [[0, rgbToCss(base[0] + tone + 12, base[1] + tone + 10, base[2] + tone + 6)], [1, rgbToCss(base[0] + tone - 14, base[1] + tone - 14, base[2] + tone - 14)]]);
      rrect(g, sx, sy, sw, sh, 3 + rng() * 4); g.fill();
      // bisel
      g.strokeStyle = 'rgba(255,246,222,0.34)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(sx + 2, sy + sh - 3); g.lineTo(sx + 2, sy + 2); g.lineTo(sx + sw - 3, sy + 2); g.stroke();
      g.strokeStyle = 'rgba(36,24,12,0.5)'; g.beginPath(); g.moveTo(sx + sw - 2, sy + 3); g.lineTo(sx + sw - 2, sy + sh - 2); g.lineTo(sx + 3, sy + sh - 2); g.stroke();
      // moteado y desgaste
      for (let i = 0; i < 26; i++) {
        g.fillStyle = rng() < 0.5 ? 'rgba(70,52,34,0.16)' : 'rgba(255,240,210,0.1)';
        g.fillRect(sx + rng() * sw, sy + rng() * sh, 1 + rng() * 2.2, 1 + rng() * 2.2);
      }
      if (rng() < 0.28) { // mancha de desgaste
        g.fillStyle = radial(g, sx + rng() * sw, sy + rng() * sh, 0, 18 + rng() * 22, [[0, 'rgba(80,60,40,0.22)'], [1, 'rgba(80,60,40,0)']]); g.fillRect(sx, sy, sw, sh);
      }
      if (rng() < 0.22) { // esquina descascarada
        g.fillStyle = '#3d3125'; g.beginPath(); const c = rng() < 0.5 ? 0 : 1; const px = c ? sx + sw : sx, py = sy + sh;
        g.moveTo(px, py); g.lineTo(px + (c ? -1 : 1) * (6 + rng() * 8), py); g.lineTo(px, py - (5 + rng() * 7)); g.closePath(); g.fill();
      }
      if (rng() < 0.2) { // grieta
        g.strokeStyle = 'rgba(35,24,14,0.7)'; g.lineWidth = 1.2; g.beginPath();
        let cx = sx + rng() * sw, cy = sy + 2; g.moveTo(cx, cy);
        for (let k = 0; k < 5; k++) { cx += (rng() - 0.5) * 16; cy += sh / 5; g.lineTo(cx, Math.min(cy, sy + sh - 2)); if (rng() < 0.3) { g.moveTo(cx, cy); g.lineTo(cx + (rng() - 0.5) * 20, cy + 6); g.moveTo(cx, cy); } }
        g.stroke();
        g.strokeStyle = 'rgba(255,240,210,0.16)'; g.lineWidth = 0.8; g.stroke();
      }
      x += w;
    }
    y += rh; row++;
  }
  // ---- arena de combate: tierra clara rastrillada dentro de un reborde de losas (mejor contraste para los luchadores)
  {
    const m = 34, x0 = F.x0 + m, y0 = F.y0 + m * 0.8, x1 = F.x1 - m, y1 = F.y1 - m * 0.8;
    g.save();
    // sombra del reborde y base de arena con luz cálida al centro
    g.shadowColor = 'rgba(20,10,4,0.6)'; g.shadowBlur = 14; g.fillStyle = '#a98d5c'; rrect(g, x0, y0, x1 - x0, y1 - y0, 38); g.fill(); g.shadowBlur = 0;
    g.clip();
    g.fillStyle = radial(g, ARENA.center.x, ARENA.center.y, 40, 560, [[0, '#d2b783'], [0.55, '#bfa271'], [1, '#8f7448']]); g.fillRect(x0, y0, x1 - x0, y1 - y0);
    // granos y piedrecitas
    for (let i = 0; i < 5200; i++) {
      const dark = rng() < 0.55;
      g.fillStyle = dark ? `rgba(92,66,36,${0.1 + rng() * 0.16})` : `rgba(255,236,190,${0.1 + rng() * 0.16})`;
      g.fillRect(x0 + rng() * (x1 - x0), y0 + rng() * (y1 - y0), 1 + rng() * 2.4, 1 + rng() * 1.6);
    }
    // surcos del rastrillo: círculos concéntricos tenues alrededor del emblema
    for (let r = 200; r < 700; r += 17 + rng() * 9) {
      g.strokeStyle = rng() < 0.5 ? 'rgba(96,70,40,0.13)' : 'rgba(255,238,200,0.1)'; g.lineWidth = 1.4 + rng() * 1.4;
      g.beginPath(); g.arc(ARENA.center.x, ARENA.center.y, r, 0, Math.PI * 2); g.stroke();
    }
    // huellas y arañazos de combates anteriores
    for (let i = 0; i < 40; i++) {
      const px = x0 + rng() * (x1 - x0), py = y0 + rng() * (y1 - y0), a = rng() * Math.PI * 2, l = 10 + rng() * 34;
      g.strokeStyle = 'rgba(88,62,34,0.18)'; g.lineWidth = 1.5 + rng(); g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + rng() * 6, py + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
    }
    // sombra interior del reborde (da profundidad)
    g.fillStyle = linear(g, 0, y0, 0, y0 + 26, [[0, 'rgba(40,24,10,0.45)'], [1, 'rgba(40,24,10,0)']]); g.fillRect(x0, y0, x1 - x0, 26);
    g.fillStyle = linear(g, x0, 0, x0 + 26, 0, [[0, 'rgba(40,24,10,0.35)'], [1, 'rgba(40,24,10,0)']]); g.fillRect(x0, y0, 26, y1 - y0);
    g.fillStyle = linear(g, x1, 0, x1 - 26, 0, [[0, 'rgba(40,24,10,0.35)'], [1, 'rgba(40,24,10,0)']]); g.fillRect(x1 - 26, y0, 26, y1 - y0);
    g.restore();
    // filete dorado del borde de la arena
    g.strokeStyle = 'rgba(226,184,72,0.55)'; g.lineWidth = 2; rrect(g, x0, y0, x1 - x0, y1 - y0, 38); g.stroke();
  }
  // arena y suciedad cerca de los bordes y manchas aleatorias
  for (let i = 0; i < 26; i++) {
    const px = F.x0 + rng() * (F.x1 - F.x0), py = F.y0 + rng() * (F.y1 - F.y0), r = 40 + rng() * 90;
    g.fillStyle = radial(g, px, py, 0, r, [[0, rng() < 0.6 ? 'rgba(206,176,118,0.2)' : 'rgba(60,44,28,0.18)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  for (const [ex, ey, w, h] of [[F.x0, F.y0, 1, 0], [F.x0, F.y1, 1, 0]] as number[][]) { void ex; void ey; void w; void h; }
  g.fillStyle = linear(g, 0, F.y1 - 70, 0, F.y1, [[0, 'rgba(210,180,120,0)'], [1, 'rgba(210,180,120,0.3)']]); g.fillRect(F.x0, F.y1 - 70, F.x1 - F.x0, 70);

  // ---- emblema central: anillos, estrella solar y runas
  const cx = ARENA.center.x, cy = ARENA.center.y;
  g.save(); g.translate(cx, cy);
  g.fillStyle = radial(g, 0, 0, 40, 176, [[0, 'rgba(60,40,22,0.16)'], [1, 'rgba(60,40,22,0.34)']]); circle(g, 0, 0, 176); g.fill();
  for (const [r, w, c] of [[176, 7, 'rgba(48,32,18,0.75)'], [164, 2.4, 'rgba(224,184,72,0.75)'], [120, 4, 'rgba(48,32,18,0.6)'], [112, 1.8, 'rgba(224,184,72,0.55)']] as [number, number, string][]) {
    g.strokeStyle = c; g.lineWidth = w; circle(g, 0, 0, r); g.stroke();
  }
  for (let i = 0; i < 48; i++) { // marcas del anillo
    const a = (i / 48) * Math.PI * 2;
    g.strokeStyle = i % 4 === 0 ? 'rgba(224,184,72,0.7)' : 'rgba(48,32,18,0.55)'; g.lineWidth = i % 4 === 0 ? 3 : 1.6;
    g.beginPath(); g.moveTo(Math.cos(a) * 166, Math.sin(a) * 166); g.lineTo(Math.cos(a) * (i % 4 === 0 ? 150 : 156), Math.sin(a) * (i % 4 === 0 ? 150 : 156)); g.stroke();
  }
  g.fillStyle = 'rgba(52,34,18,0.55)';
  for (let i = 0; i < 16; i++) { // rayos del sol
    const a = (i / 16) * Math.PI * 2, long = i % 2 === 0;
    g.beginPath(); g.moveTo(Math.cos(a - 0.07) * 52, Math.sin(a - 0.07) * 52); g.lineTo(Math.cos(a) * (long ? 112 : 88), Math.sin(a) * (long ? 112 : 88)); g.lineTo(Math.cos(a + 0.07) * 52, Math.sin(a + 0.07) * 52); g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(224,184,72,0.5)'; g.lineWidth = 1.5;
  for (let i = 0; i < 16; i += 2) { const a = (i / 16) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 52, Math.sin(a) * 52); g.lineTo(Math.cos(a) * 108, Math.sin(a) * 108); g.stroke(); }
  g.fillStyle = radial(g, -6, -6, 2, 50, [[0, '#e9c46a'], [0.6, '#b8862a'], [1, '#6a4a16']]); circle(g, 0, 0, 46); g.fill();
  g.strokeStyle = 'rgba(40,26,12,0.8)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = 'rgba(150,30,20,0.85)'; circle(g, 0, 0, 24); g.fill(); g.strokeStyle = 'rgba(224,184,72,0.9)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(240,210,120,0.95)'; circle(g, 0, 0, 9); g.fill();
  g.restore();

  // ---- zonas de salida de cada luchador
  for (const [i, sp] of ARENA.spawns.entries()) {
    const col = '224,184,72'; void i; // neutro: el color de equipo lo ponen los anillos de cada luchador
    g.fillStyle = radial(g, sp.x, sp.y, 0, 52, [[0, `rgba(${col},0.3)`], [1, `rgba(${col},0)`]]); circle(g, sp.x, sp.y, 52); g.fill();
    g.strokeStyle = `rgba(${col},0.7)`; g.lineWidth = 3; circle(g, sp.x, sp.y, 40); g.stroke();
    g.strokeStyle = 'rgba(224,184,72,0.6)'; g.lineWidth = 1.4; circle(g, sp.x, sp.y, 46); g.stroke();
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.moveTo(sp.x + Math.cos(a) * 40, sp.y + Math.sin(a) * 40); g.lineTo(sp.x + Math.cos(a) * 46, sp.y + Math.sin(a) * 46); g.stroke(); }
  }
  g.restore();

  // ---- sombras ambientales de los muros sobre el suelo
  g.fillStyle = linear(g, 0, F.y0, 0, F.y0 + 60, [[0, 'rgba(8,4,2,0.55)'], [1, 'rgba(8,4,2,0)']]); g.fillRect(F.x0, F.y0, F.x1 - F.x0, 60);
  g.fillStyle = linear(g, F.x0, 0, F.x0 + 46, 0, [[0, 'rgba(8,4,2,0.5)'], [1, 'rgba(8,4,2,0)']]); g.fillRect(F.x0, F.y0, 46, F.y1 - F.y0);
  g.fillStyle = linear(g, F.x1, 0, F.x1 - 46, 0, [[0, 'rgba(8,4,2,0.5)'], [1, 'rgba(8,4,2,0)']]); g.fillRect(F.x1 - 46, F.y0, 46, F.y1 - F.y0);
  g.fillStyle = linear(g, 0, F.y1, 0, F.y1 - 34, [[0, 'rgba(8,4,2,0.45)'], [1, 'rgba(8,4,2,0)']]); g.fillRect(F.x0, F.y1 - 34, F.x1 - F.x0, 34);

  // ---- luz cálida de las antorchas (se suma al suelo)
  g.globalCompositeOperation = 'lighter';
  for (const [tx, ty] of [[130, 380], [1150, 380], [430, 100], [850, 100], [240, 100], [1040, 100]] as number[][]) {
    g.fillStyle = radial(g, tx, ty, 0, 230, [[0, 'rgba(255,150,60,0.11)'], [1, 'rgba(255,120,40,0)']]); g.fillRect(tx - 230, ty - 230, 460, 460);
  }
  g.globalCompositeOperation = 'source-over';

  // ---- borde sur: reborde de piedra y sombra de la grada delantera
  g.fillStyle = linear(g, 0, F.y1, 0, F.y1 + 24, [[0, '#8f7f67'], [0.3, '#6e5f4c'], [1, '#3a3026']]); g.fillRect(F.x0 - 24, F.y1, F.x1 - F.x0 + 48, 24);
  g.fillStyle = 'rgba(255,240,210,0.3)'; g.fillRect(F.x0 - 24, F.y1, F.x1 - F.x0 + 48, 2);
  g.fillStyle = '#0c0805'; g.fillRect(0, F.y1 + 24, W, H - F.y1 - 24);
  crowd(g, 0, F.y1 + 36, W, H, rng, 15, 0.34);
  g.fillStyle = linear(g, 0, F.y1 + 24, 0, F.y1 + 60, [[0, 'rgba(0,0,0,0.85)'], [1, 'rgba(0,0,0,0.5)']]); g.fillRect(0, F.y1 + 24, W, 40);
}

/** Columna ornamentada en cilindro: plinto, fuste acanalado, capitel y cara superior. Su base coincide con el círculo de colisión. */
export function drawColumn(g: Ctx, w: number, h: number): void {
  const cx = 50, cy = h - 34;       // centro de la base (posición en el suelo)
  const R = 30, SR = 23, HEIGHT = 96, CAP = 12;
  const rng = makeRng(12);
  // sombra proyectada en el suelo (luz arriba-izquierda)
  g.save(); g.translate(cx + 14, cy + 8);
  g.fillStyle = radial(g, 0, 0, 6, 62, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); ellipse(g, 6, 2, 62, 40); g.fill(); g.restore();
  // plinto
  g.fillStyle = linear(g, cx - R, 0, cx + R, 0, [[0, '#a89a82'], [1, '#5c5143']]); circle(g, cx, cy, R + 3); g.fill();
  g.strokeStyle = 'rgba(30,20,10,0.7)'; g.lineWidth = 2.4; g.stroke();
  g.strokeStyle = 'rgba(255,246,222,0.45)'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, R, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
  // fuste
  const top = cy - HEIGHT;
  g.fillStyle = linear(g, cx - SR, 0, cx + SR, 0, [[0, '#d8cbb2'], [0.3, '#ece1ca'], [0.7, '#a99c86'], [1, '#6a6053']]);
  g.beginPath(); g.moveTo(cx - SR, top); g.lineTo(cx - SR, cy); g.arc(cx, cy, SR, Math.PI, 0, true); g.lineTo(cx + SR, top); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(30,20,10,0.55)'; g.lineWidth = 1.6; g.stroke();
  g.strokeStyle = 'rgba(70,58,44,0.45)'; g.lineWidth = 1.5;
  for (let i = -3; i <= 3; i++) { const xx = cx + i * 6.2; g.beginPath(); g.moveTo(xx, top + 6); g.lineTo(xx, cy + Math.sqrt(Math.max(0, SR * SR - (i * 6.2) ** 2))); g.stroke(); }
  // bandas y desgaste
  g.fillStyle = 'rgba(90,70,40,0.35)'; g.fillRect(cx - SR, cy - 22, SR * 2, 4); g.fillRect(cx - SR, top + 18, SR * 2, 4);
  for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(70,56,40,0.18)'; g.fillRect(cx - SR + rng() * SR * 2, top + rng() * HEIGHT, 1 + rng() * 3, 2 + rng() * 6); }
  g.fillStyle = 'rgba(70,100,50,0.16)'; g.fillRect(cx - SR, cy - 14, SR * 2, 16);          // musgo en la base
  // capitel
  g.fillStyle = linear(g, cx - R, 0, cx + R, 0, [[0, '#cbbda3'], [0.5, '#e3d8c0'], [1, '#7c7062']]);
  g.beginPath(); g.moveTo(cx - R, top - CAP); g.lineTo(cx - R, top); g.arc(cx, top, R, Math.PI, 0, true); g.lineTo(cx + R, top - CAP); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(30,20,10,0.65)'; g.lineWidth = 2; g.stroke();
  // cara superior
  const tt = top - CAP;
  g.fillStyle = radial(g, cx - 8, tt - 8, 2, R + 4, [[0, '#f4ead6'], [0.55, '#d3c5aa'], [1, '#8a7e6c']]); circle(g, cx, tt, R); g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(70,58,44,0.5)'; g.lineWidth = 2; circle(g, cx, tt, R - 7); g.stroke();
  g.strokeStyle = 'rgba(224,184,72,0.7)'; g.lineWidth = 1.6; circle(g, cx, tt, R - 11); g.stroke();
  g.fillStyle = radial(g, cx - 3, tt - 3, 1, 12, [[0, '#f6eddb'], [1, '#aa9d86']]); circle(g, cx, tt, 11); g.fill();
  g.strokeStyle = 'rgba(70,58,44,0.55)'; g.lineWidth = 2;
  for (let i = 0; i < 4; i++) { g.save(); g.translate(cx, tt); g.rotate((i * Math.PI) / 2 + Math.PI / 4); g.beginPath(); g.arc(R - 8, 0, 4, 0, Math.PI * 1.7); g.stroke(); g.restore(); }
}

export function drawBanner(g: Ctx, w: number, h: number, c1: string, c2: string, emblem: 'sword' | 'star'): void {
  g.fillStyle = '#3a2816'; rrect(g, 0, 0, w, 6, 3); g.fill();
  g.fillStyle = '#e0b84a'; g.fillRect(2, 2, w - 4, 2);
  g.fillStyle = linear(g, 0, 0, w, 0, [[0, c2], [0.5, c1], [1, c2]]);
  g.beginPath(); g.moveTo(4, 6); g.lineTo(w - 4, 6); g.lineTo(w - 4, h - 14); g.lineTo(w / 2, h); g.lineTo(4, h - 14); g.closePath(); g.fill();
  g.strokeStyle = '#e0b84a'; g.lineWidth = 2; g.stroke();
  g.save(); g.translate(w / 2, h * 0.44); g.fillStyle = '#ecca70';
  if (emblem === 'sword') {
    g.beginPath(); g.moveTo(0, -16); g.lineTo(2.6, -2); g.lineTo(-2.6, -2); g.closePath(); g.fill();
    g.fillRect(-8, -2, 16, 2.6); g.fillRect(-1.3, 0, 2.6, 11);
  } else {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 5 : 12; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(w / 2, 6, w / 2 - 4, h - 18);
}

export function drawTorch(g: Ctx, w: number, h: number): void {
  const cx = w / 2;
  g.fillStyle = '#2b2d33'; g.fillRect(cx - 2, h * 0.5, 4, h * 0.5);
  g.fillStyle = linear(g, cx - 9, 0, cx + 9, 0, [[0, '#6a4a2c'], [1, '#2e1d10']]);
  rrect(g, cx - 4, h * 0.42, 8, h * 0.4, 2); g.fill();
  g.fillStyle = '#2b2d33'; g.beginPath(); g.moveTo(cx - 10, h * 0.3); g.lineTo(cx + 10, h * 0.3); g.lineTo(cx + 6, h * 0.48); g.lineTo(cx - 6, h * 0.48); g.closePath(); g.fill();
  g.strokeStyle = '#8a8d96'; g.lineWidth = 1.2; g.stroke();
}

export function drawVignette(g: Ctx, w: number, h: number): void {
  g.fillStyle = radial(g, w / 2, h / 2, h * 0.3, h * 0.98, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(8,4,2,0.22)'], [1, 'rgba(0,0,0,0.7)']]);
  g.fillRect(0, 0, w, h);
}

/** Haces de luz tenues que entran desde arriba a la izquierda (se dibujan con mezcla aditiva). */
export function drawRays(g: Ctx, w: number, h: number): void {
  for (let i = 0; i < 5; i++) {
    const x0 = 60 + i * 230, wdt = 70 + (i % 3) * 30;
    g.fillStyle = linear(g, x0, 0, x0 + h * 0.5, h, [[0, 'rgba(255,214,150,0.5)'], [1, 'rgba(255,214,150,0)']]);
    g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + wdt, 0); g.lineTo(x0 + wdt + h * 0.55, h); g.lineTo(x0 + h * 0.55 - wdt * 0.2, h); g.closePath(); g.fill();
  }
}
