import Phaser from 'phaser';
import { audio } from '../audio';
import { Nav, Row } from '../nav';
import { ACTIONS, ACTION_LABEL, Action, DEFAULT_KEYS, RESERVED_KEYS, findConflict, keyLabel, restoreKeys, saveSettings, settings } from '../settings';
import { menuBackdrop, panel, text, title } from '../ui';
import { applyViewport } from '../layout';
import { LAYOUT_NAMES } from '../touchLayout';

const VT = 118, VB = 612, X0 = 110, X1 = 1170, RH = 50, HH = 34;

interface Item {
  kind: 'header' | 'slider' | 'toggle' | 'choice' | 'key' | 'button';
  label: string; desc?: string; y: number; h: number;
  value?: () => string; frac?: () => number; setFrac?: (f: number) => void;
  left?: () => void; right?: () => void; enter?: () => void;
}

export class SettingsScene extends Phaser.Scene {
  constructor() { super('settings'); }

  create(): void {
    audio.music('menu');
    applyViewport(this);
    this.input.setDefaultCursor('default');
    menuBackdrop(this, 0.72);
    title(this, 640, 56, 'CONFIGURACIÓN', 48);
    panel(this, 640, (VT + VB) / 2, X1 - X0 + 40, VB - VT + 24, 0.82);

    const bus = (): void => { audio.applyVolumes(); saveSettings(); };
    const stepNum = (get: () => number, set: (v: number) => void, d: number, lo = 0, hi = 1) => (dir: number): void => { set(Math.round(Math.min(hi, Math.max(lo, get() + dir * d)) * 100) / 100); bus(); audio.unlock(); };
    const items: Item[] = [];
    let y = 0;
    const header = (label: string): void => { items.push({ kind: 'header', label, y, h: HH }); y += HH; };
    const row = (it: Omit<Item, 'y' | 'h'>): Item => { const i = { ...it, y, h: RH } as Item; items.push(i); y += RH; return i; };
    const slider = (label: string, get: () => number, set: (v: number) => void, lo = 0, step = 0.05, after?: () => void): void => {
      const f = stepNum(get, set, step, lo);
      row({ kind: 'slider', label, value: () => `${Math.round(get() * 100)} %`, frac: () => (get() - lo) / (1 - lo), setFrac: fr => { set(Math.round((lo + fr * (1 - lo)) * 20) / 20); bus(); }, left: () => { f(-1); after?.(); }, right: () => { f(1); after?.(); } });
    };
    const toggle = (label: string, desc: string, get: () => boolean, set: (v: boolean) => void): void => {
      const flip = (): void => { set(!get()); saveSettings(); audio.unlock(); audio.play('click'); };
      row({ kind: 'toggle', label, desc, value: () => (get() ? 'SÍ' : 'NO'), left: flip, right: flip, enter: flip });
    };

    header('SONIDO');
    slider('Volumen general', () => settings.master, v => { settings.master = v; });
    slider('Volumen de música', () => settings.music, v => { settings.music = v; });
    slider('Volumen de efectos', () => settings.sfx, v => { settings.sfx = v; }, 0, 0.05, () => audio.play('hit'));
    header('CONTROLES');
    const modeFlip = (): void => { settings.controlMode = settings.controlMode === 'keyboard' ? 'mouse' : 'keyboard'; saveSettings(); audio.play('click'); };
    row({ kind: 'choice', label: 'Modo de control', desc: 'Teclado: el ratón no se usa nunca en combate. Ratón: apuntás y atacás con el ratón.', value: () => (settings.controlMode === 'keyboard' ? 'TECLADO' : 'RATÓN'), left: modeFlip, right: modeFlip, enter: modeFlip });
    for (const a of ACTIONS) {
      row({ kind: 'key', label: ACTION_LABEL[a], value: () => keyLabel(settings.keys[a]), enter: () => this.beginRebind(a) });
    }
    row({ kind: 'button', label: 'Restaurar teclas por defecto', enter: () => { restoreKeys(); audio.play('click'); this.setMsg('Teclas restauradas.', '#8ff090'); this.refreshAll(); } });
    header('CONTROLES TÁCTILES (CELULAR Y TABLET)');
    const cyc = <T,>(list: T[], get: () => T, set: (v: T) => void) => (dir: number): void => { set(list[(list.indexOf(get()) + dir + list.length) % list.length]); saveSettings(); audio.play('click'); };
    const TOUCH_NAMES = { auto: 'AUTOMÁTICO', on: 'SIEMPRE', off: 'NUNCA' } as const;
    const tf = cyc(['auto', 'on', 'off'] as const, () => settings.touch, v => { settings.touch = v; });
    row({ kind: 'choice', label: 'Controles en pantalla', desc: 'Automático: aparecen en pantallas táctiles. El teclado sigue funcionando siempre.', value: () => TOUCH_NAMES[settings.touch], left: () => tf(-1), right: () => tf(1), enter: () => tf(1) });
    const lf = cyc(['arc', 'compact'] as const, () => settings.touchLayout, v => { settings.touchLayout = v; });
    row({ kind: 'choice', label: 'Distribución de botones', desc: 'Arco: botones grandes. Compacta: ocupa menos pantalla.', value: () => LAYOUT_NAMES[settings.touchLayout].toUpperCase(), left: () => lf(-1), right: () => lf(1), enter: () => lf(1) });
    row({ kind: 'slider', label: 'Tamaño de los botones', value: () => `${Math.round(settings.touchScale * 100)} %`, frac: () => (settings.touchScale - 0.8) / 0.5, setFrac: fr => { settings.touchScale = Math.round((0.8 + fr * 0.5) * 10) / 10; saveSettings(); },
      left: () => { settings.touchScale = Math.max(0.8, Math.round((settings.touchScale - 0.1) * 10) / 10); saveSettings(); }, right: () => { settings.touchScale = Math.min(1.3, Math.round((settings.touchScale + 0.1) * 10) / 10); saveSettings(); } });
    row({ kind: 'slider', label: 'Opacidad de los botones', value: () => `${Math.round(settings.touchOpacity * 100)} %`, frac: () => (settings.touchOpacity - 0.35) / 0.65, setFrac: fr => { settings.touchOpacity = Math.round((0.35 + fr * 0.65) * 20) / 20; saveSettings(); },
      left: () => { settings.touchOpacity = Math.max(0.35, Math.round((settings.touchOpacity - 0.05) * 20) / 20); saveSettings(); }, right: () => { settings.touchOpacity = Math.min(1, Math.round((settings.touchOpacity + 0.05) * 20) / 20); saveSettings(); } });
    toggle('Diagnóstico táctil', 'Muestra dedos, centro y vector del joystick y botones apretados (para revisar el control en un teléfono real).', () => settings.touchDebug, v => { settings.touchDebug = v; });
    header('ACCESIBILIDAD Y RENDIMIENTO');
    toggle('Temblor de cámara', 'Sacudida al recibir golpes fuertes.', () => settings.shake, v => { settings.shake = v; });
    toggle('Destellos y parpadeos', 'Apagalo para reducir fogonazos y parpadeo al golpear.', () => settings.flashes, v => { settings.flashes = v; });
    toggle('Pausa de impacto visual', 'Frena un instante la imagen en golpes fuertes (la partida no cambia).', () => settings.hitPause, v => { settings.hitPause = v; });
    toggle('Números de daño', 'Muestra el daño sobre los personajes.', () => settings.damageNumbers, v => { settings.damageNumbers = v; });
    slider('Intensidad de partículas', () => settings.particles, v => { settings.particles = v; }, 0.25, 0.25);
    const qFlip = (): void => { settings.quality = settings.quality === 'high' ? 'low' : 'high'; saveSettings(); audio.play('click'); };
    row({ kind: 'choice', label: 'Calidad gráfica', desc: 'Baja: menos luces y efectos de fondo, para equipos lentos.', value: () => (settings.quality === 'high' ? 'ALTA' : 'BAJA'), left: qFlip, right: qFlip, enter: qFlip });
    row({ kind: 'button', label: 'Pantalla completa (activar / salir)', enter: () => { audio.play('click'); if (this.scale.isFullscreen) this.scale.stopFullscreen(); else this.scale.startFullscreen(); } });
    row({ kind: 'button', label: 'VOLVER AL MENÚ', enter: () => this.leave() });
    const total = y;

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
    this.msg = text(this, 640, 640, '', 16, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    text(this, 640, 704, '↑ ↓ elegir     ← → cambiar     ENTER activar / asignar tecla     ESC volver', 14, '#d8c9a2', { stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1);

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
        if (it.kind === 'toggle') { gfx.fillStyle(it.value!() === 'SÍ' ? 0x2f8a3a : 0x6a2a22, 1); gfx.fillRoundedRect(X1 - 110, it.y + 9, 86, 32, 8); }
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
    const rows: Row[] = selectable.map(idx => {
      const it = items[idx];
      const zone = this.add.zone((X0 + X1) / 2, it.y + RH / 2, X1 - X0, RH).setInteractive({ useHandCursor: true }); cont.add(zone);
      // Se actúa al SOLTAR y sólo si el dedo no se arrastró (arrastrar desplaza la lista, como en un celular)
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.y < VT || p.y > VB) return; drag = { id: p.id, y0: p.y, s0: scroll, moved: false, slider: it.kind === 'slider' && p.worldX >= X1 - 340 && p.worldX <= X1 - 120 ? it : null }; });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (!drag || drag.id !== p.id) return;
        const moved = drag.moved, wasSlider = drag.slider; drag = null;
        if (p.y < VT || p.y > VB || this.capturing || moved) return;
        nav.set(selectable.indexOf(idx), true);
        if (wasSlider) { applySlide(wasSlider, p.worldX); redraw(); return; }
        it.enter?.(); redraw();
      });
      return {
        focus: v => { if (v) { focus = idx; ensureVisible(); } redraw(); },
        left: () => { it.left?.(); redraw(); }, right: () => { it.right?.(); redraw(); }, enter: () => { it.enter?.(); redraw(); },
        hover: zone,
      };
    });
    const nav = new Nav(this, rows, { back: () => this.leave() });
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
      if (e.code === 'Escape') { this.endCapture('Reasignación cancelada.', '#c8b890'); redraw(); return; }
      if (RESERVED_KEYS.includes(e.code)) { this.setMsg(`${keyLabel(e.code)} está reservada (menús). Elegí otra tecla.`, '#ff9a8a'); return; }
      const c = findConflict(settings.keys, act, e.code);
      if (c) { this.setMsg(`${keyLabel(e.code)} ya se usa en «${ACTION_LABEL[c]}». Elegí otra o cambiá esa primero.`, '#ff9a8a'); audio.play('deny'); return; }
      settings.keys[act] = e.code; saveSettings();
      this.endCapture(`${ACTION_LABEL[act]}: ${keyLabel(e.code)}`, '#8ff090'); audio.play('click'); redraw();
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
      this.capturing = ACTION_LABEL[a]; this.capturingAct = a; this.nav.locked = true;
      this.setMsg(`Presioná la nueva tecla para «${ACTION_LABEL[a]}»  ·  ESC cancela`, '#ffe9a0'); this.refreshAll();
    }, 0);
  }
  private endCapture(m: string, color: string): void { this.capturing = null; this.capturingAct = null; this.setMsg(m, color); window.setTimeout(() => { this.nav.locked = false; }, 0); }
  private leave(): void { saveSettings(); this.scene.start('menu'); }
}
void DEFAULT_KEYS;
