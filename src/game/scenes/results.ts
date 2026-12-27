import Phaser from 'phaser';
import { audio } from '../audio';
import { Stats } from '../../sim/match';
import { FightData } from './fight';
import { Nav, btnRow } from '../nav';
import { CLASS_COL, button, fit, menuBackdrop, panel, text, title } from '../ui';
import { applyViewport } from '../layout';
import { profile, progress } from '../settings';
import { Report } from '../../meta/progress';
import { MatchSummary } from '../../meta/types';
import { RANKS, rankInfo, recommendedDiff } from '../../meta/ranks';
import { COS_BY_ID } from '../../meta/cosmetics';
import { t, tk } from '../../i18n';
import { className, rankLabel } from '../../i18n/game';
import { achName, challengeText, cosName, fmtDuration } from '../../i18n/meta';
import { CHALLENGE_BY_ID } from '../../meta/challenges';
import { bar, glyph, rankBadge } from '../widgets';
import { levelInfo } from '../../meta/xp';
import { celebrate, CelebStyle } from '../celebrate';
import { lookPortraitKey } from '../lookArt';
import type { MatchGain } from '../settings';
import { itemName } from '../../i18n/shop';

export interface ResultData { data: FightData; winner: number; reason: string; time: number; hp: [number, number]; stats: [Stats, Stats]; report: Report | null; summary: MatchSummary | null }

/** Observaciones que salen sólo de las cifras reales de la partida (nada inventado). Devuelven claves + parámetros para traducirlas. */
export function observations(a: Stats, b: Stats, d: { winner: number; time: number }): string[] {
  const out: string[] = [];
  const pct = (n: number, den: number): number => Math.round((n / den) * 100);
  if (a.projFired >= 3) out.push(t('res.obs.proj', { h: a.projHit, f: a.projFired, p: pct(a.projHit, a.projFired) }));
  if (a.meleeThrown >= 4) out.push(t('res.obs.melee', { h: a.meleeHit, f: a.meleeThrown, p: pct(a.meleeHit, a.meleeThrown) }));
  if (a.interrupts > 0) out.push(t('res.obs.int', { n: a.interrupts }));
  if (b.interrupts > 0) out.push(t('res.obs.intTaken', { n: b.interrupts }));
  if (a.blocked > 0) out.push(t('res.obs.blocked', { n: Math.round(a.blocked) }));
  if (b.blocked > 0 && out.length < 4) out.push(t('res.obs.foeBlocked', { n: Math.round(b.blocked) }));
  const used = Object.values(a.abilitiesUsed).reduce((s, n) => s + (n ?? 0), 0);
  if (used === 0 && d.time > 20) out.push(t('res.obs.noAbil'));
  return out.slice(0, 4);
}

const SIGN = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '±');

export class ResultsScene extends Phaser.Scene {
  private skipFns: (() => void)[] = [];
  private skipped = false;
  constructor() { super('results'); }

