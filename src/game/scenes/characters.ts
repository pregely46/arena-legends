import Phaser from 'phaser';
import { ClassId, FIGHTER_IDS } from '../../sim/config';
import { ensurePacks } from '../spritePacks';
import { audio } from '../audio';
import { CharacterSkin, createSkin } from '../skin';
import { GridNav, Row, btnRow } from '../nav';
import { settings, saveSettings } from '../settings';
import { button, menuBackdrop, panel, text, CLASS_COL, fit } from '../ui';
import { header, wallet } from '../widgets';
import { ensureHero, heroArtImage, heroArtKey, heroData, heroImage, heroMatchesEquipped } from '../heroes';
import { ensureArt } from '../artpacks';
import { idleState } from './menu';
import { applyViewport } from '../layout';
import { classPanel, ClassPanel } from '../classPanel';
import { t, tk } from '../../i18n';
import { className } from '../../i18n/game';

type Playable = Exclude<ClassId, 'dummy'>;
/** Luchadores (v0.10): render grande del luchador, ficha a la derecha, tira de retratos abajo y un único botón de elección. */
export class CharactersScene extends Phaser.Scene {
  private idx = 0;
  private view: CharacterSkin | null = null;
  private pn: ClassPanel | null = null;
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private tok = 0;
  private strip: Phaser.GameObjects.Graphics | null = null;
  private tabs: Phaser.GameObjects.Image[] = [];
  private ret: { scene: string; data?: object } | null = null;
  private tipsOpen = false;
  constructor() { super('characters'); }
  init(d?: { ret?: string; retData?: object }): void {
    this.view = null; this.pn = null; this.dyn = []; this.tabs = []; this.tok = 0; this.tipsOpen = false;
    this.ret = d?.ret ? { scene: d.ret, data: d.retData } : null;
    this.idx = Math.max(0, FIGHTER_IDS.indexOf(settings.playerClass as Playable));
  }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.35, 'armory', 'bg_roster');
    const back = (): void => { this.scene.start(this.ret?.scene ?? 'menu', this.ret?.data); };
    const hd = header(this, t('lobby.nav.fighters'), back);
    wallet(this, 1190, 42, () => this.scene.start('shop', { mode: 'store' }));
    panel(this, 985, 308, 520, 440, 0.8);
    this.strip = this.add.graphics();
    FIGHTER_IDS.forEach((id, i) => {
      const x = 120 + i * 108;
      const im = this.add.image(x, 640, `port_${id}`).setScale(0.62).setInteractive({ useHandCursor: true });
      im.on('pointerdown', () => this.show(i));
      this.tabs.push(im);
      fit(text(this, x, 688, className(id).toUpperCase(), 12, '#f3ebdd', { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 3 }).setOrigin(0.5), 100);
    });
    const choose = button(this, 985, 628, t('chr.choose'), () => this.choose(), { w: 440, h: 70, size: 30, primary: true });
    const tips = button(this, 985, 560, t('chr.tips'), () => this.toggleTips(), { w: 260, h: 36, size: 15 });
    this.add.rectangle(985, 598, 440, 1, 0x4a3a2c, 1);
    new GridNav(this, [[hd.row], [btnRow(tips)], [btnRow(choose)]] as Row[][], { back, start: [2, 0] });
    const k = (e: KeyboardEvent): void => { if (e.key === 'ArrowLeft' && e.shiftKey === false && e.ctrlKey === false) { /* en filas de un elemento ← → cambia de luchador */ this.show(this.idx - 1); } else if (e.key === 'ArrowRight') this.show(this.idx + 1); };
    window.addEventListener('keydown', k);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', k));
    this.show(this.idx);
  }

  private choose(): void {
    settings.playerClass = FIGHTER_IDS[this.idx]; saveSettings(); audio.play('ready');
    // confirma y vuelve al destino previsto; sin destino (acceso antiguo) sigue como antes hacia la selección de partida
    if (this.ret) this.scene.start(this.ret.scene, this.ret.data); else this.scene.start('select', { mode: 'casual' });
  }

  private toggleTips(): void {
    this.tipsOpen = !this.tipsOpen; this.show(this.idx);
  }

  private show(i: number): void {
    const n = FIGHTER_IDS.length;
    this.idx = ((i + n) % n);
    const id = FIGHTER_IDS[this.idx], cc = CLASS_COL[id];
    audio.play('hover');
    this.strip?.clear(); this.strip?.lineStyle(3, 0xffd166, 1); this.strip?.strokeRoundedRect(120 + this.idx * 108 - 36, 640 - 36, 72, 72, 10);
    this.strip?.fillStyle(0xffd166, 1); this.strip?.fillRect(120 + this.idx * 108 - 26, 702, 52, 3);
    this.tabs.forEach((im, j) => im.setAlpha(j === this.idx ? 1 : 0.6).setScale(j === this.idx ? 0.7 : 0.62));
    this.pn?.destroy(); this.view?.destroy(); this.view = null;
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.dyn.push(o); return o; };
    this.pn = classPanel(this, 985, 120, id, { showKeys: true });
    add(this.add.image(360, 330, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(cc.main).setAlpha(0.28).setScale(5.6).setDepth(-1));
    add(this.add.ellipse(360, 566, 280, 50, 0x000000, 0.45));
    const my = ++this.tok;
    // ilustración de arte (clásico o apariencia equipada) → render anterior → sprite vivo con el equipo real (ver heroes.ts)
    const live = (): void => {
      if (!!heroData(id) && heroMatchesEquipped(id)) {
        void ensureHero(this, id).then(ok => { if (!ok || !this.sys.isActive() || my !== this.tok) return; const im = heroImage(this, id, 360, 566, 430); if (im) add(im); });
      } else {
        void ensurePacks(this, [id]).catch(() => false).then(() => {
          if (!this.sys.isActive() || my !== this.tok) return;
          const v = createSkin(this, id, 0); v.setPreviewScale(2.1); this.view = v;
        });
      }
    };
    const artKey = heroArtKey(id);
    if (artKey) {
      void ensureArt(this, artKey).then(ok => {
        if (!this.sys.isActive() || my !== this.tok) return;
        const im = ok ? heroArtImage(this, artKey, 360, 566, 500) : null;
        if (!im) { live(); return; }
        add(im); im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 200 });
      });
    } else live();
    add(fit(text(this, 360, 604, tk(`cls.${id}.tag`), 16, '#e9d6a6', { fontStyle: 'italic', stroke: '#0a0608', strokeThickness: 3 }).setOrigin(0.5), 360));
    if (this.tipsOpen) {
      const g = add(this.add.graphics().setDepth(20)); g.fillStyle(0x0a0608, 0.9); g.fillRoundedRect(30, 110, 420, 400, 12); g.lineStyle(1.5, 0xf5af2e, 1); g.strokeRoundedRect(30, 110, 420, 400, 12);
      let y = 128;
      const para = (s: string, col: string, size = 14): void => { const o = add(text(this, 48, y, s, size, col, { wordWrap: { width: 384 }, lineSpacing: 3 }).setDepth(21)); y += o.height + 10; };
      para(tk(`cls.${id}.style`), '#f4ead6');
      for (const k of ['s1', 's2']) para('+ ' + tk(`cls.${id}.${k}`), '#a8e8a0');
      for (const k of ['w1', 'w2']) para('− ' + tk(`cls.${id}.${k}`), '#f0a090');
      for (const k of ['tip1', 'tip2']) para(`${t('cp.tip')}: ${tk(`cls.${id}.${k}`)}`, '#d8c9a2', 13);
    }
  }
  override update(_t: number, dtMs: number): void { this.view?.update(idleState(360, 540, Math.PI / 2 + 0.5), Math.min(0.05, dtMs / 1000), false); }
}
