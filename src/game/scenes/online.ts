import Phaser from 'phaser';
import { ARENA_IDS, ArenaId, ClassId, FIGHTER_IDS } from '../../sim/config';
import { CODE_ALPHABET, CODE_LEN, ErrorCode, PlayerPublic } from '../../net/protocol';
import { audio } from '../audio';
import { online, looksOf } from '../netSession';
import { startWithPacks } from '../loader';
import { applyViewport } from '../layout';
import { Nav, btnRow } from '../nav';
import { settings, saveSettings } from '../settings';
import { button, fit, menuBackdrop, panel, text, title, CLASS_COL } from '../ui';
import { onKeys, toast } from '../widgets';
import { createSkin, CharacterSkin } from '../skin';
import { ensurePacks } from '../spritePacks';
import { ensureLooks } from '../looksRuntime';
import { idleState } from './menu';
import { t } from '../../i18n';
import { arenaName, className } from '../../i18n/game';
import type { UiKey } from '../../i18n/ui';

type Playable = Exclude<ClassId, 'dummy'>;
const errKey = (c: ErrorCode | 'unreachable' | 'timeout' | 'cancelled'): UiKey => (`err.${c}` as UiKey);

/** Pone en marcha el combate cuando el servidor anuncia la partida: carga sprites y aspectos de AMBOS luchadores y entra. */
function launchFight(scene: Phaser.Scene, s: NonNullable<typeof online.start>): void {
  const info = s.info, me = info.side, you = info.players[me], foe = info.players[1 - me];
  const looks = [looksOf(you.cls, you.loadout), looksOf(foe.cls, foe.loadout)];
  const data = { arena: info.arena, player: you.cls, rival: foe.cls, difficulty: 'normal' as const, mode: 'duel' as const, ranked: false, looks, matchId: info.id, online: { net: online.net!, pred: s.pred, info, names: [you.name, foe.name] as [string, string] } };
  audio.music(null);
  startWithPacks(scene, 'fight', data, [you.cls, foe.cls]);
}

function classChips(scene: Phaser.Scene, cx: number, y: number, current: () => Playable, pick: (id: Playable) => void, depth = 5): () => void {
  const chips: { id: Playable; c: Phaser.GameObjects.Container }[] = [];
  const x0 = cx - (FIGHTER_IDS.length - 1) * 33;
  FIGHTER_IDS.forEach((id, i) => {
    const c = scene.add.container(x0 + i * 66, y);
    const im = scene.add.image(0, 0, `port_${id}`).setScale(0.5);
    const fr = scene.add.graphics();
    c.add([im, fr]); c.setData({ im, fr }); c.setSize(60, 60).setInteractive({ useHandCursor: true }).setDepth(depth);
    c.on('pointerup', () => { audio.play('click'); pick(id as Playable); });
    chips.push({ id: id as Playable, c });
  });
  const paint = (): void => chips.forEach(({ id, c }) => {
    const on = id === current(); const fr = c.getData('fr') as Phaser.GameObjects.Graphics; fr.clear();
    if (on) { fr.lineStyle(3, 0xffffff, 1); fr.strokeRoundedRect(-31, -31, 62, 62, 9); }
    (c.getData('im') as Phaser.GameObjects.Image).setAlpha(on ? 1 : 0.5);
  });
  paint();
  return paint;
}

const LINK_COL: Record<string, string> = { open: '#8fe08f', waking: '#ffd27a', connecting: '#ffd27a', reconnecting: '#ffb070', unreachable: '#ff8a7a', unconfigured: '#c8b890', idle: '#c8b890' };

// =====================================================================================================================
// Menú «Jugar online»: estado real del servidor y de cada modo
// =====================================================================================================================
export class OnlineScene extends Phaser.Scene {
  private status!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private dot!: Phaser.GameObjects.Arc;
  private btns: Record<string, ReturnType<typeof button>> = {};
  private cancelBtn: ReturnType<typeof button> | null = null;
  private retryBtn: ReturnType<typeof button> | null = null;
  private cls: Playable = 'warrior';
  private repaint: (() => void) | null = null;
  private pad: Phaser.GameObjects.GameObject[] = [];
  private qui: Phaser.GameObjects.GameObject[] = [];
  private code = '';
  private nav: Nav | null = null;   // se bloquea mientras el teclado de código captura las teclas (ENTER no debe activar el botón enfocado)
  private offSub: (() => void) | null = null; private offStart: (() => void) | null = null;
  private launching = false;
  private qStart = 0;
  private note!: Phaser.GameObjects.Text;
  private lastErr = 0;
  private capRanked!: Phaser.GameObjects.Text; private capAcc!: Phaser.GameObjects.Text;
  constructor() { super('online'); }

