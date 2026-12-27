import Phaser from 'phaser';
import { t } from '../i18n';
import { COS_BY_ID } from '../meta/cosmetics';
import { rankInfo } from '../meta/ranks';
import { glyphKey } from './glyphs';
import { FONT_UI, GOLD, button, fit, hexPoints, text } from './ui';
import { audio } from './audio';
import { shop } from './settings';

/** Componentes de interfaz reutilizables: barras, insignias de rango, avatares con marco, listas con desplazamiento y avisos. */

export interface Bar { g: Phaser.GameObjects.Graphics; set(frac: number, animate?: boolean): void; destroy(): void }
/** Barra de progreso con fondo, relleno y brillo. `set` anima el relleno. */
export function bar(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number, frac = 0): Bar {
  const g = scene.add.graphics({ x, y });
  let cur = Phaser.Math.Clamp(frac, 0, 1);
  let tw: Phaser.Tweens.Tween | null = null;
  const draw = (): void => {
    g.clear();
    g.fillStyle(0x000000, 0.65); g.fillRoundedRect(-2, -2, w + 4, h + 4, h / 2 + 2);
    g.fillStyle(0x24160c, 1); g.fillRoundedRect(0, 0, w, h, h / 2);
    if (cur > 0.002) {
      const fw = Math.max(h, w * cur);
      g.fillStyle(color, 1); g.fillRoundedRect(0, 0, fw, h, h / 2);
      g.fillStyle(0xffffff, 0.28); g.fillRoundedRect(2, 1.5, fw - 4, h * 0.38, h * 0.2);
    }
    g.lineStyle(1.5, GOLD, 0.9); g.strokeRoundedRect(0, 0, w, h, h / 2);
  };
  draw();
  return {
    g,
    set(f: number, animate = false): void {
      const to = Phaser.Math.Clamp(f, 0, 1);
      tw?.remove(); tw = null;
      if (!animate) { cur = to; draw(); return; }
      const o = { v: cur };
      tw = scene.tweens.add({ targets: o, v: to, duration: 700, ease: 'Cubic.easeOut', onUpdate: () => { cur = o.v; draw(); } });
    },
    destroy: () => g.destroy(),
  };
}

/** Insignia de rango (silueta propia de cada rango) con los puntos de división (III · II · I) debajo. */
export function rankBadge(scene: Phaser.Scene, x: number, y: number, size: number, points: number): Phaser.GameObjects.Container {
  const info = rankInfo(points), c = scene.add.container(x, y);
  const img = scene.add.image(0, 0, `rank_${info.rank.id}`).setDisplaySize(size, size);
  c.add(img);
  if (info.rank.divisions) {
    const g = scene.add.graphics();
    for (let i = 0; i < 3; i++) {
      const filled = i < 4 - info.division, px = (i - 1) * size * 0.2, py = size * 0.56;
      g.fillStyle(0x000000, 0.7); g.fillCircle(px, py, size * 0.075);
      g.fillStyle(filled ? info.rank.color : 0x4a3a2a, 1); g.fillCircle(px, py, size * 0.055);
    }
    c.add(g);
  }
  if (info.rank.id === 'legend') scene.tweens.add({ targets: img, scale: { from: img.scale, to: img.scale * 1.06 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return c;
}

/** Avatar hexagonal con marco: retrato de clase o emblema (glifo) y el marco equipado. */
export function avatar(scene: Phaser.Scene, x: number, y: number, size: number, avatarId: string, frameId: string): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y), R = size / 2;
  const av = COS_BY_ID[avatarId], fr = COS_BY_ID[frameId];
  const c1 = fr?.art.c1 ?? GOLD, c2 = fr?.art.c2 ?? 0xffffff;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.5); g.fillPoints(hexPoints(2, 4, R), true);
  g.fillStyle(0x1a0f08, 1); g.fillPoints(hexPoints(0, 0, R), true);
  c.add(g);
  const gl = av?.art.glyph ?? 'port_warrior';
  if (gl.startsWith('port_') && scene.textures.exists(gl)) c.add(scene.add.image(0, 0, gl).setDisplaySize(size * 0.88, size * 0.88));
  else c.add(scene.add.image(0, 0, glyphKey(scene, gl)).setDisplaySize(size * 0.5, size * 0.5).setTint(av?.art.c1 ?? 0xffffff));
  const f = scene.add.graphics();
  f.lineStyle(Math.max(3, size * 0.06), c1, 1); f.strokePoints(hexPoints(0, 0, R - 1), true, true);
  f.lineStyle(1.5, c2, 0.9); f.strokePoints(hexPoints(0, 0, R - size * 0.06 - 1), true, true);
  if (frameId !== 'fr_plain') { f.fillStyle(c2, 1); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; f.fillCircle(Math.sin(a) * R, -Math.cos(a) * R, Math.max(2, size * 0.04)); } }
  c.add(f);
  return c;
}

