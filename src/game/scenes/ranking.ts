import Phaser from 'phaser';
import { ARENA_IDS, ClassId, Difficulty, FIGHTER_IDS } from '../../sim/config';
import { profile, progress } from '../settings';
import { button, fit, panel, text, CLASS_COL } from '../ui';
import { screen } from '../screen';
import { bar, rankBadge, scrollArea } from '../widgets';
import { t, tk } from '../../i18n';
import { arenaName, className, diffName, rankLabel } from '../../i18n/game';
import { fmtDate, fmtDuration } from '../../i18n/meta';
import { RANKS, rankInfo } from '../../meta/ranks';
import { masteryInfo } from '../../meta/xp';

type Tab = 'ranks' | 'history' | 'classes' | 'records';
const TABS: Tab[] = ['ranks', 'history', 'classes', 'records'];
const HISTORY_MAX = 100;
const pct = (n: number, d: number): string => (d > 0 ? `${Math.round((100 * n) / d)} %` : '—');

/** Clasificación LOCAL contra la IA: rangos, historial filtrable, rendimiento por personaje y récords. No hay jugadores ni posiciones mundiales. */
export class RankingScene extends Phaser.Scene {
  private tab: Tab = 'ranks';
  private fMode: 'all' | 'casual' | 'ranked' = 'all';
  private fClass: 'all' | ClassId = 'all';
  constructor() { super('ranking'); }
  init(d: { tab?: Tab; mode?: 'all' | 'casual' | 'ranked'; cls?: 'all' | ClassId }): void { this.tab = d?.tab ?? 'ranks'; this.fMode = d?.mode ?? 'all'; this.fClass = d?.cls ?? 'all'; }

  create(): void {
    screen(this, t('rk.title'));
    fit(text(this, 640, 84, t('rk.localNote'), 12, '#e9c870', { align: 'center' }).setOrigin(0.5, 0.5), 1180);
    TABS.forEach((k, i) => {
      const b = button(this, 400 + i * 160, 118, t(`rk.tab.${k}` as 'rk.tab.ranks'), () => this.scene.restart({ tab: k }), { w: 152, h: 34, size: 13, primary: k === this.tab });
      b.setSelected(k === this.tab);
    });
    panel(this, 640, 410, 1180, 520, 0.8);
    if (this.tab === 'ranks') this.ranks(); else if (this.tab === 'history') this.history(); else if (this.tab === 'classes') this.classes(); else this.records();
  }

