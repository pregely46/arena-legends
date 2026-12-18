import Phaser from 'phaser';
import { online } from '../netSession';
import { audio } from '../audio';
import { ViewState } from '../fighterView';
import { CharacterSkin, createSkin } from '../skin';
import { GridNav, btnRow } from '../nav';
import { profile, progress, shop, takeStaleNotice } from '../settings';
import { CLASS_COL, button, fit, menuBackdrop, panel, text, title } from '../ui';
import { FIGHTER_IDS } from '../../sim/config';
import { t, tk } from '../../i18n';
import { className, rankLabel } from '../../i18n/game';
import { challengeText, cosName } from '../../i18n/meta';
import { rankInfo } from '../../meta/ranks';
import { levelInfo } from '../../meta/xp';
import { challengeTarget } from '../../meta/challenges';
import { unseenCount } from '../../meta/progress';
import { saveProgressNow } from '../settings';
import { avatar, bar, glyph, rankBadge } from '../widgets';
import { ensurePacks } from '../spritePacks';
import { applyViewport } from '../layout';

export const idleState = (x: number, y: number, face: number): ViewState => ({
  x, y, face, vx: 0, vy: 0, stun: false, root: false, slow: false, guard: false, shieldFrac: 0, dashing: false, rolling: false,
  castSlot: null, castFx: null, castProgress: 0, zonePending: false, lastHitAgo: 99, dead: false, victory: false, ended: false, hpFrac: 1,
});

