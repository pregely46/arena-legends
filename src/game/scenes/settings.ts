import Phaser from 'phaser';
import { audio } from '../audio';
import { Nav, Row } from '../nav';
import { ACTIONS, Action, DEFAULT_KEYS, RESERVED_KEYS, currentBackup, findConflict, keyLabel, progress, replaceAll, resetProfile, restoreKeys, saveSettings, setPlayerName, settings } from '../settings';
import { Button, button, fit, menuBackdrop, panel, text } from '../ui';
import { applyViewport } from '../layout';
import { header as screenHeader } from '../widgets';
import { downloadText, pickTextFile } from '../backupIO';
import { dialog } from '../widgets';
import { LANGS, Lang, isLang, setLang, t, tk } from '../../i18n';
import { parseBackup } from '../../meta/backup';
import { levelInfo } from '../../meta/xp';

type Cat = 'general' | 'audio' | 'graphics' | 'controls' | 'access' | 'data';
const CATS: Cat[] = ['general', 'audio', 'graphics', 'controls', 'access', 'data'];
const VT = 176, VB = 640, X0 = 110, X1 = 1170, RH = 50, HH = 34;
interface Item {
  kind: 'header' | 'slider' | 'toggle' | 'choice' | 'key' | 'button';
  label: string; desc?: string; y: number; h: number;
  value?: () => string; on?: () => boolean; frac?: () => number; setFrac?: (f: number) => void;
  left?: () => void; right?: () => void; enter?: () => void;
}

