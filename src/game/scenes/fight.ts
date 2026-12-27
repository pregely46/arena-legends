import Phaser from 'phaser';
import { ArenaId, ClassId, Difficulty, SlotId, useArena } from '../../sim/config';
import { buildScenery } from '../arenaScene';
import { arenaNeedsLoad, dummyNeedsLoad, fxNeedsLoad } from '../combatArt';
import { startWithPacks } from '../loader';
import { bundledIds, packFor } from '../spritePacks';
import { AiController } from '../../sim/ai';
import { Input, Match, MatchMode, SimEvent, emptyInput } from '../../sim/match';
import { MatchRunner } from '../../sim/runner';
import { audio } from '../audio';
import { viewState } from '../fighterView';
import { CharacterSkin, createSkin } from '../skin';
import type { ResolvedLook } from '../../shop/looks';
import { chooseLooks, looksReady } from '../looksRuntime';
import { applyGrace, newGrace } from '../inputGrace';
import { Hud } from '../hud';
import { Action, clearRankedPending, keyLabel, markRankedStarted, recordMatch, settings } from '../settings';
import { abandonCost } from '../../meta/profile';
import { MatchSummary } from '../../meta/types';
import { COS_BY_ID } from '../../meta/cosmetics';
import { t, tk } from '../../i18n';
import { className } from '../../i18n/game';
type Fid = Exclude<ClassId, 'dummy'>;
import { profile, progress } from '../settings';
import { HEAD_Y, button, panel, text } from '../ui';
import { TeamMarks, teamOf } from '../teams';
import { Nav, btnRow } from '../nav';
import { segmentBlocked } from '../../sim/geometry';
import { Vfx } from '../vfx';
import { applyViewport, view } from '../layout';
import { TouchControls } from '../touch';
import { OnlineRunner } from '../onlineRunner';
import type { NetClient } from '../../net/client';
import { PILOT_BUILD, PilotFx, isPilot } from '../pilot';
import type { Variant } from '../pilotCore';
import type { Predictor } from '../../net/predict';
import type { MatchStartInfo } from '../../net/protocol';
import { PeerViewFilter, SMOOTH_LABEL, peerMode, SMOOTH_T, SmoothMode, parseSmoothMode, effectiveSmooth, autoT } from '../../net/viewfilter';

export interface FightData { arena?: ArenaId; player: ClassId; rival: ClassId; difficulty: Difficulty; mode: MatchMode; ranked?: boolean; matchId?: string; /** aspectos [jugador, rival] elegidos al cargar (v0.7) */ looks?: (ResolvedLook | null)[]; /** v0.8: partida en línea (servidor autoritativo) */ online?: OnlineData }
export interface OnlineData { net: NetClient; pred: Predictor; info: MatchStartInfo; names: [string, string] }

/** Atajos extra del modo ratón (además de las teclas configuradas). */
/** Estrategia de suavizado visual del rival (v0.8.7, experimental): `?suav=a|b|c` → A actual (sin filtro) · B filtro 120 ms · C filtro 200 ms. Sin parámetro: A. */
const SMOOTH_URL: SmoothMode = typeof location !== 'undefined' ? parseSmoothMode(location.search) : 'a';   // lo que PIDE la URL; la estrategia efectiva de cada partida es `this.smooth` (en clasificatorias siempre A)
const NETDEBUG = typeof location !== 'undefined' && /[?&]netdebug/.test(location.search);   // línea de diagnóstico de red en pantalla (celulares sin consola)
const LEGACY_SLOTS: Record<string, SlotId> = { Digit1: 'a1', Digit2: 'a2', Digit3: 'a3', Digit4: 'a4', Numpad1: 'a1', Numpad2: 'a2', Numpad3: 'a3', Numpad4: 'a4' };
/** Color del tajo según la clase (ligero / pesado). */
const SLASH_COL: Record<string, number> = { warrior: 0xdce8ff, assassin: 0xd9c4ff, barbarian: 0xffc890, rogue: 0xc8ff9a };
/** Piloto: forma del tajo del Guerrero por variante (A corte horizontal largo y fino · B revés corto e invertido · C diagonal ancho y cálido). */
const PILOT_SLASH: Record<Variant, { len: number; sy: number; rot: number; col: number; dur: number }> = {
  0: { len: 1.18, sy: 0.75, rot: 0, col: 0xeaf4ff, dur: 0.22 },
  1: { len: 0.78, sy: -0.8, rot: 0.32, col: 0xffffff, dur: 0.16 },
  2: { len: 1.22, sy: 1.3, rot: -0.55, col: 0xffd9a0, dur: 0.3 },
};
/** Piloto: fogonazo de la suelta del Cazador por variante (C añade astillas de madera). */
const PILOT_MUZZLE: Record<Variant, { size: number; col: number; chips: boolean }> = {
  0: { size: 42, col: 0xfff0c0, chips: false }, 1: { size: 30, col: 0xe8f6ff, chips: false }, 2: { size: 48, col: 0xffd9a0, chips: true },
};
const SLASH_STRONG: Record<string, number> = { warrior: 0xff9a3a, assassin: 0xb06aff, barbarian: 0xff5a1a, rogue: 0x6aff3a };
const SLOT_ACTIONS: Partial<Record<Action, SlotId>> = { a1: 'a1', a2: 'a2', a3: 'a3', a4: 'a4', ult: 'ult', dodge: 'dodge' };

export class FightScene extends Phaser.Scene {
  private data0!: FightData;
  match!: Match;
  runner!: MatchRunner;
  views: CharacterSkin[] = [];
  vfx!: Vfx;
  /** Piloto de música, animación y sonido (sólo en la compilación --pilot y con el modo Piloto elegido; presentación pura). */
  pilotFx: PilotFx | null = null;
  private hud!: Hud;
  touch!: TouchControls;
  private held = new Set<string>();
  private marks: TeamMarks[] = [];
  private mouseHeld = false;
  private crosshair!: Phaser.GameObjects.Image;
  private targetG!: Phaser.GameObjects.Graphics;
  private bigText!: Phaser.GameObjects.Text;
  private pauseUi: Phaser.GameObjects.GameObject[] = [];
  private pauseNav: Nav | null = null;
  paused = false;
  /** Hay una clasificatoria en juego (ya empezó el combate): salir cuenta como derrota. */
  rankedLive = false;
  private confirming = false;
  private endTimer = -1;
  private ghostT = 0; private dustT = 0; private stepT = [0, 0]; private stepSeen = [0, 0];
  private distTxt!: Phaser.GameObjects.Text;
  private tipTxt!: Phaser.GameObjects.Text;
  private moved = 0; private lockToggled = false; private tipIdx = -1; private tipT = 0;
  private finished = false;
  private orun: OnlineRunner | null = null;
  /** Filtro visual del rival (sólo online y sólo con ?suav=b|c) y desplazamiento (dibujado − predicho) que se aplica a lo que acompaña al rival. */
  private peerF: PeerViewFilter | null = null; private peerEpoch = 0; private smooth: SmoothMode = 'a';
  private off = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private netTxt: Phaser.GameObjects.Text | null = null; private netT = 0;
  private cleanup: (() => void)[] = [];
  private columnImgs: { c: { x: number; y: number }; img: Phaser.GameObjects.Image }[] = [];

  constructor() { super('fight'); }

