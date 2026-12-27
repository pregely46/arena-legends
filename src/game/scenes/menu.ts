import Phaser from 'phaser';
import { online } from '../netSession';
import { audio } from '../audio';
import { ViewState } from '../fighterView';
import { CharacterSkin, createSkin } from '../skin';
import { GridNav, Row, btnRow } from '../nav';
import { profile, progress, saveShopNow, settings, shop, shopSvc, storageKey, takeStaleNotice } from '../settings';
import { CATALOG } from '../../shop/catalog';
import { owns } from '../../shop/economy';
import { itemName } from '../../i18n/shop';
import type { ClassId } from '../../meta/profile';
import { TOK, button, fit, menuBackdrop, text, title } from '../ui';
import { FIGHTER_IDS } from '../../sim/config';
import { t } from '../../i18n';
import { className, rankLabel } from '../../i18n/game';
import { rankInfo } from '../../meta/ranks';
import { levelInfo } from '../../meta/xp';
import { unseenCount } from '../../meta/progress';
import { saveProgressNow } from '../settings';
import { avatar, glyph, rankBadge } from '../widgets';
import { glyphKey } from '../glyphs';
import { ensureHero, heroArtImage, heroArtKey, heroData, heroImage, heroMatchesEquipped } from '../heroes';
import { ensureArt } from '../artpacks';
import { applyViewport } from '../layout';

export const idleState = (x: number, y: number, face: number): ViewState => ({
  x, y, face, vx: 0, vy: 0, stun: false, root: false, slow: false, guard: false, shieldFrac: 0, dashing: false, rolling: false,
  castSlot: null, castFx: null, castProgress: 0, zonePending: false, lastHitAgo: 99, dead: false, victory: false, ended: false, hpFrac: 1,
});

let inviteUsed = false, resumeTried = false;
/** Modos del selector de JUGAR. Los tres primeros son contra la IA y funcionan sin conexión; «online» abre el flujo online real. */
export type LobbyMode = 'casual' | 'ranked' | 'training' | 'online';
const LOBBY_MODES: LobbyMode[] = ['casual', 'ranked', 'training', 'online'];
const MODE_KEY = (): string => storageKey('arenaLegends.lobbyMode');
export function loadLobbyMode(): LobbyMode {
  try { const v = localStorage.getItem(MODE_KEY()) as LobbyMode | null; if (v && LOBBY_MODES.includes(v)) return v; } catch { /* sin almacenamiento */ }
  return 'casual'; // primer arranque: modo seguro y disponible sin conexión
}
const saveLobbyMode = (m: LobbyMode): void => { try { localStorage.setItem(MODE_KEY(), m); } catch { /* ignorar */ } };

/** Fila navegable propia del lobby (icono + etiqueta con resaltado de foco). */
function navItem(scene: Phaser.Scene, x: number, y: number, w: number, icon: string, label: string, onClick: () => void, badge = 0): Row & { box: Phaser.GameObjects.Container } {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const ic = glyph(scene, 34, 0, icon, 30, TOK.amber);
  const tx = fit(text(scene, 68, 0, label, 23, TOK.cream, { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 4 }).setOrigin(0, 0.5), w - 100);
  c.add([g, ic, tx]);
  (c as unknown as { label: unknown }).label = tx;   // las pruebas táctiles localizan el botón por su rótulo
  const draw = (on: boolean): void => {
    g.clear();
    if (on) { g.fillGradientStyle(0x3a2a14, 0x3a2a14, 0x1a1208, 0x1a1208, 0.92, 0.0, 0.92, 0.0); g.fillRect(0, -26, w, 52); g.fillStyle(TOK.amber, 1); g.fillRect(0, -26, 4, 52); }
    ic.setTint(on ? TOK.amberL : TOK.amber); tx.setColor(on ? '#ffffff' : TOK.cream);
  };
  draw(false);
  if (badge > 0) { const b = scene.add.circle(w - 24, 0, 11, 0xd04a30).setStrokeStyle(2, 0xffffff); const bt = text(scene, w - 24, 0, String(Math.min(9, badge)), 13, '#fff', { fontStyle: 'bold' }).setOrigin(0.5); c.add([b, bt]); }
  const zone = scene.add.zone(w / 2, 0, w, 52).setInteractive({ useHandCursor: true }); c.add(zone);
  zone.on('pointerup', () => { audio.unlock(); audio.play('click'); onClick(); });
  return { box: c, focus: (v: boolean) => draw(v), enter: () => { audio.play('click'); onClick(); }, hover: zone };
}

