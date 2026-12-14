import { Ctx, circle, radial, rrect } from './canvasUtil';

/**
 * Iconos originales de las habilidades de las cuatro clases de v0.5 (dibujados por código con Canvas 2D; sin recursos de terceros).
 * Cada icono: fondo con degradado del color de la clase + un símbolo legible a 56 px.
 */

const STEEL = '#dfe6ee', GOLD = '#e9b04c';

function base(g: Ctx, w: number, c1: string, c2: string): void {
  g.fillStyle = radial(g, w * 0.4, w * 0.35, 2, w * 0.7, [[0, c1], [1, c2]]);
  rrect(g, 1, 1, w - 2, w - 2, 9); g.fill();
}
const line = (g: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, lw: number): void => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
const dagger = (g: Ctx, x: number, y: number, ang: number, len: number, col = STEEL): void => {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.fillStyle = col; g.beginPath(); g.moveTo(len, 0); g.lineTo(2, -4); g.lineTo(2, 4); g.closePath(); g.fill();
  g.fillStyle = GOLD; g.fillRect(-1, -6, 4, 12); g.fillStyle = '#6a4a2a'; g.fillRect(-9, -2, 8, 4);
  g.restore();
};
const arrow = (g: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, head = '#f4f4f4'): void => {
  line(g, x1, y1, x2, y2, col, 3);
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.fillStyle = head; g.beginPath(); g.moveTo(x2 + Math.cos(a) * 7, y2 + Math.sin(a) * 7); g.lineTo(x2 + Math.cos(a + 2.5) * 6, y2 + Math.sin(a + 2.5) * 6); g.lineTo(x2 + Math.cos(a - 2.5) * 6, y2 + Math.sin(a - 2.5) * 6); g.closePath(); g.fill();
  g.strokeStyle = col; g.lineWidth = 2; for (const d of [2.7, -2.7]) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + Math.cos(a + d) * 7, y1 + Math.sin(a + d) * 7); g.stroke(); }
};
const axe = (g: Ctx, c: number, ang: number, big = 1): void => {
  g.save(); g.translate(c, c); g.rotate(ang); g.scale(big, big);
  line(g, -16, 0, 16, 0, '#8a5a2a', 4);
  g.fillStyle = STEEL; g.beginPath(); g.moveTo(6, 0); g.quadraticCurveTo(10, -18, 20, -14); g.quadraticCurveTo(24, 0, 20, 14); g.quadraticCurveTo(10, 18, 6, 0); g.closePath(); g.fill();
  g.strokeStyle = '#5a6a7a'; g.lineWidth = 1.5; g.stroke();
  g.restore();
};
const skull = (g: Ctx, x: number, y: number, r: number, col: string): void => {
  g.fillStyle = col; circle(g, x, y - r * 0.2, r); g.fill(); g.fillRect(x - r * 0.55, y + r * 0.4, r * 1.1, r * 0.7);
  g.fillStyle = '#1a1a1a'; circle(g, x - r * 0.38, y - r * 0.2, r * 0.26); g.fill(); circle(g, x + r * 0.38, y - r * 0.2, r * 0.26); g.fill();
};

/** Ids que dibuja esta función. */
export const NEW_ICON_IDS = ['twin', 'lethal', 'shadowstep', 'cripple', 'evasion', 'dance', 'shot', 'pierce', 'leap', 'snare', 'curtain', 'rain', 'axe', 'devastate', 'warleap', 'roar', 'resist', 'frenzy', 'venom', 'toxic', 'retreat', 'trap', 'bomb', 'ambush'];

