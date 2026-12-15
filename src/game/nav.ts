import Phaser from 'phaser';
import { audio } from './audio';
import { Button } from './ui';

/** Una fila navegable: botón, selector con ◀ ▶, control deslizante, etc. */
export interface Row {
  focus(v: boolean): void;
  enter?(): void;
  left?(): void;
  right?(): void;
  /** Objeto sobre el que el ratón mueve el foco (opcional). */
  hover?: Phaser.GameObjects.GameObject;
}

export const btnRow = (b: Button): Row => ({ focus: v => b.setFocused(v), enter: () => b.activate(), hover: b });

export interface NavOpts {
  start?: number;
  back?: () => void;
  /** 'v': ↑↓ cambian de fila y ←→ actúan sobre ella. 'h': ←→ cambian de fila (botones en fila). */
  axis?: 'v' | 'h';
  /** Se llama cuando cambia la fila enfocada. */
  onFocus?: (i: number) => void;
}

/**
 * Navegación por teclado de un menú: flechas, ENTER (aceptar) y ESC (volver).
 * Funciona sin ratón; el ratón sigue funcionando y mueve el foco al pasar por encima.
 */
export class Nav {
  idx = 0;
  /** Bloqueada mientras otra cosa captura teclas (p. ej. reasignar una tecla). */
  locked = false;
  private handler: (e: KeyboardEvent) => void;
  private off: () => void;
  destroy(): void { this.off(); }

  constructor(private scene: Phaser.Scene, public rows: Row[], private o: NavOpts = {}) {
    this.idx = Math.min(rows.length - 1, Math.max(0, o.start ?? 0));
    rows.forEach((r, i) => r.hover?.on('pointerover', () => { if (!this.locked) this.set(i, true); }));
    this.handler = (e: KeyboardEvent): void => this.onKey(e);
    window.addEventListener('keydown', this.handler);
    this.off = (): void => window.removeEventListener('keydown', this.handler);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.off);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.off);
    this.set(this.idx, true);
  }

  set(i: number, silent = false): void {
    const n = this.rows.length; if (n === 0) return;
    const j = ((i % n) + n) % n;
    this.rows[this.idx]?.focus(false);
    const changed = j !== this.idx;
    this.idx = j;
    this.rows[j].focus(true);
    if (changed && !silent) audio.play('hover');
    if (changed || silent) this.o.onFocus?.(j);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.locked || !this.scene.scene.isActive()) return;
    const ax = this.o.axis ?? 'v';
    const prev = ax === 'v' ? 'ArrowUp' : 'ArrowLeft', next = ax === 'v' ? 'ArrowDown' : 'ArrowRight';
    const sideL = ax === 'v' ? 'ArrowLeft' : '', sideR = ax === 'v' ? 'ArrowRight' : '';
    const k = e.code;
    if (k === prev) { this.set(this.idx - 1); }
    else if (k === next) { this.set(this.idx + 1); }
    else if (k === sideL) { this.rows[this.idx].left?.(); }
    else if (k === sideR) { this.rows[this.idx].right?.(); }
    else if (k === 'Enter' || k === 'NumpadEnter') { if (e.repeat) return; audio.unlock(); this.rows[this.idx].enter?.(); }
    else if (k === 'Escape') { if (e.repeat) return; this.o.back?.(); }
    else return;
    e.preventDefault();
  }
}

/**
 * Navegación 2D para cuadrículas de botones: ↑↓ cambian de fila, ←→ de columna (se mantiene la columna lo más posible),
 * ENTER acepta y ESC vuelve. Mismas reglas que `Nav`; el ratón mueve el foco al pasar por encima.
 */
export class GridNav {
  r = 0; c = 0;
  private off: () => void;
  destroy(): void { this.off(); }
  constructor(private scene: Phaser.Scene, public grid: Row[][], private o: { back?: () => void; start?: [number, number]; onFocus?: (r: number, c: number) => void } = {}) {
    grid.forEach((row, ri) => row.forEach((x, ci) => x.hover?.on('pointerover', () => this.set(ri, ci, true))));
    const h = (e: KeyboardEvent): void => this.onKey(e);
    window.addEventListener('keydown', h);
    this.off = (): void => window.removeEventListener('keydown', h);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.off);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.off);
    [this.r, this.c] = o.start ?? [0, 0];
    this.set(this.r, this.c, true);
  }
  set(r: number, c: number, silent = false): void {
    const R = this.grid.length; const rr = ((r % R) + R) % R;
    const cc = Math.min(this.grid[rr].length - 1, Math.max(0, c));
    this.grid[this.r]?.[this.c]?.focus(false);
    const changed = rr !== this.r || cc !== this.c;
    this.r = rr; this.c = cc; this.grid[rr][cc].focus(true);
    if (changed && !silent) audio.play('hover');
    if (changed || silent) this.o.onFocus?.(rr, cc);
  }
  private onKey(e: KeyboardEvent): void {
    if (!this.scene.scene.isActive()) return;
    const k = e.code, row = this.grid[this.r];
    if (k === 'ArrowUp') this.set(this.r - 1, this.c);
    else if (k === 'ArrowDown') this.set(this.r + 1, this.c);
    else if (k === 'ArrowLeft') { if (this.c > 0) this.set(this.r, this.c - 1); else row[this.c].left?.(); }
    else if (k === 'ArrowRight') { if (this.c < row.length - 1) this.set(this.r, this.c + 1); else row[this.c].right?.(); }
    else if (k === 'Enter' || k === 'NumpadEnter') { if (e.repeat) return; audio.unlock(); row[this.c].enter?.(); }
    else if (k === 'Escape') { if (e.repeat) return; this.o.back?.(); }
    else return;
    e.preventDefault();
  }
}