export class MenuScene extends Phaser.Scene {
  private view: { v: CharacterSkin | null; x: number; y: number; aim: number; cls: string } | null = null;
  private modal: { close: () => void } | null = null;
  constructor() { super('menu'); }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    this.modal = null;
    menuBackdrop(this, 0.25, 'hall', 'bg_lobby');
    const go = (key: string, data?: object): void => { audio.unlock(); this.scene.start(key, data); };
    const cls = (FIGHTER_IDS as readonly string[]).includes(settings.playerClass) ? settings.playerClass : 'warrior';

    // ---- luchador protagonista: grande, ligeramente a la izquierda del centro, con sombra de contacto y luz cálida
    {
      const x = 570, y = 582, HERO_H = 400;   // los pies apoyan sobre el suelo del fondo de arte (la unión muro-suelo está en y≈565)
      const sh = this.add.ellipse(x, y + 4, 250, 46, 0x000000, 0.45).setDepth(-5);
      void sh;
      this.add.image(x, 400, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb050).setAlpha(0.22).setScale(5.2).setDepth(-6);
      // presentación: ilustración de arte (héroe clásico o apariencia completa) → render anterior → sprite vivo (equipo real). Ver heroes.ts
      const live = (): void => {
        const old = !!heroData(cls) && heroMatchesEquipped(cls as never);
        if (old) {
          this.view = null;
          void ensureHero(this, cls).then(ok => { if (!ok || !this.sys.isActive()) return; const im = heroImage(this, cls, x, y, 350); if (im) { im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 220 }); this.tweens.add({ targets: im, scaleY: im.scaleY * 1.012, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } });
        } else {
          const v = createSkin(this, cls as never, 0); v.setPreviewScale(2.35);
          this.view = { v, x, y, aim: Math.PI / 2 + 0.55, cls };
        }
      };
      const artKey = heroArtKey(cls as never);
      if (artKey) {
        this.view = null;
        void ensureArt(this, artKey).then(ok => {
          if (this.sys.settings.status >= Phaser.Scenes.SHUTDOWN) return;
          const im = ok ? heroArtImage(this, artKey, x, y, HERO_H) : null;
          if (!im) { live(); return; }
          im.setAlpha(0); this.tweens.add({ targets: im, alpha: 1, duration: 260 });
          // respiración muy leve (sólo con efectos normales): escala vertical anclada en los pies
          if (!settings.reduceEffects) this.tweens.add({ targets: im, scaleY: im.scaleY * 1.01, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        });
      } else live();
      const nm = text(this, x, 612, className(cls as never).toUpperCase(), 28, TOK.cream, { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 5 }).setOrigin(0.5);
      void nm;
      this.add.rectangle(x - 150, 612, 80, 2, TOK.amber, 0.8); this.add.rectangle(x + 150, 612, 80, 2, TOK.amber, 0.8);
      // selector de apariencia (sólo las que ya son tuyas; usa el mismo servicio de equipamiento que la tienda): ‹ nombre ›
      const looks = CATALOG.filter(i => i.category === 'appearance' && i.cls === cls && owns(shop, i.id));
      const cur = Math.max(0, looks.findIndex(i => shop.equip[cls as ClassId]?.look === i.id));
      if (looks.length) {
        const lbl = fit(text(this, x, 640, itemName(looks[cur]), 15, '#e9d6a6', { fontStyle: 'italic', stroke: '#0a0608', strokeThickness: 3 }).setOrigin(0.5), 190);
        if (looks.length > 1) {
          const step = (d: number): void => {
            const n = looks[(cur + d + looks.length) % looks.length];
            if (shopSvc.equip(cls as ClassId, n.id).ok) { audio.play('click'); saveShopNow(); this.scene.restart(); }
          };
          for (const [dx, ch, d] of [[-112, '‹', -1], [112, '›', 1]] as const) {
            const ar = text(this, x + dx, 639, ch, 30, '#ffc84a', { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 4 }).setOrigin(0.5);
            const z = this.add.zone(x + dx, 640, 48, 40).setInteractive({ useHandCursor: true }); z.on('pointerup', () => step(d)); void ar;
          }
        }
        void lbl;
      }
    }
    const change = button(this, 570, 684, t('lobby.change'), () => go('characters', { ret: 'menu' }), { w: 250, h: 38, size: 16 });

    // ---- marca (el nombre del juego no se traduce) y tarjeta de perfil compacta
    title(this, 190, 40, 'ARENA LEGENDS', 34);
    const lv = levelInfo(progress.xp), ri = rankInfo(profile.points);
    const profG = this.add.graphics(); profG.fillGradientStyle(0x0a0608, 0x0a0608, 0x0a0608, 0x0a0608, 0.55, 0, 0.55, 0); profG.fillRoundedRect(20, 74, 360, 84, 12);
    avatar(this, 66, 116, 58, progress.equipped.avatar, progress.equipped.frame);
    fit(text(this, 104, 96, progress.name || t('profile.defaultName'), 22, TOK.cream, { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 4 }), 150);
    fit(text(this, 104, 124, t('lvl.short', { n: lv.level }), 15, '#9fd0ff', { fontStyle: 'bold' }), 100);
    this.add.rectangle(212, 130, 1, 36, 0xffffff, 0.2);
    rankBadge(this, 244, 118, 46, profile.points);
    fit(text(this, 274, 106, rankLabel(ri.rank.id, ri.division).toUpperCase(), 17, ri.rank.css, { fontStyle: 'bold', stroke: '#0a0608', strokeThickness: 4 }), 100);
    fit(text(this, 274, 128, `${t('common.pts', { n: profile.points })} · ${t('lobby.rankLocal')}`, 11, TOK.muted), 106);
    const profileRow: Row = { focus: v => { profG.clear(); profG.fillGradientStyle(0x0a0608, 0x0a0608, 0x0a0608, 0x0a0608, 0.55, 0, 0.55, 0); profG.fillRoundedRect(20, 74, 360, 84, 12); if (v) { profG.lineStyle(3, 0xffffff, 1); profG.strokeRoundedRect(18, 72, 364, 88, 14); } }, enter: () => go('profile') };
    const pz = this.add.zone(200, 116, 360, 84).setInteractive({ useHandCursor: true }); pz.on('pointerup', () => go('profile')); profileRow.hover = pz;

    // ---- navegación principal (todas las pantallas anteriores siguen accesibles; ver docs/REDISENO_AUDIOVISUAL_V010.md §mapa)
    const nu = unseenCount(progress), nsh = shop.owned.filter(id => !shop.seen.includes(id)).length;
    const NX = 24, NW = 300;
    const nFight = navItem(this, NX, 230, NW, 'shield', t('lobby.nav.fighters'), () => go('characters', { ret: 'menu' }));
    const nColl = navItem(this, NX, 296, NW, 'medal', t('lobby.nav.collection'), () => go('shop', { mode: 'inventory' }), nsh);
    const nComp = navItem(this, NX, 362, NW, 'sword', t('lobby.nav.compete'), () => go('ranking'));
    const nMis = navItem(this, NX, 428, NW, 'scroll', t('lobby.nav.missions'), () => go('challenges'), nu);
    const nShop = navItem(this, NX, 494, NW, 'coin', t('lobby.nav.shop'), () => go('shop', { mode: 'store' }));

    // ---- saldo y configuración (arriba a la derecha)
    {
      const g = this.add.graphics(); g.fillStyle(0x0a0608, 0.62); g.fillRoundedRect(884, 18, 322, 44, 22);
      glyph(this, 912, 40, 'coin', 24, 0xffc84a); fit(text(this, 936, 40, String(shop.coins), 20, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0, 0.5), 80);
      glyph(this, 1038, 40, 'gem', 22, 0xc080ff); fit(text(this, 1060, 40, String(shop.gems), 20, '#e6ccff', { fontStyle: 'bold' }).setOrigin(0, 0.5), 60);
      const z = this.add.zone(1000, 40, 220, 44).setInteractive({ useHandCursor: true }); z.on('pointerup', () => go('shop', { mode: 'store' }));
    }
    const gearG = this.add.graphics();
    const gearI = glyph(this, 1236, 40, 'gear', 30, 0xe9e0d0);
    const gearRow: Row = { focus: v => { gearG.clear(); if (v) { gearG.lineStyle(3, 0xffffff, 1); gearG.strokeCircle(1236, 40, 24); } gearI.setTint(v ? 0xffffff : 0xe9e0d0); }, enter: () => go('settings') };
    const gz = this.add.zone(1236, 40, 52, 52).setInteractive({ useHandCursor: true }); gz.on('pointerup', () => go('settings')); gearRow.hover = gz;

    // ---- selector de modo + JUGAR (abajo a la derecha): una sola acción dominante
    let mode = loadLobbyMode();
    const modeBox = this.add.container(1000, 548);
    const mg = this.add.graphics();
    const modeIcon = glyph(this, -204, 0, 'sword', 26, TOK.amber);
    const modeTxt = text(this, -176, -8, '', 22, TOK.cream, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const modeSub = text(this, -176, 16, '', 12, TOK.muted).setOrigin(0, 0.5);
    const chev = text(this, 214, 0, '▾', 22, TOK.cream).setOrigin(0.5);
    modeBox.add([mg, modeIcon, modeTxt, modeSub, chev]);
    const drawMode = (focused = false): void => {
      mg.clear(); mg.fillStyle(0x0a0608, 0.8); mg.fillRoundedRect(-240, -32, 480, 64, 10); mg.lineStyle(focused ? 3 : 1.5, focused ? 0xffffff : TOK.line, 1); mg.strokeRoundedRect(-240, -32, 480, 64, 10);
      fit(modeTxt.setText(t(`lobby.mode.${mode}` as never)), 380);
      fit(modeSub.setText(t(`lobby.modeSub.${mode}` as never)), 380);
      modeIcon.setTexture(glyphKey(this, mode === 'online' ? 'eye' : mode === 'training' ? 'shield' : mode === 'ranked' ? 'crown' : 'sword'));
    };
    drawMode();
    const mz = this.add.zone(0, 0, 480, 64).setInteractive({ useHandCursor: true }); modeBox.add(mz);
    const playAct = (): void => {
      saveLobbyMode(mode);
      if (mode === 'online') go('online'); else go('select', { mode });
    };
    const play = button(this, 1000, 634, t('menu.play'), playAct, { w: 480, h: 80, size: 44, primary: true });
    const openModes = (): void => { if (!this.modal) this.openModeModal(mode, m => { mode = m; saveLobbyMode(m); drawMode(); }); };
    mz.on('pointerup', () => { audio.play('click'); openModes(); });
    const modeRow: Row = { focus: v => drawMode(v), enter: openModes, left: () => { mode = LOBBY_MODES[(LOBBY_MODES.indexOf(mode) + 3) % 4]; saveLobbyMode(mode); drawMode(true); }, right: () => { mode = LOBBY_MODES[(LOBBY_MODES.indexOf(mode) + 1) % 4]; saveLobbyMode(mode); drawMode(true); }, hover: mz };
    new GridNav(this, [[profileRow, gearRow], [nFight, btnRow(change)], [nColl, modeRow], [nComp, btnRow(play)], [nMis, btnRow(play)], [nShop, btnRow(play)]] as Row[][], { start: [3, 1] });
    void nsh;

    // partida online en curso (la pestaña se recargó o Safari la suspendió): volver a ella
    if (online.resumable && !resumeTried) { resumeTried = true; this.scene.start('online', { resume: true }); return; }
    // enlace de invitación (?room=CÓDIGO): abre directamente «Unirse a una sala» una sola vez
    try {
      const inv = new URLSearchParams(location.search).get('room')?.toUpperCase();
      if (inv && /^[A-Z0-9]{6}$/.test(inv) && !inviteUsed) { inviteUsed = true; this.scene.start('online', { code: inv }); return; }
    } catch { /* sin URL */ }

    const stale = takeStaleNotice();
    if (stale) {
      const ban = this.add.rectangle(640, 160, 560, 38, 0x3a0d0a, 0.92).setStrokeStyle(2, 0xff8a7a).setDepth(50);
      const bt = fit(text(this, 640, 160, t('menu.staleRanked', { n: stale.delta }), 14, '#ffd0c8', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(51), 540);
      this.tweens.add({ targets: [ban, bt], alpha: 0, delay: 7000, duration: 800 });
    }
    // primera vez: oferta breve de tutorial (se puede rechazar y volver a verlo desde Configuración)
    if (!progress.tutorialDone && profile.played === 0) {
      const g = this.add.graphics().setDepth(60);
      g.fillStyle(0x1d2028, 0.97); g.fillRoundedRect(390, 120, 500, 76, 12); g.lineStyle(1.5, TOK.amber, 1); g.strokeRoundedRect(390, 120, 500, 76, 12);
      const msg = fit(text(this, 640, 140, t('tut.offer'), 15, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(61), 460);
      const done = (): void => { progress.tutorialDone = true; saveProgressNow(); };
      const yes = button(this, 520, 176, t('tut.offerYes'), () => { done(); go('tutorial'); }, { w: 190, h: 30, size: 13, depth: 61 });
      const no = button(this, 760, 176, t('tut.offerNo'), () => { done(); g.destroy(); msg.destroy(); yes.destroy(); no.destroy(); }, { w: 190, h: 30, size: 13, depth: 61 });
    }
    fit(text(this, 24, 702, `${t('lobby.beta')} · v0.10.0-beta · ${t('lobby.guest')}`, 12, '#b8a888').setOrigin(0, 1), 420);
    for (const x of [230, 1050]) {
      const g = this.add.image(x, 470, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a2a).setScale(3).setAlpha(0.22).setDepth(-69);
      if (!settings.reduceEffects) this.tweens.add({ targets: g, alpha: { from: 0.15, to: 0.3 }, scale: { from: 2.8, to: 3.2 }, duration: 300, yoyo: true, repeat: -1 });
    }
  }

  /** Lista de modos (modal): flechas, ENTER elige, ESC cierra; no deja pasar teclas ni clics al lobby. */
  private openModeModal(cur: LobbyMode, pick: (m: LobbyMode) => void): void {
    const D = 60000, objs: Phaser.GameObjects.GameObject[] = [];
    const bg = this.add.rectangle(640, 360, 2600, 720, 0x000000, 0.65).setDepth(D).setInteractive();
    const g = this.add.graphics().setDepth(D + 1); g.fillStyle(0x1d2028, 0.98); g.fillRoundedRect(340, 130, 600, 450, 14); g.lineStyle(1.5, TOK.amber, 1); g.strokeRoundedRect(340, 130, 600, 450, 14);
    const tt = text(this, 640, 162, t('lobby.modeTitle'), 24, TOK.amberLCss, { fontStyle: 'bold' }).setOrigin(0.5).setDepth(D + 2);
    objs.push(bg, g, tt);
    let idx = LOBBY_MODES.indexOf(cur);
    const rowsUi = LOBBY_MODES.map((m, i) => {
      const y = 232 + i * 82, rg = this.add.graphics().setDepth(D + 2);
      const a = text(this, 380, y - 12, t(`lobby.mode.${m}` as never), 20, TOK.cream, { fontStyle: 'bold' }).setOrigin(0, 0.5).setDepth(D + 3); fit(a, 540);
      const b = text(this, 380, y + 14, t(`lobby.modeSub.${m}` as never), 12, TOK.muted).setOrigin(0, 0.5).setDepth(D + 3); fit(b, 540);
      const z = this.add.zone(640, y, 560, 70).setInteractive({ useHandCursor: true }).setDepth(D + 4);
      z.on('pointerover', () => { idx = i; paint(); }); z.on('pointerup', () => choose(i));
      objs.push(rg, a, b, z);
      return rg;
    });
    const hint = text(this, 640, 556, '↑ ↓  ·  ENTER  ·  ESC', 12, TOK.muted).setOrigin(0.5).setDepth(D + 2); objs.push(hint);
    const paint = (): void => rowsUi.forEach((rg, i) => { const y = 232 + i * 82; rg.clear(); rg.fillStyle(i === idx ? 0x3a2a14 : 0x24252b, 1); rg.fillRoundedRect(366, y - 34, 548, 68, 8); rg.lineStyle(i === idx ? 3 : 1, i === idx ? 0xffffff : TOK.line, 1); rg.strokeRoundedRect(366, y - 34, 548, 68, 8); if (LOBBY_MODES[i] === cur) { rg.fillStyle(TOK.amber, 1); rg.fillRect(366, y - 34, 5, 68); } });
    paint();
    const close = (): void => { window.removeEventListener('keydown', key, true); for (const o of objs) o.destroy(); this.modal = null; };
    const choose = (i: number): void => { audio.play('click'); pick(LOBBY_MODES[i]); close(); };
    function key(e: KeyboardEvent): void {
      e.stopPropagation(); e.preventDefault();
      if (e.code === 'ArrowUp') idx = (idx + 3) % 4; else if (e.code === 'ArrowDown') idx = (idx + 1) % 4;
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!e.repeat) choose(idx); return; } else if (e.code === 'Escape') { close(); return; }
      paint();
    }
    window.addEventListener('keydown', key, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
    this.modal = { close };
  }

  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000), o = this.view;
    if (o) o.v?.update(idleState(o.x, o.y, o.aim), dt, false);
  }
}
