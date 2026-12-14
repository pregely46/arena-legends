import Phaser from 'phaser';
import { ARENA, CLASSES, ClassId, Difficulty, SlotId } from '../../sim/config';
import { AiController } from '../../sim/ai';
import { Input, Match, MatchMode, SimEvent, emptyInput } from '../../sim/match';
import { MatchRunner } from '../../sim/runner';
import { audio } from '../audio';
import { viewState } from '../fighterView';
import { CharacterSkin, createSkin } from '../skin';
import { applyGrace, newGrace } from '../inputGrace';
import { Hud } from '../hud';
import { Action, clearRankedPending, keyLabel, markRankedStarted, recordMatch, settings } from '../settings';
import { abandonCost, abandonInput } from '../profile';
import { profile } from '../settings';
import { button, panel, text } from '../ui';
import { Nav, btnRow } from '../nav';
import { segmentBlocked } from '../../sim/geometry';
import { Vfx } from '../vfx';
import { applyViewport, view } from '../layout';
import { TouchControls } from '../touch';

export interface FightData { player: ClassId; rival: ClassId; difficulty: Difficulty; mode: MatchMode; ranked?: boolean; matchId?: string }

/** Atajos extra del modo ratón (además de las teclas configuradas). */
const LEGACY_SLOTS: Record<string, SlotId> = { Digit1: 'a1', Digit2: 'a2', Digit3: 'a3', Digit4: 'a4', Numpad1: 'a1', Numpad2: 'a2', Numpad3: 'a3', Numpad4: 'a4' };
const SLOT_ACTIONS: Partial<Record<Action, SlotId>> = { a1: 'a1', a2: 'a2', a3: 'a3', a4: 'a4', ult: 'ult', dodge: 'dodge' };

export class FightScene extends Phaser.Scene {
  private data0!: FightData;
  match!: Match;
  runner!: MatchRunner;
  views: CharacterSkin[] = [];
  vfx!: Vfx;
  private hud!: Hud;
  touch!: TouchControls;
  private held = new Set<string>();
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
  private ghostT = 0; private dustT = 0; private stepT = [0, 0];
  private distTxt!: Phaser.GameObjects.Text;
  private tipTxt!: Phaser.GameObjects.Text;
  private moved = 0; private lockToggled = false; private tipIdx = -1; private tipT = 0;
  private finished = false;
  private cleanup: (() => void)[] = [];
  private columnImgs: { c: { x: number; y: number }; img: Phaser.GameObjects.Image }[] = [];

  constructor() { super('fight'); }