let inviteUsed = false, resumeTried = false;
export class MenuScene extends Phaser.Scene {
  private view: { v: CharacterSkin | null; x: number; y: number; aim: number; cls: string; glow?: Phaser.GameObjects.Image; label?: Phaser.GameObjects.Text } | null = null;
  private rotT = 0; private rot = 0; private tok = 0;
  constructor() { super('menu'); }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this);
    this.view = null; this.rotT = 0; this.rot = 0;
    // luchador de exhibición a la derecha: rota entre los seis (los atlas no residentes se cargan a demanda)
    {
      const cls = 'warrior' as const, x = 1110;
      const v = createSkin(this, cls, 0); v.setPreviewScale(1.5);
      const glow = this.add.image(x, 470, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(CLASS_COL[cls].main).setAlpha(0.35).setScale(3.2).setDepth(-60);
      const label = text(this, x, 566, className(cls).toUpperCase(), 20, CLASS_COL[cls].css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
      this.view = { v, x, y: 510, aim: Math.PI - 0.7, cls, glow, label };
    }
    // logotipo (el nombre del juego no se traduce)
    this.add.image(640, 66, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb050).setScale(7.2, 1.5).setAlpha(0.28).setDepth(-1);
    title(this, 640, 66, 'ARENA LEGENDS', 70);
    fit(text(this, 640, 114, t('menu.tagline'), 15, '#e9d6a6', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5), 760);

    // ---- tarjeta del jugador: avatar, nombre, título, nivel y XP
    const lv = levelInfo(progress.xp), ri = rankInfo(profile.points);
    panel(this, 190, 312, 340, 300, 0.84);
    avatar(this, 76, 196, 84, progress.equipped.avatar, progress.equipped.frame);
    fit(text(this, 130, 176, progress.name || t('profile.defaultName'), 22, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }), 190);
    fit(text(this, 130, 204, cosName(progress.equipped.title), 14, '#e9c870', { fontStyle: 'italic' }), 190);
    fit(text(this, 130, 226, t('lvl.short', { n: lv.level }), 14, '#c8e0ff', { fontStyle: 'bold' }), 190);
    const xb = bar(this, 40, 254, 300, 12, 0x4aa8ff, lv.frac);
    void xb;
    text(this, 190, 281, lv.maxed ? t('lvl.max') : `${lv.into} / ${lv.need} XP`, 12, '#b8c8d8').setOrigin(0.5);
    // ---- rango y avance
    this.add.line(0, 0, 40, 302, 340, 302, 0xd9b45a, 0.35).setOrigin(0, 0);
    rankBadge(this, 82, 366, 84, profile.points);
    fit(text(this, 138, 332, rankLabel(ri.rank.id, ri.division).toUpperCase(), 22, ri.rank.css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }), 200);
    text(this, 138, 358, t('common.pts', { n: profile.points }), 16, '#fff6df', { fontStyle: 'bold' });
    bar(this, 138, 384, 200, 10, ri.rank.color, ri.frac);
    const nx = ri.next;
    fit(text(this, 138, 404, nx ? t('menu.nextRank', { rank: rankLabel(RANK_ID(nx.index), nx.division), n: nx.min - profile.points }) : t('menu.maxRank'), 12, '#c8b890').setOrigin(0, 0.5), 205);

    // ---- desafíos de hoy (acceso rápido)
    panel(this, 190, 566, 340, 190, 0.84);
    const items = progress.daily.items, allDone = items.every(i => i.done);
    fit(text(this, 190, 488, allDone ? '✓ ' + t('menu.allDone') : t('menu.challengesToday'), 13, allDone ? '#a8e8a0' : '#d9b45a', { fontStyle: 'bold' }).setOrigin(0.5), 320);
    items.forEach((it, i) => {
      const y = 516 + i * 46, tg = challengeTarget(it.id);
      fit(text(this, 40, y, challengeText(it), 13, it.done ? '#a8e8a0' : '#f4ead6', { fontStyle: it.done ? 'bold' : 'normal' }), 290);
      bar(this, 40, y + 20, 250, 8, it.done ? 0x5ad65c : 0xd9b45a, it.value / tg);
      text(this, 340, y + 24, it.done ? '✓' : `${it.value}/${tg}`, 12, it.done ? '#a8e8a0' : '#c8b890').setOrigin(1, 0.5);
    });
    const hit = this.add.zone(190, 566, 340, 190).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => go('challenges'));

    // ---- botones
    const go = (key: string, data?: object): void => { audio.unlock(); this.scene.start(key, data); };
    const big = (label: string, fn: () => void, y: number, primary: boolean): ReturnType<typeof button> => button(this, 720, y, label, fn, { w: 380, h: primary ? 58 : 52, size: primary ? 28 : 22, primary });
    const onl = big(t('menu.online'), () => go('online'), 178, true);
    fit(text(this, 720, 214, t('menu.onlineSub'), 12, '#9fd3a0', { stroke: '#000', strokeThickness: 2 }).setOrigin(0.5), 380);
    fit(text(this, 720, 240, t('menu.offlineTag'), 12, '#c8b890', { stroke: '#000', strokeThickness: 2 }).setOrigin(0.5), 380);
    const play = big(t('menu.play'), () => go('select', { mode: 'casual' }), 276, false);
    const ranked = big(t('menu.ranked'), () => go('select', { mode: 'ranked' }), 330, false);
    const train = big(t('menu.training'), () => go('select', { mode: 'training' }), 384, false);
    const small = (label: string, fn: () => void, x: number, y: number): ReturnType<typeof button> => button(this, x, y, label, fn, { w: 184, h: 38, size: 16 });
    const sy = [440, 484, 528, 572];
    const chars = small(t('menu.characters'), () => go('characters'), 624, sy[0]);
    const prof = small(t('menu.profile'), () => go('profile'), 816, sy[0]);
    const chal = small(t('menu.challenges'), () => go('challenges'), 624, sy[1]);
    const ach = small(t('menu.achievements'), () => go('achievements'), 816, sy[1]);
    const rank = small(t('menu.ranking'), () => go('ranking'), 624, sy[2]);
    const set = small(t('menu.settings'), () => go('settings'), 816, sy[2]);
    const nu = unseenCount(progress);
    if (nu > 0) { const b = this.add.circle(902, sy[0] - 18, 11, 0xd04a30).setStrokeStyle(2, 0xffffff); text(this, 902, sy[0] - 18, String(Math.min(9, nu)), 13, '#fff', { fontStyle: 'bold' }).setOrigin(0.5); void b; }
    const nsh = shop.owned.filter(id => !shop.seen.includes(id)).length;
    if (nsh > 0) { this.add.circle(902, sy[3] - 18, 11, 0xd04a30).setStrokeStyle(2, 0xffffff); text(this, 902, sy[3] - 18, String(Math.min(9, nsh)), 13, '#fff', { fontStyle: 'bold' }).setOrigin(0.5); }
    const open = progress.daily.items.filter(i => !i.done).length;
    if (open > 0) { this.add.circle(710, sy[1] - 18, 11, 0xc08a1c).setStrokeStyle(2, 0xffffff); text(this, 710, sy[1] - 18, String(open), 13, '#fff', { fontStyle: 'bold' }).setOrigin(0.5); }
    const shopB = small(t('menu.shop'), () => go('shop', { mode: 'store' }), 624, sy[3]);
    const wardB = small(t('menu.wardrobe'), () => go('shop', { mode: 'inventory' }), 816, sy[3]);
    new GridNav(this, [[btnRow(onl)], [btnRow(play)], [btnRow(ranked)], [btnRow(train)], [btnRow(chars), btnRow(prof)], [btnRow(chal), btnRow(ach)], [btnRow(rank), btnRow(set)], [btnRow(shopB), btnRow(wardB)]], { start: [1, 0] }); // foco inicial en JUGAR (offline, como en v0.7); ↑ llega a JUGAR ONLINE
    // partida online en curso (la pestaña se recargó o Safari la suspendió): volver a ella
    if (online.resumable && !resumeTried) { resumeTried = true; this.scene.start('online', { resume: true }); return; }
    // enlace de invitación (?room=CÓDIGO): abre directamente «Unirse a una sala» una sola vez
    try {
      const inv = new URLSearchParams(location.search).get('room')?.toUpperCase();
      if (inv && /^[A-Z0-9]{6}$/.test(inv) && !inviteUsed) { inviteUsed = true; this.scene.start('online', { code: inv }); return; }
    } catch { /* sin URL */ }
    // saldo (monedas y gemas de arena): arriba a la derecha
    {
      const chip = (x: number, kind: 'coin' | 'gem', col: number, css: string, v: number): void => {
        const g = this.add.graphics(); g.fillStyle(0x000000, 0.5); g.fillRoundedRect(x - 60, 20, 124, 36, 14); g.fillStyle(0x1c120a, 0.95); g.fillRoundedRect(x - 62, 18, 124, 36, 14); g.lineStyle(2, col, 1); g.strokeRoundedRect(x - 62, 18, 124, 36, 14);
        glyph(this, x - 42, 36, kind, 22, col);
        fit(text(this, x + 8, 36, String(v), 18, css, { fontStyle: 'bold' }).setOrigin(0.5), 74);
      };
      chip(1130, 'coin', 0xffc84a, '#ffe9a0', shop.coins); chip(1244, 'gem', 0xc080ff, '#e6ccff', shop.gems);
      const z = this.add.zone(1187, 36, 240, 36).setInteractive({ useHandCursor: true }); z.on('pointerup', () => go('shop', { mode: 'store' }));
    }
    fit(text(this, 720, 612, t('menu.vsAi'), 13, '#c8b890').setOrigin(0.5), 380);

    fit(text(this, 640, 706, t('menu.hint'), 14, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1), 1000);
    const stale = takeStaleNotice();
    if (stale) {
      const ban = this.add.rectangle(720, 640, 560, 38, 0x3a0d0a, 0.92).setStrokeStyle(2, 0xff8a7a).setDepth(50);
      const bt = fit(text(this, 720, 640, t('menu.staleRanked', { n: stale.delta }), 14, '#ffd0c8', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(51), 540);
      this.tweens.add({ targets: [ban, bt], alpha: 0, delay: 7000, duration: 800 });
    }
    // primera vez: oferta breve de tutorial (se puede rechazar y volver a verlo desde Configuración)
    if (!progress.tutorialDone && profile.played === 0) {
      const g = this.add.graphics().setDepth(60);
      g.fillStyle(0x1c120a, 0.96); g.fillRoundedRect(420, 586, 600, 76, 12); g.lineStyle(2, 0xd9b45a, 1); g.strokeRoundedRect(420, 586, 600, 76, 12);
      const msg = fit(text(this, 720, 604, t('tut.offer'), 15, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(61), 560);
      const done = (): void => { progress.tutorialDone = true; saveProgressNow(); };
      const yes = button(this, 600, 640, t('tut.offerYes'), () => { done(); go('tutorial'); }, { w: 190, h: 30, size: 13, depth: 61 });
      const no = button(this, 840, 640, t('tut.offerNo'), () => { done(); g.destroy(); msg.destroy(); yes.destroy(); no.destroy(); }, { w: 190, h: 30, size: 13, depth: 61 });
    }
    text(this, 20, 706, 'v0.8.7', 13, '#b8a888').setOrigin(0, 1);
    fit(text(this, 1260, 706, t('footer.local'), 13, '#b8a888').setOrigin(1, 1), 330);
    for (const x of [420, 1010]) {
      this.add.image(x, 330, 'torch').setScale(1.4).setDepth(-70);
      const g = this.add.image(x, 305, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a2a).setScale(3.4).setAlpha(0.3).setDepth(-69);
      this.tweens.add({ targets: g, alpha: { from: 0.2, to: 0.38 }, scale: { from: 3.2, to: 3.6 }, duration: 260, yoyo: true, repeat: -1 });
    }
  }
  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000), o = this.view;
    if (o) o.v?.update(idleState(o.x, o.y, o.aim), dt, false);
    this.rotT += dt;
    if (this.rotT > 6.5) { this.rotT = 0; this.rot++; this.rotate(); }
  }

  /** Cambia el luchador de exhibición por el siguiente de la lista (carga su atlas si hace falta). */
  private rotate(): void {
    const o = this.view; if (!o) return;
    const next = FIGHTER_IDS[(FIGHTER_IDS.indexOf(o.cls as never) + 1) % FIGHTER_IDS.length];
    const my = ++this.tok;
    void ensurePacks(this, [next]).catch(() => false).then(() => {
      if (!this.sys.isActive() || my !== this.tok) return;
      o.v?.destroy();
      const v = createSkin(this, next, 0); v.setPreviewScale(1.5);
      o.v = v; o.cls = next;
      o.glow?.setTint(CLASS_COL[next].main); o.label?.setText(className(next).toUpperCase()).setColor(CLASS_COL[next].css);
      const fl = this.add.image(o.x, 470, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(CLASS_COL[next].light).setScale(1).setAlpha(0.9).setDepth(60);
      this.tweens.add({ targets: fl, scale: 5, alpha: 0, duration: 500, onComplete: () => fl.destroy() });
    });
  }
}
const RANK_IDS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'legend'];
const RANK_ID = (i: number): string => RANK_IDS[i] ?? 'legend';
void tk;
