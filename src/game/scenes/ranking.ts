import Phaser from 'phaser';
import { hasArt } from '../artpacks';
import { ARENA_IDS, ClassId, Difficulty, FIGHTER_IDS } from '../../sim/config';
import { profile, progress } from '../settings';
import { TOK, button, fit, text, CLASS_COL } from '../ui';
import { GridNav, Row, btnRow } from '../nav';
import { audio } from '../audio';
import { screen } from '../screen';
import { bar, dialog, rankBadge, scrollArea } from '../widgets';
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
    const hd = screen(this, t('lobby.nav.compete'), undefined, 'hall', 'bg_ranking');
    // contexto persistente: esto es la clasificación LOCAL contra la IA (la competición online vive en su propia pantalla)
    const ctx = this.add.graphics(); ctx.fillStyle(0x1d2028, 0.9); ctx.fillRoundedRect(24, 94, 250, 28, 14); ctx.lineStyle(1.5, TOK.amber, 1); ctx.strokeRoundedRect(24, 94, 250, 28, 14);
    fit(text(this, 149, 108, t('rk.scope.local'), 13, TOK.amberLCss, { fontStyle: 'bold' }).setOrigin(0.5), 230);
    TABS.forEach((k, i) => {
      const x = 560 + i * 170, on = k === this.tab;
      const tx = text(this, x, 108, t(`rk.tab.${k}` as 'rk.tab.ranks'), 17, on ? TOK.amberLCss : TOK.muted, { fontStyle: 'bold' }).setOrigin(0.5);
      fit(tx, 160);
      if (on) this.add.rectangle(x, 128, 120, 3, TOK.amber, 1);
      const z = this.add.zone(x, 112, 160, 40).setInteractive({ useHandCursor: true }); z.on('pointerup', () => { audio.play('click'); this.scene.restart({ tab: k }); });
    });
    const sw = (e: KeyboardEvent): void => { const i = TABS.indexOf(this.tab); if (e.key === 'ArrowLeft' && i > 0) this.scene.restart({ tab: TABS[i - 1] }); else if (e.key === 'ArrowRight' && i < TABS.length - 1) this.scene.restart({ tab: TABS[i + 1] }); };
    window.addEventListener('keydown', sw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', sw));
    this.add.rectangle(640, 138, 1240, 1, 0x4a3a2c, 1);
    const play = button(this, 1010, 654, t('rk.playRanked'), () => this.scene.start('select', { mode: 'ranked' }), { w: 420, h: 64, size: 26, primary: true });
    const how = button(this, 190, 654, t('rk.how'), () => dialog(this, { title: t('rk.explainTitle'), msg: t('rk.explain'), yes: t('common.back'), info: true, onYes: () => undefined }), { w: 200, h: 38, size: 15 });
    const onl = button(this, 500, 654, t('rk.online'), () => this.scene.start('account', { tab: 'ranking' }), { w: 360, h: 38, size: 14 });
    fit(text(this, 640, 700, t('rk.localNote'), 11, '#a89878', { align: 'center' }).setOrigin(0.5, 1), 1200);
    new GridNav(this, [[hd, btnRow(how), btnRow(onl), btnRow(play)]] as Row[][], { back: () => this.scene.start('menu'), start: [0, 3] });
    if (this.tab === 'ranks') this.ranks(); else if (this.tab === 'history') this.history(); else if (this.tab === 'classes') this.classes(); else this.records();
  }

  private ranks(): void {
    const ri = rankInfo(profile.points);
    // pedestal con la insignia grande y los puntos de división
    const g = this.add.graphics();
    // con el fondo de arte (trae su propio podio de trofeos) el pedestal dibujado por código sobraría: queda como respaldo del fondo procedural
    if (!hasArt('bg:bg_ranking')) {
      g.fillStyle(0x000000, 0.35); g.fillEllipse(300, 488, 300, 46);
      g.fillGradientStyle(0x6a5654, 0x6a5654, 0x2a1e22, 0x2a1e22, 1); g.fillRoundedRect(180, 440, 240, 52, 8);
      g.fillGradientStyle(0x7a6664, 0x7a6664, 0x3a2a2e, 0x3a2a2e, 1); g.fillRoundedRect(210, 414, 180, 30, 8);
      g.fillStyle(0xa82430, 1); g.fillRect(268, 440, 64, 52);
    }
    this.add.image(300, 290, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(ri.rank.color).setAlpha(0.3).setScale(5.5);
    rankBadge(this, 300, 290, 200, profile.points);
    fit(text(this, 300, 524, rankLabel(ri.rank.id, ri.division).toUpperCase(), 40, ri.rank.css, { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 7 }).setOrigin(0.5), 380);
    text(this, 300, 560, t('rk.pts', { n: profile.points }), 22, '#fff6df', { fontStyle: 'bold' }).setOrigin(0.5);
    const nx = ri.next;
    bar(this, 130, 584, 340, 12, ri.rank.color, ri.frac);
    fit(text(this, 300, 608, nx ? t('menu.nextRank', { rank: rankLabel(RANKS[Math.min(RANKS.length - 1, nx.index)].id, nx.division), n: nx.min - profile.points }) : t('menu.maxRank'), 13, '#e9c870').setOrigin(0.5), 360);
    fit(text(this, 300, 628, `${t('pf.bestRank', { rank: rankLabel(rankInfo(profile.bestPoints).rank.id, rankInfo(profile.bestPoints).division), n: profile.bestPoints })} · ${t('rk.rankedRec', { p: profile.rankedPlayed, w: profile.rankedPlayed ? Math.round((100 * profile.rankedWins) / profile.rankedPlayed) : 0 })}`, 12, '#c8b890').setOrigin(0.5), 420);
    // escalera de rangos (umbrales reales de src/meta/ranks.ts); sólo el rango actual va resaltado
    RANKS.forEach((r, i) => {
      const y = 188 + i * 62, cur = r.id === ri.rank.id;
      const gg = this.add.graphics();
      if (cur) { gg.fillStyle(0x3a2a14, 0.95); gg.fillRoundedRect(560, y - 27, 680, 56, 8); gg.lineStyle(2.5, TOK.amber, 1); gg.strokeRoundedRect(560, y - 27, 680, 56, 8); }
      else { gg.lineStyle(1, 0x4a3a2c, 0.8); gg.lineBetween(560, y + 30, 1240, y + 30); }
      this.add.image(612, y, `rank_${r.id}`).setDisplaySize(50, 50);
      fit(text(this, 664, y - 11, tk(`rank.${r.id}`).toUpperCase(), 19, r.css, { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 3 }), 300);
      const hi = RANKS[RANKS.indexOf(r) + 1];
      fit(text(this, 664, y + 12, hi ? t('rk.range', { a: r.min, b: hi.min - 1 }) : t('rk.rangeLast', { a: r.min }), 14, '#c8b890'), 300);
      if (cur) { const bx = 1160; gg.fillStyle(TOK.amber, 1); gg.fillRoundedRect(bx - 38, y - 14, 76, 28, 14); text(this, bx, y, t('rk.you'), 15, '#2a1704', { fontStyle: 'bold' }).setOrigin(0.5); }
    });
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
