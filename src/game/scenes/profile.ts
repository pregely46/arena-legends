import Phaser from 'phaser';
import { FIGHTER_IDS } from '../../sim/config';
import { profile, progress, saveProgressNow, setPlayerName } from '../settings';
import { button, fit, panel, text } from '../ui';
import { screen } from '../screen';
import { avatar, bar, glyph, rankBadge, toast } from '../widgets';
import { audio } from '../audio';
import { t, tk } from '../../i18n';
import { className, rankLabel } from '../../i18n/game';
import { cosName, fmtDate, fmtDuration, unlockText } from '../../i18n/meta';
import { rankInfo, RANKS } from '../../meta/ranks';
import { levelInfo } from '../../meta/xp';
import { COSMETICS, COS_BY_ID, CosKind } from '../../meta/cosmetics';
import { ACHIEVEMENTS } from '../../meta/achievements';
import { equip, markSeen } from '../../meta/progress';
import { hexPoints } from '../ui';

const KINDS: CosKind[] = ['avatar', 'frame', 'title', 'badge', 'ring', 'tone', 'fx'];
type Tab = 'summary' | 'custom';
/** Perfil local: identidad, nivel, rango, estadísticas y personalización con cosméticos desbloqueados. */
export class ProfileScene extends Phaser.Scene {
  private tab: Tab = 'summary';
  private kind: CosKind = 'avatar';
  constructor() { super('profile'); }
  init(d: { tab?: Tab; kind?: CosKind }): void { this.tab = d?.tab ?? 'summary'; this.kind = d?.kind ?? 'avatar'; }

  create(): void {
    screen(this, t('pf.title'), undefined, 'dim', 'bg_hall_dim');
    (['summary', 'custom'] as const).forEach((k, i) => {
      const b = button(this, 540 + i * 200, 100, t(`pf.tab.${k}` as 'pf.tab.summary'), () => this.scene.restart({ tab: k }), { w: 190, h: 36, size: 14, primary: k === this.tab });
      b.setSelected(k === this.tab);
    });
    button(this, 1090, 100, t('acc.title'), () => this.scene.start('account'), { w: 250, h: 36, size: 14 });
    if (this.tab === 'summary') this.summary(); else this.custom();
  }

