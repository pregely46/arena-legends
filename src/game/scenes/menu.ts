import Phaser from 'phaser';
import { audio } from '../audio';
import { ViewState } from '../fighterView';
import { CharacterSkin, createSkin } from '../skin';
import { Nav, btnRow } from '../nav';
import { nextRank, rankOf } from '../profile';
import { profile, takeStaleNotice } from '../settings';
import { button, menuBackdrop, text, title } from '../ui';
import { applyViewport } from '../layout';

export const idleState = (x: number, y: number, face: number): ViewState => ({
  x, y, face, vx: 0, vy: 0, stun: false, root: false, slow: false, guard: false, shieldFrac: 0, dashing: false, rolling: false,
  castSlot: null, castFx: null, castProgress: 0, zonePending: false, lastHitAgo: 99, dead: false, victory: false, ended: false, hpFrac: 1,
});

export class MenuScene extends Phaser.Scene {
  private views: { v: CharacterSkin; x: number; y: number; aim: number }[] = [];
  constructor() { super('menu'); }

  create(): void {
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this);
    this.views = [];
    for (const [cls, x, aim] of [['warrior', 190, 0.7], ['mage', 1090, Math.PI - 0.7]] as const) {
      const v = createSkin(this, cls, cls === 'warrior' ? 0 : 1);
      v.setPreviewScale(1.45);
      this.views.push({ v, x, y: 500, aim });
    }
    title(this, 640, 104, 'ARENA LEGENDS', 88);
    text(this, 640, 172, 'COMBATE DE ARENA · 1 CONTRA 1 · EL COLISEO ANTIGUO', 18, '#e9d6a6', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
    const go = (key: string, data?: object): void => { audio.unlock(); this.scene.start(key, data); };
    const items: [string, () => void, boolean][] = [
      ['JUGAR', () => go('select', { mode: 'casual' }), true],
      ['CLASIFICATORIA CONTRA IA', () => go('select', { mode: 'ranked' }), false],
      ['ENTRENAMIENTO', () => go('select', { mode: 'training' }), false],
      ['ESTADÍSTICAS', () => go('stats'), false],
      ['CONFIGURACIÓN', () => go('settings'), false],
    ];
    const btns = items.map(([label, fn, primary], i) => button(this, 640, 252 + i * 70, label, fn, { w: 400, h: i === 0 ? 62 : 56, size: i === 0 ? 28 : 22, primary }));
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
    text(this, 20, 704, 'v0.4', 13, '#b8a888').setOrigin(0, 1);
    text(this, 1260, 704, 'Sin cuentas · datos sólo en este navegador', 13, '#b8a888').setOrigin(1, 1);
    for (const x of [90, 1190]) {
      this.add.image(x, 330, 'torch').setScale(1.4).setDepth(-70);
      const g = this.add.image(x, 305, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a2a).setScale(3.4).setAlpha(0.3).setDepth(-69);
      this.tweens.add({ targets: g, alpha: { from: 0.2, to: 0.38 }, scale: { from: 3.2, to: 3.6 }, duration: 260, yoyo: true, repeat: -1 });
    }
  }
  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    for (const o of this.views) o.v.update(idleState(o.x, o.y, o.aim), dt, false);
  }
}