  private ranks(): void {
    const ri = rankInfo(profile.points);
    rankBadge(this, 150, 235, 110, profile.points);
    text(this, 230, 190, t('rk.current'), 12, '#c8b890');
    fit(text(this, 230, 206, rankLabel(ri.rank.id, ri.division).toUpperCase(), 28, ri.rank.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }), 330);
    text(this, 230, 246, t('rk.pts', { n: profile.points }), 20, '#fff6df', { fontStyle: 'bold' });
    bar(this, 230, 280, 330, 12, ri.rank.color, ri.frac);
    fit(text(this, 230, 300, t('pf.bestRank', { rank: rankLabel(rankInfo(profile.bestPoints).rank.id, rankInfo(profile.bestPoints).division), n: profile.bestPoints }), 12, '#c8b890'), 340);
    fit(text(this, 60, 340, t('rk.rankedRec', { p: profile.rankedPlayed, w: profile.rankedPlayed ? Math.round((100 * profile.rankedWins) / profile.rankedPlayed) : 0 }), 13, '#e9d6a6'), 520);
    text(this, 60, 376, t('rk.explainTitle'), 13, '#d9b45a', { fontStyle: 'bold' });
    text(this, 60, 398, t('rk.explain'), 12, '#f4ead6', { wordWrap: { width: 520 }, lineSpacing: 4 });
    // escalera de rangos
    RANKS.forEach((r, i) => {
      const k = RANKS.length - 1 - i, y = 196 + i * 66;
      const cur = r.id === ri.rank.id;
      const g = this.add.graphics();
      g.fillStyle(cur ? 0x4a3a14 : 0x1c140c, 0.95); g.fillRoundedRect(640, y - 28, 500, 60, 8); g.lineStyle(cur ? 3 : 1, cur ? 0xffffff : 0x4a3a28, 1); g.strokeRoundedRect(640, y - 28, 500, 60, 8);
      this.add.image(680, y + 2, `rank_${r.id}`).setDisplaySize(52, 52);
      fit(text(this, 722, y - 10, tk(`rank.${r.id}`).toUpperCase(), 17, r.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 3 }), 250);
      const nxt = RANKS[k >= 0 ? RANKS.length - 1 - i + 1 : 0];
      void nxt;
      const hi = RANKS[RANKS.indexOf(r) + 1];
      fit(text(this, 722, y + 12, hi ? t('rk.range', { a: r.min, b: hi.min - 1 }) : t('rk.rangeLast', { a: r.min }), 13, '#c8b890'), 250);
      if (cur) text(this, 1126, y + 2, t('rk.youAreHere'), 14, '#ffe36a', { fontStyle: 'bold' }).setOrigin(1, 0.5);
    });
    void ARENA_IDS;
  }

  private history(): void {
    const modes = ['all', 'casual', 'ranked'] as const, classes = ['all', ...FIGHTER_IDS] as const;
    const nextMode = modes[(modes.indexOf(this.fMode) + 1) % modes.length], nextClass = classes[(classes.indexOf(this.fClass as never) + 1) % classes.length];
    const lab = (m: string): string => (m === 'all' ? t('rk.h.all') : tk(`mode.${m}`));
    button(this, 310, 172, `${t('rk.h.mode')}: ${lab(this.fMode)}`, () => this.scene.restart({ tab: 'history', mode: nextMode, cls: this.fClass }), { w: 300, h: 34, size: 14 });
    button(this, 640, 172, `${t('rk.h.char')}: ${this.fClass === 'all' ? t('rk.h.all') : className(this.fClass)}`, () => this.scene.restart({ tab: 'history', mode: this.fMode, cls: nextClass }), { w: 300, h: 34, size: 14 });
    const list = profile.history.filter(h => (this.fMode === 'all' || (this.fMode === 'ranked') === h.ranked) && (this.fClass === 'all' || h.player === this.fClass)).slice().reverse();
    if (!list.length) text(this, 640, 330, t('rk.h.empty'), 16, '#c8b890').setOrigin(0.5);
    const sc = scrollArea(this, 70, 200, 1140, 380);
    const RH = 40;
    list.forEach((h, i) => {
      const y = i * RH;
      const col = h.result === 'W' ? '#8ff090' : h.result === 'L' ? '#ff9a8a' : '#dfe6ee';
      const row: Phaser.GameObjects.GameObject[] = [];
      if (i % 2 === 0) row.push(this.add.rectangle(570, y + 18, 1130, 36, 0xffffff, 0.05));
      row.push(text(this, 8, y + 18, fmtDate(h.t), 13, '#c8b890').setOrigin(0, 0.5));
      row.push(fit(text(this, 150, y + 18, t('rk.h.vs', { a: className(h.player), b: className(h.rival) }), 14, '#fff6df', { fontStyle: 'bold' }).setOrigin(0, 0.5), 250));
      row.push(fit(text(this, 410, y + 18, h.arena ? arenaName(h.arena) : '—', 12, '#c8b890').setOrigin(0, 0.5), 170));
      row.push(fit(text(this, 590, y + 18, `${tk(`mode.${h.ranked ? 'ranked' : 'casual'}`)} · ${diffName(h.diff as Difficulty)}`, 12, '#c8b890').setOrigin(0, 0.5), 200));
      row.push(text(this, 810, y + 18, tk(`result.${h.result}`), 14, col, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      row.push(text(this, 930, y + 18, fmtDuration(h.time), 13, '#c8b890').setOrigin(0, 0.5));
      if (h.ranked) { const d = h.after - h.before; row.push(text(this, 1120, y + 18, `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}`, 15, d > 0 ? '#8ff090' : d < 0 ? '#ff9a8a' : '#dfe6ee', { fontStyle: 'bold' }).setOrigin(1, 0.5)); }
      sc.content.add(row);
    });
    sc.setHeight(list.length * RH + 8);
    fit(text(this, 640, 596, t('rk.h.cap', { n: HISTORY_MAX }), 12, '#8a7a5c').setOrigin(0.5), 1100);
  }

  private classes(): void {
    FIGHTER_IDS.forEach((id, i) => {
      const y = 190 + i * 62, r = profile.byClass[id], cc = CLASS_COL[id], m = masteryInfo(progress.mastery[id].xp);
      this.add.image(110, y + 8, `port_${id}`).setScale(0.5);
      fit(text(this, 160, y - 8, className(id).toUpperCase(), 17, cc.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 3 }), 190);
      text(this, 160, y + 14, t('cp.mastery', { n: m.level }), 12, '#c8e0ff');
      bar(this, 380, y - 6, 300, 12, cc.main, r.played ? r.wins / r.played : 0);
      fit(text(this, 700, y, r.played ? t('rk.c.winrate', { w: Math.round((100 * r.wins) / r.played), n: r.played }) : t('cp.noGames'), 14, '#fff6df', { fontStyle: 'bold' }).setOrigin(0, 0.5), 190);
      fit(text(this, 900, y, t('rk.c.dmg', { n: Math.round(r.damage) }), 12, '#c8b890').setOrigin(0, 0.5), 170);
      fit(text(this, 1080, y, t('rk.c.streak', { n: progress.mastery[id].bestStreak }), 12, '#c8b890').setOrigin(0, 0.5), 140);
    });
  }

  private records(): void {
    const p = profile;
    const L: [string, string][] = [
      [t('rk.rec.points'), String(p.bestPoints)],
      [t('rk.rec.fastest'), p.fastestWin > 0 ? fmtDuration(p.fastestWin) : '—'],
      [t('rk.rec.dmg'), String(Math.round(p.damageDealt))], [t('rk.rec.taken'), String(Math.round(p.damageTaken))],
      [t('rk.rec.int'), String(p.interrupts)], [t('rk.rec.dodges'), String(p.dodges)],
      [t('rk.rec.acc'), pct(p.projHit, p.projFired)], [t('rk.rec.melee'), pct(p.meleeHit, p.meleeThrown)],
      [t('pf.bestStreak'), String(p.bestStreak)],
    ];
    L.forEach((l, i) => {
      const y = 190 + i * 34;
      if (i % 2 === 0) this.add.rectangle(360, y, 560, 30, 0xffffff, 0.05);
      fit(text(this, 100, y, l[0], 15, '#f4ead6').setOrigin(0, 0.5), 340);
      fit(text(this, 630, y, l[1], 16, '#fff', { fontStyle: 'bold' }).setOrigin(1, 0.5), 150);
    });
    text(this, 760, 176, t('rk.rec.diff'), 13, '#d9b45a', { fontStyle: 'bold' });
    (['easy', 'normal', 'hard'] as const).forEach((d, i) => { fit(text(this, 760, 204 + i * 28, `${diffName(d)}: ${p.byDifficulty[d].wins} / ${p.byDifficulty[d].played}`, 14, '#f4ead6'), 400); });
    text(this, 760, 310, t('rk.rec.arena'), 13, '#d9b45a', { fontStyle: 'bold' });
    ARENA_IDS.forEach((a, i) => { fit(text(this, 760, 338 + i * 28, `${arenaName(a)}: ${p.byArena[a].wins} / ${p.byArena[a].played}`, 14, '#f4ead6'), 400); });
  }
}