  create(d: ResultData): void {
    this.skipFns = []; this.skipped = false;
    applyViewport(this);
    this.time.delayedCall(2800, () => audio.music('menu')); // la música del menú vuelve con fundido después del jingle de victoria/derrota
    this.input.setDefaultCursor('default');
    const win = d.winner === 0, draw = d.winner === -1, rep = d.report, ab = d.reason === 'abandon';
    menuBackdrop(this, 0.74, 'hall', win ? 'bg_results_win' : 'bg_results_lose');
    const head = ab ? t('res.abandon') : draw ? t('res.draw') : win ? t('res.victory') : t('res.defeat');
    // efecto de victoria equipado (cosmético, sin efecto en el juego); se omite con «efectos reducidos»
    if (win && !ab) {
      const art = COS_BY_ID[progress.equipped.fx]?.art ?? {};
      celebrate(this, art.style as CelebStyle | undefined, art.c1 ?? 0xffe08a, art.c2 ?? art.c1 ?? 0xffe08a, { x: 140, y: 112, w: 1000, h: 520 });
    }
    // banner de resultado: franja con el color del resultado y los retratos de ambos luchadores (el ganador, resaltado)
    const tone = draw ? 0x8aa0b8 : win ? 0xd9b45a : 0xc0392b;
    const band = this.add.graphics().setDepth(-20);
    band.fillGradientStyle(tone, tone, tone, tone, 0, 0.5, 0.5, 0); band.fillRect(-300, 34, 2700, 88);
    band.fillStyle(tone, 0.9); band.fillRect(-300, 33, 2700, 2); band.fillRect(-300, 121, 2700, 2);
    const ids = [d.data.player, d.data.rival] as const;
    ([[ids[0], 330, win], [ids[1], 950, !win && !draw]] as const).forEach(([cls, px, isWinner]) => {
      if (isWinner) {
        const gl = this.add.image(px, 78, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(1.7).setAlpha(0.55).setTint(CLASS_COL[cls].main);
        this.tweens.add({ targets: gl, alpha: { from: 0.25, to: 0.6 }, duration: 900, yoyo: true, repeat: -1 });
      }
      const lk = d.data.looks?.[px < 640 ? 0 : 1], lkey = lk ? lookPortraitKey(lk) : '';
      const pi = this.add.image(px, 78, lkey && this.textures.exists(lkey) ? lkey : `port_${cls}`).setScale(isWinner ? 0.95 : 0.78);
      if (!isWinner && !draw) pi.setTint(0x777777);
      if (isWinner) this.tweens.add({ targets: pi, scale: { from: 0.7, to: 0.95 }, duration: 420, ease: 'Back.easeOut' });
    });
    const hd = fit(title(this, 640, 70, head, 78), 520);
    hd.setColor(draw ? '#dfe6ee' : win ? '#f6d98a' : '#ff8a7a');
    this.tweens.add({ targets: hd, scale: { from: 1.6, to: 1 }, alpha: { from: 0, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    const why = ab ? t('res.why.abandon') : d.reason === 'ko' ? t('res.why.ko') : d.reason === 'time' ? t('res.why.time') : d.reason === 'double-ko' ? t('res.why.doubleKo') : t('res.why.tie');
    const nameWin = className(win ? d.data.player : d.data.rival);
    fit(text(this, 640, 140, `${draw ? t('res.nobody') : t('res.winner', { name: nameWin })} ${draw && d.reason !== 'time' && d.reason !== 'tie' ? '' : why}`.trim(), 18, '#e9d6a6', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5), 1000);

    // ---- estadísticas (izquierda)
    panel(this, 350, 372, 600, 400, 0.82);
    const [a, b] = d.stats;
    const pct = (n: number, den: number): string => (den > 0 ? `${Math.round((n / den) * 100)} %` : '—');
    const of = (x: number, y: number): string => t('res.of', { a: x, b: y });
    const rows: [string, string, string][] = [
      [t('res.row.hp'), `${Math.round(d.hp[0] * 100)} %`, `${Math.round(d.hp[1] * 100)} %`],
      [t('res.row.dealt'), String(Math.round(a.damageDealt)), String(Math.round(b.damageDealt))],
      [t('res.row.blocked'), String(Math.round(a.blocked)), String(Math.round(b.blocked))],
      [t('res.row.melee'), of(a.meleeHit, a.meleeThrown), of(b.meleeHit, b.meleeThrown)],
      [t('res.row.proj'), `${of(a.projHit, a.projFired)} (${pct(a.projHit, a.projFired)})`, `${of(b.projHit, b.projFired)}`],
      [t('res.row.interrupts'), String(a.interrupts), String(b.interrupts)],
      [t('res.row.casts'), String(a.casts), String(b.casts)],
    ];
    fit(text(this, 340, 214, `${t('res.you')} · ${className(d.data.player).toUpperCase()}`, 14, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5), 150);
    fit(text(this, 500, 214, `${t('res.rivalCol')} · ${className(d.data.rival).toUpperCase()}`, 14, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5), 130);
    text(this, 350, 186, t('res.duration', { t: fmtDuration(d.time) }), 14, '#c8b890').setOrigin(0.5);
    rows.forEach((r, i) => {
      const y = 250 + i * 34;
      if (i % 2 === 0) this.add.rectangle(350, y, 570, 30, 0xffffff, 0.05);
      fit(text(this, 72, y, r[0], 15, '#f4ead6').setOrigin(0, 0.5), 215);
      fit(text(this, 340, y, r[1], 15, '#fff', { fontStyle: 'bold' }).setOrigin(0.5), 150);
      fit(text(this, 500, y, r[2], 15, '#fff', { fontStyle: 'bold' }).setOrigin(0.5), 120);
    });
    const obs = observations(a, b, d);
    text(this, 72, 494, t('res.obs.title'), 13, '#d9b45a', { fontStyle: 'bold' });
    text(this, 72, 514, obs.length ? obs.map(o => '• ' + o).join('\n') : '• ' + t('res.obs.short'), 13, '#f4ead6', { wordWrap: { width: 560 }, lineSpacing: 3 });

    // ---- progreso (derecha): XP, maestría, puntos y recompensas
    panel(this, 960, 372, 520, 400, 0.82);
    if (rep && !rep.duplicate && !ab) this.xpBlock(rep);
    else if (rep && ab) text(this, 960, 220, t('res.abandonNote'), 15, '#c8b890', { align: 'center', wordWrap: { width: 460 } }).setOrigin(0.5);
    if (rep) this.pointsBlock(d, rep);
    else text(this, 960, 360, t('res.dup'), 15, '#c8b890').setOrigin(0.5);
    if (rep && !rep.duplicate) this.rewardsBlock(rep);
    if (rep && !rep.duplicate) this.shopBlock((rep as Report & { shop?: MatchGain }).shop);

    // ---- botones
    const next = (key: string, data?: object): void => { this.scene.start(key, data); };
    const rank = d.data.ranked;
    const again = (): void => next('fight', { ...d.data, difficulty: rank ? recommendedDiff(profile.points) : d.data.difficulty, matchId: undefined });
    const b1 = button(this, 205, 628, t('res.rematch'), again, { w: 250, h: 58, size: 22, primary: true });
    const b2 = button(this, 475, 628, t('res.again'), () => next('select', { mode: rank ? 'ranked' : 'casual' }), { w: 250, h: 50, size: 17 });
    const b3 = button(this, 765, 628, t('res.change'), () => next('characters'), { w: 290, h: 50, size: 16 });
    const b4 = button(this, 1050, 628, t('res.menu'), () => next('menu'), { w: 250, h: 50, size: 17 });
    new Nav(this, [b1, b2, b3, b4].map(btnRow), { axis: 'h', start: 0, back: () => next('menu') });
    fit(text(this, 640, 700, t('res.hint'), 13, '#a89878').setOrigin(0.5, 1), 1000);
    this.time.delayedCall(250, () => audio.play(win ? 'win' : draw ? 'draw' : 'lose'));
    // animaciones saltables: un toque o ENTER dejan todo en su valor final
    if (this.skipFns.length) {
      fit(text(this, 960, 566, t('res.skip'), 11, '#8a7a5c').setOrigin(0.5), 480);
      const skip = (): void => { if (this.skipped) return; this.skipped = true; this.skipFns.forEach(f => f()); };
      this.input.once('pointerdown', skip);
      const k = (e: KeyboardEvent): void => { if (e.key === 'Enter' || e.key === ' ') skip(); };
      window.addEventListener('keydown', k);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', k));
    }
  }

  /** XP, nivel y maestría con barras animadas (saltables). */
  private xpBlock(rep: Report): void {
    const x0 = 722, w = 476;
    text(this, 960, 190, t('res.xpTitle'), 14, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
    const gain = text(this, x0, 214, t('res.xpGain', { n: rep.xp.total }), 20, '#9cd8ff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 });
    const lv = text(this, x0 + w, 214, t('lvl.short', { n: rep.xp.before.level }), 17, '#fff6df', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(1, 0);
    const xb = bar(this, x0, 242, w, 14, 0x4aa8ff, rep.xp.before.frac);
    const parts = rep.xp.parts.slice(0, 4).map(p => `${tk(`xp.${p.key}`)} ${p.xp > 0 ? '+' : ''}${p.xp}`).join('  ·  ');
    fit(text(this, 960, 268, parts, 11, '#8a9ab0').setOrigin(0.5), 470);
    // niveles ganados: la barra se llena, vuelve a cero y sigue con el nivel siguiente
    const steps: number[] = [...rep.xp.levels];
    const final = (): void => { xb.set(rep.xp.after.frac, false); lv.setText(t('lvl.short', { n: rep.xp.after.level })); };
    this.skipFns.push(final);
    const run = (i: number): void => {
      if (this.skipped) return;
      if (i >= steps.length) { xb.set(rep.xp.after.frac, true); return; }
      xb.set(1, true);
      this.time.delayedCall(800, () => {
        if (this.skipped) return;
        xb.set(0, false); lv.setText(t('lvl.short', { n: steps[i] }));
        audio.play('levelup');
        const pop = text(this, 960, 232, t('res.levelUp', { n: steps[i] }), 34, '#ffe36a', { fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 7 }).setOrigin(0.5).setDepth(10);
        this.tweens.add({ targets: pop, scale: { from: 0.4, to: 1.15 }, alpha: { from: 1, to: 0 }, y: 200, duration: 1300, ease: 'Cubic.easeOut', onComplete: () => pop.destroy() });
        gain.setText(t('res.levelUpNote'));
        run(i + 1);
      });
    };
    this.time.delayedCall(500, () => run(0));
    // maestría de la clase
    const m = rep.mastery, ms = m.after.level > m.before.level;
    fit(text(this, x0, 296, t('res.masteryTitle', { cls: className(m.cls).toUpperCase() }), 12, '#c8e0ff', { fontStyle: 'bold' }), 330);
    const mt = text(this, x0 + w, 296, `+${m.gain}`, 12, '#c8e0ff', { fontStyle: 'bold' }).setOrigin(1, 0);
    const mb = bar(this, x0, 316, w, 10, 0xa8c8ff, m.before.frac);
    this.time.delayedCall(700, () => { if (!this.skipped) mb.set(ms ? 1 : m.after.frac, true); });
    if (ms) this.time.delayedCall(1500, () => { if (this.skipped) return; mb.set(m.after.frac, true); mt.setText(t('res.masteryUp', { n: m.after.level })); audio.play('unlock'); });
    this.skipFns.push(() => { mb.set(m.after.frac, false); if (ms) mt.setText(t('res.masteryUp', { n: m.after.level })); });
  }

  /** Puntos clasificatorios y progreso de rango (sólo en clasificatoria) o nota de partida rápida. */
  private pointsBlock(d: ResultData, rep: Report): void {
    const oc = rep.outcome, y0 = 340;
    if (!d.data.ranked) {
      text(this, 960, y0 + 12, t('res.casualTitle'), 14, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
      text(this, 960, y0 + 54, t('res.casualNote'), 13, '#c8b890', { align: 'center' }).setOrigin(0.5);
      return;
    }
    text(this, 960, y0, t('res.pointsTitle'), 14, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5);
    const ri = oc.rankAfter, lab = rankLabel(ri.rank.id, ri.division);
    const badge = rankBadge(this, 760, y0 + 64, 78, oc.after);
    fit(text(this, 820, y0 + 22, lab.toUpperCase(), 22, ri.rank.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 5 }), 340);
    const col = oc.delta > 0 ? '#8ff090' : oc.delta < 0 ? '#ff9a8a' : '#dfe6ee';
    text(this, 820, y0 + 52, `${oc.before}  →  ${oc.after}`, 24, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 });
    text(this, 1196, y0 + 52, t('res.pointsDelta', { s: SIGN(oc.delta), n: Math.abs(oc.delta) }), 17, col, { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(1, 0);
    const pb = bar(this, 820, y0 + 90, 376, 10, ri.rank.color, rankInfo(oc.before).rank.id === ri.rank.id ? rankInfo(oc.before).frac : 0);
    this.time.delayedCall(900, () => { if (!this.skipped) pb.set(ri.frac, true); });
    this.skipFns.push(() => pb.set(ri.frac, false));
    const nx = ri.next;
    const line = oc.promoted ? t('res.rankUp', { rank: lab.toUpperCase() }) : oc.demoted ? t('res.rankDown', { rank: lab }) : oc.divisionUp ? t('res.divUp', { rank: lab }) : oc.divisionDown ? t('res.divDown', { rank: lab }) : nx ? t('res.toNext', { n: nx.min - oc.after, rank: rankLabel(RANKS[nx.index].id, nx.division) }) : t('res.keepRank', { rank: lab });
    const hot = oc.promoted || oc.divisionUp;
    const lt = fit(text(this, 960, y0 + 118, line, hot ? 18 : 14, hot ? '#ffe36a' : oc.demoted || oc.divisionDown ? '#ffb0a0' : '#c8b890', { fontStyle: 'bold', stroke: '#000', strokeThickness: hot ? 4 : 0 }).setOrigin(0.5), 470);
    if (oc.promoted) {
      this.tweens.add({ targets: badge, scale: { from: 0.4, to: 1 }, duration: 500, ease: 'Back.easeOut' });
      this.tweens.add({ targets: lt, alpha: { from: 0.55, to: 1 }, duration: 380, yoyo: true, repeat: 5 });
      const em = this.add.particles(760, y0 + 64, 'star', { speed: { min: 90, max: 260 }, lifespan: 1100, scale: { start: 1.1, end: 0 }, quantity: 6, frequency: 70, blendMode: 'ADD', tint: [0xffe36a, 0xffffff, ri.rank.color], emitting: true });
      this.time.delayedCall(1500, () => em.stop());
      this.time.delayedCall(400, () => audio.play('rankup'));
      this.rankUpBanner(lab);
    } else if (oc.demoted || oc.divisionDown) this.time.delayedCall(400, () => audio.play('rankdown'));
    text(this, 960, 566 - 18, t('res.noAdv'), 11, '#8a7a5c', { align: 'center' }).setOrigin(0.5, 1).setVisible(false);
  }

  /** Cartel especial al subir de rango: breve y descartable con un toque. */
  private rankUpBanner(lab: string): void {
    const g = this.add.container(640, 340).setDepth(40000).setAlpha(0);
    const bg = this.add.rectangle(0, 0, 2400, 130, 0x000000, 0.7);
    const tx = fit(text(this, 0, -14, t('res.rankUp', { rank: lab.toUpperCase() }), 46, '#ffe36a', { fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 8, fontFamily: 'Georgia, serif' }).setOrigin(0.5), 1100);
    const sub = text(this, 0, 36, t('res.rankUpSub'), 18, '#fff6df', { stroke: '#000', strokeThickness: 4 }).setOrigin(0.5);
    g.add([bg, tx, sub]);
    this.tweens.add({ targets: g, alpha: 1, duration: 260, hold: 1700, yoyo: true, onComplete: () => g.destroy() });
    this.skipFns.push(() => g.destroy());
  }

  /** Monedas y gemas ganadas con la partida y objetos de recompensa nuevos. */
  private shopBlock(g: MatchGain | undefined): void {
    if (!g || (g.coins <= 0 && g.gems <= 0 && !g.items.length)) return;
    const parts: string[] = [];
    if (g.coins > 0) parts.push('● ' + t('res.coins', { n: g.coins }));
    if (g.gems > 0) parts.push('◆ ' + t('res.gems', { n: g.gems }));
    const tx = fit(text(this, 960, 586, parts.join('     '), 16, '#ffe9a0', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5), 520).setAlpha(0);
    this.tweens.add({ targets: tx, alpha: 1, duration: 400, delay: 900, onStart: () => { if (!this.skipped) audio.play('unlock'); } });
    this.skipFns.push(() => { this.tweens.killTweensOf(tx); tx.setAlpha(1); });
    if (g.items.length) fit(text(this, 960, 554, t('res.newItem', { name: g.items.map(itemName).join(', ') }), 12, '#9ad0ff', { fontStyle: 'bold' }).setOrigin(0.5), 480);
  }

  /** Desafíos completados, logros y cosméticos obtenidos: avisos sobrios dentro de la pantalla de resultados (nunca durante el combate). */
  private rewardsBlock(rep: Report): void {
    const items: { icon: string; col: number; msg: string }[] = [];
    for (const c of rep.challenges) items.push({ icon: 'check', col: 0x8ff090, msg: t('res.newCh', { name: challengeText({ id: c.id, cls: c.cls, value: 0, done: true }) }) + `  +${c.xp} XP` });
    for (const a of rep.achievements) items.push({ icon: 'medal', col: 0xffd25a, msg: t('res.newAch', { name: achName(a) }) });
    for (const c of rep.cosmetics) items.push({ icon: 'gem', col: 0x9ad0ff, msg: t('res.newCos', { name: cosName(c) }) });
    if (!items.length) return;
    const y0 = 482, shown = items.slice(0, 3);
    shown.forEach((it, i) => {
      const y = y0 + i * 24;
      const gl = glyph(this, 745, y, it.icon, 18, it.col).setAlpha(0);
      const tx = fit(text(this, 762, y, it.msg, 13, '#f4ead6').setOrigin(0, 0.5).setAlpha(0), 430);
      this.tweens.add({ targets: [gl, tx], alpha: 1, duration: 300, delay: 1100 + i * 260, onStart: () => { if (!this.skipped) audio.play('unlock'); } });
      this.skipFns.push(() => { this.tweens.killTweensOf([gl, tx]); gl.setAlpha(1); tx.setAlpha(1); });
    });
    if (items.length > shown.length) text(this, 762, y0 + shown.length * 24, t('res.more', { n: items.length - shown.length }), 12, '#8a9ab0').setOrigin(0, 0.5);
  }
}
void levelInfo; void COS_BY_ID; void CHALLENGE_BY_ID; void progress;
