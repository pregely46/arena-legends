import Phaser from 'phaser';
import { ARENAS, ArenaId, Column } from '../sim/config';
import { makeRng } from '../sim/geometry';
import { Ctx, circle, ellipse, linear, make, radial } from './canvasUtil';
import { settings } from './settings';
import { buildArtScenery } from './arenaLayers';

/**
 * Escenarios 1 contra 1 (v0.5): arte por código con Canvas 2D, un fondo de 1280×720 por arena y un sprite de obstáculo por radio.
 * El Coliseo conserva el arte original (se genera al arrancar con las claves 'arena' y 'column'); Ruinas y Santuario se generan a demanda.
 * La geometría jugable sale siempre de `ARENAS[id]` (simulación): aquí sólo se dibuja lo que ya existe en ella.
 */

export interface Scenery { columns: { c: Column; img: Phaser.GameObjects.Image }[]; torches: { x: number; y: number }[]; ambient: number[] }

// ------------------------------------------------------------------ Ruinas del Reino

function drawRuins(g: Ctx): void {
  const W = 1280, H = 720, F = ARENAS.ruins.floor, rng = makeRng(4242);
  // cielo crepuscular y fondo de vegetación oscura
  g.fillStyle = linear(g, 0, 0, 0, H, [[0, '#2a2f3e'], [0.25, '#3a3a44'], [1, '#14191a']]); g.fillRect(0, 0, W, H);
  g.fillStyle = radial(g, 900, 40, 20, 520, [[0, 'rgba(255,190,120,0.35)'], [1, 'rgba(255,190,120,0)']]); g.fillRect(0, 0, W, 300);
  // siluetas de torres y muralla en ruinas al fondo
  g.fillStyle = '#1a1c24';
  const wallTop = 56;
  g.fillRect(0, wallTop + 20, W, F.y0 - wallTop - 20);
  for (const [x, w, h] of [[60, 90, 90], [330, 70, 60], [720, 110, 100], [1110, 90, 80]] as const) { g.fillRect(x, wallTop - h + 40, w, h + 20); for (let k = 0; k < w; k += 18) g.fillRect(x + k, wallTop - h + 28, 11, 14); }
  // sillares de la muralla con grietas, hiedra y arcos tapiados
  for (let y = wallTop + 22; y < F.y0; y += 20) for (let x = (Math.floor(y / 20) % 2) * 28 - 28; x < W; x += 56) {
    const v = 52 + rng() * 26; g.fillStyle = `rgb(${v},${v + 4},${v + 8})`; g.fillRect(x + 1, y + 1, 54, 18);
    if (rng() < 0.12) { g.fillStyle = 'rgba(20,28,22,0.5)'; g.fillRect(x + 1, y + 1, 54, 18); }
  }
  for (const cx of [250, 640, 1030]) {
    g.fillStyle = '#0d0f12'; g.beginPath(); g.moveTo(cx - 54, F.y0); g.lineTo(cx - 54, wallTop + 70); g.quadraticCurveTo(cx - 54, wallTop + 30, cx, wallTop + 30); g.quadraticCurveTo(cx + 54, wallTop + 30, cx + 54, wallTop + 70); g.lineTo(cx + 54, F.y0); g.closePath(); g.fill();
    g.strokeStyle = '#6c6a64'; g.lineWidth = 6; g.stroke();
  }
  // hiedra colgante
  for (let i = 0; i < 40; i++) { const x = rng() * W, l = 18 + rng() * 50; g.fillStyle = `rgba(${40 + rng() * 30},${80 + rng() * 40},${40},0.6)`; g.fillRect(x, F.y0 - l, 3 + rng() * 3, l); }
  g.fillStyle = linear(g, 0, F.y0 - 30, 0, F.y0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.6)']]); g.fillRect(0, F.y0 - 30, W, 30);

  // laterales y borde inferior: follaje y piedra caída fuera de la arena
  g.fillStyle = '#10150f'; g.fillRect(0, F.y0, F.x0, H); g.fillRect(F.x1, F.y0, W - F.x1, H); g.fillRect(F.x0, F.y1, F.x1 - F.x0, H - F.y1);
  for (let i = 0; i < 260; i++) {
    const side = rng(); let x: number, y: number;
    if (side < 0.35) { x = rng() * F.x0; y = F.y0 + rng() * (H - F.y0); } else if (side < 0.7) { x = F.x1 + rng() * (W - F.x1); y = F.y0 + rng() * (H - F.y0); } else { x = rng() * W; y = F.y1 + rng() * (H - F.y1); }
    g.fillStyle = `rgba(${30 + rng() * 40},${60 + rng() * 60},${30 + rng() * 30},${0.5 + rng() * 0.4})`; ellipse(g, x, y, 10 + rng() * 26, 6 + rng() * 14); g.fill();
  }
  for (let i = 0; i < 40; i++) { const x = (rng() < 0.5 ? rng() * (F.x0 - 10) : F.x1 + 10 + rng() * (W - F.x1 - 10)), y = F.y0 + rng() * (H - F.y0); g.fillStyle = `rgba(${60 + rng() * 40},${62 + rng() * 40},${64 + rng() * 40},0.8)`; ellipse(g, x, y, 8 + rng() * 14, 5 + rng() * 8); g.fill(); }

  // suelo: losas de piedra desgastadas
  const fw = F.x1 - F.x0, fh = F.y1 - F.y0;
  g.save(); g.beginPath(); g.rect(F.x0, F.y0, fw, fh); g.clip();
  g.fillStyle = '#6f6a5e'; g.fillRect(F.x0, F.y0, fw, fh);
  for (let y = F.y0; y < F.y1; y += 52) for (let x = F.x0 - ((y / 52) % 2) * 34; x < F.x1; x += 68) {
    const v = 98 + rng() * 34; g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(x + 1.5, y + 1.5, 65, 49);
    if (rng() < 0.16) { g.strokeStyle = 'rgba(30,26,20,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + rng() * 60, y + 2); g.lineTo(x + rng() * 60, y + 50); g.stroke(); }
    if (rng() < 0.1) { g.fillStyle = 'rgba(50,90,40,0.28)'; g.fillRect(x + 1.5, y + 1.5, 65, 49); }
  }
  // blasón real desvaído en el centro (rombo con corona y anillos)
  const cx = 640, cy = 370;
  g.strokeStyle = 'rgba(214,176,92,0.28)'; g.lineWidth = 4; circle(g, cx, cy, 150); g.stroke(); circle(g, cx, cy, 120); g.stroke();
  g.beginPath(); g.moveTo(cx, cy - 110); g.lineTo(cx + 110, cy); g.lineTo(cx, cy + 110); g.lineTo(cx - 110, cy); g.closePath(); g.stroke();
  g.fillStyle = 'rgba(214,176,92,0.22)'; g.beginPath(); g.moveTo(cx - 30, cy + 12); g.lineTo(cx - 30, cy - 14); g.lineTo(cx - 15, cy); g.lineTo(cx, cy - 22); g.lineTo(cx + 15, cy); g.lineTo(cx + 30, cy - 14); g.lineTo(cx + 30, cy + 12); g.closePath(); g.fill();
  // manchas de musgo, hierba y escombros menudos
  for (let i = 0; i < 90; i++) { const x = F.x0 + rng() * fw, y = F.y0 + rng() * fh; g.fillStyle = `rgba(${50 + rng() * 30},${90 + rng() * 40},${40 + rng() * 20},${0.12 + rng() * 0.2})`; ellipse(g, x, y, 8 + rng() * 22, 5 + rng() * 12); g.fill(); }
  for (let i = 0; i < 70; i++) { const x = F.x0 + rng() * fw, y = F.y0 + rng() * fh, r = 2 + rng() * 3; g.fillStyle = `rgba(60,56,48,${0.5 + rng() * 0.4})`; circle(g, x, y, r); g.fill(); }
  // luz cálida desde arriba a la derecha y sombra de la muralla
  g.fillStyle = radial(g, 900, F.y0, 10, 620, [[0, 'rgba(255,200,130,0.22)'], [1, 'rgba(255,200,130,0)']]); g.fillRect(F.x0, F.y0, fw, fh);
  g.fillStyle = linear(g, 0, F.y0, 0, F.y0 + 70, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(F.x0, F.y0, fw, 70);
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 5; g.strokeRect(F.x0, F.y0, fw, fh);
  g.strokeStyle = 'rgba(190,176,140,0.35)'; g.lineWidth = 2; g.strokeRect(F.x0 + 3, F.y0 + 3, fw - 6, fh - 6);
}

/** Bloque de muralla caída / pilar derribado: más ancho que alto, con cara superior y grietas. */
function drawRuinBlock(g: Ctx, w: number, h: number, r: number): void {
  const cx = w / 2, cy = h - r * 1.1, rng = makeRng(Math.round(r * 13));
  g.fillStyle = radial(g, cx + 8, cy + 6, 4, r * 2, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); ellipse(g, cx + 6, cy + 6, r * 1.9, r * 1.2); g.fill();
  const hh = r * 2.1;
  // cuerpo: prisma de bloques apilados con borde irregular
  g.fillStyle = linear(g, cx - r, 0, cx + r, 0, [[0, '#9a9488'], [0.45, '#bcb5a4'], [1, '#625c52']]);
  g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx - r * 0.92, cy - hh * 0.8); g.lineTo(cx - r * 0.4, cy - hh); g.lineTo(cx + r * 0.3, cy - hh * 0.93); g.lineTo(cx + r * 0.95, cy - hh * 0.78); g.lineTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI, false); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(25,20,14,0.7)'; g.lineWidth = 2; g.stroke();
  for (let i = 1; i < 4; i++) { g.strokeStyle = 'rgba(30,24,16,0.45)'; g.beginPath(); g.moveTo(cx - r, cy - (hh * i) / 4); g.lineTo(cx + r, cy - (hh * i) / 4 + (rng() - 0.5) * 6); g.stroke(); }
  g.strokeStyle = 'rgba(30,24,16,0.5)'; g.beginPath(); g.moveTo(cx - r * 0.2, cy - hh); g.lineTo(cx + r * 0.1, cy - hh * 0.5); g.lineTo(cx - r * 0.1, cy - hh * 0.1); g.stroke();
  // cara superior
  g.fillStyle = radial(g, cx - r * 0.2, cy - hh - 2, 2, r * 1.1, [[0, '#e0dac8'], [1, '#8d8678']]); ellipse(g, cx, cy - hh * 0.9, r * 0.95, r * 0.45); g.fill();
  // musgo y hiedra
  g.fillStyle = 'rgba(70,110,50,0.5)'; g.fillRect(cx - r, cy - r * 0.5, r * 2, r * 0.55);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,110,50,0.6)'; g.fillRect(cx - r + rng() * r * 2, cy - hh * 0.6 + rng() * hh * 0.4, 2, 6 + rng() * 14); }
}

