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
