import Phaser from 'phaser';
import { ARENA } from '../sim/config';
import { makeRng } from '../sim/geometry';
import { Ctx, add, canvas, circle, linear, make, radial, rrect } from './canvasUtil';
import { drawHall, drawHallDim } from './hallArt';
import { NEW_ICON_IDS, drawNewIcon } from './icons';
import { drawArena, drawBanner, drawColumn, drawRays, drawTorch, drawVignette } from './arenaArt';

/**
 * Todo el arte se genera por código con Canvas 2D (sin archivos externos ni licencias de terceros).
 * Cada función dibuja una textura; el resultado se registra en Phaser con una clave.
 */

function drawGlow(g: Ctx, w: number, h: number): void {
  g.fillStyle = radial(g, w / 2, h / 2, 0, w / 2, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
  g.fillRect(0, 0, w, h);
}
function drawSpark(g: Ctx, w: number, h: number): void {
  g.fillStyle = radial(g, w / 2, h / 2, 0, w / 2, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]);
  g.save(); g.translate(w / 2, h / 2); g.scale(1, 0.38); g.translate(-w / 2, -h / 2); g.fillRect(0, 0, w, h); g.restore();
}
function drawSmoke(g: Ctx, w: number, h: number): void {
  const rng = makeRng(5);
  for (let i = 0; i < 9; i++) {
    const x = w / 2 + (rng() - 0.5) * w * 0.35, y = h / 2 + (rng() - 0.5) * h * 0.35, r = w * (0.18 + rng() * 0.15);
    g.fillStyle = radial(g, x, y, 0, r, [[0, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h);
  }
}
function drawCrescent(g: Ctx, w: number, h: number): void {
  // media luna orientada hacia +x, para estelas de espada y ondas
  g.save(); g.translate(w * 0.15, h / 2);
  const R = h * 0.46;
  const grad = radial(g, 0, 0, R * 0.55, R, [[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0.65)'], [0.9, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, R, -Math.PI * 0.46, Math.PI * 0.46); g.arc(0, 0, R * 0.55, Math.PI * 0.46, -Math.PI * 0.46, true); g.closePath(); g.fill();
  g.restore();
}
function drawRing(g: Ctx, w: number, h: number): void {
  g.fillStyle = radial(g, w / 2, h / 2, w * 0.38, w / 2, [[0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,0.9)'], [0.8, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
  g.fillRect(0, 0, w, h);
}
function drawStar(g: Ctx, w: number, h: number): void {
  g.save(); g.translate(w / 2, h / 2); g.fillStyle = '#ffe680'; g.strokeStyle = '#a0701a'; g.lineWidth = 1.5;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? w * 0.18 : w * 0.46; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke(); g.restore();
}
function drawIceShard(g: Ctx, w: number, h: number): void {
  g.save(); g.translate(w / 2, h / 2);
  g.fillStyle = linear(g, 0, -h / 2, 0, h / 2, [[0, '#ffffff'], [0.5, '#a8e4ff'], [1, '#3d92e0']]);
  g.beginPath(); g.moveTo(0, -h * 0.5); g.lineTo(w * 0.28, h * 0.12); g.lineTo(0, h * 0.5); g.lineTo(-w * 0.28, h * 0.12); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(40,90,170,0.8)'; g.lineWidth = 1.4; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.moveTo(0, -h * 0.4); g.lineTo(0, h * 0.3); g.stroke();
  g.restore();
}
function drawArrow(g: Ctx, w: number, h: number): void {
  // flecha horizontal apuntando a +x: astil, punta metálica y plumas
  const c = h / 2;
  g.strokeStyle = '#d8b878'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(6, c); g.lineTo(w - 10, c); g.stroke();
  g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(w - 1, c); g.lineTo(w - 12, c - 4.5); g.lineTo(w - 9, c); g.lineTo(w - 12, c + 4.5); g.closePath(); g.fill();
  g.fillStyle = '#e8e0d0'; for (const k of [0, 5]) { g.beginPath(); g.moveTo(3 + k, c); g.lineTo(9 + k, c - 4.5); g.lineTo(11 + k, c - 4.5); g.lineTo(8 + k, c); g.lineTo(11 + k, c + 4.5); g.lineTo(9 + k, c + 4.5); g.closePath(); g.fill(); }
}
function drawThrowDagger(g: Ctx, w: number, h: number): void {
  const c = h / 2;
  g.fillStyle = '#d6e6d0'; g.beginPath(); g.moveTo(w - 1, c); g.lineTo(11, c - 3.2); g.lineTo(11, c + 3.2); g.closePath(); g.fill();
  g.strokeStyle = '#3a6a1a'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#e9b04c'; g.fillRect(8, c - 5, 3.5, 10); g.fillStyle = '#4a3a22'; g.fillRect(1, c - 2, 7.5, 4);
}
function drawPixel(g: Ctx, w: number, h: number): void { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
function drawAim(g: Ctx, w: number, h: number): void {
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 2.2; g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 3;
  circle(g, w / 2, h / 2, w * 0.27); g.stroke();
  for (let i = 0; i < 4; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(w * 0.34, 0); g.lineTo(w * 0.48, 0); g.stroke(); g.restore(); }
  g.fillStyle = '#fff'; circle(g, w / 2, h / 2, 1.8); g.fill();
}

// =============================================================================== ICONOS Y RETRATOS

function iconBase(g: Ctx, w: number, c1: string, c2: string): void {
  g.fillStyle = radial(g, w * 0.4, w * 0.35, 2, w * 0.7, [[0, c1], [1, c2]]);
  rrect(g, 1, 1, w - 2, w - 2, 9); g.fill();
}
function drawIcon(g: Ctx, w: number, id: string): void {
  const c = w / 2;
  g.lineJoin = 'round'; g.lineCap = 'round';
  const steel = '#dfe6ee', gold = '#e9b04c';
  switch (id) {
    case 'cut': iconBase(g, w, '#7a2a24', '#2e0f0d'); g.strokeStyle = steel; g.lineWidth = 4; g.beginPath(); g.arc(c + 6, c + 8, 20, -2.4, -0.5); g.stroke(); g.strokeStyle = gold; g.lineWidth = 3; g.beginPath(); g.moveTo(c - 12, c + 14); g.lineTo(c + 14, c - 12); g.stroke(); break;
    case 'power': iconBase(g, w, '#8c3b24', '#34120b'); g.strokeStyle = steel; g.lineWidth = 6; g.beginPath(); g.moveTo(c - 14, c + 14); g.lineTo(c + 14, c - 14); g.stroke(); g.strokeStyle = '#ffb05a'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, 18, 2.4, 5.2); g.stroke(); g.strokeStyle = gold; g.lineWidth = 4; g.beginPath(); g.moveTo(c - 9, c - 3); g.lineTo(c + 3, c + 9); g.stroke(); break;
    case 'charge': iconBase(g, w, '#6a2a2a', '#240e0e'); g.fillStyle = steel; g.beginPath(); g.moveTo(c + 18, c); g.lineTo(c - 2, c - 15); g.lineTo(c + 2, c - 4); g.lineTo(c - 18, c - 4); g.lineTo(c - 18, c + 4); g.lineTo(c + 2, c + 4); g.lineTo(c - 2, c + 15); g.closePath(); g.fill(); g.strokeStyle = gold; g.lineWidth = 2; g.stroke(); break;
    case 'stun': iconBase(g, w, '#5a3a22', '#201208'); g.fillStyle = steel; circle(g, c, c + 2, 15); g.fill(); g.strokeStyle = gold; g.lineWidth = 3; g.stroke(); g.fillStyle = '#ffe680'; for (let i = 0; i < 3; i++) { const a = -0.9 + i * 0.9; g.save(); g.translate(c + Math.cos(a - 1.57) * 17, c - 14 + Math.sin(a) * 4); g.beginPath(); for (let k = 0; k < 10; k++) { const aa = (k * Math.PI) / 5 - Math.PI / 2, r = k % 2 ? 2 : 5; g.lineTo(Math.cos(aa) * r, Math.sin(aa) * r); } g.closePath(); g.fill(); g.restore(); } break;
    case 'guard': iconBase(g, w, '#3d4f7a', '#141c33'); g.fillStyle = '#c3ccd9'; g.beginPath(); g.moveTo(c, c - 19); g.lineTo(c + 16, c - 12); g.lineTo(c + 14, c + 6); g.quadraticCurveTo(c + 8, c + 17, c, c + 20); g.quadraticCurveTo(c - 8, c + 17, c - 14, c + 6); g.lineTo(c - 16, c - 12); g.closePath(); g.fill(); g.strokeStyle = gold; g.lineWidth = 3; g.stroke(); g.fillStyle = '#c53a2e'; g.fillRect(c - 3, c - 12, 6, 24); g.fillRect(c - 10, c - 4, 20, 6); break;
    case 'fury': iconBase(g, w, '#a2201a', '#2a0808'); g.strokeStyle = '#ffd36a'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.save(); g.translate(c, c); g.rotate((i * Math.PI) / 4); g.beginPath(); g.moveTo(10, 0); g.lineTo(22, 0); g.stroke(); g.restore(); } g.strokeStyle = steel; g.lineWidth = 5; g.beginPath(); g.moveTo(c - 10, c + 10); g.lineTo(c + 10, c - 10); g.stroke(); g.beginPath(); g.moveTo(c + 10, c + 10); g.lineTo(c - 10, c - 10); g.stroke(); break;
    case 'missile': iconBase(g, w, '#3b3a9c', '#12104a'); g.fillStyle = radial(g, c, c, 0, 14, [[0, '#ffffff'], [0.4, '#9fd8ff'], [1, '#5a52e8']]); circle(g, c, c, 12); g.fill(); g.strokeStyle = '#a99cff'; g.lineWidth = 2; g.beginPath(); g.moveTo(c - 22, c + 5); g.lineTo(c - 10, c + 1); g.stroke(); g.beginPath(); g.moveTo(c - 20, c - 6); g.lineTo(c - 10, c - 3); g.stroke(); break;
    case 'fireball': iconBase(g, w, '#8c3a14', '#2e1004'); g.fillStyle = radial(g, c + 2, c + 2, 0, 18, [[0, '#fff6c0'], [0.35, '#ffb43a'], [0.75, '#ff5a14'], [1, '#a81c0a']]); g.beginPath(); g.moveTo(c - 20, c + 8); g.quadraticCurveTo(c - 6, c - 2, c + 4, c - 14); g.quadraticCurveTo(c + 8, c - 6, c + 16, c); g.quadraticCurveTo(c + 22, c + 14, c + 4, c + 18); g.quadraticCurveTo(c - 10, c + 20, c - 20, c + 8); g.fill(); break;
    case 'blink': iconBase(g, w, '#4a2a8c', '#160c40'); g.strokeStyle = '#c9b3ff'; g.lineWidth = 3; g.setLineDash([4, 4]); circle(g, c - 12, c + 10, 8); g.stroke(); g.setLineDash([]); g.strokeStyle = '#fff'; g.lineWidth = 3.5; circle(g, c + 12, c - 10, 8); g.stroke(); g.fillStyle = '#ffb35a'; circle(g, c + 12, c - 10, 3); g.fill(); g.strokeStyle = '#8fd6ff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(c - 6, c + 5); g.lineTo(c + 4, c - 4); g.stroke(); break;
    case 'nova': iconBase(g, w, '#235a8c', '#0a1c36'); g.strokeStyle = '#d8f4ff'; g.lineWidth = 3.6; for (let i = 0; i < 6; i++) { g.save(); g.translate(c, c); g.rotate((i * Math.PI) / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(20, 0); g.moveTo(13, 0); g.lineTo(17, -5); g.moveTo(13, 0); g.lineTo(17, 5); g.stroke(); g.restore(); } g.fillStyle = '#fff'; circle(g, c, c, 4); g.fill(); break;
    case 'barrier': iconBase(g, w, '#3b2a8c', '#120c40'); g.strokeStyle = '#b8a8ff'; g.lineWidth = 3.5; circle(g, c, c, 17); g.stroke(); g.fillStyle = 'rgba(150,130,255,0.35)'; g.fill(); g.strokeStyle = '#ffb35a'; g.lineWidth = 2; circle(g, c, c, 11); g.stroke(); g.fillStyle = '#fff'; circle(g, c, c, 3.5); g.fill(); break;
    case 'storm': iconBase(g, w, '#6a2a8c', '#1c0a36'); g.fillStyle = radial(g, c, c + 8, 0, 20, [[0, '#ffe8a0'], [0.5, '#ff7a24'], [1, 'rgba(255,60,20,0)']]); circle(g, c, c + 8, 20); g.fill(); g.strokeStyle = '#d8f4ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(c - 9, c - 18); g.lineTo(c - 3, c - 4); g.lineTo(c - 12, c - 2); g.lineTo(c - 4, c + 12); g.stroke(); g.strokeStyle = '#c9a4ff'; g.beginPath(); g.moveTo(c + 10, c - 18); g.lineTo(c + 6, c - 8); g.lineTo(c + 13, c - 6); g.lineTo(c + 8, c + 4); g.stroke(); break;
    case 'dodge': iconBase(g, w, '#3a5a3a', '#101f10'); g.strokeStyle = '#e8f4e0'; g.lineWidth = 3.4; g.beginPath(); g.arc(c, c, 15, 0.6, 5.0); g.stroke(); g.fillStyle = '#e8f4e0'; g.beginPath(); g.moveTo(c + 14, c + 8); g.lineTo(c + 20, c - 4); g.lineTo(c + 6, c - 2); g.closePath(); g.fill(); break;
    default: iconBase(g, w, '#555', '#222');
  }
  g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 2; rrect(g, 1, 1, w - 2, w - 2, 9); g.stroke();
}

// =============================================================================== REGISTRO

export function generateArt(scene: Phaser.Scene): void {
  make(scene, 'arena', ARENA.w, ARENA.h, g => drawArena(g));
  make(scene, 'vignette', ARENA.w, ARENA.h, drawVignette);
  { // v0.10: fondo común de los menús (patio, armería y versión borrosa para ajustes)
    const [c, g] = canvas(1280, 720); drawHall(g); add(scene, 'hall', c);
    const [c2, g2] = canvas(1280, 720); drawHall(g2, 'armory'); add(scene, 'hall_armory', c2);
    const [c3, g3] = canvas(1280, 720); drawHallDim(g3, c); add(scene, 'hall_dim', c3);
  }
  make(scene, 'rays', ARENA.w, ARENA.h, drawRays);
  make(scene, 'column', 140, 190, drawColumn);
  make(scene, 'banner_red', 44, 74, (g, w, h) => drawBanner(g, w, h, '#b8221c', '#5e0e0c', 'sword'));
  make(scene, 'banner_blue', 44, 74, (g, w, h) => drawBanner(g, w, h, '#2a46b8', '#101e5e', 'star'));
  make(scene, 'torch', 36, 60, drawTorch);
  make(scene, 'glow', 128, 128, drawGlow);
  make(scene, 'spark', 32, 32, drawSpark);
  make(scene, 'smoke', 96, 96, drawSmoke);
  make(scene, 'crescent', 220, 220, drawCrescent);
  make(scene, 'ring', 256, 256, drawRing);
  make(scene, 'star', 24, 24, drawStar);
  make(scene, 'ice', 20, 34, drawIceShard);
  make(scene, 'arrow', 46, 12, drawArrow);
  make(scene, 'dagger', 30, 12, drawThrowDagger);
  make(scene, 'px', 4, 4, drawPixel);
  make(scene, 'aim', 40, 40, drawAim);
  for (const id of ['cut', 'power', 'charge', 'stun', 'guard', 'fury', 'missile', 'fireball', 'blink', 'nova', 'barrier', 'storm', 'dodge']) {
    make(scene, `icon_${id}`, 56, 56, (g, w) => drawIcon(g, w, id));
  }
  for (const id of NEW_ICON_IDS) make(scene, `icon_${id}`, 56, 56, (g, w) => { drawNewIcon(g, w, id); });
}
