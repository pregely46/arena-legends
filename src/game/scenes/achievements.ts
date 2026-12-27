import Phaser from 'phaser';
import { profile, progress } from '../settings';
import { button, fit, panel, text } from '../ui';
import { screen } from '../screen';
import { bar, glyph, scrollArea } from '../widgets';
import { t } from '../../i18n';
import { achDesc, achName, fmtDate } from '../../i18n/meta';
import { ACHIEVEMENTS } from '../../meta/achievements';

type Filter = 'all' | 'done' | 'todo';
/** Logros permanentes: icono, descripción, progreso real, fecha y recompensa. */
export class AchievementsScene extends Phaser.Scene {
  private filter: Filter = 'all';
  constructor() { super('achievements'); }
  init(d: { filter?: Filter }): void { this.filter = d?.filter ?? 'all'; }
  create(): void {
    screen(this, t('acs.title'), undefined, 'dim', 'bg_hall_dim');
    const done = ACHIEVEMENTS.filter(a => progress.ach[a.id]).length;
    text(this, 640, 92, t('acs.count', { a: done, b: ACHIEVEMENTS.length }), 16, '#e9d6a6', { fontStyle: 'bold' }).setOrigin(0.5);
    (['all', 'done', 'todo'] as const).forEach((f, i) => {
      const b = button(this, 450 + i * 190, 130, t(`acs.f.${f}` as 'acs.f.all'), () => this.scene.restart({ filter: f }), { w: 180, h: 34, size: 13, primary: f === this.filter });
      b.setSelected(f === this.filter);
    });
    panel(this, 640, 400, 1160, 500, 0.8);
    const list = ACHIEVEMENTS.filter(a => (this.filter === 'all' ? true : this.filter === 'done' ? !!progress.ach[a.id] : !progress.ach[a.id]))
      .sort((a, b) => (progress.ach[b.id] ? 1 : 0) - (progress.ach[a.id] ? 1 : 0) || (progress.ach[b.id] ?? 0) - (progress.ach[a.id] ?? 0));
    const sc = scrollArea(this, 70, 158, 1140, 484);
    const COLS = 2, W = 560, H = 96;
    list.forEach((a, i) => {
      const x = (i % COLS) * (W + 20) + 10, y = Math.floor(i / COLS) * (H + 8) + 6;
      const got = progress.ach[a.id], val = Math.min(a.target, Math.max(0, Math.floor(a.value({ profile, progress }))));
      const g = this.add.graphics();
      g.fillStyle(got ? 0x2a2210 : 0x1a1410, 0.95); g.fillRoundedRect(x, y, W, H, 10); g.lineStyle(2, got ? 0xffd25a : 0x4a3a28, 1); g.strokeRoundedRect(x, y, W, H, 10);
      const ic = glyph(this, x + 40, y + 48, got ? a.icon : 'lock', 44, got ? 0xffd25a : 0x6a5a48);
      const nm = fit(text(this, x + 82, y + 12, achName(a.id), 17, got ? '#fff6df' : '#a89878', { fontStyle: 'bold' }), 380);
      const ds = text(this, x + 82, y + 36, achDesc(a.id), 12, got ? '#d8c9a2' : '#8a7a64', { wordWrap: { width: 380 } });
      const rw = text(this, x + W - 14, y + 14, t('acs.reward', { n: a.xp }), 13, got ? '#9cd8ff' : '#6a7a8a', { fontStyle: 'bold' }).setOrigin(1, 0);
      const objs: Phaser.GameObjects.GameObject[] = [g, ic, nm, ds, rw];
      if (got) objs.push(text(this, x + W - 14, y + H - 12, t('acs.date', { d: fmtDate(got) }), 11, '#c8b890').setOrigin(1, 1));
      else if (a.target > 1) { const b = bar(this, x + 82, y + H - 20, 300, 8, 0xd9b45a, val / a.target); objs.push(b.g, text(this, x + 392, y + H - 16, `${val} / ${a.target}`, 12, '#c8b890').setOrigin(0, 0.5)); }
      sc.content.add(objs);
    });
    sc.setHeight(Math.ceil(list.length / COLS) * (H + 8) + 8);
  }
}