  init(d?: { code?: string; resume?: boolean }): void { (this as { resuming?: boolean }).resuming = !!d?.resume; this.pad = []; this.qui = []; this.btns = {}; this.code = ''; this.launching = false; this.cancelBtn = null; this.retryBtn = null; this.nav = null; (this as { inviteCode?: string }).inviteCode = d?.code; }

  create(): void {
    applyViewport(this); audio.music('menu'); this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.72, 'hall', 'bg_online');
    title(this, 640, 46, t('online.title'), 44);
    this.cls = (settings.playerClass as Playable) ?? 'warrior';
    panel(this, 640, 372, 800, 600, 0.78);
    this.dot = this.add.circle(280, 118, 9, 0xc8b890).setStrokeStyle(2, 0x000000);
    this.status = fit(text(this, 300, 106, '', 20, '#fff6df', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }), 560);
    this.sub = fit(text(this, 280, 134, '', 14, '#d8c9a2', { stroke: '#000', strokeThickness: 2 }), 700);
    text(this, 640, 188, t('online.yourFighter'), 14, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    this.repaint = classChips(this, 640, 232, () => this.cls, id => { this.cls = id; settings.playerClass = id; saveSettings(); this.repaint?.(); });
    const mk = (id: string, y: number, label: string, fn: () => void, primary = false): void => { this.btns[id] = button(this, 560, y, label, fn, { w: 330, h: 54, size: 22, primary }); };
    mk('create', 296, t('online.create'), () => this.doCreate(), true);
    mk('join', 354, t('online.join'), () => this.openPad());
    mk('casual', 412, t('online.casual'), () => this.doQueue('casual'));
    mk('ranked', 470, t('online.ranked'), () => this.doRanked());
    mk('account', 528, t('online.accountBtn'), () => this.scene.start('account'));
    const cap = (y: number, key: UiKey, col = '#a89878'): Phaser.GameObjects.Text => fit(text(this, 740, y, t(key), 13, col, { stroke: '#000', strokeThickness: 2 }).setOrigin(0, 0.5), 250);
    cap(296, 'online.cap.create'); cap(354, 'online.cap.join'); cap(412, 'online.cap.casual'); this.capRanked = cap(470, 'online.cap.ranked', '#c89a6a'); this.capAcc = cap(528, 'online.cap.account');
    this.note = fit(text(this, 640, 580, '', 14, '#ffd27a', { stroke: '#000', strokeThickness: 3, align: 'center' }).setOrigin(0.5), 740);
    const back = button(this, 640, 626, t('online.offline'), () => this.scene.start('menu'), { w: 330, h: 44, size: 18 });
    this.btns.back = back;
    this.cancelBtn = button(this, 1000, 110, t('online.cancel'), () => { online.cancel(); }, { w: 170, h: 38, size: 15 }).setVisible(false);
    this.retryBtn = button(this, 1000, 110, t('online.retry'), () => this.connect(), { w: 170, h: 38, size: 15 }).setVisible(false);
    this.nav = new Nav(this, [this.btns.create, this.btns.join, this.btns.casual, this.btns.ranked, this.btns.account, back].map(btnRow), { start: 0 });
    onKeys(this, e => this.onKey(e));
    this.offSub = online.subscribe(() => this.refresh());
    this.offStart = online.onStart(s => this.startFight(s));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offSub?.(); this.offStart?.(); });
    this.refresh();
    this.connect();
    // durante create() la escena aún no figura como activa y refresh() sale antes de pintar: se repite al primer cuadro
    this.time.delayedCall(0, () => this.refresh());
  }

  private connect(): void {
    if (!online.configured) { void online.connect(); this.refresh(); return; }
    void online.connect().then(ok => {
      if (!this.sys.isActive()) return;
      const inv = (this as { inviteCode?: string }).inviteCode;
      if (ok && inv) { (this as { inviteCode?: string }).inviteCode = undefined; this.code = inv; this.openPad(); }
      // retomar una partida: si el servidor no la tiene (reinicio o plazo vencido) se olvida la marca y se queda en este menú
      if ((this as { resuming?: boolean }).resuming) this.time.delayedCall(2500, () => { if (!online.start) { try { sessionStorage.removeItem('arenaLegends.net.match'); } catch { /* */ } } });
    });
  }

  private say(msg: string): void { this.note.setText(msg); this.tweens.killTweensOf(this.note); this.note.setAlpha(1); this.tweens.add({ targets: this.note, alpha: 0, delay: 3500, duration: 600 }); }

  private refresh(): void {
    if (!this.sys.isActive()) return;
    const L = online.configured ? online.link : 'unconfigured', open = L === 'open';
    this.dot.setFillStyle(Phaser.Display.Color.HexStringToColor(LINK_COL[L] ?? '#c8b890').color);
    let st = '', sub = '';
    switch (L) {
      case 'unconfigured': st = t('online.st.unconfigured'); sub = t('online.st.unconfiguredSub'); break;
      case 'waking': st = t('online.st.waking'); sub = t('online.st.wakingSub', { n: online.wakeElapsed }); break;
      case 'connecting': st = t('online.st.connecting'); break;
      case 'reconnecting': st = t('online.st.reconnecting'); break;
      case 'unreachable': st = t('online.st.unreachable'); sub = t(errKey(online.error ?? 'unreachable')); break;
      case 'open': { const me = online.me; st = t('online.st.open'); sub = `${me?.name ?? ''} · ${me?.guest ? t('online.guest') : t('online.account')}${online.rtt !== null ? ` · ${online.rtt} ms` : ''}`; break; }
      default: st = t('online.st.idle');
    }
    this.status.setText(st); this.sub.setText(sub);
    this.cancelBtn?.setVisible(L === 'waking' || L === 'connecting');
    this.retryBtn?.setVisible(L === 'unreachable');
    for (const k of ['create', 'join', 'casual']) this.btns[k]?.setAlpha(open ? 1 : 0.45);
    // clasificatoria: sólo está activa con cuenta iniciada y servidor con base de datos; si no, se dice por qué (nunca se muestra activa sin estarlo)
    const rk = online.rankedAvailable;
    this.btns.ranked?.setAlpha(rk ? 1 : 0.55);
    this.capRanked?.setText(rk ? t('online.cap.rankedOn') : online.accountsConfigured ? t('online.cap.rankedLogin') : t('online.cap.ranked'));
    this.btns.account?.setVisible(online.accountsConfigured); this.capAcc?.setVisible(online.accountsConfigured);
    if (online.accountsConfigured) this.btns.account?.setLabel(online.isAccount && online.me ? `${t('online.accountBtn')}: ${online.me.name}` : t('online.accountBtn'));
    if (online.invite && open && !this.code) { const iv = online.invite; online.invite = null; this.code = iv.code; this.say(t('acc.invited', { n: iv.from, c: iv.code })); this.openPad(); }
    // errores del servidor traducidos
    const e = online.lastError;
    if (e && e.at > this.lastErr) { this.lastErr = e.at; this.say(t(errKey(e.code))); }
    // sala creada o unida → sala de espera
    if (online.room && !this.launching) { this.scene.start('room'); return; }
    if (online.queue && this.qui.length === 0 && open) this.showQueue();
    if (!online.queue && this.qui.length) this.hideQueue();
  }

  private guard(): boolean { if (online.link !== 'open') { this.say(t('online.notReady')); return false; } return true; }
  private doCreate(): void { if (this.guard()) online.createRoom(this.cls, settings.arena as ArenaId); }
  private doQueue(mode: 'casual' | 'ranked'): void { if (this.guard()) { this.qStart = Date.now(); online.joinQueue(this.cls, mode); } }
  private doRanked(): void {
    if (!online.accountsConfigured) { this.say(t('online.rankedNA')); return; }
    if (!online.signedIn) { this.say(t('online.rankedLoginMsg')); this.scene.start('account'); return; }
    if (!this.guard()) return;
    if (!online.rankedAvailable) { this.say(t('online.rankedNA')); return; }
    this.doQueue('ranked');
  }

  // ---- cola casual
  private qText!: Phaser.GameObjects.Text; private qSub!: Phaser.GameObjects.Text; private qTimer?: Phaser.Time.TimerEvent;
  private showQueue(): void {
    const D = 500;
    const bg = this.add.rectangle(640, 360, 2600, 720, 0x000000, 0.72).setDepth(D).setInteractive();
    const pn = panel(this, 640, 360, 640, 330).setDepth(D + 1);
    const tt = title(this, 640, 238, t('online.searching'), 34).setDepth(D + 2);
    this.qText = text(this, 640, 320, '', 40, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setDepth(D + 2);
    this.qSub = fit(text(this, 640, 378, '', 15, '#d8c9a2', { align: 'center', wordWrap: { width: 560 } }).setOrigin(0.5).setDepth(D + 2), 560);
    const c = button(this, 640, 452, t('online.cancel'), () => online.cancelQueue(), { w: 260, h: 48, size: 20, depth: D + 2, primary: true });
    this.qui = [bg, pn, tt, this.qText, this.qSub, c];
    this.qTimer = this.time.addEvent({ delay: 500, loop: true, callback: () => this.tickQueue() });
    this.tickQueue();
  }
  private tickQueue(): void {
    const q = online.queue; if (!q) return;
    const sec = Math.max(q.elapsed, Math.round((Date.now() - this.qStart) / 1000));
    this.qText.setText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
    this.qSub.setText(sec >= 25 ? t('online.noOneYet') : t('online.searchSub', { n: Math.max(0, q.waiting - 1) }));
  }
  private hideQueue(): void { this.qTimer?.remove(); for (const o of this.qui) o.destroy(); this.qui = []; }

  // ---- teclado del código de invitación
  private openPad(): void {
    if (!this.guard() || this.pad.length) return;
    const D = 600;
    const bg = this.add.rectangle(640, 360, 2600, 720, 0x000000, 0.78).setDepth(D).setInteractive();
    const pn = panel(this, 640, 360, 760, 560).setDepth(D + 1);
    const tt = title(this, 640, 124, t('online.enterCode'), 34).setDepth(D + 2);
    const slots = Array.from({ length: CODE_LEN }, (_, i) => {
      const g = this.add.graphics().setDepth(D + 2); g.fillStyle(0x120a06, 1); g.fillRoundedRect(640 - 3 * 64 + i * 64 + 4, 160, 56, 66, 8); g.lineStyle(2, 0xd9b45a, 1); g.strokeRoundedRect(640 - 3 * 64 + i * 64 + 4, 160, 56, 66, 8);
      return { g, t: text(this, 640 - 3 * 64 + i * 64 + 32, 194, '', 40, '#fff6df', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(D + 3) };
    });
    const objs: Phaser.GameObjects.GameObject[] = [bg, pn, tt];
    for (const s of slots) objs.push(s.g, s.t);
    const paint = (): void => slots.forEach((s, i) => s.t.setText(this.code[i] ?? ''));
    const addCh = (ch: string): void => { if (this.code.length < CODE_LEN) { this.code += ch; paint(); } };
    const cols = 8;
    [...CODE_ALPHABET].forEach((ch, i) => {
      const b = button(this, 640 - (cols - 1) * 40 + (i % cols) * 80, 270 + Math.floor(i / cols) * 54, ch, () => addCh(ch), { w: 68, h: 46, size: 22, depth: D + 2 });
      objs.push(b);
    });
    const del = button(this, 640 - 3 * 40 + 0, 270 + 4 * 54 - 0 + 0, '⌫', () => { this.code = this.code.slice(0, -1); paint(); }, { w: 68, h: 46, size: 22, depth: D + 2 });
    del.setPosition(640 - (cols - 1) * 40 + 7 * 80, 270 + 3 * 54);
    const paste = button(this, 640 - 190, 520, t('online.paste'), () => { void navigator.clipboard?.readText().then(s => { this.code = (s.toUpperCase().match(new RegExp(`[${CODE_ALPHABET}]`, 'g')) ?? []).join('').slice(0, CODE_LEN); paint(); }).catch(() => this.say(t('online.pasteFail'))); }, { w: 190, h: 44, size: 16, depth: D + 2 });
    const go = button(this, 640 + 20, 520, t('online.joinGo'), () => this.submit(), { w: 220, h: 48, size: 20, primary: true, depth: D + 2 });
    const cancel = button(this, 640 + 220, 520, t('online.cancel'), () => this.closePad(), { w: 150, h: 44, size: 16, depth: D + 2 });
    objs.push(del, paste, go, cancel);
    this.pad = objs; paint();
    if (this.nav) this.nav.locked = true;
    (this as { padPaint?: () => void }).padPaint = paint;
  }
  private closePad(): void { for (const o of this.pad) o.destroy(); this.pad = []; if (this.nav) this.nav.locked = false; }
  private submit(): void {
    if (this.code.length !== CODE_LEN) { this.say(t('err.bad_code')); return; }
    online.joinRoom(this.code, this.cls);
  }
  private onKey(e: KeyboardEvent): void {
    if (!this.pad.length) { if (e.key === 'Escape') this.scene.start('menu'); return; }
    e.stopPropagation();
    const paint = (this as { padPaint?: () => void }).padPaint;
    if (e.key === 'Escape') { this.closePad(); return; }
    if (e.key === 'Enter') { this.submit(); return; }
    if (e.key === 'Backspace') { this.code = this.code.slice(0, -1); paint?.(); return; }
    const ch = e.key.length === 1 ? e.key.toUpperCase() : '';
    if (ch && CODE_ALPHABET.includes(ch) && this.code.length < CODE_LEN) { this.code += ch; paint?.(); }
  }

  private startFight(s: NonNullable<typeof online.start>): void { if (this.launching) return; this.launching = true; this.hideQueue(); launchFight(this, s); }
}

// =====================================================================================================================
// Sala de espera
// =====================================================================================================================
export class RoomScene extends Phaser.Scene {
  private cards: { x: number; name: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text; st: Phaser.GameObjects.Text; ping: Phaser.GameObjects.Text; cls: Phaser.GameObjects.Text; view: CharacterSkin | null; viewKey: string; tok: number }[] = [];
  private codeTxt!: Phaser.GameObjects.Text;
  private ttlTxt!: Phaser.GameObjects.Text;
  private readyBtn!: ReturnType<typeof button>;
  private arenaTxt!: Phaser.GameObjects.Text;
  private arenaL!: ReturnType<typeof button>; private arenaR!: ReturnType<typeof button>;
  private repaint: (() => void) | null = null;
  private cls: Playable = 'warrior';
  private offSub: (() => void) | null = null; private offStart: (() => void) | null = null;
  private launching = false; private lastErr = 0;
  private notice!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  constructor() { super('room'); }

  init(): void { this.cards = []; this.launching = false; }

  create(): void {
    applyViewport(this); audio.music('menu'); this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.72, 'hall', 'bg_online');
    if (!online.room) { this.scene.start('online'); return; }
    title(this, 640, 40, t('room.title'), 40);
    this.cls = (settings.playerClass as Playable) ?? 'warrior';
    // código de invitación
    panel(this, 640, 124, 720, 100, 0.8);
    text(this, 400, 104, t('room.code'), 13, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0, 0.5);
    this.codeTxt = text(this, 400, 140, '', 52, '#fff0c0', { fontStyle: 'bold', fontFamily: 'Georgia, serif', stroke: '#2a1204', strokeThickness: 7 }).setOrigin(0, 0.5);
    button(this, 770, 104, t('room.copy'), () => this.copy(), { w: 170, h: 34, size: 14 });
    button(this, 770, 146, t('room.share'), () => this.share(), { w: 170, h: 34, size: 14 });
    this.ttlTxt = text(this, 880, 124, '', 12, '#a89878', { align: 'center' }).setOrigin(0, 0.5);
    // tarjetas de jugadores
    [330, 950].forEach((x, i) => {
      panel(this, x, 360, 520, 300, 0.8);
      const name = fit(text(this, x, 232, '', 22, i === 0 ? '#8ec8ff' : '#ff9a8a', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5), 480);
      const sub = fit(text(this, x, 256, '', 13, '#d8c9a2', { stroke: '#000', strokeThickness: 2 }).setOrigin(0.5), 480);
      const cls = text(this, x, 468, '', 18, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      const st = text(this, x - 120, 498, '', 15, '#cfe6c0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      const ping = text(this, x + 120, 498, '', 13, '#a89878', { stroke: '#000', strokeThickness: 2 }).setOrigin(0.5);
      this.cards.push({ x, name, sub, st, ping, cls, view: null, viewKey: '', tok: 0 });
    });
    text(this, 640, 360, 'VS', 40, '#d9b45a', { fontStyle: 'bold', fontFamily: 'Georgia, serif', stroke: '#2a1204', strokeThickness: 7 }).setOrigin(0.5);
    // tu luchador y arena
    text(this, 330, 540, t('room.pick'), 12, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    this.repaint = classChips(this, 330, 580, () => this.cls, id => { this.cls = id; settings.playerClass = id; saveSettings(); this.repaint?.(); online.setRoom({ cls: id }); });
    this.arenaL = button(this, 760, 578, '◀', () => this.cycleArena(-1), { w: 50, h: 44, size: 20 });
    this.arenaTxt = fit(text(this, 930, 578, '', 18, '#fff6df', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5), 230);
    this.arenaR = button(this, 1100, 578, '▶', () => this.cycleArena(1), { w: 50, h: 44, size: 20 });
    text(this, 930, 546, t('room.arena'), 12, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    this.readyBtn = button(this, 640, 650, '', () => this.toggleReady(), { w: 340, h: 56, size: 24, primary: true });
    const leave = button(this, 150, 676, t('room.leave'), () => { online.leaveRoom(); this.scene.start('online'); }, { w: 220, h: 40, size: 16 });
    this.notice = fit(text(this, 640, 614, '', 14, '#ffd27a', { stroke: '#000', strokeThickness: 3, align: 'center' }).setOrigin(0.5), 760);
    this.banner = fit(text(this, 640, 86, '', 14, '#ffb070', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5), 760);
    new Nav(this, [this.readyBtn, leave].map(btnRow), { start: 0 });
    onKeys(this, e => { if (e.key === 'Escape') { online.leaveRoom(); this.scene.start('online'); } });
    this.offSub = online.subscribe(() => this.refresh());
    this.offStart = online.onStart(s => { if (!this.launching) { this.launching = true; launchFight(this, s); } });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offSub?.(); this.offStart?.(); });
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refresh() });
    this.refresh();
    if (online.start && !online.end) { this.launching = true; launchFight(this, online.start); }
  }

  private mine(): PlayerPublic | undefined { return online.room?.players.find(p => p.id === online.me?.id); }
  private toggleReady(): void { const m = this.mine(); if (m) online.setRoom({ ready: !m.ready }); }
  private cycleArena(d: number): void { const r = online.room; if (!r) return; const i = ARENA_IDS.indexOf(r.arena); online.setRoom({ arena: ARENA_IDS[(i + d + ARENA_IDS.length) % ARENA_IDS.length] }); }
  private link(): string { return `${location.origin}${location.pathname}?room=${online.room?.code ?? ''}`; }
  private copy(): void { const c = online.room?.code; if (!c) return; void navigator.clipboard?.writeText(c).then(() => toast(this, t('room.copied'), 'star'), () => toast(this, c, 'star')); }
  private share(): void {
    const c = online.room?.code; if (!c) return;
    const msg = t('room.shareMsg', { code: c });
    if (navigator.share) void navigator.share({ title: 'ARENA LEGENDS', text: msg, url: this.link() }).catch(() => undefined);
    else void navigator.clipboard?.writeText(`${msg} ${this.link()}`).then(() => toast(this, t('room.linkCopied'), 'star'), () => undefined);
  }

  private refresh(): void {
    if (!this.sys.isActive()) return;
    const r = online.room;
    if (!r) { if (!this.launching) this.scene.start('online'); return; }
    this.codeTxt.setText(r.code);
    this.ttlTxt.setText(t('room.ttl', { n: Math.ceil(r.ttl / 60) }));
    const me = this.mine(), host = r.host === online.me?.id;
    [0, 1].forEach(i => {
      const c = this.cards[i]!, p = r.players.find(q => q.id === (i === 0 ? online.me?.id : r.players.find(z => z.id !== online.me?.id)?.id)) ?? undefined;
      if (!p) { c.name.setText(t('room.waiting')).setAlpha(0.7); c.sub.setText(t('room.waitingSub')); c.cls.setText(''); c.st.setText(''); c.ping.setText(''); this.showView(i, null); return; }
      c.name.setText(p.name + (p.id === online.me?.id ? `  (${t('hud.you')})` : '')).setAlpha(1);
      c.sub.setText(`${p.guest ? t('online.guest') : t('online.account')}${p.rank ? ' · ' + p.rank : ''}`);
      c.cls.setText(p.cls ? className(p.cls).toUpperCase() : t('room.noClass')).setColor(p.cls ? CLASS_COL[p.cls]?.css ?? '#fff' : '#a89878');
      c.st.setText(!p.connected ? t('room.offline') : p.ready ? t('room.ready') : t('room.notReady')).setColor(!p.connected ? '#ff8a7a' : p.ready ? '#8fe08f' : '#ffd27a');
      c.ping.setText(p.pingMs !== null ? `${p.pingMs} ms` : '');
      this.showView(i, p);
    });
    this.arenaTxt.setText(arenaName(r.arena));
    this.arenaL.setVisible(host); this.arenaR.setVisible(host);
    const n2 = r.players.length === 2;
    this.readyBtn.setLabel(me?.ready ? t('room.unready') : t('room.imReady')); this.readyBtn.setAlpha(n2 ? 1 : 0.5);
    const lost = online.link !== 'open';
    this.banner.setText(lost ? t('online.reconnecting') : '');
    this.notice.setText(!n2 ? t('room.needTwo') : r.players.every(p => p.ready) ? t('room.starting') : me?.ready ? t('room.waitOther') : '');
    const e = online.lastError;
    if (e && e.at > this.lastErr) { this.lastErr = e.at; this.notice.setText(t(errKey(e.code))); }
  }

  private showView(i: number, p: PlayerPublic | null | undefined): void {
    const c = this.cards[i]!;
    const key = p?.cls ? `${p.cls}|${JSON.stringify(p.loadout)}` : '';
    if (key === c.viewKey) return;
    c.viewKey = key; const my = ++c.tok;
    if (!p?.cls) { c.view?.destroy(); c.view = null; return; }
    const look = looksOf(p.cls, p.loadout);
    void ensurePacks(this, [p.cls]).catch(() => false).then(() => ensureLooks(this, [look]).catch(() => undefined)).then(() => {
      if (!this.sys.isActive() || my !== c.tok) return;
      c.view?.destroy(); c.view = createSkin(this, p.cls!, i, look); c.view.setPreviewScale(1.25);
    });
  }

  override update(_t: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    this.cards.forEach((c, i) => { c.view?.update(idleState(c.x, 400, i === 0 ? 0.3 : Math.PI - 0.3), dt, false); });
  }
}

