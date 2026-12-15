import Phaser from 'phaser';
import { audio } from '../audio';
import { ViewState } from '../fighterView';
import { CharacterSkin, createSkin } from '../skin';
import { Nav, btnRow } from '../nav';
import { nextRank, rankOf } from '../profile';
import { profile, takeStaleNotice } from '../settings';
import { CLASS_COL, button, menuBackdrop, text, title } from '../ui';
import { CLASSES, FIGHTER_IDS } from '../../sim/config';
import { ensurePacks } from '../spritePacks';
import { applyViewport } from '../layout';

export const idleState = (x: number, y: number, face: number): ViewState => ({
  x, y, face, vx: 0, vy: 0, stun: false, root: false, slow: false, guard: false, shieldFrac: 0, dashing: false, rolling: false,
  castSlot: null, castFx: null, castProgress: 0, zonePending: false, lastHitAgo: 99, dead: false, victory: false, ended: false, hpFrac: 1,
});

export class MenuScene extends Phaser.Scene {
  private views: { v: CharacterSkin | null; x: number; y: number; aim: number; cls: string; glow?: Phaser.GameObjects.Image; label?: Phaser.GameObjects.Text }[] = [];
  private rot = 0; private rotT = 0; private tok = 0;
  constructor() { super('menu'); }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this);
    this.views = [];
    // dos luchadores de exhibición que rotan entre los seis (los atlas no residentes se cargan a demanda)
    this.rot = 0; this.rotT = 0;
    [['warrior', 190, 0.7], ['mage', 1090, Math.PI - 0.7]].forEach(([cls, x, aim], i) => {
      const v = createSkin(this, cls as 'warrior' | 'mage', i);
      v.setPreviewScale(1.45);
      const glow = this.add.image(x as number, 470, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(CLASS_COL[cls as string].main).setAlpha(0.35).setScale(3.2).setDepth(-60);
      const label = text(this, x as number, 560, CLASSES[cls as 'warrior' | 'mage'].name.toUpperCase(), 20, CLASS_COL[cls as string].css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
      this.views.push({ v, x: x as number, y: 500, aim: aim as number, cls: cls as string, glow, label });
    });
    // logotipo: espadas cruzadas + nombre + lema
    const lg = this.add.graphics().setDepth(5);
    lg.lineStyle(7, 0xd9b45a, 1); lg.lineBetween(450, 50, 520, 110); lg.lineBetween(830, 50, 760, 110);
    lg.lineStyle(3, 0x3a1a06, 1); lg.lineBetween(450, 50, 520, 110); lg.lineBetween(830, 50, 760, 110);
    this.add.image(640, 82, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb050).setScale(7.2, 1.7).setAlpha(0.28).setDepth(-1);
    title(this, 640, 84, 'ARENA LEGENDS', 84);
    text(this, 640, 148, 'SEIS LUCHADORES  ·  1 CONTRA 1  ·  TRES ARENAS', 17, '#e9d6a6', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
    // plantel: retratos de los seis luchadores
    FIGHTER_IDS.forEach((id, i) => {
      const x = 640 + (i - 2.5) * 74;
      this.add.image(x, 206, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(CLASS_COL[id].main).setScale(0.9).setAlpha(0.45);
      this.add.image(x, 206, `port_${id}`).setScale(0.6);
    });
    const go = (key: string, data?: object): void => { audio.unlock(); this.scene.start(key, data); };
    const items: [string, () => void, boolean][] = [
      ['JUGAR', () => go('select', { mode: 'casual' }), true],
      ['CLASIFICATORIA CONTRA IA', () => go('select', { mode: 'ranked' }), false],
      ['ENTRENAMIENTO', () => go('select', { mode: 'training' }), false],
      ['ESTADÍSTICAS', () => go('stats'), false],
      ['CONFIGURACIÓN', () => go('settings'), false],
    ];
    const btns = items.map(([label, fn, primary], i) => button(this, 640, 292 + i * 62, label, fn, { w: 400, h: i === 0 ? 58 : 52, size: i === 0 ? 28 : 21, primary }));
    new Nav(this, btns.map(btnRow), {});

    // tarjeta de rango
    const r = rankOf(profile.rating), nx = nextRank(profile.rating);
    this.add.image(560, 640, `rank_${r.id}`).setDisplaySize(62, 62);
    text(this, 600, 626, `${r.name.toUpperCase()} · ${profile.rating} pts`, 20, r.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0, 0.5);
    text(this, 600, 652, nx ? `Próximo rango: ${nx.name} (${nx.min} pts) · Clasificatoria local contra IA` : 'Rango máximo · Clasificatoria local contra IA', 13, '#c8b890').setOrigin(0, 0.5);

    text(this, 640, 704, '↑ ↓ elegir     ENTER aceptar     ESC volver     ·     Todo se juega con el teclado', 14, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1);
    const stale = takeStaleNotice();
    if (stale) {
      const ban = this.add.rectangle(640, 596, 760, 34, 0x3a0d0a, 0.92).setStrokeStyle(2, 0xff8a7a).setDepth(50);
      const bt = text(this, 640, 596, `Tu clasificatoria anterior quedó sin terminar: contó como derrota (${stale.delta} pts)`, 15, '#ffd0c8', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(51);
      this.tweens.add({ targets: [ban, bt], alpha: 0, delay: 7000, duration: 800 });
    }
    text(this, 20, 704, 'v0.5', 13, '#b8a888').setOrigin(0, 1);
    text(this, 1260, 704, 'Sin cuentas · datos sólo en este navegador', 13, '#b8a888').setOrigin(1, 1);
    for (const x of [90, 1190]) {
      this.add.image(x, 330, 'torch').setScale(1.4).setDepth(-70);
      const g = this.add.image(x, 305, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a2a).setScale(3.4).setAlpha(0.3).setDepth(-69);
      this.tweens.add({ targets: g, alpha: { from: 0.2, to: 0.38 }, scale: { from: 3.2, to: 3.6 }, duration: 260, yoyo: true, repeat: -1 });
    }
  }
  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    for (const o of this.views) o.v?.update(idleState(o.x, o.y, o.aim), dt, false);
    this.rotT += dt;
    if (this.rotT > 6.5) { this.rotT = 0; this.rot++; this.rotate(this.rot % 2); }
  }

  /** Cambia un luchador de exhibición por el siguiente de la lista (carga su atlas si hace falta). */
  private rotate(side: number): void {
    const cyc = side === 0 ? ['warrior', 'assassin', 'barbarian'] as const : ['mage', 'archer', 'rogue'] as const;
    const next = cyc[(cyc.indexOf(this.views[side].cls as never) + 1) % cyc.length];
    const other = this.views[1 - side].cls;
    if (next === other) return;
    const my = ++this.tok;
    void ensurePacks(this, [next, other]).catch(() => false).then(() => {
      if (!this.sys.isActive() || my !== this.tok) return;
      const o = this.views[side];
      o.v?.destroy();
      const v = createSkin(this, next, side); v.setPreviewScale(1.45);
      o.v = v; o.cls = next;
      o.glow?.setTint(CLASS_COL[next].main); o.label?.setText(CLASSES[next].name.toUpperCase()).setColor(CLASS_COL[next].css);
      const fl = this.add.image(o.x, 470, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(CLASS_COL[next].light).setScale(1).setAlpha(0.9).setDepth(60);
      this.tweens.add({ targets: fl, scale: 5, alpha: 0, duration: 500, onComplete: () => fl.destroy() });
    });
  }
}
