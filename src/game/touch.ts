import Phaser from 'phaser';
import { CLASSES, ClassId, SlotId } from '../sim/config';
import { Fighter } from '../sim/match';
import { LayoutId, TouchButton, TouchKey, computeLayout, stickVector } from './touchLayout';
import { view } from './layout';
import { settings } from './settings';

/**
 * Controles táctiles de combate (horizontal): joystick flotante a la izquierda y botones a la derecha.
 * Multitáctil: cada dedo se asigna al joystick o a un botón y no se pisan (se puede mover y atacar a la vez).
 * Todo se dibuja en coordenadas de pantalla (scrollFactor 0) para usar también las bandas laterales de pantallas anchas.
 */
export interface TouchHooks { press(slot: SlotId): void; lock(): void; pause(): void; paused(): boolean }

const D = 21000;
const GOLD = 0xd9b45a;

export const wantsTouchUi = (): boolean => {
  if (settings.touch === 'off') return false;
  if (settings.touch === 'on') return true;
  try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; }
};

export class TouchControls {
  visible = false;
  /** Estado de entrada que lee la escena cada fotograma. */
  mx = 0; my = 0; basic = false;
  private gfx: Phaser.GameObjects.Graphics;
  private cdGfx: Phaser.GameObjects.Graphics;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private icons = new Map<TouchKey, Phaser.GameObjects.Image>();
  private nums = new Map<TouchKey, Phaser.GameObjects.Text>();
  private buttons: TouchButton[] = [];
  private joy: { id: number; cx: number; cy: number; x: number; y: number } | null = null;
  private held = new Map<number, TouchKey>();
  private pressedKeys = new Set<TouchKey>();
  private layout = computeLayout(1280, 'arc');
  /** Para pruebas: último reparto de dedos. */
  debug = { joyId: -1, held: [] as string[] };
  /** Diagnóstico: dedos activos, cancelaciones y máximo de toques simultáneos. */
  private fingers = new Map<number, { x: number; y: number }>();
  diag = { cancels: 0, maxSimul: 0 };
  private diagTxt: Phaser.GameObjects.Text | null = null;
  private diagGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(private scene: Phaser.Scene, private cls: ClassId, private hooks: TouchHooks) {
    this.gfx = scene.add.graphics().setScrollFactor(0).setDepth(D);
    this.cdGfx = scene.add.graphics().setScrollFactor(0).setDepth(D + 2);
    this.objs.push(this.gfx, this.cdGfx);
    scene.input.addPointer(3);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.game.events.on('viewport', this.relayout, this);
    // cancelación del sistema (llamada, gesto del sistema, cambio de orientación): se sueltan todos los dedos
    let lastCancel = -1e9;
    const cancel = (): void => { const now = performance.now(); if (now - lastCancel > 60) this.diag.cancels++; lastCancel = now; this.release(); this.sync(); };
    const cv = scene.game.canvas;
    cv.addEventListener('touchcancel', cancel); cv.addEventListener('pointercancel', cancel);
    window.addEventListener('orientationchange', cancel);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { cv.removeEventListener('touchcancel', cancel); cv.removeEventListener('pointercancel', cancel); window.removeEventListener('orientationchange', cancel); });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.build();
    this.setVisible(wantsTouchUi());
  }

  /** Muestra los controles la primera vez que se toca la pantalla (por ejemplo, una laptop con pantalla táctil). */
  revealOnTouch(): void { if (settings.touch !== 'off' && !this.visible) this.setVisible(true); }

  private build(): void {
    for (const o of this.objs.slice(2)) o.destroy();
    this.objs.length = 2; this.icons.clear(); this.nums.clear();
    this.layout = computeLayout(view.w, settings.touchLayout as LayoutId, settings.touchScale);
    this.buttons = this.layout.buttons;
    // la pausa va entre el cronómetro y la barra de vida derecha del HUD
    const pb = this.buttons.find(b => b.key === 'pause')!;
    pb.x = view.off + 746; pb.y = 46;
    const def = CLASSES[this.cls];
    for (const b of this.buttons) {
      if (b.key === 'pause' || b.key === 'lock') continue;
      const ab = def.abilities[b.key as SlotId];
      const img = this.scene.add.image(b.x, b.y, `icon_${ab ? ab.id : 'dodge'}`).setScrollFactor(0).setDepth(D + 1).setDisplaySize(b.r * 1.55, b.r * 1.55);
      const num = this.scene.add.text(b.x, b.y, '', { fontFamily: 'Arial, sans-serif', fontSize: `${Math.round(b.r * 0.62)}px`, color: '#fff', fontStyle: 'bold', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setScrollFactor(0).setDepth(D + 3);
      this.icons.set(b.key, img); this.nums.set(b.key, num); this.objs.push(img, num);
    }
    const lockT = this.scene.add.text(0, 0, '◎', { fontFamily: 'Arial, sans-serif', fontSize: '34px', color: '#ffe9a0', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setScrollFactor(0).setDepth(D + 3);
    const lb = this.buttons.find(b => b.key === 'lock')!; lockT.setPosition(lb.x, lb.y);
    const pauT = this.scene.add.text(pb.x, pb.y, 'II', { fontFamily: 'Arial, sans-serif', fontSize: '26px', color: '#ffe9a0', fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setScrollFactor(0).setDepth(D + 3);
    this.objs.push(lockT, pauT);
    this.applyVisibility();
  }

  relayout(): void { this.build(); }
  setVisible(v: boolean): void { this.visible = v; this.applyVisibility(); if (!v) this.release(); }
  private applyVisibility(): void { for (const o of this.objs) (o as unknown as { setVisible(v: boolean): void }).setVisible(this.visible); }

  /** Rehace la disposición después de cambiar ajustes (tamaño, distribución). */
  refresh(): void { this.build(); }

  private release(): void { this.fingers.clear(); this.joy = null; this.held.clear(); this.pressedKeys.clear(); this.mx = 0; this.my = 0; this.basic = false; }
  /** Pausa, pérdida de foco, fin de la partida: se sueltan todos los dedos. */
  reset(): void { this.release(); }

  private hit(x: number, y: number): TouchButton | null {
    let best: TouchButton | null = null, bd = 1e9;
    for (const b of this.buttons) {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r + 10 && d < bd) { best = b; bd = d; }
    }
    return best;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (p.wasTouch) { this.fingers.set(p.id, { x: p.x, y: p.y }); this.diag.maxSimul = Math.max(this.diag.maxSimul, this.fingers.size); }
    if (p.wasTouch) this.revealOnTouch();
    if (!this.visible || this.hooks.paused()) return;
    const b = this.hit(p.x, p.y);
    if (b) {
      this.held.set(p.id, b.key); this.pressedKeys.add(b.key);
      if (b.key === 'basic') this.basic = true;
      else if (b.key === 'lock') this.hooks.lock();
      else if (b.key === 'pause') this.hooks.pause();
      else this.hooks.press(b.key as SlotId);
      this.sync();
      return;
    }
    const J = this.layout.joystick;
    if (!this.joy && p.x < J.zoneX1 && p.y > J.zoneY0) {
      // joystick flotante: el centro es EXACTAMENTE donde se apoya el dedo (nunca se desplaza hacia adentro), así que tocar sin
      // mover da vector cero aunque sea pegado al borde de la pantalla; si la base queda parcialmente fuera, sólo se recorta el dibujo.
      this.joy = { id: p.id, cx: p.x, cy: p.y, x: p.x, y: p.y }; this.updateStick();
      this.sync();
    }
  }
  private onMove(p: Phaser.Input.Pointer): void {
    if (this.fingers.has(p.id)) this.fingers.set(p.id, { x: p.x, y: p.y });
    if (!this.visible || !this.joy || this.joy.id !== p.id) return;
    this.joy.x = p.x; this.joy.y = p.y; this.updateStick();
  }
  private onUp(p: Phaser.Input.Pointer): void {
    this.fingers.delete(p.id);
    if (this.joy && this.joy.id === p.id) { this.joy = null; this.mx = 0; this.my = 0; }
    const k = this.held.get(p.id);
    if (k) { this.held.delete(p.id); if (k === 'basic' && ![...this.held.values()].includes('basic')) this.basic = false; this.pressedKeys.delete(k); }
    this.sync();
  }
  private updateStick(): void {
    if (!this.joy) return;
    const v = stickVector(this.joy.x - this.joy.cx, this.joy.y - this.joy.cy, this.layout.joystick.travel / settings.joySens, settings.joyDead);
    this.mx = v.mx; this.my = v.my;
  }
  /** Superposición de diagnóstico (sólo si el ajuste está activado). */
  private drawDiag(): void {
    if (!settings.touchDebug) { this.diagTxt?.setVisible(false); this.diagGfx?.clear(); return; }
    if (!this.diagGfx) {
      this.diagGfx = this.scene.add.graphics().setScrollFactor(0).setDepth(D + 5); this.objs.push(this.diagGfx);
      this.diagTxt = this.scene.add.text(12, 70, '', { fontFamily: 'monospace', fontSize: '13px', color: '#9dffb0', backgroundColor: '#000000aa', padding: { x: 6, y: 4 } }).setScrollFactor(0).setDepth(D + 6); this.objs.push(this.diagTxt);
    }
    const g = this.diagGfx; g.clear();
    this.diagTxt!.setVisible(true);
    let i = 0;
    for (const [id, f] of this.fingers) { g.lineStyle(2, 0x66ff99, 0.9); g.strokeCircle(f.x, f.y, 26); g.lineBetween(f.x - 34, f.y, f.x + 34, f.y); g.lineBetween(f.x, f.y - 34, f.x, f.y + 34); i++; void id; }
    let joyLine = 'joystick: libre';
    if (this.joy) {
      const dx = this.joy.x - this.joy.cx, dy = this.joy.y - this.joy.cy, v = stickVector(dx, dy, this.layout.joystick.travel / settings.joySens, settings.joyDead);
      g.lineStyle(2, 0xffe066, 1); g.strokeCircle(this.joy.cx, this.joy.cy, 6); g.lineBetween(this.joy.cx, this.joy.cy, this.joy.x, this.joy.y);
      const ang = v.mag > 0 ? Math.round(((Math.atan2(v.my, v.mx) * 180) / Math.PI + 360) % 360) : -1;
      const names = ['E', 'SE', 'S', 'SO', 'O', 'NO', 'N', 'NE'];
      joyLine = `joystick: id ${this.joy.id} centro (${Math.round(this.joy.cx)},${Math.round(this.joy.cy)}) dedo (${Math.round(this.joy.x)},${Math.round(this.joy.y)})\n  vector (${v.mx.toFixed(2)}, ${v.my.toFixed(2)}) intensidad ${v.mag.toFixed(2)} dirección ${ang < 0 ? '—' : names[Math.round(ang / 45) % 8]}`;
    }
    const ids = [...this.fingers.keys()].join(',') || '—';
    this.diagTxt!.setText(`${joyLine}\nbotones: ${[...this.held.values()].join(',') || '—'}\ndedos: ${this.fingers.size} (ids ${ids}) · máx simultáneos ${this.diag.maxSimul}\ncancelaciones: ${this.diag.cancels}`);
    void i;
  }
  private sync(): void { this.debug = { joyId: this.joy ? this.joy.id : -1, held: [...this.held.values()] }; }

  /** Dibuja el estado: joystick, anillos y recarga de cada habilidad. */
  update(me: Fighter, paused: boolean): void {
    if (!this.visible) return;
    const a = settings.touchOpacity;
    const g = this.gfx, cd = this.cdGfx;
    g.clear(); cd.clear();
    const J = this.layout.joystick;
    // joystick: base + pulgar (o guía tenue cuando no se toca)
    const jx = this.joy ? this.joy.cx : J.restX, jy = this.joy ? this.joy.cy : J.restY;
    g.fillStyle(0x000000, 0.22 * a + (this.joy ? 0.12 : 0)); g.fillCircle(jx, jy, J.baseR);
    g.lineStyle(3, GOLD, (this.joy ? 0.75 : 0.35) * a + 0.1); g.strokeCircle(jx, jy, J.baseR);
    if (this.joy) {
      const dx = this.joy.x - this.joy.cx, dy = this.joy.y - this.joy.cy, l = Math.hypot(dx, dy) || 1, m = Math.min(l, J.travel);
      g.fillStyle(0xffe9a0, 0.5 * a + 0.2); g.fillCircle(jx + (dx / l) * m, jy + (dy / l) * m, J.knobR);
      g.lineStyle(3, 0xffffff, 0.8 * a); g.strokeCircle(jx + (dx / l) * m, jy + (dy / l) * m, J.knobR);
    } else {
      g.fillStyle(0xffe9a0, 0.25 * a); g.fillCircle(jx, jy, J.knobR * 0.8);
    }
    this.drawDiag();
    const def = CLASSES[this.cls];
    for (const b of this.buttons) {
      const down = this.pressedKeys.has(b.key);
      if (b.key === 'pause' || b.key === 'lock') {
        g.fillStyle(0x120a06, 0.55 * a + 0.1); g.fillCircle(b.x, b.y, b.r); g.lineStyle(3, GOLD, 0.8 * a + 0.1); g.strokeCircle(b.x, b.y, b.r);
        if (b.key === 'lock' && me.locked) { g.lineStyle(4, 0xff6a5a, 1); g.strokeCircle(b.x, b.y, b.r + 3); }
        continue;
      }
      const slot = b.key as SlotId, ab = def.abilities[slot];
      const left = slot === 'basic' ? Math.max(0, me.cd.basic ?? 0) : Math.max(0, me.cd[slot] ?? 0);
      const total = ab ? Math.max(0.01, ab.cooldown) : 4;
      const ready = left <= 0.001;
      g.fillStyle(down ? 0x7a5518 : 0x120a06, (down ? 0.85 : 0.55) * a + 0.15); g.fillCircle(b.x, b.y, b.r);
      g.lineStyle(slot === 'basic' ? 5 : 4, ready ? GOLD : 0x6a5a40, ready ? Math.min(1, 0.9 * a + 0.2) : 0.7); g.strokeCircle(b.x, b.y, b.r);
      const ic = this.icons.get(b.key); ic?.setAlpha(Math.min(1, a + 0.25)).setTint(ready ? 0xffffff : 0x8a8a8a).setDisplaySize(b.r * 1.55, b.r * 1.55); // tamaño fijo cada cuadro (nada puede dejarlo en el tamaño nativo del PNG)
      const nm = this.nums.get(b.key);
      if (slot !== 'basic' && !ready) {
        // barrido de recarga + segundos restantes
        const fr = Math.min(1, left / total);
        cd.fillStyle(0x000000, 0.6); cd.beginPath(); cd.moveTo(b.x, b.y); cd.arc(b.x, b.y, b.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fr, false); cd.closePath(); cd.fillPath();
        nm?.setText(left >= 10 ? String(Math.ceil(left)) : left.toFixed(1));
      } else nm?.setText('');
    }
    void paused;
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onDown, this);
    this.scene.input.off('pointermove', this.onMove, this);
    this.scene.input.off('pointerup', this.onUp, this);
    this.scene.input.off('pointerupoutside', this.onUp, this);
    this.scene.game.events.off('viewport', this.relayout, this);
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }
}
