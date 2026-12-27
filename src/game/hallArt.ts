import { makeRng } from '../sim/geometry';
import { Ctx, circle, linear, radial, rrect } from './canvasUtil';

/**
 * Fondo común de los menús (v0.10): coliseo al atardecer, pintado por código (Canvas 2D) una sola vez al arrancar.
 * Planos: cielo y sol → tribunas con arcos iluminados → estandartes y torres → plataforma de losas con perspectiva → brasas.
 * Variantes: 'hall' (patio completo), 'armory' (armería: estantes de armas y barriles, más oscura), 'dim' (versión borrosa y atenuada para ajustes).
 * Sin texto pintado: todo rótulo, saldo o precio se dibuja encima con datos reales.
 */
export type HallVariant = 'hall' | 'armory';

const W = 1280, H = 720;

function sky(g: Ctx): void {
  g.fillStyle = linear(g, 0, 0, 0, H * 0.62, [[0, '#2a1d4a'], [0.28, '#6a3f78'], [0.55, '#d77a5a'], [0.8, '#f5a95a'], [1, '#ffd18a']]);
  g.fillRect(0, 0, W, H);
  g.fillStyle = radial(g, 700, 330, 6, 260, [[0, 'rgba(255,240,190,1)'], [0.18, 'rgba(255,200,120,0.85)'], [1, 'rgba(255,140,60,0)']]);
  g.fillRect(0, 0, W, H);
  // nubes alargadas
  const rng = makeRng(3);
  for (let i = 0; i < 9; i++) {
    const x = rng() * W, y = 40 + rng() * 220, w = 160 + rng() * 260;
    g.fillStyle = `rgba(${200 + rng() * 40 | 0},${110 + rng() * 40 | 0},${120 + rng() * 40 | 0},${0.1 + rng() * 0.12})`;
    g.beginPath(); g.ellipse(x, y, w, 9 + rng() * 10, 0, 0, Math.PI * 2); g.fill();
  }
}

/** Anillo de tribuna: muro de piedra con arcos por los que entra la luz. */
function tier(g: Ctx, y: number, h: number, archW: number, stone: string, lit: number, seed: number, bowl: number): void {
  const rng = makeRng(seed);
  g.fillStyle = stone; g.fillRect(0, y, W, h);
  const n = Math.ceil(W / archW) + 1;
  for (let i = 0; i < n; i++) {
    const x = i * archW + (archW - (W % archW)) / 2 - archW / 2;
    // curvatura de la tribuna: los arcos del centro quedan más abajo (efecto de óvalo)
    const dy = (1 - Math.pow((x + archW / 2 - W / 2) / (W / 2), 2)) * bowl;
    const ax = x + archW * 0.16, aw = archW * 0.68, ay = y + h * 0.22 + dy, ah = h * 0.6;
    g.fillStyle = linear(g, 0, ay, 0, ay + ah, [[0, `rgba(255,${190 - lit * 40 | 0},${110 - lit * 30 | 0},${0.55 + lit * 0.4})`], [1, 'rgba(110,50,60,0.85)']]);
    g.beginPath(); g.moveTo(ax, ay + ah); g.lineTo(ax, ay + aw / 2); g.arc(ax + aw / 2, ay + aw / 2, aw / 2, Math.PI, 0); g.lineTo(ax + aw, ay + ah); g.closePath(); g.fill();
    // siluetas de público dentro de los arcos
    g.fillStyle = 'rgba(30,16,28,0.8)';
    for (let k = 0; k < 6; k++) { const px = ax + 4 + rng() * (aw - 8), py = ay + ah - 4 - rng() * ah * 0.5; circle(g, px, py, 2.4 + rng() * 1.2); g.fill(); g.fillRect(px - 2.4, py + 2, 5, 6); }
    g.strokeStyle = 'rgba(30,18,16,0.55)'; g.lineWidth = 2; g.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y + h - 5, W, 5);
  g.fillStyle = 'rgba(255,214,150,0.22)'; g.fillRect(0, y, W, 2);
}