  init(d: FightData): void {
    this.data0 = { player: d.player ?? 'warrior', rival: d.rival ?? 'mage', difficulty: d.difficulty ?? 'normal', mode: d.mode ?? 'duel', ranked: !!d.ranked, matchId: d.matchId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` };
    this.paused = false; this.rankedLive = false; this.confirming = false; this.endTimer = -1; this.finished = false; this.mouseHeld = false; this.views = []; this.pauseUi = []; this.cleanup = []; this.moved = 0; this.lockToggled = false; this.tipIdx = -1; this.tipT = 0; this.stepT = [0, 0];
  }

  create(): void {
    applyViewport(this);
    const d = this.data0;
    const training = d.mode === 'training';
    this.cameras.main.setBackgroundColor('#000');
    this.input.setDefaultCursor(settings.controlMode === 'mouse' ? 'none' : 'default');

    // ---- escenario ----
    this.add.image(640, 360, 'arena').setDepth(-1000);
    this.add.image(640, 360, 'vignette').setDepth(8950);
    this.add.image(640, 360, 'rays').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.07 * (settings.quality === 'low' ? 0 : 1)).setDepth(8900);
    this.columnImgs = ARENA.columns.map(c => ({ c, img: this.add.image(c.x, c.y, 'column').setOrigin(50 / 140, 156 / 190).setDepth(c.y) }));
    const bannerKeys = ['banner_red', 'banner_blue', 'banner_blue', 'banner_red'];
    [330, 520, 760, 950].forEach((x, i) => {
      const b = this.add.image(x, 60, bannerKeys[i]).setOrigin(0.5, 0).setDepth(70);
      this.tweens.add({ targets: b, angle: { from: -2.2, to: 2.2 }, duration: 1900 + i * 230, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    const torchSpots = [[160, 112], [455, 112], [825, 112], [1120, 112], [112, 400], [1168, 400]];
    this.vfx = new Vfx(this);
    this.vfx.setEmberSpots(torchSpots.map(([x, y]) => ({ x, y: y - 20 })));
    for (const [x, y] of torchSpots) {
      this.add.image(x, y, 'torch').setDepth(y + 2);
      const glow = this.add.image(x, y - 20, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a2a).setScale(2.6).setAlpha(0.2).setDepth(8940);
      const core = this.add.image(x, y - 22, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd070).setScale(0.55).setAlpha(0.95).setDepth(y + 3);
      this.tweens.add({ targets: [glow, core], alpha: { from: 0.7, to: 1 }, scale: { from: 0.94, to: 1.06 }, duration: 160 + Math.random() * 140, yoyo: true, repeat: -1 });
      glow.setAlpha(0.15);
    }

    // ---- partida ----
    this.match = new Match({ a: d.player, b: d.rival, mode: d.mode });
    const seed = Math.floor(Math.random() * 1e9);
    this.runner = new MatchRunner(this.match, 0, [null, training ? null : new AiController(1, d.difficulty, seed)]);
    this.views = [createSkin(this, d.player, 0), createSkin(this, training ? 'dummy' : d.rival, 1)];
    this.hud = new Hud(this, d.player, training ? 'dummy' : d.rival, training, s => this.pressSlot(s));
    this.touch = new TouchControls(this, d.player, { press: s => this.pressSlot(s), lock: () => { this.lockToggled = true; this.toggleLock(); }, pause: () => this.togglePause(true), paused: () => this.paused });
    this.hud.setSlotsVisible(!this.touch.visible);
    this.crosshair = this.add.image(640, 360, 'aim').setDepth(25000).setAlpha(0.95).setVisible(settings.controlMode === 'mouse');
    this.targetG = this.add.graphics().setDepth(9000);
    this.bigText = text(this, 640, 300, '', 96, '#fff0c0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 12 }).setOrigin(0.5).setDepth(16000).setAlpha(0);
    if (training) {
      this.tipTxt = text(this, 640, 112, '', 16, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4, align: 'center' }).setOrigin(0.5, 0).setDepth(10001);
      this.distTxt = text(this, 640, 300, '', 13, '#e9d6a6', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(9001).setVisible(false);
    }
    const hint = text(this, 1262 + view.off, 705, settings.controlMode === 'mouse' ? 'Esc: pausa' : `Esc: pausa · ${keyLabel(settings.keys.lock)}: objetivo`, 12, '#a89878', { stroke: '#000', strokeThickness: 2 }).setOrigin(1, 1).setDepth(10001).setAlpha(0.8);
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
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { for (const c of this.cleanup) c(); audio.stopMusic(); this.input.setDefaultCursor('default'); this.vfx.clear(); this.hud.destroy(); });

    audio.unlock(); audio.applyVolumes(); audio.startMusic();
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __arena: FightScene }).__arena = this;
  }

  // ------------------------------------------------------------------ entrada y pausa

  pressSlot(s: SlotId): void {
    if (this.paused || this.match.state === 'ended') return;
    audio.unlock();
    this.runner.press(0, s);
  }

  private autoPause(): void { if (!this.paused && this.match && this.match.state !== 'ended') this.togglePause(true); }

  togglePause(force?: boolean): void {
    if (this.match.state === 'ended' || this.finished) return;
    const want = force ?? !this.paused;
    if (want === this.paused) return;
    this.paused = want;
    if (want) {
      this.touch.reset(); this.runner.pause(); audio.suspend(); this.mouseHeld = false; this.input.setDefaultCursor('default'); this.crosshair.setVisible(false);
      const bg = this.add.rectangle(640, 360, 2400, 720, 0x000000, 0.62).setDepth(30000).setInteractive();
      const pn = panel(this, 640, 360, 760, 520).setDepth(30001);
      const t = text(this, 640, 140, 'PAUSA', 44, '#ffe9a0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 8 }).setOrigin(0.5).setDepth(30002);
      const b1 = button(this, 640, 220, 'CONTINUAR', () => this.togglePause(false), { w: 320, primary: true, depth: 30002 });
      const live = this.rankedLive;
      // En una clasificatoria en juego no se puede reiniciar (evitaría la derrota); sólo abandonar, con confirmación.
      const b2 = live ? null : button(this, 640, 288, 'REINICIAR', () => { this.scene.restart({ ...this.data0, matchId: undefined }); }, { w: 320, depth: 30002 });
      const b3 = button(this, 640, live ? 288 : 356, live ? 'ABANDONAR (DERROTA)' : 'SALIR AL MENÚ', () => { if (live) this.askAbandon(); else this.scene.start('menu'); }, { w: 320, depth: 30002 });
      const K = settings.keys, kl = (a: Action): string => keyLabel(K[a]);
      const mouse = settings.controlMode === 'mouse';
      const lines = mouse
        ? [`Mover: ${kl('up')} ${kl('left')} ${kl('down')} ${kl('right')}   ·   Apuntar: ratón   ·   Ataque: clic o ${kl('basic')}`, `Habilidades: ${kl('a1')} ${kl('a2')} ${kl('a3')} ${kl('a4')}   ·   Definitiva: ${kl('ult')}   ·   Esquivar: ${kl('dodge')}`]
        : [`Mover y orientar: ${kl('up')} ${kl('left')} ${kl('down')} ${kl('right')}   ·   Ataque básico (mantener): ${kl('basic')}`, `Habilidades: ${kl('a1')} ${kl('a2')} ${kl('a3')} ${kl('a4')}   ·   Definitiva: ${kl('ult')}   ·   Esquivar: ${kl('dodge')}`, `Fijar / liberar objetivo: ${kl('lock')}   ·   Pausa: ESC`];
      const h = text(this, 640, 430, lines.join('\n') + '\nLos tiempos y reutilizaciones están detenidos.', 14, '#d8c9a2', { align: 'center', lineSpacing: 6 }).setOrigin(0.5, 0).setDepth(30002);
      const hint = text(this, 640, 548, '↑ ↓ elegir     ENTER aceptar     ESC continuar', 13, '#a89878').setOrigin(0.5).setDepth(30002);
      this.pauseNav = new Nav(this, [b1, b2, b3].filter((b): b is NonNullable<typeof b> => !!b).map(btnRow), { start: 0 });
      this.pauseUi = [bg, pn, t, b1, ...(b2 ? [b2] : []), b3, h, hint];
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
    const cost = abandonCost(profile.rating, this.data0.difficulty);
    const pn = panel(this, 640, 360, 620, 300).setDepth(30010);
    const t = text(this, 640, 262, '¿ABANDONAR LA PARTIDA?', 34, '#ffe9a0', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 6 }).setOrigin(0.5).setDepth(30011);
    const msg = text(this, 640, 330, `Es una partida clasificatoria: abandonar cuenta como DERROTA\ny perdés ${Math.abs(cost)} puntos. Cerrar o recargar la página también cuenta.`, 17, '#f0d9a8', { align: 'center', lineSpacing: 6 }).setOrigin(0.5).setDepth(30011);
    const stay = button(this, 520, 420, 'SEGUIR LUCHANDO', () => this.closeConfirm(), { w: 240, primary: true, depth: 30011 });
    const quit = button(this, 760, 420, 'ABANDONAR', () => this.abandon(), { w: 240, depth: 30011 });
    const hint = text(this, 640, 478, '← → elegir     ENTER aceptar     ESC seguir luchando', 13, '#a89878').setOrigin(0.5).setDepth(30011);
    this.confirmUi = [pn, t, msg, stay, quit, hint];
    this.pauseNav = new Nav(this, [stay, quit].map(btnRow), { start: 0, axis: 'h' });
  }
  private confirmUi: Phaser.GameObjects.GameObject[] = [];
  private closeConfirm(): void {
    if (!this.confirming) return;
    this.confirming = false;
    for (const o of this.confirmUi) o.destroy();
    this.confirmUi = []; this.pauseNav?.destroy(); this.pauseNav = null;
    // vuelve al menú de pausa
    for (const o of this.pauseUi) o.destroy();
    this.pauseUi = []; this.paused = false; this.togglePause(true);
  }
  /** Abandono confirmado: derrota registrada (una sola vez) y pantalla de resultados. */
  private abandon(): void {
    if (this.finished) return;
    this.finished = true;
    const m = this.match, [a, b] = m.fighters, d0 = this.data0;
    const outcome = recordMatch(abandonInput({ id: d0.matchId!, player: d0.player as 'warrior' | 'mage', rival: d0.rival as 'warrior' | 'mage', diff: d0.difficulty }, m.time, {
      dealt: a.stats.damageDealt, taken: a.stats.damageTaken, interrupts: a.stats.interrupts, projFired: a.stats.projFired, projHit: a.stats.projHit, meleeThrown: a.stats.meleeThrown, meleeHit: a.stats.meleeHit,
    }));
    clearRankedPending();
    audio.stopMusic();
    this.scene.start('results', { data: this.data0, winner: 1, reason: 'abandon', time: m.time, hp: [a.hp / a.maxHp, b.hp / b.maxHp], stats: [a.stats, b.stats], names: [CLASSES[a.cls.id].name, CLASSES[b.cls.id].name], outcome });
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

  override update(_t: number, dtMs: number): void {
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
      this.views[i].update(st, dt, !settings.flashes);
      if (!this.paused) this.ambientFx(i, st.vx, st.vy, f.dash?.kind ?? null, real);
    }
    // las columnas se vuelven translúcidas si un luchador queda justo detrás
    for (const { c, img } of this.columnImgs) {
      let behind = false;
      for (const f of m.fighters) if (f.y < c.y - 6 && f.y > c.y - 120 && Math.abs(f.x - c.x) < 48) behind = true;
      img.setAlpha(Phaser.Math.Linear(img.alpha, behind ? 0.4 : 1, 0.25));
    }
    this.drawTarget(alpha);
    if (this.data0.mode === 'training' && !this.paused) this.trainingTips(real);
    this.vfx.drawGround(m);
    this.vfx.syncProjectiles(m, dt, alpha);
    this.hud.update(m, real);
    this.touch.update(m.fighters[0], this.paused);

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
    const fx = foe.px + (foe.x - foe.px) * alpha, fy = foe.py + (foe.y - foe.py) * alpha;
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
      const hy = fy - (foe.cls.id === 'mage' ? 146 : foe.cls.id === 'warrior' ? 126 : 104) - 62 + Math.sin(t * 4) * 2;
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
    const tips: { text: string; done: () => boolean }[] = [
      { text: mouse ? `Movete con ${kl('up')} ${kl('left')} ${kl('down')} ${kl('right')} y apuntá con el ratón.` : `Movete con las flechas: tu personaje mira hacia donde caminás.`, done: () => this.moved > 1.0 },
      { text: mouse ? `Mantené clic o ${kl('basic')} para atacar al muñeco.` : `Mantené ${kl('basic')} para el ataque básico. Si hay objetivo fijado, apunta solo al muñeco.`, done: () => f.stats.meleeThrown + f.stats.projFired >= 3 },
      { text: `${kl('lock')}: fijar o liberar el objetivo. Sin objetivo, atacás hacia donde mirás.`, done: () => this.lockToggled },
      { text: `Habilidades: ${kl('a1')} ofensiva · ${kl('a2')} movilidad · ${kl('a3')} control · ${kl('a4')} defensa. Probalas.`, done: () => used('a1') + used('a2') + used('a3') + used('a4') >= 3 },
      { text: `${kl('dodge')}: esquivar en la dirección en que te movés. Los anillos del suelo marcan tus alcances.`, done: () => used('dodge') >= 1 },
      { text: `${kl('ult')}: habilidad definitiva (tiene preparación visible). T reinicia las reutilizaciones. ESC pausa y sale.`, done: () => used('ult') >= 1 },
    ];
    this.tipT += dt;
    if (f.vx * f.vx + f.vy * f.vy > 400) this.moved += dt;
    if (this.tipIdx < 0 && this.tipT > 0.3) this.tipIdx = 0;
    if (this.tipIdx >= 0 && this.tipIdx < tips.length && tips[this.tipIdx].done()) this.tipIdx++;
    this.tipTxt.setText(this.tipIdx >= 0 && this.tipIdx < tips.length ? tips[this.tipIdx].text : 'Entrenamiento libre. El muñeco recupera su vida al caer.  ESC: pausa / salir');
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
    this.distTxt.setText(`Distancia ${d} · alcance básico ${Math.round(reach)}`).setPosition(fx, fy - 112).setVisible(true);
  }

  private ambientFx(i: number, vx: number, vy: number, dash: string | null, dt: number): void {
    const f = this.match.fighters[i];
    if (f.dead) return;
    const sp = Math.hypot(vx, vy);
    this.dustT -= dt / 2;
    if (sp > 150 && Math.random() < dt * 9 * settings.particles) this.vfx.burst('dust', f.x - (vx / sp) * 12, f.y + 6, 1);
    if (sp > 90 && !dash) { this.stepT[i] -= dt * (sp / 240); if (this.stepT[i] <= 0) { this.stepT[i] = 0.3; if (i === 0 || sp > 120) audio.play(f.cls.id === 'warrior' ? 'stepHeavy' : 'step', i === 0 ? 1 : 0.4); } } else this.stepT[i] = 0.05;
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

  private consume(events: SimEvent[]): void {
    const m = this.match, V = this.vfx;
    for (const e of events) {
      const who = e.who !== undefined ? m.fighters[e.who] : undefined;
      const tgt = e.target !== undefined ? m.fighters[e.target] : undefined;
      switch (e.type) {
        case 'countdown': this.announce(String(e.n), 0.9); audio.play('tick'); break;
        case 'start': if (this.data0.ranked && this.match.mode !== 'training') { this.rankedLive = true; markRankedStarted({ id: this.data0.matchId!, player: this.data0.player as 'warrior' | 'mage', rival: this.data0.rival as 'warrior' | 'mage', diff: this.data0.difficulty, startedAt: Date.now() }); } this.announce('¡A LUCHAR!', 1.1, 64); audio.play('go'); V.flashScreen(0xffe9a0, 0.15, 260); break;
        case 'cast':
          if (e.fx === 'fire') audio.play('fireCharge');
          else if (e.fx === 'fury') { audio.play('furyCharge'); }
          break;
        case 'swing': {
          const v = this.views[e.who!];
          const heavy = e.fx === 'heavy', bash = e.fx === 'bash';
          v.triggerAction(e.slot!, heavy ? 0.34 : bash ? 0.3 : 0.24);
          const a = e.angle!, r = e.radius!;
          const landed = e.n === 1;
          // al aire: el tajo es más tenue y corto, sin chispas, y suena a "whoosh"; si acierta, se ve y suena distinto (ver onHit)
          V.slash(e.x! + Math.cos(a) * r * 0.45, e.y! - 22 + Math.sin(a) * r * 0.3, a, r * (heavy ? 1.25 : 1.05) * (landed ? 1 : 0.85), heavy ? 0xff9a3a : bash ? 0xffe680 : 0xdce8ff, landed ? (heavy ? 0.3 : 0.22) : 0.16);
          if (!landed) { V.burst('dust', e.x! + Math.cos(a) * r * 0.7, e.y! + 8 + Math.sin(a) * r * 0.4, 3); audio.play(heavy ? 'heavyMiss' : 'whoosh'); }
          else audio.play(heavy ? 'heavy' : 'swing');
          break;
        }
        case 'hit': this.onHit(e); break;
        case 'projectile':
          this.views[e.who!].triggerAction(e.slot!, e.fx === 'fire' ? 0.42 : 0.28);
          if (e.fx === 'fire') audio.play('fireLaunch'); else audio.play('arcane');
          V.flare(e.x!, e.y! - 34, e.fx === 'fire' ? 64 : 40, e.fx === 'fire' ? 0xff8a2a : 0x8fd6ff, 0.2);
          break;
        case 'projHit':
          e.y = e.y! - 30;
          if (e.fx === 'fire') {
            V.burst('fire', e.x!, e.y!, 18); V.burst('sparks', e.x!, e.y!, 14); V.burst('smoke', e.x!, e.y!, 5);
            V.shockwave(e.x!, e.y!, 80, 0xff8a2a, 0.4); V.flare(e.x!, e.y!, 150, 0xffb050, 0.3); audio.play('explosion');
          } else { V.burst('arcane', e.x!, e.y!, 9); V.flare(e.x!, e.y!, 70, 0xa99cff, 0.2); }
          break;
        case 'projBlock':
          e.y = e.y! - 30;
          if (e.text === 'expired') { V.burst(e.fx === 'fire' ? 'fire' : 'arcane', e.x!, e.y!, 6); break; }
          V.burst('sparks', e.x!, e.y!, 8, undefined, 360, e.fx === 'fire' ? [0xffb040, 0xff6a14] : [0xbfe0ff, 0xa99cff]);
          V.burst('dust', e.x!, e.y!, 3);
          if (e.fx === 'fire') { V.burst('fire', e.x!, e.y!, 10); V.shockwave(e.x!, e.y!, 60, 0xff8a2a, 0.3); audio.play('explosion', 0.4); V.shake(0.002, 90); } else audio.play('hit', 0.3);
          break;
        case 'dash': audio.play('charge'); V.burst('dust', e.x!, e.y! + 14, 6); break;
        case 'dashEnd':
          if (e.text === 'hit') { V.shockwave(e.x!, e.y!, 60, 0xffa040, 0.3); V.burst('sparks', e.x!, e.y!, 10); }
          else if (e.text === 'blocked') { V.burst('dust', e.x!, e.y!, 6); V.burst('sparks', e.x!, e.y!, 6); V.shake(0.003, 100); audio.play('hit', 0.5); }
          break;
        case 'roll': audio.play('roll'); V.burst('dust', e.x!, e.y! + 12, 5); break;
        case 'blink': {
          this.views[e.who!].triggerBlink();
          e.y = e.y! - 28; e.y2 = e.y2! - 28;
          V.burst('arcane', e.x!, e.y!, 16); V.flare(e.x!, e.y!, 130, 0xa070ff, 0.3); V.shockwave(e.x!, e.y!, 50, 0xb090ff, 0.3);
          V.burst('arcane', e.x2!, e.y2!, 16); V.flare(e.x2!, e.y2!, 130, 0x9fd8ff, 0.3); V.shockwave(e.x2!, e.y2!, 60, 0x9fd8ff, 0.35);
          for (let i = 1; i < 6; i++) V.burst('arcane', e.x! + (e.x2! - e.x!) * (i / 6), e.y! + (e.y2! - e.y!) * (i / 6), 2);
          audio.play('blink');
          break;
        }
        case 'nova':
          this.views[e.who!].triggerAction('a3', 0.42);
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
        case 'zone': this.views[e.who!].triggerAction('ult', 0.5); audio.play('stormMark'); break;
        case 'zoneBlast':
          V.burst('fire', e.x!, e.y!, 30); V.burst('arcane', e.x!, e.y!, 26); V.burst('sparks', e.x!, e.y!, 30); V.burst('smoke', e.x!, e.y!, 8);
          V.shockwave(e.x!, e.y!, e.radius! * 1.2, 0xc080ff, 0.55); V.shockwave(e.x!, e.y!, e.radius!, 0xff8a2a, 0.45); V.flare(e.x!, e.y!, 260, 0xffc060, 0.4);
          V.shake(0.008, 260); V.flashScreen(0xffc080, 0.2, 280); audio.play('explosion');
          break;
        case 'status':
          if (e.text === 'stun' && tgt) { V.floatText(tgt.x, tgt.y - 54, '¡ATURDIDO!', '#ffe680', 24); audio.play('stun'); V.burst('sparks', tgt.x, tgt.y - 24, 10, undefined, 360, [0xffe680]); }
          else if (e.text === 'root' && tgt) V.floatText(tgt.x, tgt.y - 54, '¡INMOVILIZADO!', '#9ce4ff', 22);
          break;
        case 'lock': if (e.who === 0) { audio.play(e.text === 'on' ? 'click' : 'hover'); V.floatText(m.fighters[0].x, m.fighters[0].y - 96, e.text === 'on' ? 'OBJETIVO FIJADO' : 'OBJETIVO LIBRE', '#ffe9a0', 16); } break;
        case 'guard': if (who) { V.shockwave(who.x, who.y, 60, 0xcfe0ff, 0.4); V.burst('sparks', who.x, who.y, 10, undefined, 360, [0xdfe8ff]); } audio.play('guard'); break;
        case 'shield': if (who) { V.shockwave(who.x, who.y, 66, 0xa488ff, 0.45); V.burst('arcane', who.x, who.y, 10); } audio.play('shield'); break;
        case 'shieldBreak': if (tgt || e.who !== undefined) { const f = m.fighters[e.who ?? 0]; if (e.text === 'broken') { V.burst('arcane', f.x, f.y, 16, undefined, 360, [0xd8ccff, 0xffffff]); V.shockwave(f.x, f.y, 70, 0xd8ccff, 0.3); V.floatText(f.x, f.y - 56, 'Barrera rota', '#d8ccff', 18); audio.play('shieldBreak'); } } break;
        case 'interrupted': this.hud.interrupted(e.target!); if (tgt) { V.floatText(tgt.x, tgt.y - 70, '¡INTERRUMPIDO!', '#ffa060', 22); V.flare(tgt.x, tgt.y, 100, 0xffa060, 0.25); } audio.play('interrupt'); break;
        case 'ccResist': V.floatText(e.x!, e.y! - 50, 'RESISTE', '#aab0bb', 16); break;
        case 'denied': if (e.who === 0) { this.hud.denied(e.slot!); audio.play('deny'); } break;
        case 'ready': if (e.who === 0 && e.slot !== 'basic') audio.play('ready'); break;
        case 'dummyReset': V.floatText(this.match.fighters[1].x, this.match.fighters[1].y - 70, 'Muñeco restaurado', '#cfe0ff', 16); break;
        case 'end': this.onEnd(e); break;
        default: break;
      }
    }
  }

  private onHit(e: SimEvent): void {
    const V = this.vfx, amount = e.amount ?? 0;
    const tgt = this.match.fighters[e.target!];
    const view = this.views[e.target!];
    const x = e.x!, y = e.y! - 30;
    view.flash();
    const fx = e.fx ?? '';
    const magic = fx === 'fire' || fx === 'arcane' || fx === 'storm' || fx === 'nova';
    const n = Math.min(16, 4 + amount / 10);
    if (fx === 'nova') { /* el efecto de la nova ya se dibujó */ }
    else if (fx === 'arcane') V.burst('arcane', x, y, 8);
    else if (fx !== 'fire' && fx !== 'storm') V.burst('sparks', x, y, n, undefined, 360, fx === 'bash' ? [0xfff0a0, 0xffe680] : undefined);
    if (fx === 'bash') { V.shockwave(x, y, 54, 0xffe680, 0.3); V.burst('sparks', x, y, 10, undefined, 360, [0xfff0a0]); }
    if (e.mitigated && e.mitigated > 0) { V.burst('sparks', x, y, 8, undefined, 360, [0xdfe8ff, 0xffffff]); V.flare(x, y, 80, 0xcfe0ff, 0.2); audio.play('guard', 0.4); audio.play('metal'); }
    if (e.absorbed && e.absorbed > 0) { V.shockwave(tgt.x, tgt.y, 56, 0xa488ff, 0.3); V.burst('arcane', x, y, 6, undefined, 360, [0xd8ccff]); }
    V.damageNumber(tgt.x, tgt.y - 8, amount, e.mitigated ?? 0, e.absorbed ?? 0);
    if (fx === 'bash') audio.play('bash'); else audio.play(amount >= 100 ? 'bigHit' : magic ? 'magicHit' : 'hit', amount / 80);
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
    audio.stopMusic();
    const ko = r.reason === 'ko' || r.reason === 'double-ko';
    this.announce(ko ? '¡K.O.!' : r.reason === 'time' ? '¡TIEMPO!' : 'EMPATE', 2.0, 120);
    if (ko) { audio.play('ko'); this.vfx.shake(0.008, 300); this.vfx.flashScreen(0xffffff, 0.2, 260); this.vfx.hitPause(160); }
    for (const f of m.fighters) if (f.hp <= 0) { this.vfx.burst('sparks', f.x, f.y, 26); this.vfx.burst('smoke', f.x, f.y, 6); this.vfx.shockwave(f.x, f.y, 100, 0xffd9a0, 0.5); }
    this.time.delayedCall(700, () => audio.play(r.winner === 0 ? 'win' : r.winner === 1 ? 'lose' : 'draw'));
    void e;
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const m = this.match;
    if (m.mode === 'training') return;
    const r = m.result!;
    const [a, b] = m.fighters;
    const d0 = this.data0;
    const outcome = recordMatch({
      id: d0.matchId!, ranked: !!d0.ranked, player: d0.player as 'warrior' | 'mage', rival: d0.rival as 'warrior' | 'mage', diff: d0.difficulty, winner: r.winner, time: m.time,
      dealt: a.stats.damageDealt, taken: a.stats.damageTaken, interrupts: a.stats.interrupts, projFired: a.stats.projFired, projHit: a.stats.projHit, meleeThrown: a.stats.meleeThrown, meleeHit: a.stats.meleeHit,
    });
    clearRankedPending();
    this.input.setDefaultCursor('default');
    this.scene.start('results', { data: this.data0, winner: r.winner, reason: r.reason, time: m.time, hp: [a.hp / a.maxHp, b.hp / b.maxHp], stats: [a.stats, b.stats], names: [CLASSES[a.cls.id].name, CLASSES[b.cls.id].name], outcome });
  }
}
