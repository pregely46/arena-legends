import Phaser from 'phaser';
import { progress } from '../settings';
import { TOK, button, fit, text } from '../ui';
import { GridNav, Row, btnRow } from '../nav';
import { audio } from '../audio';
import { screen } from '../screen';
import { bar, glyph } from '../widgets';
import { t } from '../../i18n';
import { challengeText, fmtRemaining } from '../../i18n/meta';
import { challengeTarget, challengeXp, nextReset } from '../../meta/challenges';

/** Desafíos (v0.10): pestañas HOY / ESTA SEMANA, lista con progreso exacto, recompensa en XP y salida directa a jugar. Locales: contra la IA, reloj del dispositivo. */
export class ChallengesScene extends Phaser.Scene {
  private tab: 'daily' | 'weekly' = 'daily';
  private dyn: Phaser.GameObjects.GameObject[] = [];
  constructor() { super('challenges'); }
  init(d?: { tab?: 'daily' | 'weekly' }): void { this.tab = d?.tab ?? 'daily'; this.dyn = []; }
  create(): void {
    const hd = screen(this, t('lobby.nav.missions'), undefined, 'hall', 'bg_missions');
    // ilustración ambiental: sólo lo que existe en el sistema (progreso de XP); sin cofres ni premios inventados
    const gl = this.add.image(250, 330, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb050).setAlpha(0.3).setScale(5);
    void gl;
    glyph(this, 250, 300, 'scroll', 150, 0xe9c870);
    glyph(this, 250, 470, 'trophy', 64, 0xffd166);
    // pestañas
    const tabs = (['daily', 'weekly'] as const).map((k, i) => {
      const x = 600 + i * 250, g = this.add.graphics();
      const tx = text(this, x, 122, t(k === 'daily' ? 'chs.daily' : 'chs.weekly').toUpperCase(), 22, TOK.cream, { fontStyle: 'bold' }).setOrigin(0.5);
      const z = this.add.zone(x, 122, 250, 44).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => { audio.play('click'); this.tab = k; this.render(); paint(); });
      return { g, tx, x, k };
    });
    const paint = (): void => tabs.forEach(o => { o.g.clear(); const on = o.k === this.tab; o.tx.setColor(on ? TOK.amberLCss : TOK.muted); if (on) { o.g.fillStyle(TOK.amber, 1); o.g.fillRect(o.x - 80, 142, 160, 3); } });
    paint();
    const play = button(this, 860, 600, t('chs.goPlay'), () => this.scene.start('select', { mode: 'casual' }), { w: 460, h: 72, size: 30, primary: true });
    const ach = button(this, 1105, 122, t('chs.achv'), () => this.scene.start('achievements'), { w: 190, h: 38, size: 15 });
    fit(text(this, 860, 658, t('chs.note'), 13, '#d8c9a2', { align: 'center' }).setOrigin(0.5, 0), 760);
    fit(text(this, 860, 678, t('chs.clock'), 12, '#a89878', { align: 'center' }).setOrigin(0.5, 0), 760);
    this.render();
    const sw = (e: KeyboardEvent): void => { if (e.key === 'ArrowLeft') { this.tab = 'daily'; this.render(); paint(); } else if (e.key === 'ArrowRight') { this.tab = 'weekly'; this.render(); paint(); } };
    window.addEventListener('keydown', sw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', sw));
    new GridNav(this, [[hd, btnRow(ach)], [btnRow(play)]] as Row[][], { back: () => this.scene.start('menu'), start: [1, 0] });
  }

  private render(): void {
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.dyn.push(o); return o; };
    const now = Date.now(), per = this.tab === 'daily' ? progress.daily : progress.weekly;
    const done = per.items.filter(i => i.done).length;
    add(fit(text(this, 520, 176, t('chs.renews', { t: fmtRemaining(nextReset(this.tab, now) - now) }), 14, TOK.muted).setOrigin(0, 0.5), 520));
    add(text(this, 1200, 176, t('chs.count', { a: done, b: per.items.length }), 15, done === per.items.length ? '#a8e8a0' : TOK.cream, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    add(this.add.rectangle(860, 198, 680, 1, 0x4a3a2c, 1));
    per.items.forEach((it, i) => {
      const y = 214 + i * 124, tg = challengeTarget(it.id);
      const ic = add(glyph(this, 540, y + 50, it.done ? 'check' : 'medal', 44, it.done ? 0x8ff090 : 0xf5af2e));
      void ic;
      add(fit(text(this, 590, y + 24, challengeText(it), 21, '#f3ebdd', { fontStyle: 'bold' }), 440));
      const b = bar(this, 590, y + 56, 420, 9, it.done ? 0x5ad65c : TOK.amber, it.value / tg); add(b.g);
      add(text(this, 1030, y + 61, it.done ? t('chs.done') : `${Math.min(it.value, tg)}/${tg}`, 14, it.done ? '#a8e8a0' : '#e9d6a6', { fontStyle: 'bold' }).setOrigin(0, 0.5));
      add(text(this, 1200, y + 46, `+${challengeXp(it.id)} XP`, 26, it.done ? '#a8e8a0' : TOK.amberLCss, { fontStyle: 'bold' }).setOrigin(1, 0.5));
      if (it.done) add(text(this, 1200, y + 74, t('chs.claimed'), 12, '#a8e8a0').setOrigin(1, 0.5));
      add(this.add.rectangle(860, y + 106, 680, 1, 0x4a3a2c, 0.8));
    });
  }
}
