import Phaser from 'phaser';

/**
 * Esqueleto 2.5D. Cada personaje se arma con piezas en 3D local (x = derecha, y = adelante, z = arriba) que se
 * giran según hacia dónde mira, se proyectan en oblicuo (el plano del suelo en pantalla, la altura hacia arriba)
 * y se ordenan por profundidad. Así hay ocho (en realidad infinitas) orientaciones correctas, con las piezas
 * tapándose bien entre sí (el escudo pasa por delante o por detrás del torso según hacia dónde se mire), sin
 * dibujar una hoja de sprites por dirección. La simulación sigue siendo plana: esto es sólo presentación.
 */

export interface V3 { x: number; y: number; z: number }
export const v3 = (x: number, y: number, z: number): V3 => ({ x, y, z });
const add3 = (a: V3, b: V3): V3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);
const mul3 = (a: V3, k: number): V3 => v3(a.x * k, a.y * k, a.z * k);
const lerp3 = (a: V3, b: V3, t: number): V3 => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
export const norm3 = (a: V3): V3 => { const l = Math.hypot(a.x, a.y, a.z) || 1; return v3(a.x / l, a.y / l, a.z / l); };
const cross = (a: V3, b: V3): V3 => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

/** Compresión del plano del suelo respecto a la altura: la "inclinación" de la cámara. */
export const TILT = 0.68;

