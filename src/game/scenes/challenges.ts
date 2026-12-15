import Phaser from 'phaser';
import { progress } from '../settings';
import { fit, panel, text } from '../ui';
import { screen } from '../screen';
import { bar, glyph } from '../widgets';
import { t } from '../../i18n';
import { challengeText, fmtRemaining } from '../../i18n/meta';
import { challengeTarget, challengeXp, nextReset } from '../../meta/challenges';

/** Desafíos diarios y semanales (locales; se renuevan según el reloj del dispositivo). */
export class ChallengesScene extends Phaser.Scene {
  constructor() { super('challenges'); }
  create(): void {
    screen(this, t('chs.title'));
    const now = Date.now();
    ([['daily', 330, progress.daily], ['weekly', 950, progress.weekly]] as const).forEach(([scope, cx, per]) => {
      panel(this, cx, 350, 590, 450, 0.82);
      text(this, cx, 142, t(scope === 'daily' ? 'chs.daily' : 'chs.weekly'), 22, '#ffe9a0', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
      fit(text(this, cx, 170, t('chs.renews', { t: fmtRemaining(nextReset(scope, now) - now) }), 13, '#c8b890').setOrigin(0.5), 540);
      per.items.forEach((it, i) => {
        const y = 215 + i * 118, tg = challengeTarget(it.id), x0 = cx - 265;
        const g = this.add.graphics();
        g.fillStyle(it.done ? 0x1e3a1e : 0x2a1c12, 0.9); g.fillRoundedRect(x0, y - 10, 530, 104, 10);
        g.lineStyle(2, it.done ? 0x6fd06f : 0xd9b45a, 1); g.strokeRoundedRect(x0, y - 10, 530, 104, 10);
        glyph(this, x0 + 28, y + 28, it.done ? 'check' : 'scroll', 30, it.done ? 0x8ff090 : 0xe9c870);
        fit(text(this, x0 + 60, y + 6, challengeText(it), 17, '#fff6df', { fontStyle: 'bold' }), 450);
        bar(this, x0 + 60, y + 38, 330, 12, it.done ? 0x5ad65c : 0xd9b45a, it.value / tg);
        text(this, x0 + 405, y + 44, it.done ? t('chs.done') : t('chs.progress', { a: Math.min(it.value, tg), b: tg }), 13, it.done ? '#a8e8a0' : '#e9d6a6', { fontStyle: 'bold' }).setOrigin(0, 0.5);
        fit(text(this, x0 + 60, y + 66, t('chs.reward', { n: challengeXp(it.id) }), 13, '#9cd8ff').setOrigin(0, 0.5), 450);
      });
    });
    fit(text(this, 640, 628, t('chs.note'), 13, '#d8c9a2', { align: 'center' }).setOrigin(0.5, 0), 1100);
    text(this, 640, 650, t('chs.clock'), 12, '#a89878', { align: 'center', wordWrap: { width: 1100 } }).setOrigin(0.5, 0);
  }
}