export class SettingsScene extends Phaser.Scene {
  private cat: Cat = 'general';
  private focusTabs = false;
  constructor() { super('settings'); }
  init(d: { cat?: Cat; tabs?: boolean }): void { this.focusTabs = !!d?.tabs; this.cat = d?.cat && CATS.includes(d.cat) ? d.cat : 'general'; this.capturing = null; this.capturingAct = null; }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.5, 'dim', 'bg_hall_dim');   // v0.10: coliseo desenfocado para que el foco esté en las opciones
    screenHeader(this, t('set.title'), () => this.leave());
    // pestañas de categoría
    const tabW = 188, tx0 = 640 - (CATS.length * tabW) / 2 + tabW / 2;
    const tabBtns: Button[] = [];
    CATS.forEach((c, i) => {
      const b = button(this, tx0 + i * tabW, 120, t(`set.cat.${c}`), () => { audio.play('click'); this.scene.restart({ cat: c }); }, { w: tabW - 8, h: 38, size: 14, primary: c === this.cat });
      b.setSelected(c === this.cat); tabBtns.push(b);
    });
    panel(this, 640, (VT + VB) / 2, X1 - X0 + 40, VB - VT + 24, 0.82);

    const bus = (): void => { audio.applyVolumes(); saveSettings(); };
    const stepNum = (get: () => number, set: (v: number) => void, d: number, lo = 0, hi = 1) => (dir: number): void => { set(Math.round(Math.min(hi, Math.max(lo, get() + dir * d)) * 100) / 100); bus(); audio.unlock(); };
    const items: Item[] = [];
    let y = 0;
    const header = (label: string): void => { items.push({ kind: 'header', label, y, h: HH }); y += HH; };
    const row = (it: Omit<Item, 'y' | 'h'>): Item => { const i = { ...it, y, h: RH } as Item; items.push(i); y += RH; return i; };
    const slider = (label: string, get: () => number, set: (v: number) => void, lo = 0, step = 0.05, after?: () => void, desc?: string, hi = 1): void => {
      const f = stepNum(get, set, step, lo, hi);
      row({ kind: 'slider', label, desc, value: () => `${Math.round(get() * 100)} %`, frac: () => (get() - lo) / (hi - lo), setFrac: fr => { set(Math.round((lo + fr * (hi - lo)) * 20) / 20); bus(); }, left: () => { f(-1); after?.(); }, right: () => { f(1); after?.(); } });
    };
    const toggle = (label: string, desc: string, get: () => boolean, set: (v: boolean) => void): void => {
      const flip = (): void => { set(!get()); saveSettings(); audio.unlock(); audio.play('click'); };
      row({ kind: 'toggle', label, desc, value: () => t(get() ? 'common.on' : 'common.off'), on: get, left: flip, right: flip, enter: flip });
    };
    const cyc = <T,>(list: T[], get: () => T, set: (v: T) => void) => (dir: number): void => { set(list[(list.indexOf(get()) + dir + list.length) % list.length]); saveSettings(); audio.play('click'); };
    const choice = <T extends string>(label: string, desc: string | undefined, list: T[], get: () => T, set: (v: T) => void, name: (v: T) => string, after?: () => void): void => {
      const f = cyc(list, get, set);
      row({ kind: 'choice', label, desc, value: () => name(get()), left: () => { f(-1); after?.(); }, right: () => { f(1); after?.(); }, enter: () => { f(1); after?.(); } });
    };

    const cat = this.cat;
    if (cat === 'general') {
      choice<Lang>(t('set.lang'), t('set.lang.d'), LANGS.map(l => l.id), () => (isLang(settings.lang) ? settings.lang : 'en'), v => { settings.lang = v; setLang(v); }, v => LANGS.find(l => l.id === v)!.native.toUpperCase(), () => this.scene.restart({ cat: 'general' }));
      row({ kind: 'button', label: t('set.name'), value: () => progress.name || t('profile.defaultName'), enter: () => this.askName() });
      row({ kind: 'button', label: t('set.tutorial'), enter: () => { saveSettings(); this.scene.start('tutorial', { from: 'settings' }); } });
      row({ kind: 'button', label: t('set.fullscreen'), enter: () => { audio.play('click'); if (this.scale.isFullscreen) this.scale.stopFullscreen(); else this.scale.startFullscreen(); } });
    } else if (cat === 'audio') {
      slider(t('set.master'), () => settings.master, v => { settings.master = v; });
      slider(t('set.music'), () => settings.music, v => { settings.music = v; });
      slider(t('set.sfx'), () => settings.sfx, v => { settings.sfx = v; }, 0, 0.05, () => audio.play('hit'));
    } else if (cat === 'graphics') {
      choice(t('set.quality'), t('set.quality.d'), ['low', 'medium', 'high'] as const, () => settings.quality, v => { settings.quality = v; }, v => t(`set.q.${v}` as 'set.q.low'));
      slider(t('set.particles'), () => settings.particles, v => { settings.particles = v; }, 0.25, 0.25);
      toggle(t('set.shadows'), t('set.shadows.d'), () => settings.shadows, v => { settings.shadows = v; });
      toggle(t('set.shake'), t('set.shake.d'), () => settings.shake, v => { settings.shake = v; });
      toggle(t('set.flashes'), t('set.flashes.d'), () => settings.flashes, v => { settings.flashes = v; });
      toggle(t('set.hitPause'), t('set.hitPause.d'), () => settings.hitPause, v => { settings.hitPause = v; });
      toggle(t('set.dmgNums'), t('set.dmgNums.d'), () => settings.damageNumbers, v => { settings.damageNumbers = v; });
    } else if (cat === 'controls') {
      choice(t('set.ctlMode'), t('set.ctlMode.d'), ['keyboard', 'mouse'] as const, () => settings.controlMode, v => { settings.controlMode = v; }, v => t(`set.mode.${v}` as 'set.mode.mouse'));
      for (const a of ACTIONS) row({ kind: 'key', label: tk(`act.${a}`), value: () => keyLabel(settings.keys[a]), enter: () => this.beginRebind(a) });
      row({ kind: 'button', label: t('set.keysRestore'), enter: () => { restoreKeys(); audio.play('click'); this.setMsg(t('set.keysRestored'), '#8ff090'); this.refreshAll(); } });
      header(t('set.touchHdr'));
      choice(t('set.touchShow'), t('set.touchShow.d'), ['auto', 'on', 'off'] as const, () => settings.touch, v => { settings.touch = v; }, v => t(`touch.${v}` as 'touch.on'));
      choice(t('set.layout'), t('set.layout.d'), ['arc', 'compact'] as const, () => settings.touchLayout, v => { settings.touchLayout = v; }, v => t(`layout.${v}` as 'layout.arc'));
      slider(t('set.touchScale'), () => settings.touchScale, v => { settings.touchScale = v; }, 0.8, 0.1, undefined, undefined, 1.3);
      slider(t('set.touchOpacity'), () => settings.touchOpacity, v => { settings.touchOpacity = v; }, 0.35, 0.05);
      slider(t('set.joySens'), () => settings.joySens, v => { settings.joySens = v; }, 0.6, 0.1, undefined, t('set.joySens.d'), 1.6);
      slider(t('set.joyDead'), () => settings.joyDead, v => { settings.joyDead = v; }, 0, 0.05, undefined, t('set.joyDead.d'), 0.4);
      toggle(t('set.touchDebug'), t('set.touchDebug.d'), () => settings.touchDebug, v => { settings.touchDebug = v; });
    } else if (cat === 'access') {
      toggle(t('set.teamBig'), t('set.teamBig.d'), () => settings.teamBig, v => { settings.teamBig = v; });
      toggle(t('set.reduce'), t('set.reduce.d'), () => settings.reduceEffects, v => { settings.reduceEffects = v; });
      choice(t('set.textSize'), t('set.textSize.d'), ['normal', 'large'] as const, () => settings.textSize, v => { settings.textSize = v; }, v => t(`ts.${v}` as 'ts.normal'), () => this.scene.restart({ cat: 'access' }));
    } else {
      row({ kind: 'button', label: t('set.export'), desc: t('set.export.d'), enter: () => this.doExport() });
      row({ kind: 'button', label: t('set.import'), desc: t('set.import.d'), enter: () => void this.doImport() });
      row({ kind: 'button', label: t('set.reset'), desc: t('set.reset.d'), enter: () => this.doReset() });
    }
    row({ kind: 'button', label: t('set.back'), enter: () => this.leave() });
    const total = y;
    const note = cat === 'data' ? t('set.dataNote') : '';

    // ---- dibujo
    const cont = this.add.container(0, VT);
    const mk = this.make.graphics({ x: 0, y: 0 }, false); mk.fillStyle(0xffffff); mk.fillRect(X0 - 10, VT, X1 - X0 + 20, VB - VT);
    cont.setMask(mk.createGeometryMask());
    const gfx = this.add.graphics(); cont.add(gfx);
    const labels: Phaser.GameObjects.Text[] = [], vals: (Phaser.GameObjects.Text | null)[] = [];
    for (const it of items) {
      if (it.kind === 'header') { const t = text(this, X0 + 20, it.y + 14, it.label, 15, '#d9b45a', { fontStyle: 'bold' }).setOrigin(0, 0.5); cont.add(t); labels.push(t); vals.push(null); continue; }
      const t = text(this, X0 + 24, it.y + (it.desc ? 16 : RH / 2), it.label, 19, '#f4ead6', { fontStyle: 'bold' }).setOrigin(0, 0.5); cont.add(t); labels.push(t);
      if (it.desc) { const d = text(this, X0 + 24, it.y + 36, it.desc, 12, '#b8a888').setOrigin(0, 0.5); cont.add(d); }
      const v = text(this, X1 - 24, it.y + RH / 2, '', 18, '#ffe9a0', { fontStyle: 'bold' }).setOrigin(1, 0.5); cont.add(v); vals.push(v);
    }
    if (note) text(this, 640, VB - 100, note, 12, '#c8b890', { align: 'center', wordWrap: { width: 980 }, lineSpacing: 3 }).setOrigin(0.5, 0);
    this.msg = text(this, 640, 662, '', 16, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    fit(text(this, 640, 706, t('set.hint'), 14, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1), 1100);

    let focus = -1; let scroll = 0;
    let drag: { id: number; y0: number; s0: number; moved: boolean; slider: Item | null } | null = null;
    (this as unknown as { dbgScroll: () => number }).dbgScroll = () => scroll;
    const selectable = items.map((it, i) => (it.kind === 'header' ? -1 : i)).filter(i => i >= 0);
    const redraw = (): void => {
      gfx.clear();
      items.forEach((it, i) => {
        if (it.kind === 'header') return;
        const f = i === focus;
        gfx.fillStyle(f ? 0x5a3a14 : 0xffffff, f ? 0.95 : 0.04); gfx.fillRoundedRect(X0, it.y + 2, X1 - X0, RH - 4, 8);
        if (f) { gfx.lineStyle(3, 0xffffff, 1); gfx.strokeRoundedRect(X0, it.y + 2, X1 - X0, RH - 4, 8); gfx.fillStyle(0xffffff, 1); gfx.fillTriangle(X0 - 14, it.y + RH / 2, X0 - 4, it.y + RH / 2 - 8, X0 - 4, it.y + RH / 2 + 8); }
        if (it.kind === 'slider') {
          const bx = X1 - 330, bw = 200, fr = Math.min(1, Math.max(0, it.frac!()));
          gfx.fillStyle(0x000000, 0.6); gfx.fillRoundedRect(bx, it.y + RH / 2 - 7, bw, 14, 7);
          gfx.fillStyle(0xd9b45a, 1); gfx.fillRoundedRect(bx, it.y + RH / 2 - 7, Math.max(8, bw * fr), 14, 7);
          gfx.fillStyle(0xffffff, 1); gfx.fillCircle(bx + bw * fr, it.y + RH / 2, 10);
        }
        if (it.kind === 'toggle') { gfx.fillStyle(it.on!() ? 0x2f8a3a : 0x6a2a22, 1); gfx.fillRoundedRect(X1 - 110, it.y + 9, 86, 32, 8); }
        if (it.kind === 'key') { gfx.fillStyle(0x000000, 0.5); gfx.fillRoundedRect(X1 - 150, it.y + 8, 126, 34, 8); gfx.lineStyle(2, f ? 0xffffff : 0xd9b45a, 1); gfx.strokeRoundedRect(X1 - 150, it.y + 8, 126, 34, 8); }
      });
      items.forEach((it, i) => {
        const v = vals[i]; if (!v) return;
        v.setText(it.value ? it.value() : '');
        if (it.kind === 'slider') v.setX(X1 - 24); else v.setX(it.kind === 'key' ? X1 - 87 : it.kind === 'toggle' ? X1 - 67 : X1 - 24).setOrigin(it.kind === 'key' || it.kind === 'toggle' ? 0.5 : 1, 0.5);
        if (it.kind === 'key') v.setColor(this.capturing === it.label ? '#ff9a8a' : '#fff6df');
        if (it.kind === 'key' && this.capturing === it.label) v.setText('…');
      });
      cont.y = VT - scroll;
    };
    this.refreshAll = redraw;
    const ensureVisible = (): void => {
      const it = items[focus]; if (!it) return;
      const top = it.y - (it === items[selectable[0]] ? HH + 4 : 6), bot = it.y + it.h + 6, view = VB - VT;
      if (top < scroll) scroll = Math.max(0, top); else if (bot > scroll + view) scroll = Math.min(total - view, bot - view);
      scroll = Math.max(0, Math.min(Math.max(0, total - view), scroll));
    };
    // Fila de pestañas: ← → cambian de categoría (también accesible sin ratón)
    const ci = CATS.indexOf(this.cat);
    const tabRow: Row = {
      focus: v => { tabBtns[ci].setFocused(v); }, enter: () => undefined,
      left: () => this.scene.restart({ cat: CATS[(ci + CATS.length - 1) % CATS.length], tabs: true }),
      right: () => this.scene.restart({ cat: CATS[(ci + 1) % CATS.length], tabs: true }),
    };
    const itemRows: Row[] = selectable.map(idx => {
      const it = items[idx];
      const zone = this.add.zone((X0 + X1) / 2, it.y + RH / 2, X1 - X0, RH).setInteractive({ useHandCursor: true }); cont.add(zone);
      // Se actúa al SOLTAR y sólo si el dedo no se arrastró (arrastrar desplaza la lista, como en un celular)
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.y < VT || p.y > VB) return; drag = { id: p.id, y0: p.y, s0: scroll, moved: false, slider: it.kind === 'slider' && p.worldX >= X1 - 340 && p.worldX <= X1 - 120 ? it : null }; });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (!drag || drag.id !== p.id) return;
        const moved = drag.moved, wasSlider = drag.slider; drag = null;
        if (p.y < VT || p.y > VB || this.capturing || moved) return;
        nav.set(selectable.indexOf(idx) + 1, true);
        if (wasSlider) { applySlide(wasSlider, p.worldX); redraw(); return; }
        it.enter?.(); redraw();
      });
      return {
        focus: v => { if (v) { focus = idx; ensureVisible(); } redraw(); },
        left: () => { it.left?.(); redraw(); }, right: () => { it.right?.(); redraw(); }, enter: () => { it.enter?.(); redraw(); },
        hover: zone,
      };
    });
    const rows: Row[] = [tabRow, ...itemRows];
    const nav = new Nav(this, rows, { back: () => this.leave(), start: this.focusTabs ? 0 : 1 });
    const applySlide = (it: Item, px: number): void => { const bx = X1 - 330, bw = 200; it.setFrac?.(Math.min(1, Math.max(0, (px - bx) / bw))); };
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!drag || !p.isDown || drag.id !== p.id) return;
      if (drag.slider) { drag.moved = true; applySlide(drag.slider, p.worldX); redraw(); return; }
      if (Math.abs(p.y - drag.y0) > 10) drag.moved = true;
      if (drag.moved) { scroll = Math.max(0, Math.min(Math.max(0, total - (VB - VT)), drag.s0 + (drag.y0 - p.y))); redraw(); }
    });
    this.input.on('pointerup', () => { if (drag && drag.moved) drag = null; });
    this.nav = nav;
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { scroll = Math.max(0, Math.min(Math.max(0, total - (VB - VT)), scroll + dy * 0.5)); redraw(); });
    redraw();

    // captura de tecla para reasignar
    const capture = (e: KeyboardEvent): void => {
      if (!this.capturing || e.repeat) return;
      e.preventDefault(); e.stopPropagation();
      const act = this.capturingAct!;
      if (e.code === 'Escape') { this.endCapture(t('set.rebindCancel'), '#c8b890'); redraw(); return; }
      if (RESERVED_KEYS.includes(e.code)) { this.setMsg(t('set.reserved', { k: keyLabel(e.code) }), '#ff9a8a'); return; }
      const c = findConflict(settings.keys, act, e.code);
      if (c) { this.setMsg(t('set.conflict', { k: keyLabel(e.code), a: tk(`act.${c}`) }), '#ff9a8a'); audio.play('deny'); return; }
      settings.keys[act] = e.code; saveSettings();
      this.endCapture(t('set.assigned', { a: tk(`act.${act}`), k: keyLabel(e.code) }), '#8ff090'); audio.play('click'); redraw();
    };
    window.addEventListener('keydown', capture, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', capture, true));
  }

  // ---- estado de reasignación
  private msg!: Phaser.GameObjects.Text;
  private nav!: Nav;
  capturing: string | null = null;
  private capturingAct: Action | null = null;
  refreshAll: () => void = () => undefined;

  private setMsg(s: string, color: string): void { this.msg.setText(s).setColor(color); }
  beginRebind(a: Action): void {
    // se activa después de este mismo ENTER, para que el ENTER no se tome como la nueva tecla
    window.setTimeout(() => {
      this.capturing = tk(`act.${a}`); this.capturingAct = a; this.nav.locked = true;
      this.setMsg(t('set.press', { a: tk(`act.${a}`) }), '#ffe9a0'); this.refreshAll();
    }, 0);
  }
  private endCapture(m: string, color: string): void { this.capturing = null; this.capturingAct = null; this.setMsg(m, color); window.setTimeout(() => { this.nav.locked = false; }, 0); }
  private leave(): void { saveSettings(); this.scene.start('menu'); }

  private askName(): void {
    const v = window.prompt(t('set.name.prompt'), progress.name || '');
    if (v === null) return;
    setPlayerName(v); this.scene.restart({ cat: this.cat });
  }
  private doExport(): void {
    const { name, text: body } = currentBackup();
    downloadText(name, body);
    this.setMsg(t('set.exported', { file: name }), '#8ff090');
  }
  private async doImport(): Promise<void> {
    const raw = await pickTextFile();
    if (raw === null) return;
    const r = parseBackup(raw);
    if (!r.ok) { this.setMsg(t('set.importBad'), '#ff9a8a'); audio.play('deny'); return; }
    const { profile: p, progress: g } = r.body;
    dialog(this, {
      title: t('set.import'), msg: t('set.importAsk', { n: levelInfo(g.xp).level, p: p.points, m: p.played }), yes: t('common.confirm'), danger: true,
      onYes: () => { replaceAll(p, g, r.body.shop); this.setMsg(t('set.importOk', { n: levelInfo(g.xp).level, p: p.points }), '#8ff090'); this.scene.restart({ cat: 'data' }); },
    });
  }
  private doReset(): void {
    dialog(this, { title: t('set.reset'), msg: t('set.resetAsk'), yes: t('common.confirm'), danger: true, onYes: () => { resetProfile(); this.setMsg(t('set.resetDone'), '#8ff090'); this.scene.restart({ cat: 'data' }); } });
  }
}
void DEFAULT_KEYS;