function tower(g: Ctx, x: number, y: number, w: number, h: number): void {
  g.fillStyle = linear(g, x, 0, x + w, 0, [[0, '#4a3a3c'], [0.55, '#6a5658'], [1, '#2e2428']]);
  g.fillRect(x, y, w, h);
  for (let i = 0; i < 4; i++) g.fillRect(x - 2 + i * (w / 3.4), y - 12, w / 5, 14); // almenas
  g.fillStyle = 'rgba(255,190,110,0.9)'; // ventana encendida
  g.beginPath(); g.moveTo(x + w * 0.3, y + h * 0.4); g.lineTo(x + w * 0.3, y + h * 0.22); g.arc(x + w * 0.5, y + h * 0.22, w * 0.2, Math.PI, 0); g.lineTo(x + w * 0.7, y + h * 0.4); g.closePath(); g.fill();
}

function banner(g: Ctx, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#3a2816'; g.fillRect(x - 4, y - 5, w + 8, 6);
  g.fillStyle = linear(g, x, 0, x + w, 0, [[0, '#7a1620'], [0.5, '#a82430'], [1, '#6a1018']]);
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - w * 0.45); g.lineTo(x + w / 2, y + h); g.lineTo(x, y + h - w * 0.45); g.closePath(); g.fill();
  g.strokeStyle = '#d6a64a'; g.lineWidth = 2; g.stroke();
  // emblema original: tridente de tres puntas sobre estrella
  g.save(); g.translate(x + w / 2, y + h * 0.42); g.strokeStyle = '#ecc46a'; g.fillStyle = '#ecc46a'; g.lineWidth = Math.max(2, w * 0.05); g.lineCap = 'round';
  const s = w * 0.28;
  g.beginPath(); g.moveTo(0, s * 1.4); g.lineTo(0, -s * 1.1); g.moveTo(-s, -s * 0.2); g.lineTo(-s, -s * 1.0); g.moveTo(s, -s * 0.2); g.lineTo(s, -s * 1.0);
  g.moveTo(-s, -s * 0.2); g.quadraticCurveTo(0, s * 0.55, s, -s * 0.2); g.stroke();
  g.beginPath(); g.moveTo(0, -s * 1.4); g.lineTo(-s * 0.2, -s * 1.0); g.lineTo(s * 0.2, -s * 1.0); g.closePath(); g.fill();
  g.restore();
}

function brazier(g: Ctx, x: number, y: number, s: number): void {
  // pedestal de piedra + cuenco + llama
  g.fillStyle = linear(g, x - s, 0, x + s, 0, [[0, '#4a3c3a'], [0.5, '#7a6664'], [1, '#2a2022']]);
  g.fillRect(x - s * 0.55, y, s * 1.1, s * 1.5);
  g.fillStyle = '#2c2528'; g.beginPath(); g.moveTo(x - s * 0.9, y); g.lineTo(x + s * 0.9, y); g.lineTo(x + s * 0.55, y + s * 0.4); g.lineTo(x - s * 0.55, y + s * 0.4); g.closePath(); g.fill();
  g.strokeStyle = '#9a8670'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = radial(g, x, y - s * 0.4, 2, s * 1.9, [[0, 'rgba(255,230,150,0.95)'], [0.35, 'rgba(255,150,40,0.55)'], [1, 'rgba(255,90,10,0)']]);
  g.fillRect(x - s * 2, y - s * 2.4, s * 4, s * 4);
  for (const [k, c] of [[1, '#c8300c'], [0.75, '#ff8a1c'], [0.45, '#ffe07a']] as [number, string][]) {
    g.fillStyle = c; g.beginPath(); g.moveTo(x - s * 0.55 * k, y); g.quadraticCurveTo(x - s * 0.7 * k, y - s * 0.9 * k, x, y - s * 1.7 * k); g.quadraticCurveTo(x + s * 0.7 * k, y - s * 0.9 * k, x + s * 0.55 * k, y); g.closePath(); g.fill();
  }
}