// =====================================================================================================================
// Resultado de una partida en línea (viene del servidor) y revancha
// =====================================================================================================================
export class OnlineResultScene extends Phaser.Scene {
  private side: 0 | 1 = 0;
  private rematchTxt!: Phaser.GameObjects.Text;
  private rematchBtn!: ReturnType<typeof button>;
  private offSub: (() => void) | null = null; private offStart: (() => void) | null = null;
  private launching = false;
  constructor() { super('onlineResult'); }
  init(d: { side?: 0 | 1 }): void { this.side = d?.side ?? 0; this.launching = false; }

  create(): void {
    applyViewport(this); audio.music('menu'); this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.78, 'hall', 'bg_online');
    const e = online.end;
    if (!e) { title(this, 640, 300, t('res.online.noResult'), 34); button(this, 640, 420, t('online.offline'), () => this.scene.start('menu'), { w: 320 }); return; }
    const me = e.players[this.side], foe = e.players[1 - this.side], w = e.result.winner;
    const outcome = w < 0 ? 'draw' : w === this.side ? 'win' : 'lose';
    const cancelled = e.reason === 'cancelled';
    const head = cancelled ? t('res.online.cancelled') : outcome === 'win' ? t('res.victory') : outcome === 'lose' ? t('res.defeat') : t('res.draw');
    title(this, 640, 70, head, 64).setColor(cancelled ? '#d8c9a2' : outcome === 'win' ? '#ffe9a0' : outcome === 'lose' ? '#ff9a8a' : '#d8c9a2');
    const why = e.reason === 'forfeit' ? (outcome === 'win' ? t('res.online.foeForfeit') : t('res.online.youForfeit')) : e.reason === 'disconnect' ? (outcome === 'win' ? t('res.online.foeLeft') : t('res.online.youLeft')) : cancelled ? t('res.online.cancelledSub') : '';
    if (why) text(this, 640, 124, why, 16, '#ffd27a', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    panel(this, 640, 330, 860, 300, 0.8);
    [[330, me, '#8ec8ff'], [950, foe, '#ff9a8a']].forEach(([x, p, col]) => {
      const pp = p as typeof me;
      text(this, x as number, 212, pp.name, 24, col as string, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(0.5);
      text(this, x as number, 244, className(pp.cls).toUpperCase(), 15, CLASS_COL[pp.cls]?.css ?? '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      text(this, x as number, 290, `${t('res.online.dealt')}: ${pp.damageDealt}`, 17, '#f0e0c0', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      text(this, x as number, 322, `${t('res.online.taken')}: ${pp.damageTaken}`, 17, '#f0e0c0', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      text(this, x as number, 354, `${t('res.online.hp')}: ${Math.round(pp.hpFrac * 100)} %`, 17, '#f0e0c0', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    });
    const mins = Math.floor(e.time / 60), secs = Math.round(e.time % 60);
    text(this, 640, 232, t('res.online.time', { t: `${mins}:${String(secs).padStart(2, '0')}` }), 15, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    const st = e.stats[this.side];
    text(this, 640, 300, [`${t('res.online.casts')}: ${st.casts ?? 0}`, `${t('res.online.dodges')}: ${st.dodges ?? 0}`, `${t('res.online.interrupts')}: ${st.interrupts ?? 0}`].join('\n'), 14, '#c8b890', { align: 'center', lineSpacing: 6, stroke: '#000', strokeThickness: 2 }).setOrigin(0.5, 0);
    // recompensas: sólo las que el servidor confirmó; nunca se inventan
    const rw = e.reward;
    const rewardMsg = !e.counted ? t('res.online.noReward.private') : rw?.saved ? t('res.online.reward', { p: `${(rw.points ?? 0) >= 0 ? '+' : ''}${rw.points ?? 0}`, x: rw.xp ?? 0, c: rw.coins ?? 0 }) : t('res.online.noReward.unsaved');
    fit(text(this, 640, 500, rewardMsg, 15, '#cfe6c0', { align: 'center', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5), 800);
    // revancha / volver
    const canRe = e.reason === 'finished' || e.reason === 'forfeit' ? online.room?.kind !== 'ranked' : false;
    this.rematchBtn = button(this, 440, 590, t('res.online.rematch'), () => { online.send({ t: 'rematch', want: true }); }, { w: 300, h: 54, size: 22, primary: true });
    if (!canRe || !online.room || online.room.players.length < 2) this.rematchBtn.setAlpha(0.45);
    const room = button(this, 760, 590, t('res.online.toRoom'), () => { online.clearMatch(); this.scene.start('room'); }, { w: 300, h: 54, size: 20 });
    const menu = button(this, 640, 656, t('res.online.menu'), () => { online.leaveRoom(); this.scene.start('menu'); }, { w: 300, h: 40, size: 16 });
    this.rematchTxt = text(this, 640, 536, '', 15, '#ffd27a', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    new Nav(this, [this.rematchBtn, room, menu].map(btnRow), { start: 0 });
    onKeys(this, k => { if (k.key === 'Escape') { online.leaveRoom(); this.scene.start('menu'); } });
    this.offSub = online.subscribe(() => this.refresh());
    this.offStart = online.onStart(s => { if (!this.launching) { this.launching = true; launchFight(this, s); } });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offSub?.(); this.offStart?.(); });
    this.refresh();
  }
  private refresh(): void {
    if (!this.sys.isActive() || !this.rematchTxt) return;
    const r = online.rematch;
    this.rematchTxt.setText(r === 'waiting' ? t('res.online.reWaiting') : r === 'asked' ? t('res.online.reAsked') : r === 'declined' ? t('res.online.reDeclined') : '');
  }
}
