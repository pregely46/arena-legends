import Phaser from 'phaser';
import { audio } from '../audio';
import { Action, keyLabel, progress, saveProgressNow, settings } from '../settings';
import { button, fit, menuBackdrop, panel, text, title } from '../ui';
import { applyViewport } from '../layout';
import { glyph, onKeys } from '../widgets';
import { t } from '../../i18n';
import { Nav, btnRow } from '../nav';

const GLY = ['crown', 'boot', 'bolt', 'trophy'] as const;
/** Tutorial breve (4 páginas), adaptado al dispositivo (táctil o teclado). Se puede omitir y volver a ver desde Configuración. */
export class TutorialScene extends Phaser.Scene {
  private page = 0;
  private from = 'menu';
  constructor() { super('tutorial'); }
  init(d: { from?: string; page?: number }): void { this.from = d?.from ?? 'menu'; this.page = d?.page ?? 0; }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.78, 'dim', 'bg_hall_dim');
    const touch = settings.touch === 'on' || (settings.touch === 'auto' && (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));
    const K = settings.keys, kl = (a: Action): string => keyLabel(K[a]);
    const n = GLY.length, p = this.page;
    const leave = (): void => { progress.tutorialDone = true; saveProgressNow(); this.scene.start(this.from === 'settings' ? 'settings' : 'menu'); };
    fit(title(this, 640, 56, t('tut.title'), 44), 600);
    panel(this, 640, 330, 900, 400, 0.84);
    glyph(this, 640, 170, GLY[p], 70, 0xe9c870);
    fit(text(this, 640, 236, t(`tut.p${p + 1}.t` as 'tut.p1.t'), 28, '#ffe9a0', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }).setOrigin(0.5), 800);
    const body = p === 1 ? (touch ? t('tut.p2.touch') : t('tut.p2.keys', { mv: `${kl('up')} ${kl('left')} ${kl('down')} ${kl('right')}`, b: kl('basic'), l: kl('lock') })) : t(`tut.p${p + 1}.d` as 'tut.p1.d');
    text(this, 640, 280, body, 19, '#f4ead6', { align: 'center', wordWrap: { width: 800 }, lineSpacing: 7 }).setOrigin(0.5, 0);
    text(this, 640, 500, t('tut.page', { a: p + 1, b: n }), 14, '#c8b890').setOrigin(0.5);
    for (let i = 0; i < n; i++) this.add.circle(600 + i * 27, 522, 6, i === p ? 0xffe9a0 : 0x5a4a30).setStrokeStyle(1, 0xd9b45a);
    const btns = [];
    const bPrev = p > 0 ? button(this, 330, 600, t('tut.prev'), () => this.scene.restart({ from: this.from, page: p - 1 }), { w: 220, h: 48, size: 18 }) : null;
    const bSkip = button(this, 640, 600, t('tut.skip'), leave, { w: 220, h: 48, size: 18 });
    const bNext = p < n - 1 ? button(this, 950, 600, t('tut.next'), () => this.scene.restart({ from: this.from, page: p + 1 }), { w: 260, h: 54, size: 22, primary: true }) : button(this, 950, 600, t('tut.done'), leave, { w: 260, h: 54, size: 22, primary: true });
    for (const b of [bPrev, bSkip, bNext]) if (b) btns.push(b);
    new Nav(this, btns.map(btnRow), { axis: 'h', start: btns.length - 1, back: leave });
    onKeys(this, e => { if (e.key === 'Escape') leave(); });
  }
}