  private identity(cx: number, y0: number): void {
    const lv = levelInfo(progress.xp), ri = rankInfo(profile.points);
    avatar(this, cx - 160, y0 + 70, 120, progress.equipped.avatar, progress.equipped.frame);
    const nm = fit(text(this, cx - 80, y0 + 30, progress.name || t('profile.defaultName'), 28, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }), 250).setInteractive({ useHandCursor: true });
    nm.on('pointerup', () => {
      const v = window.prompt(t('set.name.prompt'), progress.name || '');
      if (v !== null) { setPlayerName(v); this.scene.restart({ tab: this.tab, kind: this.kind }); }
    });
    fit(text(this, cx - 80, y0 + 66, cosName(progress.equipped.title), 16, '#e9c870', { fontStyle: 'italic' }), 250);
    const bd = COS_BY_ID[progress.equipped.badge];
    if (bd?.art.glyph) glyph(this, cx + 150, y0 + 46, bd.art.glyph, 34, bd.art.c1 ?? 0xffffff);
    fit(text(this, cx - 80, y0 + 94, t('pf.editName'), 11, '#8a7a5c'), 250);
    text(this, cx - 220, y0 + 150, t('lvl.short', { n: lv.level }), 20, '#c8e0ff', { fontStyle: 'bold' });
    text(this, cx + 220, y0 + 154, lv.maxed ? t('lvl.max') : `${lv.into} / ${lv.need} XP`, 13, '#b8c8d8').setOrigin(1, 0.5);
    bar(this, cx - 220, y0 + 176, 440, 14, 0x4aa8ff, lv.frac);
    fit(text(this, cx, y0 + 206, t('pf.xpTotal', { n: lv.total }), 12, '#8a9ab0').setOrigin(0.5), 440);
    rankBadge(this, cx - 150, y0 + 290, 96, profile.points);
    fit(text(this, cx - 80, y0 + 262, rankLabel(ri.rank.id, ri.division).toUpperCase(), 26, ri.rank.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }), 280);
    text(this, cx - 80, y0 + 296, t('rk.pts', { n: profile.points }), 18, '#fff6df', { fontStyle: 'bold' });
    const bi = rankInfo(profile.bestPoints);
    fit(text(this, cx - 80, y0 + 324, t('pf.bestRank', { rank: rankLabel(bi.rank.id, bi.division), n: profile.bestPoints }), 13, '#c8b890'), 290);
    bar(this, cx - 220, y0 + 360, 440, 12, ri.rank.color, ri.frac);
  }

  private summary(): void {
    panel(this, 330, 400, 560, 500, 0.82);
    this.identity(330, 170);
    panel(this, 950, 400, 600, 500, 0.82);
    const p = profile;
    const fav = FIGHTER_IDS.slice().sort((a, b) => p.byClass[b].played - p.byClass[a].played)[0];
    const favOk = p.byClass[fav].played > 0;
    const lines: [string, string][] = [
      [t('pf.played'), String(p.played)], [t('pf.wins'), String(p.wins)], [t('pf.losses'), String(p.losses)], [t('pf.draws'), String(p.draws)],
      [t('pf.winrate'), p.played ? `${Math.round((100 * p.wins) / p.played)} %` : t('pf.none')],
      [t('pf.streak'), String(p.streak)], [t('pf.bestStreak'), String(p.bestStreak)],
      [t('pf.fav'), favOk ? className(fav) : t('pf.none')],
      [t('pf.time'), p.totalTime > 0 ? fmtDuration(p.totalTime) : t('pf.none')],
      [t('pf.since'), p.firstPlayed ? fmtDate(p.firstPlayed) : t('pf.none')],
      [t('pf.ach'), `${ACHIEVEMENTS.filter(a => progress.ach[a.id]).length} / ${ACHIEVEMENTS.length}`],
      [t('pf.chDone'), String(progress.counters.challenges ?? 0)],
    ];
    lines.forEach((l, i) => {
      const y = 190 + i * 33;
      if (i % 2 === 0) this.add.rectangle(950, y, 570, 30, 0xffffff, 0.05);
      fit(text(this, 680, y, l[0], 15, '#f4ead6').setOrigin(0, 0.5), 300);
      fit(text(this, 1200, y, l[1], 16, '#fff', { fontStyle: 'bold' }).setOrigin(1, 0.5), 250);
    });
    fit(text(this, 950, 612, t('pf.local'), 12, '#8a7a5c', { align: 'center' }).setOrigin(0.5), 560);
  }

  private custom(): void {
    KINDS.forEach((k, i) => {
      const b = button(this, 160 + i * 160, 152, t(`cosk.${k}` as 'cosk.avatar'), () => this.scene.restart({ tab: 'custom', kind: k }), { w: 150, h: 34, size: 13, primary: k === this.kind });
      b.setSelected(k === this.kind);
    });
    panel(this, 640, 400, 1160, 340, 0.8);
    const list = COSMETICS.filter(c => c.kind === this.kind);
    const cell = 112, perRow = 9, x0 = 640 - ((Math.min(perRow, list.length) - 1) * cell) / 2;
    const info = text(this, 640, 596, '', 15, '#ffe9a0', { fontStyle: 'bold', align: 'center', wordWrap: { width: 1100 } }).setOrigin(0.5, 0);
    const sel = (id: string): void => {
      const c = COS_BY_ID[id], own = progress.owned.includes(id);
      info.setText(`${cosName(id)}  ·  ${own ? (progress.equipped[c.kind] === id ? t('pf.equipped') : '') : t('pf.locked') + ': ' + unlockText(c.unlock)}`.replace(/  ·  $/, ''));
    };
    list.forEach((c, i) => {
      const x = x0 + (i % perRow) * cell, y = 300 + Math.floor(i / perRow) * 124;
      const own = progress.owned.includes(c.id), eq = progress.equipped[this.kind] === c.id;
      const g = this.add.graphics();
      g.fillStyle(eq ? 0x4a3a14 : 0x2a1c12, 0.95); g.fillRoundedRect(x - 50, y - 50, 100, 112, 10);
      g.lineStyle(eq ? 4 : 2, eq ? 0xffffff : own ? 0xd9b45a : 0x4a3a28, 1); g.strokeRoundedRect(x - 50, y - 50, 100, 112, 10);
      const art = this.preview(c.id, x, y - 6);
      if (!own) { art.forEach(a => (a as unknown as { setAlpha(v: number): void }).setAlpha(0.35)); glyph(this, x, y - 6, 'lock', 30, 0xffffff); }
      fit(text(this, x, y + 44, cosName(c.id), 11, own ? '#fff6df' : '#8a7a64').setOrigin(0.5), 94);
      if (own && !progress.seen.includes(c.id)) { this.add.circle(x + 42, y - 42, 7, 0xd04a30).setStrokeStyle(1.5, 0xffffff); }
      const z = this.add.zone(x, y + 6, 100, 112).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => {
        sel(c.id);
        if (!own) { audio.play('deny'); return; }
        if (equip(progress, c.id)) { saveProgressNow(); audio.play('click'); toast(this, `${t('pf.equipped')}: ${cosName(c.id)}`, 'check', 0x8ff090, 560); this.time.delayedCall(250, () => this.scene.restart({ tab: 'custom', kind: this.kind })); }
      });
    });
    // al verlos, los cosméticos de esta categoría dejan de ser «nuevos»
    this.time.delayedCall(1200, () => { markSeen(progress, list.map(c => c.id)); saveProgressNow(); });
    fit(text(this, 640, 640, this.kind === 'tone' ? t('pf.cosTone') : t('pf.cosNote'), 12, '#a89878', { align: 'center' }).setOrigin(0.5, 0), 1100);
    sel(progress.equipped[this.kind]);
  }

  /** Vista previa de un cosmético según su tipo (retrato, marco, título, emblema, aro, tono o efecto). */
  private preview(id: string, x: number, y: number): Phaser.GameObjects.GameObject[] {
    const c = COS_BY_ID[id], out: Phaser.GameObjects.GameObject[] = [];
    switch (c.kind) {
      case 'avatar': out.push(avatar(this, x, y, 68, id, 'fr_plain')); break;
      case 'frame': out.push(avatar(this, x, y, 68, progress.equipped.avatar, id)); break;
      case 'title': out.push(fit(text(this, x, y, cosName(id), 12, '#e9c870', { fontStyle: 'italic', align: 'center', wordWrap: { width: 90 } }).setOrigin(0.5), 90)); break;
      case 'badge': if (c.art.glyph) out.push(glyph(this, x, y, c.art.glyph, 44, c.art.c1 ?? 0xffffff)); else out.push(text(this, x, y, '—', 24, '#8a7a64').setOrigin(0.5)); break;
      case 'ring': {
        const g = this.add.graphics(); const col = 0x4aa8ff;
        g.lineStyle(4, col, 1); g.strokeEllipse(x, y + 4, 62, 30);
        if (id === 'rg_runes') { g.fillStyle(0xbfe0ff, 1); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.fillCircle(x + Math.cos(a) * 31, y + 4 + Math.sin(a) * 15, 3); } }
        if (id === 'rg_embers') { g.fillStyle(0xffa050, 1); for (let i = 0; i < 5; i++) g.fillCircle(x - 24 + i * 12, y - 6 - (i % 2) * 8, 3); }
        if (id === 'rg_crown') { g.fillStyle(0xffd25a, 1); g.fillTriangle(x - 14, y - 6, x - 8, y - 22, x - 2, y - 6); g.fillTriangle(x - 4, y - 6, x, y - 26, x + 4, y - 6); g.fillTriangle(x + 2, y - 6, x + 8, y - 22, x + 14, y - 6); }
        out.push(g); break;
      }
      case 'tone': {
        const g = this.add.graphics(); const col = Phaser.Display.Color.HSVToRGB((c.art.hue ?? 214) / 360, 0.75, 0.95) as Phaser.Types.Display.ColorObject;
        g.fillStyle(Phaser.Display.Color.GetColor(col.r, col.g, col.b), 1); g.fillPoints(hexPoints(x, y, 26), true); g.lineStyle(2, 0xffffff, 0.8); g.strokePoints(hexPoints(x, y, 26), true, true); out.push(g); break;
      }
      case 'fx': {
        const g = this.add.graphics(); g.fillStyle(c.art.c1 ?? 0xffffff, 1); g.fillCircle(x - 10, y - 6, 8); g.fillStyle(c.art.c2 ?? c.art.c1 ?? 0xffffff, 1); g.fillCircle(x + 12, y + 6, 6); out.push(g); break;
      }
    }
    return out;
  }
}
void RANKS; void tk;