export function drawNewIcon(g: Ctx, w: number, id: string): boolean {
  const c = w / 2;
  g.lineJoin = 'round'; g.lineCap = 'round';
  switch (id) {
    // ---------------- Asesino (púrpura y acero)
    case 'twin': base(g, w, '#5a3a8a', '#1c1034'); dagger(g, c - 14, c + 12, -0.95, 24); dagger(g, c + 14, c + 12, -2.19, 24); g.strokeStyle = '#d9c4ff'; g.lineWidth = 2; g.beginPath(); g.arc(c, c - 6, 14, 3.6, 5.8); g.stroke(); break;
    case 'lethal': base(g, w, '#6a2a5a', '#240a20'); dagger(g, c - 18, c + 14, -0.7, 38); g.fillStyle = '#ff3a3a'; for (const [x, y, r] of [[c + 14, c - 14, 3.5], [c + 8, c - 20, 2.2], [c + 19, c - 7, 2.2]] as const) { circle(g, x, y, r); g.fill(); } break;
    case 'shadowstep': base(g, w, '#3a2a7a', '#100a30'); g.fillStyle = 'rgba(160,120,255,0.35)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(c - 14 + i * 5, c + 4, 6, 14, 0, 0, 7); g.fill(); } g.fillStyle = '#1a1030'; g.strokeStyle = '#e6d8ff'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(c + 12, c, 8, 15, 0, 0, 7); g.fill(); g.stroke(); line(g, c - 8, c - 14, c + 2, c - 14, '#c9a8ff', 2); break;
    case 'cripple': base(g, w, '#5a2a6a', '#1c0a24'); dagger(g, c - 14, c + 16, -0.9, 30); g.strokeStyle = '#8fd6ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(c + 2, c + 6); g.lineTo(c + 10, c + 12); g.lineTo(c + 4, c + 16); g.lineTo(c + 14, c + 22); g.stroke(); g.fillStyle = '#ffe680'; circle(g, c + 14, c - 14, 3); g.fill(); circle(g, c + 4, c - 18, 2.5); g.fill(); break;
    case 'evasion': base(g, w, '#3a2a6a', '#0e0a28'); g.fillStyle = 'rgba(200,170,255,0.30)'; g.beginPath(); g.ellipse(c - 6, c, 10, 18, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(200,170,255,0.55)'; g.beginPath(); g.ellipse(c + 2, c, 10, 18, 0, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(c + 10, c, 10, 18, 0, 0, 7); g.stroke(); break;
    case 'dance': base(g, w, '#7a2a8a', '#200a34'); for (let i = 0; i < 6; i++) { g.save(); g.translate(c, c); g.rotate((i * Math.PI) / 3 + 0.3); line(g, 6, 0, 22, 0, i % 2 ? '#e6d8ff' : '#b06aff', 3); g.restore(); } g.fillStyle = '#fff'; circle(g, c, c, 4); g.fill(); break;
    // ---------------- Arquero (verde bosque y dorado)
    case 'shot': base(g, w, '#3a6a3a', '#0e2410'); arrow(g, c - 20, c + 14, c + 18, c - 14, '#c8a060'); g.strokeStyle = '#8a5a2a'; g.lineWidth = 3; g.beginPath(); g.arc(c - 10, c - 4, 18, -1.1, 1.7); g.stroke(); break;
    case 'pierce': base(g, w, '#5a6a2a', '#1a2208'); arrow(g, c - 22, c, c + 20, c, '#ffe080', '#ffe080'); g.strokeStyle = '#ffffff'; g.lineWidth = 2; for (const dy of [-8, 8]) { g.beginPath(); g.moveTo(c - 6, c + dy); g.lineTo(c + 12, c + dy); g.stroke(); } g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(c + 2, c, 14, -1, 1); g.stroke(); break;
    case 'leap': base(g, w, '#2a6a5a', '#08241c'); g.strokeStyle = '#dfffe8'; g.lineWidth = 3; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(c - 20, c + 14); g.quadraticCurveTo(c, c - 26, c + 20, c + 14); g.stroke(); g.setLineDash([]); g.fillStyle = '#dfffe8'; g.beginPath(); g.moveTo(c + 22, c + 14); g.lineTo(c + 12, c + 8); g.lineTo(c + 14, c + 20); g.closePath(); g.fill(); break;
    case 'snare': base(g, w, '#2a5a6a', '#08202c'); arrow(g, c - 20, c - 12, c + 4, c + 6, '#c8a060'); g.strokeStyle = '#9ce4ff'; g.lineWidth = 2.6; for (const r of [10, 16]) { g.beginPath(); g.ellipse(c + 8, c + 12, r, r * 0.45, 0, 0, 7); g.stroke(); } break;
    case 'curtain': base(g, w, '#4a5a4a', '#141c14'); for (const [x, y, r] of [[c - 8, c + 4, 12], [c + 8, c - 2, 13], [c, c + 10, 11], [c - 2, c - 8, 10]] as const) { g.fillStyle = 'rgba(220,235,220,0.75)'; circle(g, x, y, r); g.fill(); } g.strokeStyle = '#a8c0a8'; g.lineWidth = 1.5; circle(g, c, c, 20); g.stroke(); break;
    case 'rain': base(g, w, '#6a5a2a', '#241c08'); g.strokeStyle = 'rgba(255,230,160,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(c, c + 12, 20, 8, 0, 0, 7); g.stroke(); for (const [x, y] of [[c - 14, c - 8], [c, c - 14], [c + 14, c - 6], [c - 4, c + 2], [c + 10, c + 6]] as const) arrow(g, x - 3, y - 10, x + 1, y + 3, '#e8c880', '#ffe9a0'); break;
    // ---------------- Bárbaro (rojo oscuro y hierro)
    case 'axe': base(g, w, '#7a3a1a', '#2c1004'); axe(g, c, -0.7, 1); g.strokeStyle = '#ffd0a0'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, 21, 0.4, 1.7); g.stroke(); break;
    case 'devastate': base(g, w, '#8a2a14', '#2c0804'); axe(g, c, -1.2, 1.1); g.fillStyle = '#ffb050'; for (const [x, y] of [[c - 14, c + 16], [c, c + 20], [c + 14, c + 16]] as const) { g.beginPath(); g.moveTo(x - 4, y + 4); g.lineTo(x, y - 6); g.lineTo(x + 4, y + 4); g.closePath(); g.fill(); } break;
    case 'warleap': base(g, w, '#7a3a14', '#2a1004'); g.strokeStyle = '#ffd0a0'; g.lineWidth = 2.5; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(c - 20, c + 6); g.quadraticCurveTo(c - 6, c - 22, c + 6, c - 4); g.stroke(); g.setLineDash([]); g.strokeStyle = '#ff6a2a'; g.lineWidth = 3; g.beginPath(); g.ellipse(c + 8, c + 10, 14, 6, 0, 0, 7); g.stroke(); line(g, c + 8, c - 4, c + 8, c + 8, STEEL, 4); g.fillStyle = STEEL; g.beginPath(); g.moveTo(c + 2, c + 4); g.lineTo(c + 14, c + 4); g.lineTo(c + 8, c + 13); g.closePath(); g.fill(); break;
    case 'roar': base(g, w, '#7a1a1a', '#2a0606'); g.fillStyle = '#ffd0b0'; g.beginPath(); g.moveTo(c - 18, c - 6); g.lineTo(c - 18, c + 8); g.lineTo(c - 8, c + 8); g.lineTo(c + 2, c + 16); g.lineTo(c + 2, c - 14); g.lineTo(c - 8, c - 6); g.closePath(); g.fill(); g.strokeStyle = '#ffb050'; g.lineWidth = 2.6; for (const r of [10, 16, 22]) { g.beginPath(); g.arc(c + 2, c + 1, r, -0.8, 0.8); g.stroke(); } break;
    case 'resist': base(g, w, '#5a3a2a', '#1c120a'); g.fillStyle = '#9a7a5a'; g.beginPath(); g.moveTo(c, c - 19); g.lineTo(c + 17, c - 10); g.lineTo(c + 14, c + 8); g.quadraticCurveTo(c + 8, c + 18, c, c + 21); g.quadraticCurveTo(c - 8, c + 18, c - 14, c + 8); g.lineTo(c - 17, c - 10); g.closePath(); g.fill(); g.strokeStyle = '#c0a070'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#ff5a2a'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(c - 7, c - 8); g.lineTo(c, c + 8); g.lineTo(c + 7, c - 8); g.stroke(); break;
    case 'frenzy': base(g, w, '#9a1a0a', '#2c0402'); g.fillStyle = radial(g, c, c + 6, 0, 22, [[0, '#fff0a0'], [0.4, '#ff9a2a'], [1, '#c01a0a']]); g.beginPath(); g.moveTo(c, c - 22); g.quadraticCurveTo(c + 22, c - 2, c + 12, c + 16); g.quadraticCurveTo(c, c + 24, c - 12, c + 16); g.quadraticCurveTo(c - 22, c - 2, c, c - 22); g.fill(); skull(g, c, c + 4, 8, '#2a0a06'); break;
    // ---------------- Pícaro (verde veneno)
    case 'venom': base(g, w, '#3a6a1a', '#0e2204'); dagger(g, c - 18, c + 14, -0.75, 34, '#c8e0b0'); g.fillStyle = '#7aff3a'; for (const [x, y, r] of [[c + 6, c + 14, 4], [c + 16, c + 8, 3], [c + 12, c + 20, 2.5]] as const) { circle(g, x, y, r); g.fill(); } break;
    case 'toxic': base(g, w, '#4a7a1a', '#142204'); dagger(g, c - 8, c + 4, -0.5, 28, '#c8e0b0'); g.strokeStyle = 'rgba(122,255,58,0.8)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(c - 22, c + 14); g.lineTo(c - 12, c + 10); g.moveTo(c - 20, c + 20); g.lineTo(c - 8, c + 14); g.stroke(); g.fillStyle = '#7aff3a'; circle(g, c + 16, c - 14, 4); g.fill(); circle(g, c + 8, c - 20, 2.5); g.fill(); break;
    case 'retreat': base(g, w, '#2a5a3a', '#08201a'); g.strokeStyle = '#d8ffd0'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(c + 18, c - 12); g.lineTo(c - 8, c); g.lineTo(c + 18, c + 12); g.stroke(); g.fillStyle = '#d8ffd0'; g.beginPath(); g.moveTo(c - 20, c); g.lineTo(c - 6, c - 10); g.lineTo(c - 6, c + 10); g.closePath(); g.fill(); break;
    case 'trap': base(g, w, '#5a5a2a', '#1c1c08'); g.strokeStyle = '#c8c8a0'; g.lineWidth = 3; g.beginPath(); g.ellipse(c, c + 4, 19, 9, 0, 0, 7); g.stroke(); g.fillStyle = '#d8d8b8'; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; const x = c + Math.cos(a) * 19, y = c + 4 + Math.sin(a) * 9; g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x, y - 12 + (Math.sin(a) > 0 ? 3 : 0)); g.lineTo(x + 3, y); g.closePath(); g.fill(); } g.fillStyle = '#7aff3a'; circle(g, c, c + 4, 3.5); g.fill(); break;
    case 'bomb': base(g, w, '#3a4a3a', '#101810'); g.fillStyle = '#2a2a2a'; circle(g, c, c + 4, 11); g.fill(); g.strokeStyle = '#9a9a9a'; g.lineWidth = 2; g.stroke(); line(g, c + 5, c - 5, c + 11, c - 14, '#d8b060', 2.5); g.fillStyle = '#ffb050'; circle(g, c + 12, c - 15, 3); g.fill(); g.fillStyle = 'rgba(200,230,190,0.55)'; for (const [x, y, r] of [[c - 12, c - 4, 8], [c + 14, c + 10, 9], [c - 8, c + 16, 7]] as const) { circle(g, x, y, r); g.fill(); } break;
    case 'ambush': base(g, w, '#2a5a2a', '#081a08'); g.strokeStyle = '#7aff3a'; g.lineWidth = 2.4; for (const r of [20, 13]) { circle(g, c, c, r); g.stroke(); } line(g, c - 24, c, c - 8, c, '#7aff3a', 2); line(g, c + 8, c, c + 24, c, '#7aff3a', 2); line(g, c, c - 24, c, c - 8, '#7aff3a', 2); line(g, c, c + 8, c, c + 24, '#7aff3a', 2); skull(g, c, c + 1, 6.5, '#e6f0d8'); break;
    default: return false;
  }
  g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 2; rrect(g, 1, 1, w - 2, w - 2, 9); g.stroke();
  return true;
}