/** Glifo tintado (logros, retos, cosméticos). */
export const glyph = (scene: Phaser.Scene, x: number, y: number, name: string, size: number, tint = 0xffffff): Phaser.GameObjects.Image =>
  scene.add.image(x, y, glyphKey(scene, name)).setDisplaySize(size, size).setTint(tint);

export interface Scroll { content: Phaser.GameObjects.Container; setHeight(h: number): void; scrollBy(dy: number): void; reset(): void; destroy(): void }
/**
 * Área con desplazamiento vertical (rueda del ratón, arrastre con el dedo o el ratón y flechas ↑↓ desde la escena).
 * Todo lo que se añada a `content` se recorta al rectángulo (x, y, w, h) — coordenadas de pantalla de la esquina superior izquierda.
 */
export function scrollArea(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Scroll {
  const content = scene.add.container(x, y);
  const mg = scene.make.graphics({}, false); mg.fillStyle(0xffffff, 1); mg.fillRect(x, y, w, h);
  const mask = mg.createGeometryMask(); content.setMask(mask);
  let total = h, off = 0, drag = false, sy = 0, so = 0, moved = 0;
  const clamp = (v: number): number => Math.min(0, Math.max(Math.min(0, h - total), v));
  const apply = (): void => { content.y = y + off; };
  // el arrastre se escucha a nivel de escena (no con una zona encima): así también se desplaza al empezar sobre un botón o tarjeta
  const inside = (p: Phaser.Input.Pointer): boolean => p.worldX >= x && p.worldX <= x + w && p.worldY >= y && p.worldY <= y + h;
  const wheel = (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number): void => { if (!inside(p)) return; off = clamp(off - dy * 0.6); apply(); };
  scene.input.on('wheel', wheel);
  const down = (p: Phaser.Input.Pointer): void => { if (!inside(p)) return; drag = true; sy = p.y; so = off; moved = 0; };
  const move = (p: Phaser.Input.Pointer): void => { if (!drag) return; moved = Math.max(moved, Math.abs(p.y - sy)); off = clamp(so + (p.y - sy)); apply(); };
  const up = (): void => { drag = false; };
  scene.input.on('pointerdown', down); scene.input.on('pointermove', move); scene.input.on('pointerup', up); scene.input.on('pointerupoutside', up);
  const destroy = (): void => { scene.input.off('wheel', wheel); scene.input.off('pointerdown', down); scene.input.off('pointermove', move); scene.input.off('pointerup', up); scene.input.off('pointerupoutside', up); content.destroy(); mg.destroy(); };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);
  void moved;
  return { content, setHeight: (th: number): void => { total = th; off = clamp(off); apply(); }, scrollBy: (dy: number): void => { off = clamp(off - dy); apply(); }, reset: (): void => { off = 0; apply(); }, destroy };
}