  init(d: FightData): void {
    this.data0 = { arena: d.arena ?? 'coliseum', player: d.player ?? 'warrior', rival: d.rival ?? 'mage', difficulty: d.difficulty ?? 'normal', mode: d.mode ?? 'duel', ranked: !!d.ranked, looks: d.looks, online: d.online, matchId: d.matchId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` };
    (this as { runner?: MatchRunner }).runner = undefined; (this as { match?: Match }).match = undefined;
    this.paused = false; this.rankedLive = false; this.confirming = false; this.endTimer = -1; this.finished = false; this.orun = null; this.peerF = null; this.peerEpoch = 0; this.smooth = 'a'; this.off = [{ x: 0, y: 0 }, { x: 0, y: 0 }]; this.netTxt = null; this.mouseHeld = false; this.views = []; this.pauseUi = []; this.cleanup = []; this.moved = 0; this.lockToggled = false; this.tipIdx = -1; this.tipT = 0; this.stepT = [0, 0]; this.stepSeen = [0, 0];
  }

  create(): void {
    applyViewport(this);
    const d = this.data0;
    const training = d.mode === 'training';
    // cualquier camino que llegue aquí sin los atlas cargados (p. ej. un reinicio tras descargarlos) pasa antes por la carga a demanda
    if (!d.looks) d.looks = chooseLooks(d.player as never, training ? 'dummy' : d.rival as never);
    if ([d.player, d.rival].some(id => id !== 'dummy' && bundledIds().includes(id) && !packFor(id)) || !looksReady(d.looks) || arenaNeedsLoad(this, d.arena ?? 'coliseum') || fxNeedsLoad(this) || (training && dummyNeedsLoad(this))) {
      startWithPacks(this, 'fight', this.data0, [d.player, d.rival]);
      return;
    }
    this.cameras.main.setBackgroundColor('#000');
    this.input.setDefaultCursor(settings.controlMode === 'mouse' ? 'none' : 'default');

    // ---- escenario ----
    const arenaId = d.arena ?? 'coliseum';
    useArena(arenaId);
    const scenery = buildScenery(this, arenaId);
    this.columnImgs = scenery.columns.map(({ c, img }) => ({ c, img }));
    this.vfx = new Vfx(this);
    this.vfx.setEmberSpots(scenery.torches.map(({ x, y }) => ({ x, y: y - 20 })));
    this.vfx.setEmberTint(scenery.ambient);

    // ---- partida ----
    if (d.online) {
      // partida en línea: la simulación autoritativa vive en el servidor; aquí hay una réplica con predicción (ver net/predict.ts)
      this.orun = new OnlineRunner(d.online.pred, d.online.net);
      this.smooth = typeof location !== 'undefined' ? effectiveSmooth(location.search, d.online.pred.info.kind) : 'a';   // clasificatoria: SIEMPRE A, aunque la URL pida otra
      if (this.smooth === 'd') this.peerF = new PeerViewFilter(0);
      else if (SMOOTH_T[this.smooth] > 0) this.peerF = new PeerViewFilter(SMOOTH_T[this.smooth]);
      this.match = this.orun.view;
      this.runner = this.orun as unknown as MatchRunner;
      this.cleanup.push(() => this.orun?.destroy());
    } else {
      this.match = new Match({ a: d.player, b: d.rival, mode: d.mode, arena: arenaId });
      const seed = Math.floor(Math.random() * 1e9);
      this.runner = new MatchRunner(this.match, 0, [null, training ? null : new AiController(1, d.difficulty, seed)]);
    }
    this.views = [createSkin(this, d.player, 0, d.looks[0] ?? null), createSkin(this, training ? 'dummy' : d.rival, 1, d.looks[1] ?? null)];
    if (PILOT_BUILD && isPilot() && !d.online && !training) {
      const ps = Number(new URLSearchParams(location.search).get('pseed'));
      this.pilotFx = new PilotFx([d.player, d.rival], this.views, ps > 0 ? ps : Math.floor(Math.random() * 1e9) + 1, () => this.match.time);
    }
    // identificación de equipos: jugador azul / rival rojo, también en espejo (ver teams.ts)
    this.marks = [0, 1].map(i => {
      const tm = teamOf(i), cls = i === 0 ? d.player : training ? 'dummy' : d.rival;
      const toneHue = i === 0 ? COS_BY_ID[progress.equipped.tone]?.art.hue : undefined;
      if (!(training && i === 1)) this.views[i].setTeam?.(toneHue ?? tm.hue);
      const rivalRing = d.online ? (d.online.info.players[1 - d.online.info.side].loadout.ring ?? 'rg_plain') : 'rg_plain';
      const ring = (i === 0 ? progress.equipped.ring : rivalRing).replace('rg_', '') as 'plain';
      const label = i === 0 ? t('hud.you') : d.online ? d.online.names[1] : training ? t('team.dummy') : t('hud.ai');
      return new TeamMarks(this, { team: tm, label, ring, big: settings.teamBig }, HEAD_Y[cls] ?? 104);
    });
    this.hud = new Hud(this, d.player, training ? 'dummy' : d.rival, training, s => this.pressSlot(s), d.looks);
    this.touch = new TouchControls(this, d.player, { press: s => this.pressSlot(s), lock: () => { this.lockToggled = true; this.toggleLock(); }, pause: () => this.togglePause(true), paused: () => this.paused });
    this.hud.setSlotsVisible(!this.touch.visible);
    this.crosshair = this.add.image(640, 360, 'aim').setDepth(25000).setAlpha(0.95).setVisible(settings.controlMode === 'mouse');
    this.targetG = this.add.graphics().setDepth(9000);
    this.bigText = text(this, 640, 300, '', 96, '#fff0c0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 12 }).setOrigin(0.5).setDepth(16000).setAlpha(0);
    if (training) {
      this.tipTxt = text(this, 640, 112, '', 16, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4, align: 'center' }).setOrigin(0.5, 0).setDepth(10001);
      this.distTxt = text(this, 640, 300, '', 13, '#e9d6a6', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(9001).setVisible(false);
    }
    if (d.online) this.netTxt = text(this, 640, 128, '', 13, '#cfe6c0', { stroke: '#000', strokeThickness: 3, align: 'center' }).setOrigin(0.5, 0).setDepth(10002);
    this.netDbg = null;
    if (d.online && NETDEBUG) this.netDbg = this.add.text(8, 8, '', { fontFamily: 'monospace', fontSize: '12px', color: '#d8ffd0', backgroundColor: '#000000b0', padding: { x: 6, y: 4 }, lineSpacing: 2 }).setDepth(10003).setScrollFactor(0);
    const hint = text(this, 1262 + view.off, 705, settings.controlMode === 'mouse' ? t('fight.hintMouse') : t('fight.hintKeys', { k: keyLabel(settings.keys.lock) }), 12, '#a89878', { stroke: '#000', strokeThickness: 2 }).setOrigin(1, 1).setDepth(10001).setAlpha(0.8);
    hint.setVisible(!this.touch.visible);

    // ---- entrada ----
    this.held.clear();
    const mouseMode = settings.controlMode === 'mouse';
    const keyToAction = (code: string): Action | null => { for (const a of Object.keys(settings.keys) as Action[]) if (settings.keys[a] === code) return a; return null; };
    const onKey = (e: KeyboardEvent): void => {
      const act = keyToAction(e.code);
      if (act || e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      this.held.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Escape') { if (this.confirming) { this.closeConfirm(); return; } this.togglePause(); return; }
      if (this.paused) return;
      if (e.code === 'KeyT' && training) { for (const s of Object.keys(this.match.fighters[0].cd) as SlotId[]) this.match.fighters[0].cd[s] = 0; audio.play('ready'); return; }
      if (act === 'lock') { this.lockToggled = true; this.toggleLock(); return; }
      const slot = act ? SLOT_ACTIONS[act] : (mouseMode ? LEGACY_SLOTS[e.code] : undefined);
      if (slot) this.pressSlot(slot);
    };
    const onKeyUp = (e: KeyboardEvent): void => { this.held.delete(e.code); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    this.cleanup.push(() => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      audio.unlock();
      if (p.button !== 0 || p.wasTouch || this.paused || settings.controlMode !== 'mouse') return;
      if (over.length > 0 || this.hud.overUi || p.y > 636) return; // clic sobre la interfaz: nunca ataca
      this.mouseHeld = true;
    });
    this.input.on('pointerup', () => { this.mouseHeld = false; });
    const dropInput = (): void => { this.mouseHeld = false; this.held.clear(); this.touch.reset(); };
    const onVis = (): void => { if (document.hidden) this.autoPause(); };
    document.addEventListener('visibilitychange', onVis);
    this.game.events.on(Phaser.Core.Events.BLUR, () => { dropInput(); this.autoPause(); });
    this.cleanup.push(() => { document.removeEventListener('visibilitychange', onVis); this.game.events.off(Phaser.Core.Events.BLUR); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { for (const c of this.cleanup) c(); this.pilotFx?.stop(); audio.music(null); this.input.setDefaultCursor('default'); this.vfx.clear(); this.hud.destroy(); this.marks.forEach(m => m.destroy()); });

    audio.unlock(); audio.applyVolumes(); audio.setSurface(arenaId); audio.music('combat', arenaId);
    if (new URLSearchParams(location.search).has('debug')) { (window as unknown as { __arena: FightScene }).__arena = this; (window as unknown as { __netReport: () => unknown }).__netReport = () => this.orun ? { ...this.orun.net.metrics.report(), rtt: this.orun.net.rtt, replays: this.orun.pred.stats } : null; }
  }

  // ------------------------------------------------------------------ entrada y pausa

  pressSlot(s: SlotId): void {
    if (this.paused || this.match.state === 'ended') return;
    audio.unlock();
    this.runner.press(0, s);
  }

  private autoPause(): void { if (this.orun) return; if (!this.paused && this.match && this.match.state !== 'ended') this.togglePause(true); }

  togglePause(force?: boolean): void {
    if (this.match.state === 'ended' || this.finished) return;
    if (this.orun) { if (force !== false) this.askAbandon(); return; }   // en línea no hay pausa: sólo abandonar
    const want = force ?? !this.paused;
    if (want === this.paused) return;
    this.paused = want;
    if (want) {
      this.touch.reset(); this.runner.pause(); audio.suspend(); this.mouseHeld = false; this.input.setDefaultCursor('default'); this.crosshair.setVisible(false);
      const bg = this.add.rectangle(640, 360, 2400, 720, 0x000000, 0.62).setDepth(30000).setInteractive();
      const pn = panel(this, 640, 360, 760, 520).setDepth(30001);
      const ptitle = text(this, 640, 140, t('pause.title'), 44, '#ffe9a0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 8 }).setOrigin(0.5).setDepth(30002);
      const b1 = button(this, 640, 220, t('pause.resume'), () => this.togglePause(false), { w: 320, primary: true, depth: 30002 });
      const live = this.rankedLive;
      // En una clasificatoria en juego no se puede reiniciar (evitaría la derrota); sólo abandonar, con confirmación.
      const b2 = live ? null : button(this, 640, 288, t('pause.restart'), () => { this.scene.restart({ ...this.data0, matchId: undefined }); }, { w: 320, depth: 30002 });
      const b3 = button(this, 640, live ? 288 : 356, live ? t('pause.forfeit') : t('pause.quitMenu'), () => { if (live) this.askAbandon(); else this.scene.start('menu'); }, { w: 320, depth: 30002 });
      const K = settings.keys, kl = (a: Action): string => keyLabel(K[a]);
      const mouse = settings.controlMode === 'mouse';
      const mv = `${kl('up')} ${kl('left')} ${kl('down')} ${kl('right')}`, abl = `${kl('a1')} ${kl('a2')} ${kl('a3')} ${kl('a4')}`;
      const lines = mouse
        ? [t('pause.ctlMouse1', { mv, b: kl('basic') }), t('pause.ctl2', { ab: abl, u: kl('ult'), d: kl('dodge') })]
        : [t('pause.ctlKeys1', { mv, b: kl('basic') }), t('pause.ctl2', { ab: abl, u: kl('ult'), d: kl('dodge') }), t('pause.ctl3', { l: kl('lock') })];
      const h = text(this, 640, 430, lines.join('\n') + '\n' + t('pause.frozen'), 14, '#d8c9a2', { align: 'center', lineSpacing: 6 }).setOrigin(0.5, 0).setDepth(30002);
      const tips = [tk(`cls.${this.data0.player}.tip1`), tk(`cls.${this.data0.player}.tip2`)];
      const tipT = tips.length ? text(this, 640, 546, t('pause.tip', { cls: className(this.data0.player), tip: tips[Math.floor(this.time.now / 1000) % tips.length] }), 13, '#ffe9a0', { align: 'center', wordWrap: { width: 680 } }).setOrigin(0.5, 0).setDepth(30002) : null;
      const hint = text(this, 640, 600, t('pause.hint'), 13, '#a89878').setOrigin(0.5).setDepth(30002);
      this.pauseNav = new Nav(this, [b1, b2, b3].filter((b): b is NonNullable<typeof b> => !!b).map(btnRow), { start: 0 });
      this.pauseUi = [bg, pn, ptitle, b1, ...(b2 ? [b2] : []), b3, h, hint, ...(tipT ? [tipT] : [])];
    } else {
      for (const o of this.pauseUi) o.destroy();
      this.pauseUi = []; this.pauseNav?.destroy(); this.pauseNav = null;
      this.runner.resume(); audio.resume(); this.input.setDefaultCursor(settings.controlMode === 'mouse' ? 'none' : 'default'); this.crosshair.setVisible(settings.controlMode === 'mouse');
    }
  }

  /** Advertencia previa al abandono de una clasificatoria en juego. */
  private askAbandon(): void {
    if (this.confirming) return;
    this.confirming = true;
    this.pauseNav?.destroy(); this.pauseNav = null;
    const cost = this.orun ? 0 : abandonCost(profile.points, this.data0.difficulty);
    const pn = panel(this, 640, 360, 620, 300).setDepth(30010);
    const atitle = text(this, 640, 262, t('abandon.title'), 34, '#ffe9a0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 6 }).setOrigin(0.5).setDepth(30011);
    const msg = text(this, 640, 330, this.orun ? t('online.abandonMsg') : t('abandon.msg', { n: Math.abs(cost) }), 17, '#f0d9a8', { align: 'center', lineSpacing: 6 }).setOrigin(0.5).setDepth(30011);
    const stay = button(this, 520, 420, t('abandon.stay'), () => this.closeConfirm(), { w: 240, primary: true, depth: 30011 });
    const quit = button(this, 760, 420, t('abandon.quit'), () => this.abandon(), { w: 240, depth: 30011 });
    const hint = text(this, 640, 478, t('abandon.hint'), 13, '#a89878').setOrigin(0.5).setDepth(30011);
    this.confirmUi = [pn, atitle, msg, stay, quit, hint];
    this.pauseNav = new Nav(this, [stay, quit].map(btnRow), { start: 0, axis: 'h' });
  }
  private confirmUi: Phaser.GameObjects.GameObject[] = [];
  private closeConfirm(): void {
    if (!this.confirming) return;
    this.confirming = false;
    for (const o of this.confirmUi) o.destroy();
    this.confirmUi = []; this.pauseNav?.destroy(); this.pauseNav = null;
    // vuelve al menú de pausa
    if (this.orun) return;   // en línea la partida sigue corriendo: no hay menú de pausa al que volver
    for (const o of this.pauseUi) o.destroy();
    this.pauseUi = []; this.paused = false; this.togglePause(true);
  }
  /** Abandono confirmado: derrota registrada (una sola vez) y pantalla de resultados. */
  private abandon(): void {
    if (this.orun) { this.orun.net.send({ t: 'forfeit' }); this.closeConfirm(); return; }   // el servidor decide: llega el resultado
    if (this.finished) return;
    this.finished = true;
    const m = this.match, [a, b] = m.fighters;
    const report = recordMatch(this.summary(1, true));
    clearRankedPending();
    audio.music(null);
    this.scene.start('results', { data: this.data0, winner: 1, reason: 'abandon', time: m.time, hp: [a.hp / a.maxHp, b.hp / b.maxHp], stats: [a.stats, b.stats], report, summary: this.lastSummary });
  }

  toggleLock(): void {
    if (this.paused || this.match.state === 'ended') return;
    this.runner.toggleLock(0);
  }

  /** Entrada del jugador. Modo teclado (predeterminado): el puntero no se lee en absoluto. */
  private grace = newGrace();
  private readInput(): Input {
    const K = settings.keys, h = this.held;
    const g = applyGrace(this.grace, (h.has(K.right) ? 1 : 0) - (h.has(K.left) ? 1 : 0), (h.has(K.down) ? 1 : 0) - (h.has(K.up) ? 1 : 0), performance.now() / 1000);
    const mx = g.mx, my = g.my;
    const t = this.touch;
    if (t.visible && (t.mx !== 0 || t.my !== 0 || t.basic)) {
      // controles táctiles: igual que el teclado (se orienta hacia donde se mueve, apunta al objetivo fijado)
      return { ...emptyInput(), mx: Math.max(-1, Math.min(1, mx + t.mx)), my: Math.max(-1, Math.min(1, my + t.my)), free: false, basic: h.has(K.basic) || t.basic };
    }
    if (settings.controlMode === 'mouse' && !t.visible) {
      const p = this.input.activePointer;
      return { ...emptyInput(), mx, my, free: true, ax: p.worldX, ay: p.worldY, basic: this.mouseHeld || h.has(K.basic) };
    }
    return { ...emptyInput(), mx, my, free: false, basic: h.has(K.basic) };
  }

  // ------------------------------------------------------------------ bucle

  private lastUpd = 0;
  private netDbg: Phaser.GameObjects.Text | null = null;
  override update(_t: number, dtMs: number): void {
    if (!this.runner || !this.match) return; // esperando la carga a demanda de los atlas
    const w0 = performance.now();
    const real = Math.min(0.1, dtMs / 1000);
    const p = this.input.activePointer;
    if (settings.controlMode === 'mouse') this.crosshair.setPosition(p.worldX, p.worldY).setAlpha(this.hud.overUi || p.y > 636 ? 0.25 : 0.95);

    if (!this.paused) {
      const events = this.runner.advance(real, this.readInput());
      if (events.length) this.consume(events);
    }
    const dt = this.vfx.update(this.paused ? 0 : real);
    const alpha = this.paused ? 1 : this.runner.alpha;
    const m = this.match;
    for (let i = 0; i < 2; i++) {
      const f = m.fighters[i];
      const st = viewState(f, m, alpha);
      if (i === 1 && this.peerF) {
        if (this.smooth === 'd') {   // D: la constante sigue al RTT medido, con cambios lentos (≤ 40 ms por segundo) para que no se note
          const goal = autoT(this.orun!.net.rtt), step = 0.04 * real, cur = this.peerF.T;
          const nt = cur < goal ? Math.min(goal, cur + step) : Math.max(goal, cur - step); this.peerF.setT(nt < 0.008 && goal === 0 ? 0 : nt);
        }
        // SÓLO PRESENTACIÓN: la posición con la que se DIBUJA al rival se suaviza; `f` (la simulación predictiva) no se toca
        if (this.orun!.epoch !== this.peerEpoch) { this.peerEpoch = this.orun!.epoch; this.peerF.reset(st.x, st.y); }
        const raw = { x: st.x, y: st.y };
        const p = this.peerF.update(raw.x, raw.y, real, peerMode(f, m.state === 'ended', this.paused), f.cls.radius);
        st.x = p.x; st.y = p.y;
        this.off[1].x = p.x - raw.x; this.off[1].y = p.y - raw.y;
      }
      this.views[i].update(st, dt, !settings.flashes);
      this.marks[i].update(st.x, st.y, dt, st.dead);
      if (!this.paused) this.ambientFx(i, st.vx, st.vy, f.dash?.kind ?? null, real);
    }
    // las columnas se vuelven translúcidas si un luchador queda justo detrás
    for (const { c, img } of this.columnImgs) {
      let behind = false;
      for (let k = 0; k < 2; k++) { const f = m.fighters[k]!, fy = f.y + this.off[k]!.y, fx = f.x + this.off[k]!.x; if (fy < c.y - 6 && fy > c.y - 120 && Math.abs(fx - c.x) < 48) behind = true; }
      img.setAlpha(Phaser.Math.Linear(img.alpha, behind ? 0.4 : 1, 0.25));
    }
    this.drawTarget(alpha);
    if (this.data0.mode === 'training' && !this.paused) this.trainingTips(real);
    this.vfx.drawGround(m);
    this.vfx.syncProjectiles(m, dt, alpha);
    this.hud.update(m, real);
    this.touch.update(m.fighters[0], this.paused);

    if (this.orun && this.netTxt) this.drawNet(real);
    if (this.orun) { const w1 = performance.now(); if (this.lastUpd) this.orun.net.metrics.onFrame(w0 - this.lastUpd, w1 - w0); this.lastUpd = w0; }
    if (m.state === 'ended' && !this.finished) {
      if (this.endTimer < 0) this.endTimer = 0;
      this.endTimer += real;
      if (this.endTimer > (m.mode === 'duel' ? 2.2 : 0)) this.finish();
    }
  }

  /** Indicador del objetivo fijado y flecha de orientación del jugador, dibujados sobre el suelo. */
  private drawTarget(alpha: number): void {
    const g = this.targetG; g.clear();
    if (this.paused && !this.match) return;
    const m = this.match, me = m.fighters[0], foe = m.fighters[1];
    if (m.state === 'ended') return;
    const t = this.time.now / 1000;
    const mx = me.px + (me.x - me.px) * alpha, my = me.py + (me.y - me.py) * alpha;
    const fx = foe.px + (foe.x - foe.px) * alpha + this.off[1].x, fy = foe.py + (foe.y - foe.py) * alpha + this.off[1].y;
    if (settings.controlMode === 'keyboard') {
      // flecha de ataque: hacia el objetivo si está fijado, o hacia la última orientación
      const a = me.aim, r = 34;
      const col = me.locked ? 0xffd36a : 0xffffff;
      g.fillStyle(col, 0.5);
      const tx = mx + Math.cos(a) * (r + 10), ty = my + Math.sin(a) * (r + 10);
      g.fillTriangle(tx + Math.cos(a) * 9, ty + Math.sin(a) * 9, tx + Math.cos(a + 2.4) * 8, ty + Math.sin(a + 2.4) * 8, tx + Math.cos(a - 2.4) * 8, ty + Math.sin(a - 2.4) * 8);
    }
    if (me.locked && !foe.dead) {
      const los = !segmentBlocked(me.x, me.y, foe.x, foe.y, 0);
      const col = los ? 0xffd36a : 0xff6a4a;
      const r = foe.cls.radius + 12 + Math.sin(t * 5) * 1.5;
      g.lineStyle(3, col, 0.95); g.strokeEllipse(fx, fy + 6, r * 2.1, r * 0.95 * 2.1);
      for (let i = 0; i < 4; i++) {
        const an = t * 1.6 + (i * Math.PI) / 2;
        g.fillStyle(col, 0.95); g.fillTriangle(fx + Math.cos(an) * (r + 7), fy + 6 + Math.sin(an) * (r + 7) * 0.95, fx + Math.cos(an + 0.2) * (r - 1), fy + 6 + Math.sin(an + 0.2) * (r - 1) * 0.95, fx + Math.cos(an - 0.2) * (r - 1), fy + 6 + Math.sin(an - 0.2) * (r - 1) * 0.95);
      }
      // marca sobre la cabeza del rival
      const hy = fy - (HEAD_Y[foe.cls.id] ?? 104) - 62 + Math.sin(t * 4) * 2;
      if (los) { g.fillStyle(col, 1); g.fillTriangle(fx - 7, hy - 9, fx + 7, hy - 9, fx, hy + 1); }
      else { g.lineStyle(4, col, 1); g.lineBetween(fx - 7, hy - 9, fx + 7, hy + 3); g.lineBetween(fx + 7, hy - 9, fx - 7, hy + 3); } // sin línea de visión: una X, no sólo otro color
    }
    if (this.data0.mode === 'training') this.drawTraining(me, foe, mx, my, fx, fy);
  }

  /** Consejos breves de entrenamiento: avanzan solos a medida que probás cada cosa. */
  private trainingTips(dt: number): void {
    const f = this.match.fighters[0], K = settings.keys, kl = (a: Action): string => keyLabel(K[a]);
    const mouse = settings.controlMode === 'mouse';
    const used = (s: SlotId): number => f.stats.abilitiesUsed[s] ?? 0;
    const mv = `${kl('up')} ${kl('left')} ${kl('down')} ${kl('right')}`;
    const tips: { text: string; done: () => boolean }[] = [
      { text: mouse ? t('train.t1m', { mv }) : t('train.t1k'), done: () => this.moved > 1.0 },
      { text: mouse ? t('train.t2m', { b: kl('basic') }) : t('train.t2k', { b: kl('basic') }), done: () => f.stats.meleeThrown + f.stats.projFired >= 3 },
      { text: t('train.t3', { l: kl('lock') }), done: () => this.lockToggled },
      { text: t('train.t4', { a1: kl('a1'), a2: kl('a2'), a3: kl('a3'), a4: kl('a4') }), done: () => used('a1') + used('a2') + used('a3') + used('a4') >= 3 },
      { text: t('train.t5', { d: kl('dodge') }), done: () => used('dodge') >= 1 },
      { text: t('train.t6', { u: kl('ult') }), done: () => used('ult') >= 1 },
    ];
    this.tipT += dt;
    if (f.vx * f.vx + f.vy * f.vy > 400) this.moved += dt;
    if (this.tipIdx < 0 && this.tipT > 0.3) this.tipIdx = 0;
    if (this.tipIdx >= 0 && this.tipIdx < tips.length && tips[this.tipIdx].done()) this.tipIdx++;
    this.tipTxt.setText(this.tipIdx >= 0 && this.tipIdx < tips.length ? tips[this.tipIdx].text : t('train.free'));
  }

  /** Entrenamiento: anillos de alcance alrededor del jugador y distancia al muñeco. */
  private drawTraining(me: Match['fighters'][0], foe: Match['fighters'][1], mx: number, my: number, fx: number, fy: number): void {
    const g = this.targetG;
    const basic = me.cls.abilities.basic!;
    const reach = basic.kind === 'melee' ? basic.range! + me.cls.radius : (basic.speed! * (basic.life ?? 1));
    g.lineStyle(2, 0xffffff, 0.28); g.strokeEllipse(mx, my + 6, reach * 2, reach * 2 * 0.95);
    const ult = me.cls.abilities.ult;
    if (ult?.range) { g.lineStyle(1.5, 0xc080ff, 0.22); g.strokeEllipse(mx, my + 6, ult.range * 2, ult.range * 2 * 0.95); }
    const d = Math.round(Math.hypot(me.x - foe.x, me.y - foe.y));
    this.distTxt.setText(t('train.dist', { d, r: Math.round(reach) })).setPosition(fx, fy - 112).setVisible(true);
  }

  private ambientFx(i: number, vx: number, vy: number, dash: string | null, dt: number): void {
    const f = this.at(this.match.fighters[i], i)!;   // el polvo y las estelas salen de donde se DIBUJA al luchador
    if (f.dead) return;
    const sp = Math.hypot(vx, vy);
    this.dustT -= dt / 2;
    if (sp > 150 && Math.random() < dt * 9 * settings.particles) this.vfx.burst('dust', f.x - (vx / sp) * 12, f.y + 6, 1);
    const view = this.views[i]; const fs = view?.footsteps;
    if (fs !== undefined) {
      // pasos sincronizados con los apoyos reales de la animación de carrera
      if (fs !== this.stepSeen[i]) { this.stepSeen[i] = fs; if (sp > 90 && !dash && (i === 0 || sp > 120)) audio.play(f.cls.id === 'warrior' || f.cls.id === 'barbarian' ? 'stepHeavy' : 'step', i === 0 ? 1 : 0.4); }
    } else if (sp > 90 && !dash) { this.stepT[i] -= dt * (sp / 240); if (this.stepT[i] <= 0) { this.stepT[i] = 0.3; if (i === 0 || sp > 120) audio.play(f.cls.id === 'warrior' || f.cls.id === 'barbarian' ? 'stepHeavy' : 'step', i === 0 ? 1 : 0.4); } } else this.stepT[i] = 0.05;
    if (dash === 'charge' && f.cls.id === 'warrior') {
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = 0.035;
        this.vfx.flare(f.x, f.y - 30, 60, 0xff6a4a, 0.25);
      }
      this.vfx.burst('dust', f.x, f.y + 14, 2);
    }
  }

  // ------------------------------------------------------------------ eventos de la simulación → efectos y sonido

  /** Vista de un luchador con la posición con la que se dibuja (igual a la simulada si no hay filtro). Sólo para colocar efectos; no se escribe nunca. */
  private at<T extends { x: number; y: number }>(f: T | undefined, i: number): T | undefined {
    const o = this.off[i];
    if (!f || !o || (o.x === 0 && o.y === 0)) return f;
    return Object.create(f, { x: { value: f.x + o.x }, y: { value: f.y + o.y } }) as T;
  }
  /** Los eventos que ocurren SOBRE el rival (golpes recibidos, sus lanzamientos) se dibujan donde se ve al rival, no donde lo predice la simulación. */
  private shiftEv(e: SimEvent): SimEvent {
    const o = this.off[1];
    if ((o.x === 0 && o.y === 0) || e.x === undefined || e.y === undefined) return e;
    const onFoe = e.target === 1 && (e.type === 'hit' || e.type === 'flurryHit' || e.type === 'projHit' || e.type === 'damage');
    const byFoe = e.who === 1 && (e.type === 'swing' || e.type === 'cast' || e.type === 'dash' || e.type === 'roll' || e.type === 'channel' || e.type === 'ambush' || e.type === 'shadow' || e.type === 'fury' || e.type === 'nova');
    return onFoe || byFoe ? { ...e, x: e.x + o.x, y: e.y + o.y } : e;
  }

  private consume(events: SimEvent[]): void {
    const m = this.match, V = this.vfx;
    for (let e of events) {
      e = this.shiftEv(e);
      if (this.peerF && e.who === 1 && (e.type === 'dash' || e.type === 'roll' || e.type === 'blink')) this.peerF.notifyDisplacement();   // las habilidades del rival llegan con el estado del servidor: sin retraso extra mientras se mueve
      const who = e.who !== undefined ? this.at(m.fighters[e.who], e.who) : undefined;
      const tgt = e.target !== undefined ? this.at(m.fighters[e.target], e.target) : undefined;
      switch (e.type) {
        case 'countdown': this.announce(String(e.n), 0.9); audio.play(e.n === 1 ? 'tickLast' : 'tick'); break;
        case 'start': if (this.data0.ranked && this.match.mode !== 'training') { this.rankedLive = true; markRankedStarted({ id: this.data0.matchId!, player: this.data0.player as Fid, rival: this.data0.rival as Fid, diff: this.data0.difficulty, startedAt: Date.now() }); } this.announce(t('fight.go'), 1.1, 64); audio.play('go'); V.flashScreen(0xffe9a0, 0.15, 260); break;
        case 'cast': {
          this.pilotFx?.cast(e);
          const snd: Record<string, string> = { fire: 'fireCharge', fury: 'furyCharge', arrowPierce: 'bowDraw', arrowSnare: 'bowDraw', rain: 'bowDraw', devastate: 'axeCharge', frenzy: 'frenzyCharge', roar: 'roarCharge', dance: 'shadowCharge', ambush: 'ambushCharge', stab: 'stabCharge', trap: 'trapSet' };
          if (e.fx && snd[e.fx]) audio.play(snd[e.fx]);
          if (e.fx === 'frenzy' || e.fx === 'roar') V.flare(who?.x ?? 0, (who?.y ?? 0) - 40, 150, 0xff5a2a, 0.5);
          break;
        }
        case 'swing': {
          const v = this.views[e.who!];
          const cid = who?.cls.id ?? 'warrior';
          const heavy = e.fx === 'heavy' || e.fx === 'devastate', bash = e.fx === 'bash', stab = e.fx === 'stab';
          const pv = this.pilotFx ? this.pilotFx.take(e) : -1;   // piloto: variante A/B/C del ataque básico (-1 = no aplica)
          v.triggerAction(e.slot!, heavy ? (e.fx === 'devastate' ? 0.4 : 0.34) : bash ? 0.3 : stab ? 0.3 : 0.24);
          const a = e.angle!, r = e.radius!;
          const landed = e.n === 1;
          const col = heavy ? (SLASH_STRONG[cid] ?? 0xff9a3a) : bash ? 0xffe680 : stab ? 0xff7a9a : (SLASH_COL[cid] ?? 0xdce8ff);
          // al aire: el tajo es más tenue y corto, sin chispas, y suena a "whoosh"; si acierta, se ve y suena distinto (ver onHit)
          if (pv >= 0) { const P = PILOT_SLASH[pv as Variant]; V.slash(e.x! + Math.cos(a) * r * 0.45, e.y! - 22 + Math.sin(a) * r * 0.3, a, r * P.len * (landed ? 1 : 0.85), P.col, landed ? P.dur : P.dur * 0.75, { sy: P.sy, rot: P.rot }); }
          else V.slash(e.x! + Math.cos(a) * r * 0.45, e.y! - 22 + Math.sin(a) * r * 0.3, a, r * (heavy ? 1.25 : stab ? 0.9 : 1.05) * (landed ? 1 : 0.85), col, landed ? (heavy ? 0.3 : 0.22) : 0.16);
          if (e.fx === 'devastate' && landed) { V.shake(0.004, 140); V.burst('dust', e.x! + Math.cos(a) * r * 0.8, e.y! + 10 + Math.sin(a) * r * 0.5, 8); }
          const snd = cid === 'barbarian' ? (heavy ? 'axeHeavy' : 'axeSwing') : (cid === 'assassin' || cid === 'rogue') ? (stab ? 'stab' : 'daggerSwing') : heavy ? 'heavy' : 'swing';
          if (!landed) V.burst('dust', e.x! + Math.cos(a) * r * 0.7, e.y! + 8 + Math.sin(a) * r * 0.4, 3);
          if (pv >= 0) this.pilotFx!.swing(e, pv as Variant, landed);
          else if (!landed) audio.play(snd === 'swing' ? 'whoosh' : snd === 'heavy' ? 'heavyMiss' : snd, 0.5);
          else audio.play(snd);
          break;
        }
        case 'hit': this.onHit(e); break;
        case 'damage':
          if (e.text === 'poison' && tgt && (e.amount ?? 0) > 0 && settings.damageNumbers) { V.floatText(tgt.x, tgt.y - 60, String(Math.max(1, Math.round(e.amount!))), '#8aff4a', 17, 30, 0.6); if (Math.random() < 0.5) V.burst('arcane', tgt.x, tgt.y - 40, 2, undefined, 360, [0x7aff3a]); }
          break;
        case 'projectile': {
          this.views[e.who!].triggerAction(e.slot!, e.fx === 'fire' ? 0.42 : 0.28);
          const fx = e.fx ?? '';
          const apv = this.pilotFx && fx === 'arrow' ? this.pilotFx.take(e) : -1;   // piloto: flecha básica con variante A/B/C
          if (apv >= 0) this.pilotFx!.shot(e, apv as Variant);
          else if (fx === 'fire') audio.play('fireLaunch');
          else if (fx.startsWith('arrow')) audio.play(fx === 'arrowPierce' ? 'bowHeavy' : fx === 'arrowSnare' ? 'bowSnare' : 'bowShot');
          else if (fx === 'dagger') audio.play('daggerThrow');
          else audio.play('arcane');
          const fc = fx === 'fire' ? 0xff8a2a : fx === 'arrowPierce' ? 0xffd040 : fx === 'arrowSnare' ? 0x9ce4ff : fx === 'dagger' ? 0x9aff6a : fx.startsWith('arrow') ? 0xfff0c0 : 0x8fd6ff;
          if (apv >= 0) { const P = PILOT_MUZZLE[apv as Variant]; V.flare(e.x!, e.y! - 34, P.size, P.col, 0.2); if (P.chips) V.burst('dust', e.x!, e.y! - 30, 3, undefined, 360, 0xc89a60); }
          else V.flare(e.x!, e.y! - 34, fx === 'fire' ? 64 : 40, fc, 0.2);
          break;
        }
        case 'projHit': {
          e.y = e.y! - 30;
          const fx = e.fx ?? '';
          if (fx === 'arrow') this.pilotFx?.flightEnd(e.n);
          if (fx === 'fire') {
            V.burst('fire', e.x!, e.y!, 18); V.burst('sparks', e.x!, e.y!, 14); V.burst('smoke', e.x!, e.y!, 5);
            V.shockwave(e.x!, e.y!, 80, 0xff8a2a, 0.4); V.flare(e.x!, e.y!, 150, 0xffb050, 0.3); V.blast('fireball', e.x!, e.y!, 170, 0.42); audio.play('explosion');
          } else if (fx === 'arrowSnare') { V.blast('frost_nova', e.x!, e.y!, 96, 0.35); V.burst('ice', e.x!, e.y!, 12); V.shockwave(e.x!, e.y!, 56, 0x9ce4ff, 0.35); V.flare(e.x!, e.y!, 90, 0x9ce4ff, 0.25); audio.play('snare'); }
          else if (fx === 'arrowPierce') { V.burst('sparks', e.x!, e.y!, 16, undefined, 360, [0xffe080, 0xffffff]); V.shockwave(e.x!, e.y!, 60, 0xffd040, 0.3); V.flare(e.x!, e.y!, 110, 0xffd040, 0.25); }
          else if (fx.startsWith('arrow')) V.burst('sparks', e.x!, e.y!, 6, undefined, 360, [0xfff0c0, 0xffffff]);
          else if (fx === 'dagger') { V.burst('arcane', e.x!, e.y!, 10, undefined, 360, [0x9aff6a, 0x4aff2a]); V.flare(e.x!, e.y!, 70, 0x7aff3a, 0.2); }
          else { V.burst('arcane', e.x!, e.y!, 9); V.flare(e.x!, e.y!, 70, 0xa99cff, 0.2); V.blast('arcane_orb', e.x!, e.y!, 78, 0.3); }
          break;
        }
        case 'projBlock': {
          e.y = e.y! - 30;
          const fx = e.fx ?? '';
          if (fx === 'arrow' && this.pilotFx) { this.pilotFx.flightEnd(e.n); if (e.text === 'column' || e.text === 'wall') { V.burst('sparks', e.x!, e.y!, 8, undefined, 360, [0xfff0c0, 0xd8c8a0]); V.burst('dust', e.x!, e.y!, 3); this.pilotFx.arrowStone(e); break; } if (e.text === 'expired') break; }
          if (e.text === 'smoke') { V.burst('smoke', e.x!, e.y!, 6); V.burst('dust', e.x!, e.y!, 4); audio.play('smokeHit', 0.5); break; }
          if (e.text === 'expired') { V.burst(fx === 'fire' ? 'fire' : 'arcane', e.x!, e.y!, 6); break; }
          V.burst('sparks', e.x!, e.y!, 8, undefined, 360, fx === 'fire' ? [0xffb040, 0xff6a14] : fx.startsWith('arrow') || fx === 'dagger' ? [0xfff0c0, 0xd8c8a0] : [0xbfe0ff, 0xa99cff]);
          V.burst('dust', e.x!, e.y!, 3);
          if (fx === 'fire') { V.burst('fire', e.x!, e.y!, 10); V.blast('fireball', e.x!, e.y!, 110, 0.32); V.shockwave(e.x!, e.y!, 60, 0xff8a2a, 0.3); audio.play('explosion', 0.4); V.shake(0.002, 90); } else audio.play(fx.startsWith('arrow') || fx === 'dagger' ? 'arrowStick' : 'hit', 0.3);
          break;
        }
        case 'dash':
          if (e.text === 'leap') { audio.play(e.fx === 'warleap' ? 'warLeap' : 'leapHop'); V.burst('dust', e.x!, e.y! + 14, e.fx === 'warleap' ? 10 : 5); if (e.fx === 'warleap') V.flare(e.x!, e.y! - 20, 120, 0xff7a3a, 0.3); }
          else { audio.play('charge'); V.burst('dust', e.x!, e.y! + 14, 6); }
          break;
        case 'leapLand': {
          const big = e.fx === 'warleap';
          V.burst('dust', e.x!, e.y! + 10, big ? 16 : 6);
          if (big) { V.shockwave(e.x!, e.y!, e.radius ?? 95, 0xff7a3a, 0.45); V.shockwave(e.x!, e.y!, (e.radius ?? 95) * 0.6, 0xffd0a0, 0.35, 0.7); V.burst('sparks', e.x!, e.y!, 18, undefined, 360, [0xffb060, 0xff6a2a]); V.shake(0.006, 200); V.hitPause(40); audio.play('warLand'); }
          else audio.play('leapLand', 0.5);
          break;
        }
        case 'dashEnd':
          if (e.text === 'hit') { V.shockwave(e.x!, e.y!, 60, 0xffa040, 0.3); V.burst('sparks', e.x!, e.y!, 10); }
          else if (e.text === 'blocked') { V.burst('dust', e.x!, e.y!, 6); V.burst('sparks', e.x!, e.y!, 6); V.shake(0.003, 100); audio.play('hit', 0.5); }
          break;
        case 'roll': audio.play('roll'); V.burst('dust', e.x!, e.y! + 12, 5); break;
        case 'blink': {
          this.views[e.who!].triggerBlink();
          e.y = e.y! - 28; e.y2 = e.y2! - 28;
          const sh = e.fx === 'shadow', c1 = sh ? 0x7a3aff : 0xa070ff, c2 = sh ? 0xd9c4ff : 0x9fd8ff;
          if (!sh) { V.blast('arcane_orb', e.x!, e.y!, 90, 0.3); V.blast('arcane_orb', e.x2!, e.y2!, 110, 0.34); } V.burst(sh ? 'smoke' : 'arcane', e.x!, e.y!, sh ? 8 : 16); V.flare(e.x!, e.y!, 130, c1, 0.3); V.shockwave(e.x!, e.y!, 50, c1, 0.3);
          V.burst('arcane', e.x2!, e.y2!, 16, undefined, 360, sh ? [0xd9c4ff, 0x9a5aff] : undefined); V.flare(e.x2!, e.y2!, 130, c2, 0.3); V.shockwave(e.x2!, e.y2!, 60, c2, 0.35);
          for (let i = 1; i < 6; i++) V.burst(sh ? 'smoke' : 'arcane', e.x! + (e.x2! - e.x!) * (i / 6), e.y! + (e.y2! - e.y!) * (i / 6), sh ? 1 : 2);
          audio.play(sh ? 'shadow' : 'blink');
          break;
        }
        case 'shadow':
          V.burst('smoke', e.x!, e.y! - 28, 8); V.burst('arcane', e.x2!, e.y2! - 28, 12, undefined, 360, [0xd9c4ff, 0x9a5aff]); V.flare(e.x2!, e.y2! - 28, 120, 0x9a5aff, 0.3); audio.play('shadow', 0.6);
          break;
        case 'nova':
          if (e.fx === 'roar') {
            this.views[e.who!].triggerAction('a3', 0.42);
            V.shockwave(e.x!, e.y!, e.radius!, 0xff7a3a, 0.5); V.shockwave(e.x!, e.y!, e.radius! * 0.65, 0xffd0a0, 0.4, 0.7);
            V.burst('dust', e.x!, e.y!, 16); V.burst('sparks', e.x!, e.y!, 12, undefined, 360, [0xffb060, 0xff6a2a]); V.flare(e.x!, e.y!, e.radius! * 1.4, 0xff5a2a, 0.35);
            V.shake(0.005, 180); audio.play('roar'); break;
          }
          this.views[e.who!].triggerAction('a3', 0.42);
          V.blast('frost_nova', e.x!, e.y!, e.radius! * 2.15, 0.55, undefined, 14);
          V.shockwave(e.x!, e.y!, e.radius!, 0x9ce4ff, 0.5); V.shockwave(e.x!, e.y!, e.radius! * 0.7, 0xffffff, 0.4, 0.7);
          V.burst('ice', e.x!, e.y!, 22); V.burst('arcane', e.x!, e.y!, 18, undefined, 360, [0xffffff, 0x9ce4ff]); V.flare(e.x!, e.y!, e.radius! * 1.6, 0x9ce4ff, 0.4);
          V.shake(0.003, 110); audio.play('nova'); V.flashScreen(0x9ce4ff, 0.1, 200);
          break;
        case 'fury':
          this.views[e.who!].triggerSpin(); this.views[e.who!].triggerAction('ult', 0.6);
          V.shockwave(e.x!, e.y!, e.radius! * 1.15, 0xffd36a, 0.5); V.shockwave(e.x!, e.y!, e.radius!, 0xff4a2a, 0.4);
          V.burst('sparks', e.x!, e.y!, 34); V.burst('fire', e.x!, e.y!, 18); V.burst('dust', e.x!, e.y!, 12); V.flare(e.x!, e.y!, 240, 0xffa040, 0.35);
          V.shake(0.009, 260); V.flashScreen(0xff8a3a, 0.2, 300); V.hitPause(70); audio.play('shock');
          break;
        case 'zone':
          this.views[e.who!].triggerAction('ult', 0.5);
          if (e.fx === 'rain') { audio.play('rainWarn'); V.flare(e.x!, e.y!, e.radius! * 1.2, 0xffd860, 0.5, 0.35); } else audio.play('stormMark');
          break;
        case 'zonePulse':
          V.shockwave(e.x!, e.y!, e.radius! * 0.95, 0xffd860, 0.3, 0.6); V.burst('sparks', e.x!, e.y!, 10, undefined, 360, [0xfff0b0, 0xffd040]); V.burst('dust', e.x!, e.y!, 6); V.shake(0.0025, 90); audio.play('rainHit');
          break;
        case 'zoneBlast':
          V.blast('fireball', e.x!, e.y!, e.radius! * 1.7, 0.6); V.blast('arcane_orb', e.x!, e.y!, e.radius! * 1.2, 0.5, undefined, -60);
          V.burst('fire', e.x!, e.y!, 30); V.burst('arcane', e.x!, e.y!, 26); V.burst('sparks', e.x!, e.y!, 30); V.burst('smoke', e.x!, e.y!, 8);
          V.shockwave(e.x!, e.y!, e.radius! * 1.2, 0xc080ff, 0.55); V.shockwave(e.x!, e.y!, e.radius!, 0xff8a2a, 0.45); V.flare(e.x!, e.y!, 260, 0xffc060, 0.4);
          V.shake(0.008, 260); V.flashScreen(0xffc080, 0.2, 280); audio.play('explosion');
          break;
        case 'status':
          if (e.text === 'stun' && tgt) { V.floatText(tgt.x, tgt.y - 54, t('fx.stun'), '#ffe680', 24); audio.play('stun'); V.burst('sparks', tgt.x, tgt.y - 24, 10, undefined, 360, [0xffe680]); }
          else if (e.text === 'root' && tgt) V.floatText(tgt.x, tgt.y - 54, t('fx.root'), '#9ce4ff', 22);
          break;
        case 'lock': if (e.who === 0) { audio.play(e.text === 'on' ? 'click' : 'hover'); V.floatText(m.fighters[0].x, m.fighters[0].y - 96, t(e.text === 'on' ? 'fx.lockOn' : 'fx.lockOff'), '#ffe9a0', 16); } break;
        case 'guard':
          if (who && e.fx === 'evade') { this.views[e.who!].triggerAction('a4', 0.4); V.burst('smoke', who.x, who.y - 30, 6); V.burst('arcane', who.x, who.y - 30, 10, undefined, 360, [0xd9c4ff, 0x9a5aff]); V.shockwave(who.x, who.y, 60, 0x9a5aff, 0.4); audio.play('evade'); }
          else if (who && e.fx === 'resist') { V.shockwave(who.x, who.y, 66, 0xff7a3a, 0.4); V.burst('sparks', who.x, who.y - 20, 12, undefined, 360, [0xffb060, 0xff6a2a]); V.burst('dust', who.x, who.y, 6); audio.play('resist'); }
          else { if (who) { V.shockwave(who.x, who.y, 60, 0xcfe0ff, 0.4); V.burst('sparks', who.x, who.y, 10, undefined, 360, [0xdfe8ff]); } audio.play('guard'); }
          break;
        case 'buff':
          this.views[e.who!].triggerAction('ult', 0.5);
          V.shockwave(e.x!, e.y!, 150, 0xff4a1a, 0.55); V.shockwave(e.x!, e.y!, 90, 0xffd36a, 0.4); V.burst('fire', e.x!, e.y! - 20, 22); V.burst('sparks', e.x!, e.y! - 20, 24, undefined, 360, [0xffb060, 0xff6a2a]); V.flare(e.x!, e.y! - 30, 260, 0xff5a2a, 0.45);
          V.shake(0.006, 220); V.flashScreen(0xff5a2a, 0.16, 260); audio.play('frenzy');
          break;
        case 'buffEnd': if (who) V.burst('smoke', who.x, who.y - 40, 6); break;
        case 'smoke':
          if (e.who !== undefined) this.views[e.who].triggerAction('a4', 0.4);
          V.burst('smoke', e.x!, e.y!, 20); V.burst('dust', e.x!, e.y!, 8); V.shockwave(e.x!, e.y!, e.radius!, e.text === 'choke' ? 0x9ad87a : 0xd8e4dc, 0.5, 0.5); audio.play('smokePuff');
          break;
        case 'smokeEnd': break;
        case 'trap':
          this.views[e.who!].triggerAction('a3', 0.4);
          V.burst('dust', e.x!, e.y!, 6); V.shockwave(e.x!, e.y!, e.radius! * 1.4, 0xd8d8b8, 0.3, 0.6); audio.play('trapPlace');
          break;
        case 'trapTrigger': {
          V.burst('sparks', e.x!, e.y! - 10, 18, undefined, 360, [0xcaff9a, 0x7aff3a]); V.burst('arcane', e.x!, e.y! - 10, 12, undefined, 360, [0x7aff3a, 0xffffff]);
          V.shockwave(e.x!, e.y!, e.radius! * 2.2, 0x7aff3a, 0.4); V.flare(e.x!, e.y! - 10, 120, 0x9aff6a, 0.3); V.shake(0.003, 100); audio.play('trapSnap');
          if (tgt) V.floatText(tgt.x, tgt.y - 70, t('fx.trap'), '#b8ff7a', 24);
          break;
        }
        case 'trapGone': if (e.text === 'expired') V.burst('dust', e.x!, e.y!, 4); break;
        case 'poison':
          if (e.text === 'apply' && tgt) { V.burst('arcane', tgt.x, tgt.y - 40, 6, undefined, 360, [0x7aff3a, 0x2a8a10]); if ((e.n ?? 0) >= 2) V.floatText(tgt.x, tgt.y - 84, t('fx.poison', { n: e.n ?? 0 }), '#9aff5a', 15, 34, 0.7); audio.play('poisonApply', 0.4); }
          else if (e.text === 'cashed' && tgt) V.burst('arcane', tgt.x, tgt.y - 30, 18, undefined, 360, [0x7aff3a, 0xffffff]);
          break;
        case 'cleanse': if (who) { V.burst('arcane', who.x, who.y - 40, 10, undefined, 360, [0xffffff, 0xb8ffd0]); V.floatText(who.x, who.y - 84, 'Veneno purgado', '#b8ffd0', 15, 34, 0.8); audio.play('cleanse'); } break;
        case 'weaken': if (tgt) { V.floatText(tgt.x, tgt.y - 84, t('fx.weak'), '#d098ff', 16, 34, 0.8); V.burst('arcane', tgt.x, tgt.y - 40, 6, undefined, 360, [0xc060ff, 0x6a2a9a]); } break;
        case 'ambush': {
          const hit = e.n === 1, ex = e.x!, ey = e.y! - 28, ex2 = e.x2!, ey2 = e.y2! - 28;
          this.views[e.who!].triggerBlink();
          V.burst('smoke', ex, ey, 10); V.flare(ex, ey, 110, 0x4aff2a, 0.3); V.shockwave(ex, ey, 50, 0x7aff3a, 0.3);
          V.burst('arcane', ex2, ey2, 20, undefined, 360, [0x9aff6a, 0xffffff]); V.shockwave(ex2, ey2, e.radius ?? 105, hit ? 0x7aff3a : 0x9aa89a, 0.5); V.flare(ex2, ey2, 180, hit ? 0x7aff3a : 0xaaaaaa, 0.35);
          if (hit) { V.slash(ex2, ey2, this.match.fighters[e.who!].face, 110, 0xb8ff7a, 0.3); V.shake(0.005, 160); V.hitPause(50); audio.play('ambushHit'); }
          else { V.floatText(ex2, ey2 - 60, t('fx.miss'), '#c8c8c8', 22); audio.play('ambushMiss'); }
          break;
        }
        case 'channel': this.views[e.who!].triggerAction('ult', 0.3); V.flare(e.x!, e.y! - 36, 160, 0x9a5aff, 0.4); V.burst('smoke', e.x!, e.y! - 30, 8); audio.play('flurryStart'); break;
        case 'flurryHit': {
          const a = (e.angle ?? 0) + (Math.random() - 0.5) * 1.8, cx = e.x! + Math.cos(a) * 40, cy = e.y! - 28 + Math.sin(a) * 26;
          V.slash(cx, cy, a, 80, Math.random() < 0.5 ? 0xd9c4ff : 0xb06aff, 0.14);
          audio.play(e.n === 1 ? 'flurryHit' : 'daggerSwing', 0.5);
          break;
        }
        case 'rage': break;
        case 'shield': if (who) { V.blast('ring', who.x, who.y - 20, 150, 0.6, undefined, 30); V.shockwave(who.x, who.y, 66, 0xa488ff, 0.45); V.burst('arcane', who.x, who.y, 10); } audio.play('shield'); break;
        case 'shieldBreak': if (tgt || e.who !== undefined) { const f = m.fighters[e.who ?? 0]; if (e.text === 'broken') { V.burst('arcane', f.x, f.y, 16, undefined, 360, [0xd8ccff, 0xffffff]); V.shockwave(f.x, f.y, 70, 0xd8ccff, 0.3); V.floatText(f.x, f.y - 56, 'Barrera rota', '#d8ccff', 18); audio.play('shieldBreak'); } } break;
        case 'interrupted': this.pilotFx?.interrupted(e); this.hud.interrupted(e.target!); if (tgt) { V.floatText(tgt.x, tgt.y - 70, t('fx.interrupt'), '#ffa060', 22); V.flare(tgt.x, tgt.y, 100, 0xffa060, 0.25); } audio.play('interrupt'); break;
        case 'ccResist': V.floatText(e.x!, e.y! - 50, t('fx.resist'), '#aab0bb', 16); break;
        case 'denied': if (e.who === 0) { this.hud.denied(e.slot!); audio.play('deny'); } break;
        case 'ready': if (e.who === 0 && e.slot !== 'basic') audio.play('ready'); break;
        case 'dummyReset': V.floatText(this.match.fighters[1].x, this.match.fighters[1].y - 70, t('fx.dummyReset'), '#cfe0ff', 16); break;
        case 'end': this.onEnd(e); break;
        default: break;
      }
    }
  }

  private onHit(e: SimEvent): void {
    const V = this.vfx, amount = e.amount ?? 0;
    const tgt = this.at(this.match.fighters[e.target!], e.target!)!;
    const view = this.views[e.target!];
    const x = e.x!, y = e.y! - 30;
    view.flash();
    const fx = e.fx ?? '';
    const pHandled = this.pilotFx ? this.pilotFx.hit(e) : false;   // piloto: sonido propio del impacto (y reacción de voz); true = reemplaza al original
    const magic = fx === 'fire' || fx === 'arcane' || fx === 'storm' || fx === 'nova';
    const n = Math.min(16, 4 + amount / 10);
    if (fx === 'nova') { /* el efecto de la nova ya se dibujó */ }
    else if (fx === 'arcane') V.burst('arcane', x, y, 8);
    else if (fx !== 'fire' && fx !== 'storm') V.burst('sparks', x, y, n, undefined, 360, fx === 'bash' ? [0xfff0a0, 0xffe680] : undefined);
    if (fx === 'bash') { V.shockwave(x, y, 54, 0xffe680, 0.3); V.burst('sparks', x, y, 10, undefined, 360, [0xfff0a0]); }
    if (e.mitigated && e.mitigated > 0) { V.burst('sparks', x, y, 8, undefined, 360, [0xdfe8ff, 0xffffff]); V.flare(x, y, 80, 0xcfe0ff, 0.2); if (!pHandled) { audio.play('guard', 0.4); audio.play('metal'); } }
    if (e.absorbed && e.absorbed > 0) { V.shockwave(tgt.x, tgt.y, 56, 0xa488ff, 0.3); V.burst('arcane', x, y, 6, undefined, 360, [0xd8ccff]); }
    V.damageNumber(tgt.x, tgt.y - 8, amount, e.mitigated ?? 0, e.absorbed ?? 0);
    if (pHandled) { /* sonido de impacto del piloto ya reproducido */ } else if (fx === 'bash') audio.play('bash'); else audio.play(amount >= 100 ? 'bigHit' : magic ? 'magicHit' : 'hit', amount / 80);
    if (amount >= 100) { V.shake(0.0055, 170); V.hitPause(75); V.flashScreen(0xffffff, 0.1, 120); }
    else if (amount >= 60) { V.shake(0.0035, 120); V.hitPause(50); }
    else if (amount >= 40) V.hitPause(30);
    if (tgt.hp <= 0 && this.match.mode === 'duel') { /* el KO lo anuncia el evento 'end' */ }
  }

  private announce(s: string, dur: number, size = 110): void {
    const t = this.bigText.setText(s).setFontSize(size).setAlpha(1).setScale(1.7);
    this.tweens.killTweensOf(t);
    this.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: dur * 600, duration: dur * 400 });
  }

  private onEnd(e: SimEvent): void {
    const m = this.match;
    const r = m.result!;
    audio.music(null);
    const ko = r.reason === 'ko' || r.reason === 'double-ko';
    this.announce(ko ? t('fight.ko') : r.reason === 'time' ? t('fight.time') : t('fight.draw'), 2.0, 120);
    if (ko) { audio.play('ko'); this.vfx.shake(0.008, 300); this.vfx.flashScreen(0xffffff, 0.2, 260); this.vfx.hitPause(160); }
    for (const f of m.fighters) if (f.hp <= 0) { this.vfx.burst('sparks', f.x, f.y, 26); this.vfx.burst('smoke', f.x, f.y, 6); this.vfx.shockwave(f.x, f.y, 100, 0xffd9a0, 0.5); }
    this.time.delayedCall(700, () => audio.play(r.winner === 0 ? 'win' : r.winner === 1 ? 'lose' : 'draw'));
    void e;
  }

  /** Indicador discreto de latencia y avisos reales de conexión (rival desconectado, reconectando). */
  private drawNet(dt: number): void {
    const o = this.orun!;
    this.netT -= dt; if (this.netT > 0) return; this.netT = 0.4;
    const st = o.net.state, rtt = o.net.rtt;
    if (o.peerGone && Date.now() - o.peerGone.since > o.net.graceMs + 3000) o.peerGone = null;   // el servidor ya habría cerrado la partida: un aviso más viejo que la gracia es obsoleto
    let msg = '', col = '#cfe6c0';
    if (st !== 'open') { msg = t('online.reconnecting'); col = '#ffb070'; }
    else if (o.peerGone) { msg = t('online.peerLost', { n: Math.max(0, Math.round(o.net.graceMs / 1000 - (Date.now() - o.peerGone.since) / 1000)) }); col = '#ffb070'; }
    else if (o.pred.frozen) { msg = t('online.paused'); col = '#ffe9a0'; }
    else if (rtt !== null) { col = rtt < 80 ? '#bfe8a8' : rtt < 160 ? '#ffe9a0' : '#ff9a80'; msg = `● ${rtt} ms${this.smooth !== 'a' ? ` · ${this.smooth.toUpperCase()}` : ''}`; }
    if (NETDEBUG && this.netDbg) this.netDbg.setText(`suavizado rival: ${SMOOTH_LABEL[this.smooth]}${SMOOTH_URL !== this.smooth ? ' (FORZADO: clasificatoria)' : ''}${this.peerF ? ` · T ${(this.peerF.T * 1000).toFixed(0)} ms · reinicios ${this.peerF.resets}` : ''}\n` + o.net.metrics.lines(document.querySelector<HTMLMetaElement>('meta[name=arena-build]')?.content ?? 'sin marca', rtt));
    this.netTxt!.setText(msg).setColor(col).setAlpha(rtt !== null && rtt < 160 && st === 'open' && !o.peerGone ? 0.55 : 1);
  }

  private finishOnline(): void {
    const o = this.orun!;
    // el resultado oficial llega del servidor justo tras el último estado: se espera un instante si todavía no está
    if (!o.end && this.endTimer < 8) return;
    this.finished = true;
    this.input.setDefaultCursor('default');
    audio.music(null);
    this.scene.start('onlineResult', { online: this.data0.online, end: o.end, side: o.side, data: this.data0, looks: this.data0.looks });
  }

  private finish(): void {
    if (this.finished) return;
    if (this.orun) { this.finishOnline(); return; }
    this.finished = true;
    const m = this.match;
    if (m.mode === 'training') return;
    const r = m.result!;
    const [a, b] = m.fighters;
    const report = recordMatch(this.summary(r.winner, false));
    clearRankedPending();
    this.input.setDefaultCursor('default');
    this.scene.start('results', { data: this.data0, winner: r.winner, reason: r.reason, time: m.time, hp: [a.hp / a.maxHp, b.hp / b.maxHp], stats: [a.stats, b.stats], report, summary: this.lastSummary });
  }

  private lastSummary: MatchSummary | null = null;
  /** Resumen de la partida para la progresión (sólo datos de la simulación). */
  private summary(winner: number, abandoned: boolean): MatchSummary {
    const m = this.match, [a] = m.fighters, d0 = this.data0;
    const s: MatchSummary = {
      id: d0.matchId!, mode: d0.ranked ? 'ranked' : 'casual', ranked: !!d0.ranked, player: d0.player as Fid, rival: d0.rival as Fid, diff: d0.difficulty, arena: d0.arena ?? 'coliseum',
      winner, time: m.time, abandoned, dealt: a.stats.damageDealt, taken: a.stats.damageTaken, interrupts: a.stats.interrupts, ultInterrupts: a.stats.ultInterrupts,
      dodges: a.stats.dodges, bigDodges: a.stats.bigDodges, projFired: a.stats.projFired, projHit: a.stats.projHit, meleeThrown: a.stats.meleeThrown, meleeHit: a.stats.meleeHit,
      hpFrac: a.maxHp > 0 ? Math.max(0, a.hp / a.maxHp) : 0,
    };
    this.lastSummary = s;
    return s;
  }
}