/** Muro de la plataforma con portón enrejado: cierra el hueco entre las tribunas y el piso. */
function wall(g: Ctx, y0: number, y1: number): void {
  g.fillStyle = linear(g, 0, y0, 0, y1, [[0, '#3a2c30'], [0.5, '#5a4648'], [1, '#2a1e22']]); g.fillRect(0, y0, W, y1 - y0);
  const rng = makeRng(31); g.strokeStyle = 'rgba(14,8,10,0.5)'; g.lineWidth = 1.5;
  for (let r = 0; r < 3; r++) { const y = y0 + r * ((y1 - y0) / 3); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (r % 2) * 40; x < W; x += 80) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + (y1 - y0) / 3); g.stroke(); } }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${rng() < 0.5 ? '255,200,140' : '0,0,0'},${0.04 + rng() * 0.07})`; g.fillRect(rng() * W, y0 + rng() * (y1 - y0), 30 + rng() * 60, 8 + rng() * 12); }
  // portón central
  const gx = 590, gw = 220, top = y0 - 4;
  g.fillStyle = '#0c0608'; g.beginPath(); g.moveTo(gx, y1); g.lineTo(gx, top + 40); g.arc(gx + gw / 2, top + 40, gw / 2, Math.PI, 0); g.lineTo(gx + gw, y1); g.closePath(); g.fill();
  g.strokeStyle = '#6a5a58'; g.lineWidth = 3; for (let x = gx + 14; x < gx + gw; x += 24) { g.beginPath(); g.moveTo(x, top + 20); g.lineTo(x, y1); g.stroke(); }
  for (const y of [top + 50, top + 100]) { g.beginPath(); g.moveTo(gx, y); g.lineTo(gx + gw, y); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y1 - 6, W, 6);
}

/** Plataforma de losas con punto de fuga: filas que se acercan al espectador, juntas, grietas y brillo cálido del sol. */
function floor(g: Ctx, y0: number): void {
  g.fillStyle = linear(g, 0, y0, 0, H, [[0, '#6a5454'], [0.35, '#4a3a3c'], [1, '#1c1416']]);
  g.fillRect(0, y0, W, H - y0);
  const rng = makeRng(77), vx = 700;
  // juntas radiales
  g.strokeStyle = 'rgba(20,10,12,0.55)'; g.lineWidth = 1.6;
  for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(vx + i * 40, y0); g.lineTo(vx + i * 190, H); g.stroke(); }
  // juntas horizontales (espaciado creciente)
  for (let k = 0; k < 14; k++) { const t = k / 13, y = y0 + (H - y0) * (t * t); g.lineWidth = 1 + t * 2.4; g.strokeStyle = `rgba(20,10,12,${0.3 + t * 0.3})`; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // variación de tono por losa
  for (let i = 0; i < 160; i++) {
    const y = y0 + (H - y0) * Math.pow(rng(), 1.6), x = rng() * W, w = 30 + (y - y0) * 0.6, h = 6 + (y - y0) * 0.1;
    g.fillStyle = `rgba(${rng() < 0.5 ? '255,200,140' : '0,0,0'},${0.03 + rng() * 0.06})`; g.fillRect(x, y, w, h);
  }
  // grietas
  g.strokeStyle = 'rgba(12,6,8,0.6)'; g.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) {
    let x = rng() * W, y = y0 + 20 + rng() * (H - y0 - 30); g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += (rng() - 0.45) * 46; y += (rng() - 0.3) * 14; g.lineTo(x, y); }
    g.stroke();
  }
  // reflejo cálido del sol sobre la piedra
  g.fillStyle = radial(g, 700, y0 + 20, 10, 520, [[0, 'rgba(255,190,110,0.38)'], [1, 'rgba(255,150,60,0)']]);
  g.fillRect(0, y0, W, H - y0);
}

function rays(g: Ctx): void {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x0 = 520 + i * 70;
    g.fillStyle = linear(g, x0, 120, x0 - 250 - i * 60, H, [[0, 'rgba(255,200,130,0.16)'], [1, 'rgba(255,170,90,0)']]);
    g.beginPath(); g.moveTo(x0, 120); g.lineTo(x0 + 46, 120); g.lineTo(x0 - 170 - i * 60, H); g.lineTo(x0 - 330 - i * 60, H); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

function armoryProps(g: Ctx): void {
  // estante de armas a la izquierda y barril; sólo siluetas con filo cálido
  g.fillStyle = '#2a1c16'; g.fillRect(0, 150, 150, 430);
  g.fillStyle = '#3c2a20'; for (const y of [250, 400, 540]) g.fillRect(0, y, 150, 10);
  g.strokeStyle = '#aeb6c2'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(24 + i * 30, 392); g.lineTo(24 + i * 30, 270); g.stroke(); g.strokeStyle = '#6a4a2a'; g.lineWidth = 8; g.beginPath(); g.moveTo(14 + i * 30, 398); g.lineTo(34 + i * 30, 398); g.stroke(); g.strokeStyle = '#aeb6c2'; g.lineWidth = 5; }
  g.fillStyle = '#4a3220'; rrect(g, 20, 560, 90, 120, 14); g.fill(); g.strokeStyle = '#8a8d96'; g.lineWidth = 3; for (const y of [585, 640]) { g.beginPath(); g.moveTo(20, y); g.lineTo(110, y); g.stroke(); }
}

export function drawHall(g: Ctx, variant: HallVariant = 'hall'): void {
  sky(g);
  tier(g, 150, 150, 92, '#5a4648', 0.9, 11, 20);          // tribuna lejana
  tier(g, 262, 130, 124, '#46363a', 0.6, 12, 26);         // tribuna cercana
  tower(g, 500, 40, 130, 190); tower(g, 790, 56, 120, 180);
  banner(g, 560, 214, 70, 150); banner(g, 100, 170, 54, 150); banner(g, 1110, 160, 56, 160);
  banner(g, 900, 250, 40, 100); banner(g, 330, 250, 40, 100);
  wall(g, 380, 452);
  floor(g, 450);
  brazier(g, 300, 470, 22); brazier(g, 1040, 470, 22);
  rays(g);
  if (variant === 'armory') {
    g.fillStyle = 'rgba(12,6,6,0.35)'; g.fillRect(0, 0, W, H);
    armoryProps(g);
  }
  // viñeta
  g.fillStyle = radial(g, W / 2, H * 0.48, H * 0.34, H * 0.95, [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(8,4,6,0.35)'], [1, 'rgba(4,2,4,0.8)']]);
  g.fillRect(0, 0, W, H);
  // brasas fijas (las que se mueven son sprites ligeros en la escena)
  const rng = makeRng(5);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${150 + rng() * 80 | 0},60,${0.25 + rng() * 0.5})`; circle(g, rng() * W, 200 + rng() * 480, 0.8 + rng() * 1.6); g.fill(); }
}

/** Versión atenuada y desenfocada (reducción + ampliación: desenfoque barato y compatible con Safari). */
export function drawHallDim(g: Ctx, src: HTMLCanvasElement): void {
  const small = document.createElement('canvas'); small.width = W / 8; small.height = H / 8;
  const sg = small.getContext('2d')!; sg.imageSmoothingEnabled = true; sg.drawImage(src, 0, 0, small.width, small.height);
  g.imageSmoothingEnabled = true; g.drawImage(small, 0, 0, W, H);
  g.fillStyle = 'rgba(10,8,12,0.62)'; g.fillRect(0, 0, W, H);
}