/** Aviso breve no intrusivo (arriba, centrado): no interrumpe el juego ni bloquea la entrada. */
export function toast(scene: Phaser.Scene, msg: string, icon = 'star', color = 0xffd25a, y = 118): void {
  const c = scene.add.container(640, y - 40).setDepth(45000).setAlpha(0);
  const w = Math.min(560, 120 + msg.length * 9);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.55); g.fillRoundedRect(-w / 2 + 2, -20 + 4, w, 40, 12);
  g.fillStyle(0x1c120a, 0.96); g.fillRoundedRect(-w / 2, -20, w, 40, 12); g.lineStyle(2, color, 1); g.strokeRoundedRect(-w / 2, -20, w, 40, 12);
  c.add([g, glyph(scene, -w / 2 + 24, 0, icon, 22, color), text(scene, -w / 2 + 44, 0, msg, 16, '#fff6df', { fontStyle: 'bold', fixedWidth: w - 56, fontFamily: FONT_UI }).setOrigin(0, 0.5)]);
  scene.tweens.add({ targets: c, y, alpha: 1, duration: 260, ease: 'Back.easeOut', hold: 2600, yoyo: true, onYoyo: () => undefined, onComplete: () => c.destroy() });
}

/** Texto «Nivel N» localizado. */
export const levelLabel = (n: number): string => t('lvl.short', { n });
/** Teclas del teclado dentro de una escena (se liberan solas al salir). */
export function onKeys(scene: Phaser.Scene, fn: (e: KeyboardEvent) => void): void {
  const h = (e: KeyboardEvent): void => { if (scene.scene.isActive()) fn(e); };
  window.addEventListener('keydown', h);
  const off = (): void => window.removeEventListener('keydown', h);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off); scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}

export interface DialogOpts { title: string; msg: string; yes: string; no?: string; onYes: () => void; onNo?: () => void; danger?: boolean; info?: boolean }
/**
 * Cuadro de confirmación modal: tapa la pantalla, captura el teclado (← → ENTER ESC) y se cierra solo.
 * Devuelve `close`. Se usa para acciones destructivas (borrar progreso, importar copia) con confirmación explícita.
 */
