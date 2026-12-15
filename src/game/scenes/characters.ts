import Phaser from 'phaser';
import { ClassId, FIGHTER_IDS } from '../../sim/config';
import { ensurePacks } from '../spritePacks';
import { audio } from '../audio';
import { CharacterSkin, createSkin } from '../skin';
import { GridNav, btnRow } from '../nav';
import { settings, saveSettings } from '../settings';
import { button, menuBackdrop, panel, text, title, CLASS_COL, fit } from '../ui';
import { idleState } from './menu';
import { applyViewport } from '../layout';
import { classPanel, ClassPanel } from '../classPanel';
import { t, tk } from '../../i18n';
import { className } from '../../i18n/game';

type Playable = Exclude<ClassId, 'dummy'>;
/** Explorador de personajes: ficha completa de cada luchador con su sprite animado y sus habilidades. */
export class CharactersScene extends Phaser.Scene {
  private idx = 0;
  private view: CharacterSkin | null = null;
  private pn: ClassPanel | null = null;
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private tok = 0;
  private tabs: Phaser.GameObjects.Image[] = [];
  private frame!: Phaser.GameObjects.Graphics;
  constructor() { super('characters'); }
  init(): void { this.view = null; this.pn = null; this.dyn = []; this.tabs = []; this.tok = 0; this.idx = Math.max(0, FIGHTER_IDS.indexOf(settings.playerClass as Playable)); }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.7);
    title(this, 640, 44, t('chr.title'), 42);
    panel(this, 640, 110, 760, 74, 0.8);
    this.frame = this.add.graphics();
    FIGHTER_IDS.forEach((id, i) => {
      const im = this.add.image(640 + (i - 2.5) * 118, 110, `port_${id}`).setScale(0.6).setInteractive({ useHandCursor: true });
      im.on('pointerdown', () => this.show(i));
      this.tabs.push(im);
    });
    panel(this, 235, 420, 410, 490, 0.78);
    panel(this, 1030, 420, 440, 490, 0.78);
    const play = button(this, 640, 618, t('chr.play'), () => { settings.playerClass = FIGHTER_IDS[this.idx]; saveSettings(); this.scene.start('select', { mode: 'casual' }); }, { w: 300, h: 50, size: 22, primary: true });
    const back = button(this, 640, 664, t('common.back'), () => this.scene.start('menu'), { w: 200, h: 34, size: 16 });
    new GridNav(this, [[btnRow(play)], [btnRow(back)]], { back: () => this.scene.start('menu'), start: [0, 0] });
    const k = (e: KeyboardEvent): void => { if (e.key === 'ArrowLeft') this.show(this.idx - 1); else if (e.key === 'ArrowRight') this.show(this.idx + 1); };
    window.addEventListener('keydown', k);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', k));
    fit(text(this, 640, 708, t('chr.hint'), 13, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1), 1100);
    this.show(this.idx);
  }

  private show(i: number): void {
    const n = FIGHTER_IDS.length;
    this.idx = ((i % n) + n) % n;
    const id = FIGHTER_IDS[this.idx], cc = CLASS_COL[id];
    audio.play('click');
    this.frame.clear(); this.frame.lineStyle(3, cc.main, 1); this.frame.strokeRoundedRect(640 + (this.idx - 2.5) * 118 - 33, 110 - 33, 66, 66, 8);
    this.tabs.forEach((im, j) => im.setAlpha(j === this.idx ? 1 : 0.55));
    this.pn?.destroy(); this.view?.destroy(); this.view = null;
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.dyn.push(o); return o; };
    this.pn = classPanel(this, 1030, 215, id, { showKeys: true });
    add(this.add.image(640, 380, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(cc.main).setAlpha(0.45).setScale(4).setDepth(-1));
    add(text(this, 640, 545, className(id).toUpperCase(), 30, cc.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 6 }).setOrigin(0.5));
    add(fit(text(this, 640, 578, tk(`cls.${id}.tag`), 16, '#e9d6a6', { fontStyle: 'italic' }).setOrigin(0.5), 320));
    // texto lateral: estilo, fortalezas, debilidades y consejos
    let y = 205;
    const para = (s: string, col: string, size = 13): void => { const o = add(text(this, 55, y, s, size, col, { wordWrap: { width: 360 }, lineSpacing: 3 })); y += o.height + 10; };
    para(tk(`cls.${id}.style`), '#f4ead6');
    for (const k of ['s1', 's2']) para('+ ' + tk(`cls.${id}.${k}`), '#a8e8a0');
    for (const k of ['w1', 'w2']) para('− ' + tk(`cls.${id}.${k}`), '#f0a090');
    for (const k of ['tip1', 'tip2']) para(`${t('cp.tip')}: ${tk(`cls.${id}.${k}`)}`, '#d8c9a2', 12);
    const my = ++this.tok;
    void ensurePacks(this, [id]).catch(() => false).then(() => {
      if (!this.sys.isActive() || my !== this.tok) return;
      const v = createSkin(this, id, 0); v.setPreviewScale(1.35); this.view = v;
    });
  }
  override update(_t: number, dtMs: number): void { this.view?.update(idleState(640, 500, Math.PI / 2 + 0.5), Math.min(0.05, dtMs / 1000), false); }
}