export const OUT = 0x150c1c;
export function shade(c: number, k: number): number {
  // k < 0 oscurece, k > 0 aclara (-1..1)
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

interface Cmd { d: number; fn: () => void }

export class Painter {
  private q: Cmd[] = [];
  private fx: number; private fy: number; private rx: number; private ry: number;
  private cp: number; private sp: number;
  /** Escala global (vistas previas más grandes). */
  scale = 1;
  constructor(readonly g: Phaser.GameObjects.Graphics, readonly ox: number, readonly oy: number, yaw: number, pitch = 0, private crouch = 0, private sway = v3(0, 0, 0)) {
    this.fx = Math.cos(yaw); this.fy = Math.sin(yaw);
    this.rx = -Math.sin(yaw); this.ry = Math.cos(yaw);
    this.cp = Math.cos(pitch); this.sp = Math.sin(pitch);
  }
  /** Proyecta un punto del personaje a pantalla y devuelve también su profundidad. */
  P(p: V3): { x: number; y: number; d: number } {
    const lz0 = p.z * (1 - 0.38 * this.crouch);
    const ly = p.y * this.cp - lz0 * this.sp;
    const lz = p.y * this.sp + lz0 * this.cp;
    // el balanceo es mayor cuanto más alto está el punto
    const k = Math.max(0, lz) / 70;
    const lx = p.x + this.sway.x * k, ly2 = ly + this.sway.y * k;
    const wx = this.fx * ly2 + this.rx * lx, wy = this.fy * ly2 + this.ry * lx;
    return { x: this.ox + wx * this.scale, y: this.oy + (wy * TILT - lz - this.sway.z * k) * this.scale, d: wy + lz * 0.001 };
  }
  /** Vector de dirección (sin posición) a pantalla: para saber hacia dónde apunta una normal. */
  dirScreen(v: V3): { x: number; y: number; toCam: number } {
    const wx = this.fx * v.y + this.rx * v.x, wy = this.fy * v.y + this.ry * v.x;
    return { x: wx, y: wy * TILT - v.z, toCam: wy };
  }
  add(d: number, fn: () => void): void { this.q.push({ d, fn }); }
  flush(): void {
    this.q.sort((a, b) => a.d - b.d);
    for (const c of this.q) c.fn();
    this.q.length = 0;
  }

  // ------------------------------------------------------------------ primitivas

  private poly(pts: { x: number; y: number }[], fill: number, alpha = 1): void {
    const g = this.g; g.fillStyle(fill, alpha); g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath(); g.fillPath();
  }

  /** Miembro: cápsula cónica de a a b con contorno y brillo. */
  limb(a: V3, b: V3, w0: number, w1: number, col: number, bias = 0): void {
    const A = this.P(a), B = this.P(b), s = this.scale;
    const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    this.add((A.d + B.d) / 2 + bias, () => {
      const g = this.g, o = 2.4;
      const r0 = (w0 * s) / 2, r1 = (w1 * s) / 2;
      // contorno
      g.fillStyle(OUT, 1);
      this.poly([{ x: A.x + nx * (r0 + o), y: A.y + ny * (r0 + o) }, { x: B.x + nx * (r1 + o), y: B.y + ny * (r1 + o) }, { x: B.x - nx * (r1 + o), y: B.y - ny * (r1 + o) }, { x: A.x - nx * (r0 + o), y: A.y - ny * (r0 + o) }], OUT);
      g.fillCircle(A.x, A.y, r0 + o); g.fillCircle(B.x, B.y, r1 + o);
      // relleno
      this.poly([{ x: A.x + nx * r0, y: A.y + ny * r0 }, { x: B.x + nx * r1, y: B.y + ny * r1 }, { x: B.x - nx * r1, y: B.y - ny * r1 }, { x: A.x - nx * r0, y: A.y - ny * r0 }], col);
      g.fillStyle(col, 1); g.fillCircle(A.x, A.y, r0); g.fillCircle(B.x, B.y, r1);
      // sombra del lado opuesto a la luz (luz arriba-izquierda) y brillo
      const side = nx + ny > 0 ? -1 : 1; // lado iluminado
      const sh = shade(col, -0.35), hi = shade(col, 0.4);
      this.poly([{ x: A.x - side * nx * r0, y: A.y - side * ny * r0 }, { x: B.x - side * nx * r1, y: B.y - side * ny * r1 }, { x: B.x - side * nx * r1 * 0.35, y: B.y - side * ny * r1 * 0.35 }, { x: A.x - side * nx * r0 * 0.35, y: A.y - side * ny * r0 * 0.35 }], sh, 0.55);
      g.lineStyle(Math.max(1, Math.min(r0, r1) * 0.35), hi, 0.75);
      g.lineBetween(A.x + side * nx * r0 * 0.5, A.y + side * ny * r0 * 0.5, B.x + side * nx * r1 * 0.5, B.y + side * ny * r1 * 0.5);
    });
  }

  /** Esfera. */
  ball(c: V3, r: number, col: number, bias = 0, rim?: number): void {
    const C = this.P(c), s = this.scale;
    this.add(C.d + bias, () => {
      const g = this.g, R = r * s;
      g.fillStyle(OUT, 1); g.fillCircle(C.x, C.y, R + 2.2);
      g.fillStyle(rim ?? shade(col, -0.35), 1); g.fillCircle(C.x, C.y, R);
      g.fillStyle(col, 1); g.fillCircle(C.x - R * 0.12, C.y - R * 0.14, R * 0.86);
      g.fillStyle(shade(col, 0.45), 0.8); g.fillCircle(C.x - R * 0.32, C.y - R * 0.38, R * 0.3);
    });
  }

  /** Disco en 3D (escudo, placa, ala de sombrero…): u y v son los ejes del plano en coordenadas locales. */
  disc(c: V3, u: V3, v: V3, r: number, col: number, o: { rim?: number; bias?: number; outline?: boolean; alpha?: number; ring?: number } = {}): void {
    const pts: { x: number; y: number }[] = [];
    let dsum = 0;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      const p = this.P(add3(c, add3(mul3(u, Math.cos(t) * r), mul3(v, Math.sin(t) * r))));
      pts.push(p); dsum += p.d;
    }
    const d = dsum / N + (o.bias ?? 0);
    this.add(d, () => {
      const g = this.g;
      if (o.outline !== false) { g.lineStyle(4.4, OUT, 1); g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < N; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); g.strokePath(); }
      this.poly(pts, col, o.alpha ?? 1);
      if (o.rim !== undefined) { g.lineStyle(2.2, o.rim, 1); g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < N; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); g.strokePath(); }
      if (o.ring !== undefined) {
        const cx = pts.reduce((s, p) => s + p.x, 0) / N, cy = pts.reduce((s, p) => s + p.y, 0) / N;
        g.lineStyle(1.6, o.ring, 0.9); g.beginPath(); g.moveTo(cx + (pts[0].x - cx) * 0.62, cy + (pts[0].y - cy) * 0.62);
        for (let i = 1; i < N; i++) g.lineTo(cx + (pts[i].x - cx) * 0.62, cy + (pts[i].y - cy) * 0.62);
        g.closePath(); g.strokePath();
      }
    });
  }

  /** Polígono plano en 3D (hoja de espada, capa, tabardo). */
  quad(ps: V3[], col: number, o: { bias?: number; rim?: number; shadeLast?: boolean } = {}): void {
    const pts = ps.map(p => this.P(p));
    const d = pts.reduce((s, p) => s + p.d, 0) / pts.length + (o.bias ?? 0);
    this.add(d, () => {
      const g = this.g;
      g.lineStyle(4, OUT, 1); g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); g.strokePath();
      this.poly(pts, col);
      if (o.rim !== undefined) { g.lineStyle(1.8, o.rim, 1); g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); g.strokePath(); }
    });
  }

  /** Marca pequeña (ojos, destellos) en un punto. */
  dot(c: V3, r: number, col: number, bias = 0.02, alpha = 1): void {
    const C = this.P(c), s = this.scale;
    this.add(C.d + bias, () => { this.g.fillStyle(col, alpha); this.g.fillCircle(C.x, C.y, r * s); });
  }
  line(a: V3, b: V3, w: number, col: number, bias = 0.02, alpha = 1): void {
    const A = this.P(a), B = this.P(b);
    this.add((A.d + B.d) / 2 + bias, () => { this.g.lineStyle(w * this.scale, col, alpha); this.g.lineBetween(A.x, A.y, B.x, B.y); });
  }
  /** Ejecuta una función de dibujo directa en pantalla con orden de profundidad. */
  custom(p: V3, bias: number, fn: (x: number, y: number) => void): void {
    const C = this.P(p);
    this.add(C.d + bias, () => fn(C.x, C.y));
  }
}

/** Ejes del plano perpendicular a n. */
export function planeAxes(n: V3): { u: V3; v: V3 } {
  const up = Math.abs(n.z) > 0.92 ? v3(1, 0, 0) : v3(0, 0, 1);
  const u = norm3(cross(n, up));
  const v = norm3(cross(n, u));
  return { u, v };
}

export { add3, mul3, lerp3, cross };