export function dialog(scene: Phaser.Scene, o: DialogOpts): () => void {
  const D = 60000;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const bg = scene.add.rectangle(640, 360, 2600, 720, 0x000000, 0.7).setDepth(D).setInteractive();
  const g = scene.add.graphics().setDepth(D + 1);
  g.fillStyle(0x1c120a, 0.98); g.fillRoundedRect(260, 200, 760, 300, 16); g.lineStyle(3, o.danger ? 0xd05a3a : GOLD, 1); g.strokeRoundedRect(260, 200, 760, 300, 16);
  const tt = text(scene, 640, 238, o.title, 30, o.danger ? '#ff9a8a' : '#ffe9a0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 6, align: 'center' }).setOrigin(0.5).setDepth(D + 2);
  const mm = text(scene, 640, 330, o.msg, 17, '#f0d9a8', { align: 'center', lineSpacing: 6, wordWrap: { width: 700 } }).setOrigin(0.5).setDepth(D + 2);
  objs.push(bg, g, tt, mm);
  let idx = o.info ? 0 : 1; // el foco empieza en CANCELAR: una pulsación de ENTER accidental nunca confirma
  const btns: { b: ReturnType<typeof button>; fn: () => void }[] = [];
  const close = (): void => { window.removeEventListener('keydown', key, true); for (const x of [...objs, ...btns.map(b => b.b)]) x.destroy(); };
  const yes = (): void => { close(); o.onYes(); }, no = (): void => { close(); o.onNo?.(); };
  // `info`: aviso de lectura con un único botón central (sin confirmar nada)
  const b1 = o.info ? null : button(scene, 480, 430, o.yes, yes, { w: 280, h: 52, size: 20, depth: D + 2 });
  const b2 = button(scene, o.info ? 640 : 800, 430, o.info ? o.yes : o.no ?? t('common.cancel'), no, { w: 280, h: 52, size: 20, primary: true, depth: D + 2 });
  if (b1) btns.push({ b: b1, fn: yes });
  btns.push({ b: b2, fn: no });
  const paint = (): void => btns.forEach((x, i) => x.b.setFocused(i === idx));
  paint();
  const hint = text(scene, 640, 478, t('dlg.hint'), 12, '#a89878').setOrigin(0.5).setDepth(D + 2); objs.push(hint);
  function key(e: KeyboardEvent): void {
    e.stopPropagation(); e.preventDefault();
    if (o.info) { /* sólo un botón */ } else if (e.key === 'ArrowLeft') idx = 0; else if (e.key === 'ArrowRight') idx = 1;
    else if (e.key === 'Enter' || e.key === ' ') { btns[idx].fn(); return; } else if (e.key === 'Escape') { no(); return; }
    paint();
  }
  window.addEventListener('keydown', key, true);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
  return close;
}

/** Saldo (monedas y gemas de arena del perfil LOCAL) con zona táctil que abre la tienda. Reutilizado por las pantallas del v0.10. */
export function wallet(scene: Phaser.Scene, rightX: number, y: number, onClick?: () => void): void {
  const w = 232, x0 = rightX - w;
  const g = scene.add.graphics(); g.fillStyle(0x0a0608, 0.62); g.fillRoundedRect(x0, y - 22, w, 44, 22);
  glyph(scene, x0 + 28, y, 'coin', 24, 0xffc84a); fit(text(scene, x0 + 52, y, String(shop.coins), 19, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0, 0.5), 66);
  glyph(scene, x0 + 138, y, 'gem', 22, 0xc080ff); fit(text(scene, x0 + 160, y, String(shop.gems), 19, '#e6ccff', { fontStyle: 'bold' }).setOrigin(0, 0.5), 60);
  if (onClick) { const z = scene.add.zone(x0 + w / 2, y, w, 44).setInteractive({ useHandCursor: true }); z.on('pointerup', onClick); }
}

/** Encabezado común de pantalla (v0.10): flecha de volver, marca pequeña y título. Devuelve la fila de teclado de «volver». */
export function header(scene: Phaser.Scene, label: string, back: () => void): { row: { focus(v: boolean): void; enter(): void; hover: Phaser.GameObjects.GameObject } } {
  const g = scene.add.graphics(); g.fillGradientStyle(0x0a0608, 0x0a0608, 0x0a0608, 0x0a0608, 0.85, 0.85, 0, 0); g.fillRect(-400, 0, 2100, 84);
  g.lineStyle(1, 0x4a3a2c, 1); g.lineBetween(-400, 80, 1700, 80);
  const box = scene.add.container(40, 42);
  const arrow = text(scene, 0, 0, '←', 34, '#f3ebdd', { fontStyle: 'bold' }).setOrigin(0.5);
  const ring = scene.add.graphics();
  const z = scene.add.zone(0, 0, 60, 60).setInteractive({ useHandCursor: true }); z.on('pointerup', () => { audio.play('click'); back(); });
  box.add([ring, arrow, z]);
  (box as unknown as { label: unknown }).label = arrow;   // las pruebas táctiles localizan el botón por su rótulo
  fit(text(scene, 84, 42, 'ARENA LEGENDS', 15, '#d9b45a', { fontFamily: 'Georgia, serif', fontStyle: 'bold' }).setOrigin(0, 0.5), 170);
  scene.add.rectangle(262, 42, 1, 34, 0xffffff, 0.2);
  fit(text(scene, 282, 42, label, 30, '#f3ebdd', { fontStyle: 'bold' }).setOrigin(0, 0.5), 600);
  return { row: { focus: v => { ring.clear(); if (v) { ring.lineStyle(3, 0xffffff, 1); ring.strokeCircle(0, 0, 26); } arrow.setColor(v ? '#ffd166' : '#f3ebdd'); }, enter: () => back(), hover: z } };
}