// ------------------------------------------------------------------ Santuario de Hielo

function drawSanctuary(g: Ctx): void {
  const W = 1280, H = 720, F = ARENAS.sanctuary.floor, rng = makeRng(9090);
  g.fillStyle = linear(g, 0, 0, 0, H, [[0, '#0b1a33'], [0.35, '#102a4a'], [1, '#070f1f']]); g.fillRect(0, 0, W, H);
  // aurora
  for (let i = 0; i < 4; i++) { const x = 160 + i * 320; g.fillStyle = radial(g, x, 80, 10, 260, [[0, `rgba(${80 + i * 20},255,${200 - i * 30},0.22)`], [1, 'rgba(80,255,200,0)']]); g.fillRect(0, 0, W, 330); }
  // pared de hielo del fondo con estalactitas
  g.fillStyle = linear(g, 0, 40, 0, F.y0, [[0, '#2a4a78'], [1, '#183056']]); g.fillRect(0, 40, W, F.y0 - 40);
  for (let i = 0; i < 90; i++) { const x = rng() * W, w = 14 + rng() * 36, h = 30 + rng() * 100; g.fillStyle = `rgba(${150 + rng() * 80},${200 + rng() * 40},255,${0.1 + rng() * 0.2})`; g.beginPath(); g.moveTo(x, 40); g.lineTo(x + w, 40); g.lineTo(x + w / 2, 40 + h); g.closePath(); g.fill(); }
  for (let i = 0; i < 26; i++) { const x = rng() * W, w = 10 + rng() * 22, h = 20 + rng() * 60; g.fillStyle = linear(g, x, F.y0 - h, x, F.y0, [[0, 'rgba(210,240,255,0.65)'], [1, 'rgba(120,180,240,0.25)']]); g.beginPath(); g.moveTo(x, F.y0); g.lineTo(x + w * 0.5, F.y0 - h); g.lineTo(x + w, F.y0); g.closePath(); g.fill(); }
  g.fillStyle = linear(g, 0, F.y0 - 40, 0, F.y0, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,10,30,0.6)']]); g.fillRect(0, F.y0 - 40, W, 40);
  // laterales y parte inferior: roca helada y nieve
  g.fillStyle = '#0a1426'; g.fillRect(0, F.y0, F.x0, H); g.fillRect(F.x1, F.y0, W - F.x1, H); g.fillRect(F.x0, F.y1, F.x1 - F.x0, H - F.y1);
  for (let i = 0; i < 200; i++) {
    const s = rng(); let x: number, y: number;
    if (s < 0.4) { x = rng() * F.x0; y = F.y0 + rng() * (H - F.y0); } else if (s < 0.8) { x = F.x1 + rng() * (W - F.x1); y = F.y0 + rng() * (H - F.y0); } else { x = rng() * W; y = F.y1 + rng() * (H - F.y1); }
    g.fillStyle = `rgba(${150 + rng() * 90},${190 + rng() * 50},255,${0.1 + rng() * 0.3})`; ellipse(g, x, y, 8 + rng() * 30, 5 + rng() * 14); g.fill();
  }
  // suelo de hielo pulido
  const fw = F.x1 - F.x0, fh = F.y1 - F.y0;
  g.save(); g.beginPath(); g.rect(F.x0, F.y0, fw, fh); g.clip();
  g.fillStyle = linear(g, 0, F.y0, 0, F.y1, [[0, '#3e6c9c'], [0.5, '#5b92c4'], [1, '#356090']]); g.fillRect(F.x0, F.y0, fw, fh);
  for (let y = F.y0; y < F.y1; y += 64) for (let x = F.x0; x < F.x1; x += 90) { g.strokeStyle = 'rgba(210,240,255,0.1)'; g.lineWidth = 1.5; g.strokeRect(x + 2, y + 2, 86, 60); }
  // grietas claras
  for (let i = 0; i < 26; i++) { let x = F.x0 + rng() * fw, y = F.y0 + rng() * fh; g.strokeStyle = `rgba(230,248,255,${0.2 + rng() * 0.25})`; g.lineWidth = 1 + rng() * 1.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rng() - 0.5) * 60; y += (rng() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  // círculo rúnico bajo el cristal central
  const cx = 640, cy = 370;
  for (const [r, a] of [[196, 0.22], [160, 0.3], [112, 0.2]] as const) { g.strokeStyle = `rgba(160,235,255,${a})`; g.lineWidth = 3; ellipse(g, cx, cy, r * 1.25, r * 0.8); g.stroke(); }
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.save(); g.translate(cx + Math.cos(a) * 224 * 0.98, cy + Math.sin(a) * 144 * 0.98); g.rotate(a); g.fillStyle = 'rgba(190,245,255,0.45)'; g.fillRect(-2, -9, 4, 18); g.fillRect(-8, -2, 16, 3); g.restore(); }
  g.fillStyle = radial(g, cx, cy, 10, 240, [[0, 'rgba(160,235,255,0.35)'], [1, 'rgba(160,235,255,0)']]); g.fillRect(F.x0, F.y0, fw, fh);
  // brillo especular y bordes
  g.fillStyle = linear(g, F.x0, F.y0, F.x1, F.y1, [[0, 'rgba(255,255,255,0.14)'], [0.4, 'rgba(255,255,255,0)'], [0.8, 'rgba(255,255,255,0.08)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(F.x0, F.y0, fw, fh);
  g.fillStyle = linear(g, 0, F.y0, 0, F.y0 + 60, [[0, 'rgba(0,10,40,0.5)'], [1, 'rgba(0,10,40,0)']]); g.fillRect(F.x0, F.y0, fw, 60);
  g.restore();
  g.strokeStyle = 'rgba(0,10,30,0.7)'; g.lineWidth = 5; g.strokeRect(F.x0, F.y0, fw, fh);
  g.strokeStyle = 'rgba(200,240,255,0.5)'; g.lineWidth = 2; g.strokeRect(F.x0 + 3, F.y0 + 3, fw - 6, fh - 6);
}

/** Cristal de hielo facetado (el central es grande; las agujas, pequeñas). */
function drawCrystal(g: Ctx, w: number, h: number, r: number): void {
  const cx = w / 2, cy = h - r * 1.1, hh = r * 3.7;
  g.fillStyle = radial(g, cx + 6, cy + 6, 4, r * 2, [[0, 'rgba(0,10,40,0.55)'], [1, 'rgba(0,10,40,0)']]); ellipse(g, cx + 6, cy + 6, r * 1.9, r * 1.1); g.fill();
  g.fillStyle = radial(g, cx, cy - hh * 0.4, 4, r * 2.6, [[0, 'rgba(150,230,255,0.5)'], [1, 'rgba(150,230,255,0)']]); g.fillRect(0, 0, w, h);
  const pts: [number, number][] = [[cx - r, cy], [cx - r * 0.85, cy - hh * 0.45], [cx - r * 0.3, cy - hh], [cx + r * 0.25, cy - hh * 0.9], [cx + r * 0.9, cy - hh * 0.4], [cx + r, cy]];
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.arc(cx, cy, r, 0, Math.PI, false); g.closePath();
  g.fillStyle = linear(g, cx - r, 0, cx + r, 0, [[0, '#7fc8f0'], [0.35, '#e6f8ff'], [0.7, '#9bd6f6'], [1, '#3f86c4']]); g.fill();
  g.strokeStyle = 'rgba(20,60,110,0.8)'; g.lineWidth = 2.2; g.stroke();
  // facetas
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(cx - r * 0.3, cy - hh); g.lineTo(cx - r * 0.1, cy - hh * 0.1); g.moveTo(cx + r * 0.25, cy - hh * 0.9); g.lineTo(cx + r * 0.35, cy - hh * 0.2); g.moveTo(cx - r * 0.85, cy - hh * 0.45); g.lineTo(cx + r * 0.9, cy - hh * 0.4); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(cx - r * 0.3, cy - hh); g.lineTo(cx + r * 0.25, cy - hh * 0.9); g.lineTo(cx + r * 0.05, cy - hh * 0.45); g.lineTo(cx - r * 0.5, cy - hh * 0.6); g.closePath(); g.fill();
  g.fillStyle = 'rgba(90,150,220,0.3)'; g.beginPath(); g.moveTo(cx + r * 0.35, cy - hh * 0.2); g.lineTo(cx + r * 0.9, cy - hh * 0.4); g.lineTo(cx + r, cy); g.lineTo(cx + r * 0.3, cy); g.closePath(); g.fill();
}

// ------------------------------------------------------------------ registro y montaje

const done = new Set<string>();
const obstacleKey = (id: ArenaId, r: number): string => `obs_${id}_${r}`;

/** Genera (una sola vez) las texturas del escenario. El Coliseo ya está creado desde el arranque. */
export function ensureArenaArt(scene: Phaser.Scene, id: ArenaId): void {
  if (id === 'coliseum') return;
  const tag = id + ':' + (scene.textures.exists(`arena_${id}`) ? 1 : 0);
  if (!scene.textures.exists(`arena_${id}`)) { done.delete(id); }
  if (done.has(id) && scene.textures.exists(`arena_${id}`)) return;
  void tag;
  make(scene, `arena_${id}`, 1280, 720, g => (id === 'ruins' ? drawRuins(g) : drawSanctuary(g)));
  const radii = new Set(ARENAS[id].columns.map(c => c.r));
  for (const r of radii) {
    const w = Math.round(r * 3.2 + 24), h = Math.round(r * (id === 'ruins' ? 3.5 : 5.2) + 30);
    make(scene, obstacleKey(id, r), w, h, (g, ww, hh) => (id === 'ruins' ? drawRuinBlock(g, ww, hh, r) : drawCrystal(g, ww, hh, r)));
  }
  done.add(id);
}

/** Textura de fondo de una arena (para menús y selector). */
export const arenaTexture = (id: ArenaId): string => (id === 'coliseum' ? 'arena' : `arena_${id}`);

/** Monta fondo, obstáculos, estandartes y antorchas de una arena en la escena de combate. */
export function buildScenery(scene: Phaser.Scene, id: ArenaId): Scenery {
  // v0.10: con el arte nuevo cargado se monta por capas (arenaLayers.ts); si falta algo, sigue el escenario procedural de siempre (respaldo)
  const art = buildArtScenery(scene, id);
  if (art) return art;
  ensureArenaArt(scene, id);
  const A = ARENAS[id];
  scene.add.image(640, 360, arenaTexture(id)).setDepth(-1000);
  scene.add.image(640, 360, 'vignette').setDepth(8950);
  const ray = scene.add.image(640, 360, 'rays').setBlendMode(Phaser.BlendModes.ADD).setAlpha((id === 'sanctuary' ? 0.05 : 0.07) * (settings.quality === 'low' ? 0 : 1)).setDepth(8900);
  if (id === 'sanctuary') ray.setTint(0x9fdcff);
  const columns = A.columns.map(c => {
    if (id === 'coliseum') return { c, img: scene.add.image(c.x, c.y, 'column').setOrigin(50 / 140, 156 / 190).setDepth(c.y) };
    const key = obstacleKey(id, c.r), tex = scene.textures.get(key).getSourceImage();
    const h = tex.height;
    return { c, img: scene.add.image(c.x, c.y, key).setOrigin(0.5, (h - c.r * 1.1) / h).setDepth(c.y) };
  });
  const torches: { x: number; y: number }[] = [];
  const id0 = id;
  const lamp = (x: number, y: number, tint: number, big: number): void => {
    const glow = scene.add.image(x, y - 20, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(big).setAlpha(0.15).setDepth(8940);
    const core = scene.add.image(x, y - 22, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffffff).setScale(id0 === 'coliseum' ? 0.5 : 0.32).setAlpha(0.9).setDepth(y + 3);
    scene.tweens.add({ targets: [glow, core], alpha: { from: 0.7, to: 1 }, scale: { from: 0.94 * (core === glow ? 1 : 1), to: 1.06 }, duration: 160 + Math.random() * 140, yoyo: true, repeat: -1 });
    glow.setAlpha(0.15);
  };
  if (id === 'coliseum') {
    const bannerKeys = ['banner_red', 'banner_blue', 'banner_blue', 'banner_red'];
    [330, 520, 760, 950].forEach((x, i) => {
      const b = scene.add.image(x, 60, bannerKeys[i]).setOrigin(0.5, 0).setDepth(70);
      scene.tweens.add({ targets: b, angle: { from: -2.2, to: 2.2 }, duration: 1900 + i * 230, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    for (const [x, y] of [[160, 112], [455, 112], [825, 112], [1120, 112], [112, 400], [1168, 400]]) {
      scene.add.image(x, y, 'torch').setDepth(y + 2); lamp(x, y, 0xff8a2a, 2.6); torches.push({ x, y });
    }
    return { columns, torches, ambient: [0xffd070, 0xff8a2a] };
  }
  if (id === 'ruins') {
    [[420, 'banner_red'], [860, 'banner_blue']].forEach(([x, k], i) => {
      const b = scene.add.image(x as number, 70, k as string).setOrigin(0.5, 0).setDepth(70).setAlpha(0.85).setTint(0xb0a090);
      scene.tweens.add({ targets: b, angle: { from: -3, to: 3 }, duration: 2300 + i * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    for (const [x, y] of [[250, 128], [1030, 128], [150, 560], [1130, 560]]) { scene.add.image(x, y, 'torch').setDepth(y + 2); lamp(x, y, 0xffa040, 2.4); torches.push({ x, y }); }
    return { columns, torches, ambient: [0xffd890, 0xffa040] };
  }
  // santuario: lámparas de cristal frío, sin antorchas
  for (const [x, y] of [[250, 130], [1030, 130], [200, 560], [1080, 560]]) { lamp(x, y, 0x7fd8ff, 2.8); torches.push({ x, y }); }
  return { columns, torches, ambient: [0xffffff, 0x9fe0ff] };
}
