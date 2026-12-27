import type { ResolvedLook } from '../shop/looks';
import { lookPortraitKey } from './lookArt';
import { teamOf } from './teams';
import Phaser from 'phaser';
import { CLASSES, ClassId, SlotId } from '../sim/config';
import { t } from '../i18n';
import { abilityDesc, abilityName, className } from '../i18n/game';
import { Fighter, Match } from '../sim/match';
import { Action, keyLabel, settings } from './settings';
import { CLASS_COL, GOLD, HEAD_Y, text } from './ui';

const BAR_W = 380, BAR_H = 24;
const SLOT_ORDER: SlotId[] = ['basic', 'a1', 'a2', 'a3', 'a4', 'ult', 'dodge'];
const SLOT = 62, GAP = 10;

/** Lado fijo (px) del ícono de una ranura: el cuadro mide SLOT y el ícono SLOT-6. */
export const ICON_PX = SLOT - 6;
const POP_T = 0.26;
/** Factor de tamaño del «pop» de disponibilidad: 1,25→1 en POP_T segundos (siempre 1 cuando no hay pulso). */
export function popFactor(left: number): number { const k = Math.min(1, Math.max(0, left / POP_T)); return 1 + 0.25 * k * k; }

interface SlotView {
  slot: SlotId; icon: Phaser.GameObjects.Image; frame: Phaser.GameObjects.Graphics; cd: Phaser.GameObjects.Graphics;
  num: Phaser.GameObjects.Text; key: Phaser.GameObjects.Text; glow: Phaser.GameObjects.Image; x: number; y: number; wasReady: boolean; shake: number; pop: number;
}

/** Interfaz de combate: retratos, barras de vida, cronómetro, barra de habilidades con cuenta atrás y descripciones. */
export class Hud {
  private g: Phaser.GameObjects.Graphics;
  /** Partes fijas de la barra (placa central, marcos, fondos, marcas, bordes): se dibujan UNA vez; `g` sólo lleva lo que cambia por cuadro. */
  private back: Phaser.GameObjects.Graphics;
  private front: Phaser.GameObjects.Graphics;
  private names: Phaser.GameObjects.Text[] = [];
  private hpTexts: Phaser.GameObjects.Text[] = [];
  private timer: Phaser.GameObjects.Text;
  private roundTxt: Phaser.GameObjects.Text;
  private slots: SlotView[] = [];
  private tip: Phaser.GameObjects.Container;
  private tipName: Phaser.GameObjects.Text; private tipDesc: Phaser.GameObjects.Text; private tipBg: Phaser.GameObjects.Graphics; private tipMeta: Phaser.GameObjects.Text;
  private ghost: [number, number] = [1, 1];
  private pulse = 0;
  private fxIcons: Phaser.GameObjects.Image[][] = [[], []];
  private fxTexts: Phaser.GameObjects.Text[][] = [[], []];
  private small: Phaser.GameObjects.Graphics;
  private statusIcons: Phaser.GameObjects.Image[][] = [[], []];
  private castTxt: Phaser.GameObjects.Text[] = [];
  private intT = [0, 0];
  private lastCast: (string | null)[] = [null, null];
  /** Se activa mientras el puntero está encima de algún botón de la interfaz (evita ataques accidentales). */
  overUi = false;
  hidden = false;
  private objs: Phaser.GameObjects.GameObject[] = [];

  private rivalId: ClassId;
  constructor(private scene: Phaser.Scene, private player: ClassId, rival: ClassId, private training: boolean, private onPress: (s: SlotId) => void, looks: readonly (ResolvedLook | null)[] = []) {
    this.rivalId = rival;
    const D = 10000;
    this.back = scene.add.graphics().setDepth(D);
    this.g = scene.add.graphics().setDepth(D);
    this.front = scene.add.graphics().setDepth(D);
    this.small = scene.add.graphics().setDepth(D - 100);
    const ids = [player, rival];
    this.drawStatic(ids);
    for (let i = 0; i < 2; i++) {
      const left = i === 0;
      const px = left ? 60 : 1220;
      const lk = looks[i] ? lookPortraitKey(looks[i]!) : '';
      if (ids[i] !== 'dummy') this.objs.push(scene.add.image(px, 58, lk && scene.textures.exists(lk) ? lk : `port_${ids[i]}`).setDepth(D + 2).setScale(0.82));
      else this.objs.push(scene.add.image(px, 58, 'port_dummy').setDepth(D + 2).setScale(0.82));
      const name = text(scene, left ? 112 : 1168, 22, className(ids[i]).toUpperCase() + (i === 0 ? `  ·  ${t('hud.you')}` : training ? '' : `  ·  ${t('hud.rival')}`), 17, (CLASS_COL[ids[i]] ?? CLASS_COL.dummy).css, { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 4 }).setOrigin(left ? 0 : 1, 0).setDepth(D + 2);
      const hp = text(scene, left ? 112 + BAR_W / 2 : 1168 - BAR_W / 2, 58, '', 16, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(D + 3);
      this.names.push(name); this.hpTexts.push(hp);
      this.objs.push(name, hp);
      for (let k = 0; k < 4; k++) { const ic = scene.add.image(0, 0, 'star').setVisible(false).setDepth(D - 90).setScale(0.8); this.statusIcons[i].push(ic); this.objs.push(ic); }
      for (let k = 0; k < 6; k++) {
        const ic = scene.add.image(0, 0, 'star').setVisible(false).setDepth(D + 2); const tx = text(scene, 0, 0, '', 15, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setVisible(false).setDepth(D + 2);
        this.fxIcons[i].push(ic); this.fxTexts[i].push(tx); this.objs.push(ic, tx);
      }
    }
    for (let i = 0; i < 2; i++) { const ct = text(scene, 0, 0, '', 13, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0, 0.5).setDepth(D - 80); this.castTxt.push(ct); this.objs.push(ct); }
    this.timer = text(scene, 640, 24, '3:00', 40, '#fff0c8', { fontFamily: 'Georgia, serif', fontStyle: 'bold', stroke: '#2a1204', strokeThickness: 6 }).setOrigin(0.5, 0).setDepth(D + 2);
    this.roundTxt = text(scene, 640, 76, training ? t('mode.training') : t('fight.round'), 14, '#d9b45a', { fontStyle: 'bold', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 0).setDepth(D + 2);
    this.objs.push(this.timer, this.roundTxt);

    // barra de habilidades
    const def = CLASSES[player];
    const total = SLOT_ORDER.length * SLOT + (SLOT_ORDER.length - 1) * GAP;
    const x0 = 640 - total / 2 + SLOT / 2, y = 672;
    // v0.10: placa oscura translúcida bajo la barra: los íconos y las cuentas atrás se leen igual sobre cualquier arena (se dibuja una sola vez)
    { const pw = total + 28, ph = SLOT + 20, px = 640 - pw / 2, py = y - ph / 2;
      const plate = scene.add.graphics().setDepth(D);   // propia (no de `back`): se oculta con las ranuras en táctil
      plate.fillStyle(0x05070d, 0.5); plate.fillRoundedRect(px, py, pw, ph, 16);
      plate.lineStyle(1.5, 0xd9b45a, 0.28); plate.strokeRoundedRect(px + 0.5, py + 0.5, pw - 1, ph - 1, 16);
      this.objs.push(plate); this.slotObjs.push(plate); }
    this.tipBg = scene.add.graphics();
    this.tipName = text(scene, 0, 0, '', 20, '#ffe9a0', { fontStyle: 'bold' });
    this.tipMeta = text(scene, 0, 0, '', 14, '#c8b890');
    this.tipDesc = text(scene, 0, 0, '', 15, '#f4ead6', { wordWrap: { width: 330 } });
    this.tip = scene.add.container(0, 0, [this.tipBg, this.tipName, this.tipMeta, this.tipDesc]).setDepth(D + 20).setVisible(false);
    SLOT_ORDER.forEach((slot, i) => {
      const ab = def.abilities[slot];
      const x = x0 + i * (SLOT + GAP);
      const frame = scene.add.graphics().setDepth(D + 1);
      const icon = scene.add.image(x, y, `icon_${ab ? ab.id : 'dodge'}`).setDepth(D + 1).setDisplaySize(SLOT - 6, SLOT - 6);
      const cd = scene.add.graphics().setDepth(D + 2);
      const num = text(scene, x, y, '', 24, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setDepth(D + 3);
      const label = slot === 'basic' ? (settings.controlMode === 'mouse' ? t('hud.click') : keyLabel(settings.keys.basic)) : keyLabel(settings.keys[slot as Action]);
      const key = text(scene, x - SLOT / 2 + 5, y + SLOT / 2 - 2, label, label.length > 2 ? 10 : 15, '#fff', { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0, 1).setDepth(D + 3);
      const glow = scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(D + 4).setAlpha(0).setScale(0.9);
      const hit = scene.add.zone(x, y, SLOT, SLOT).setInteractive({ useHandCursor: true }).setDepth(D + 5);
      hit.on('pointerover', () => { this.overUi = true; this.showTip(slot, x); });
      hit.on('pointerout', () => { this.overUi = false; this.tip.setVisible(false); });
      hit.on('pointerdown', () => { this.overUi = true; this.onPress(slot); });
      this.slots.push({ slot, icon, frame, cd, num, key, glow, x, y, wasReady: true, shake: 0, pop: 0 });
      this.objs.push(frame, icon, cd, num, key, glow, hit);
      this.slotObjs.push(frame, icon, cd, num, key, glow, hit);
    });
    this.objs.push(this.back, this.g, this.front, this.small, this.tip);
  }

  private slotObjs: Phaser.GameObjects.GameObject[] = [];
  private slotsHidden = false;
  /** Con controles táctiles se ocultan las ranuras de abajo (los botones de la derecha las reemplazan). */
  setSlotsVisible(v: boolean): void {
    this.slotsHidden = !v;
    for (const o of this.slotObjs) { (o as unknown as { setVisible(v: boolean): void }).setVisible(v); if (o.input) o.input.enabled = v; }
    this.tip.setVisible(false);
  }
  setHidden(v: boolean): void { this.hidden = v; for (const o of this.objs) (o as unknown as { setVisible(v: boolean): void }).setVisible(!v); if (this.slotsHidden) this.setSlotsVisible(false); this.tip.setVisible(false); }

  private showTip(slot: SlotId, x: number): void {
    const ab = CLASSES[this.player].abilities[slot]!;
    this.tipName.setText(abilityName(this.player as never, slot));
    this.tipMeta.setText(`${slot === 'basic' ? (settings.controlMode === 'mouse' ? t('hud.clickLeft') : keyLabel(settings.keys.basic)) : keyLabel(settings.keys[slot as Action])}  ·  ${t('hud.cooldown', { s: ab.cooldown >= 1 ? String(ab.cooldown) : ab.cooldown.toFixed(2) })}`);
    this.tipDesc.setText(abilityDesc(this.player as never, slot));
    const w = 358, h = 28 + 22 + this.tipDesc.height + 18;
    this.tipName.setPosition(14, 10); this.tipMeta.setPosition(14, 34); this.tipDesc.setPosition(14, 58);
    this.tipBg.clear().fillStyle(0x120a06, 0.95).fillRoundedRect(0, 0, w, h, 10).lineStyle(2, GOLD, 1).strokeRoundedRect(0, 0, w, h, 10);
    this.tip.setPosition(Math.min(1280 - w - 10, Math.max(10, x - w / 2)), 640 - h - 6).setVisible(true);
  }

  /** El hechizo de ese luchador fue interrumpido: la barra se vuelve roja un instante. */
  interrupted(i: number): void { this.intT[i] = 0.7; }

  denied(slot: SlotId): void { const s = this.slots.find(v => v.slot === slot); if (s) s.shake = 0.25; }

  update(m: Match, dt: number): void {
    if (this.hidden) return;
    const g = this.g; g.clear();
    for (let i = 0; i < 2; i++) this.bar(i, m.fighters[i], dt);
    const left = Math.ceil(m.timeLeft);
    this.timer.setText(this.training ? '∞' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    this.timer.setColor(!this.training && left <= 10 ? '#ff7a5a' : '#fff0c8');
    this.skills(m, dt);
    this.overheads(m);
    this.effects(m);
  }

  /** Dibuja una sola vez lo que no cambia en la barra de vida: es la misma imagen que antes se rehacía en cada cuadro (placa, marcos, fondos, marcas y subrayado de equipo). */
  private drawStatic(ids: ClassId[]): void {
    const b = this.back, fr = this.front;
    // placa central achaflanada: cronómetro y ronda
    const plate = (dx: number, dy: number, grow = 0): Phaser.Math.Vector2[] => [[-76, 0], [76, 0], [76, 58], [54, 92], [-54, 92], [-76, 58]].map(([px, py]) => new Phaser.Math.Vector2(640 + px * (1 + grow) + dx, 8 + py + dy));
    b.fillStyle(0x000000, 0.55); b.fillPoints(plate(2, 5), true);
    b.fillStyle(0x1a0f08, 0.96); b.fillPoints(plate(0, 0), true);
    b.fillStyle(0x2a1c12, 1); b.fillPoints(plate(0, 0).map(p => new Phaser.Math.Vector2(p.x, Math.min(p.y, 52))), true);
    b.lineStyle(3, GOLD, 1); b.strokePoints(plate(0, 0), true, true);
    b.lineStyle(1.5, 0xffffff, 0.14); b.strokePoints(plate(0, 3).map(p => new Phaser.Math.Vector2(640 + (p.x - 640) * 0.93, p.y)), true, true);
    for (let i = 0; i < 2; i++) {
      const left = i === 0, col = CLASS_COL[ids[i]] ?? CLASS_COL.dummy;
      const x = left ? 112 : 1168 - BAR_W, y = 46, SK = 14;
      b.fillStyle(0x000000, 0.65); b.fillPoints(this.para(x - 4, y - 4, BAR_W + 8, BAR_H + 8, SK, !left), true);
      b.fillStyle(col.dark, 1); b.fillPoints(this.para(x, y, BAR_W, BAR_H, SK, !left), true);
      // marcas cada 20 % de la vida (leer el daño de un vistazo)
      fr.lineStyle(1, 0x000000, 0.4);
      for (let k = 1; k < 5; k++) { const tx = x + (BAR_W * k) / 5; fr.lineBetween(tx + (left ? SK * 0.5 : -SK * 0.5), y, tx, y + BAR_H); }
      fr.lineStyle(2.5, GOLD, 1); fr.strokePoints(this.para(x, y, BAR_W, BAR_H, SK, !left), true, true);
      fr.lineStyle(4, teamOf(i).color, 1); fr.lineBetween(left ? x - 4 : x + BAR_W + 4, y + BAR_H + 7, left ? x + BAR_W * 0.55 : x + BAR_W * 0.45, y + BAR_H + 7);
    }
  }

  /** Paralelogramo (barra angular): `skew` desplaza el borde superior. Anclado a la izquierda o a la derecha. */
  private para(x: number, y: number, w: number, h: number, skew: number, anchorRight: boolean): Phaser.Math.Vector2[] {
    const V = (px: number, py: number): Phaser.Math.Vector2 => new Phaser.Math.Vector2(px, py);
    return anchorRight
      ? [V(x - skew, y), V(x + w - skew, y), V(x + w, y + h), V(x, y + h)]
      : [V(x + skew, y), V(x + w + skew, y), V(x + w, y + h), V(x, y + h)];
  }

  private bar(i: number, f: Fighter, dt: number): void {
    const g = this.g, left = i === 0;
    const col = CLASS_COL[f.cls.id] ?? CLASS_COL.dummy;
    const x = left ? 112 : 1168 - BAR_W, y = 46, SK = 14;
    const frac = Math.max(0, f.hp / f.maxHp);
    this.ghost[i] += (frac - this.ghost[i]) * (1 - Math.exp(-3.2 * dt));
    if (this.ghost[i] < frac) this.ghost[i] = frac;
    this.pulse += dt / 2;
    // marco y fondo (el borde superior se inclina hacia el centro de la pantalla)
    const outer = this.para(x - 4, y - 4, BAR_W + 8, BAR_H + 8, SK, !left);
    // el relleno se ancla en el lado del retrato y se vacía hacia el centro
    const fillPart = (w: number, c1: number, c2: number, alpha = 1): void => {
      if (w <= 0.5) return;
      const wx = left ? x : x + BAR_W - w, sg = left ? 1 : -1, V = (px: number, py: number): Phaser.Math.Vector2 => new Phaser.Math.Vector2(px, py);
      g.fillStyle(c2, alpha); g.fillPoints(this.para(wx, y, w, BAR_H, SK, !left), true);
      g.fillStyle(c1, alpha); g.fillPoints([V(wx + sg * SK, y), V(wx + w + sg * SK, y), V(wx + w + sg * SK / 2, y + BAR_H / 2), V(wx + sg * SK / 2, y + BAR_H / 2)], true);
    };
    fillPart(BAR_W * this.ghost[i], 0xfff0b0, 0xd9a83a);
    const low = frac <= 0.25 && f.hp > 0;
    const flash = low ? 0.55 + 0.45 * Math.sin(this.pulse * 14) : 0;
    const c1 = low ? 0xff5a3a : col.light, c2 = low ? 0xa81c0a : col.main;
    fillPart(BAR_W * frac, c1, c2);
    if (low) { g.fillStyle(0xff2a1a, 0.25 * flash); g.fillPoints(outer, true); }
    if (f.shield > 0) fillPart(Math.min(BAR_W, BAR_W * (f.shield / f.maxHp)), 0xeee8ff, 0x9a86ff, 0.9);
    if (f.cls.rage) {
      // furia: barra fina bajo la de vida; se llena al hacer y recibir daño (el Frenesí la deja llena)
      const rf = Math.max(0, Math.min(1, f.rage / 100)), ry = y + BAR_H + 9, rw = BAR_W * 0.5, rx = left ? x : x + BAR_W - rw;
      g.fillStyle(0x000000, 0.6); g.fillRoundedRect(rx - 2, ry - 2, rw + 4, 10, 3);
      g.fillStyle(0x3a1408, 1); g.fillRect(rx, ry, rw, 6);
      g.fillStyle(f.buffT > 0 ? 0xffd36a : rf > 0.66 ? 0xff5a1a : 0xe0762a, 1); g.fillRect(left ? rx : rx + rw * (1 - rf), ry, rw * rf, 6);
      g.lineStyle(1, 0xffb070, 0.9); g.strokeRect(rx, ry, rw, 6);
    }
    this.hpTexts[i].setText(`${Math.ceil(f.hp)} / ${f.maxHp}` + (f.shield > 0 ? `  (+${Math.ceil(f.shield)})` : ''));
  }

  /** Indicadores de estados bajo cada barra: icono + segundos que quedan (aturdido, inmovilizado, defensa, escudo). */
  private effects(m: Match): void {
    for (let i = 0; i < 2; i++) {
      const f = m.fighters[i], left = i === 0;
      const list: { tex: string; t: number; col: string; n?: number }[] = [];
      if (f.stunT > 0) list.push({ tex: 'icon_stun', t: f.stunT, col: '#ffe36a' });
      if (f.rootT > 0) list.push({ tex: 'icon_nova', t: f.rootT, col: '#9ad8ff' });
      if (f.guardT > 0) list.push({ tex: 'icon_guard', t: f.guardT, col: '#ffc890' });
      if (f.shield > 0) list.push({ tex: 'icon_barrier', t: -1, col: '#d8ccff' });
      if (f.poison.stacks > 0) list.push({ tex: 'icon_venom', t: f.poison.t, col: '#9aff5a', n: f.poison.stacks });
      if (f.weakT > 0) list.push({ tex: 'icon_roar', t: f.weakT, col: '#d098ff' });
      if (f.buffT > 0) list.push({ tex: 'icon_frenzy', t: f.buffT, col: '#ffb060' });
      else if (f.hasteT > 0) list.push({ tex: 'icon_retreat', t: f.hasteT, col: '#d8ffd0' });
      this.fxIcons[i].forEach((ic, k) => {
        const tx = this.fxTexts[i][k];
        if (k < list.length) {
          const e = list[k], px = left ? 124 + k * 62 : 1156 - k * 62;
          ic.setVisible(!this.hidden).setTexture(e.tex).setDisplaySize(26, 26).setPosition(px, 100);
          tx.setVisible(!this.hidden).setText((e.n && e.n > 1 ? `×${e.n} ` : '') + (e.t < 0 ? '' : e.t.toFixed(1))).setColor(e.col).setPosition(px + (left ? 18 : -18), 100).setOrigin(left ? 0 : 1, 0.5);
        } else { ic.setVisible(false); tx.setVisible(false); }
      });
    }
  }

  private skills(m: Match, dt: number): void {
    const me = m.fighters[0];
    for (const s of this.slots) {
      const def = me.cls.abilities[s.slot]!;
      const cd = me.cd[s.slot];
      const total = s.slot === 'ult' && cd > def.cooldown ? def.cooldown : def.cooldown;
      const ready = cd <= 0;
      const casting = me.cast && me.cast.slot === s.slot;
      s.frame.clear();
      s.frame.fillStyle(0x000000, 0.6); s.frame.fillRoundedRect(s.x - SLOT / 2 - 2, s.y - SLOT / 2 - 2 + 3, SLOT + 4, SLOT + 4, 10);
      s.frame.lineStyle(3, casting ? 0xffffff : ready ? GOLD : 0x6a5a40, 1); s.frame.strokeRoundedRect(s.x - SLOT / 2, s.y - SLOT / 2, SLOT, SLOT, 9);
      s.cd.clear();
      if (!ready) {
        const frac = Math.min(1, cd / total);
        s.cd.fillStyle(0x000000, 0.62); s.cd.fillRoundedRect(s.x - SLOT / 2 + 2, s.y - SLOT / 2 + 2, SLOT - 4, SLOT - 4, 8);
        s.cd.fillStyle(0x000000, 0.35); s.cd.slice(s.x, s.y, SLOT * 0.72, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false); s.cd.fillPath();
        s.num.setText(cd >= 10 ? String(Math.ceil(cd)) : cd.toFixed(1));
      } else s.num.setText('');
      s.icon.setTint(ready ? 0xffffff : 0x8a8a8a);
      // Aviso de «habilidad lista»: el destello es un tween del brillo (que termina en alpha 0); el «pop» del ícono NO es un tween de escala
      // (antes animaba scale→1 = tamaño nativo del PNG, 128 px, y el ícono quedaba enorme y tapaba a los vecinos). Ahora el tamaño se
      // fija SIEMPRE por setDisplaySize en cada cuadro: base × factor de pulso (que vuelve a 1 por sí solo).
      if (ready && !s.wasReady) { s.glow.setAlpha(1).setScale(0.6); this.scene.tweens.add({ targets: s.glow, alpha: 0, scale: 1.5, duration: 420, ease: 'Quad.easeOut', onComplete: () => s.glow.setScale(0.9) }); s.pop = POP_T; }
      if (s.pop > 0) s.pop = Math.max(0, s.pop - dt);
      const px = ICON_PX * popFactor(s.pop);
      s.icon.setDisplaySize(px, px);
      s.wasReady = ready;
      s.shake = Math.max(0, s.shake - dt);
      const sx = s.shake > 0 ? Math.sin(s.shake * 90) * 4 : 0;
      s.icon.x = s.x + sx;
    }
  }

  /** Barras pequeñas y estados sobre cada personaje. */
  private overheads(m: Match): void {
    const g = this.small; g.clear();
    for (let i = 0; i < 2; i++) {
      const f = m.fighters[i];
      if (f.dead && m.state === 'ended') { this.castTxt[i].setVisible(false); continue; }
      const x = f.x, y = f.y - (HEAD_Y[f.cls.id] ?? 104);
      const w = 54, h = 7, frac = f.hp / f.maxHp;
      g.fillStyle(0x000000, 0.65); g.fillRoundedRect(x - w / 2 - 1.5, y - 1.5, w + 3, h + 3, 3);
      g.fillStyle(0x3a1008, 1); g.fillRect(x - w / 2, y, w, h);
      g.fillStyle(i === 0 ? 0x5ad65c : 0xe8523a, 1); g.fillRect(x - w / 2, y, w * frac, h);
      if (f.shield > 0) { g.fillStyle(0xcfc2ff, 0.95); g.fillRect(x - w / 2, y - 3.5, Math.min(w, w * (f.shield / f.maxHp)), 3); }
      g.lineStyle(1, i === 0 ? 0x8ff090 : 0xffa090, 0.9); g.strokeRect(x - w / 2, y, w, h);
      // barra de lanzamiento
      const ct = this.castTxt[i];
      const cast = f.cast && f.cast.total >= 0.25 ? f.cast : null;
      this.intT[i] = Math.max(0, this.intT[i] - 1 / 60);
      if (cast || this.intT[i] > 0) {
        const cw = 76, ch = 9, cy = y - 38, cxl = x - cw / 2;
        const frac = cast ? Math.min(1, cast.t / cast.total) : 1;
        g.fillStyle(0x000000, 0.75); g.fillRoundedRect(cxl - 2, cy - 2, cw + 4, ch + 4, 4);
        g.fillStyle(cast ? (i === 0 ? 0xffd25a : 0xff7a4a) : 0xff3a2a, 1); g.fillRect(cxl, cy, cw * frac, ch);
        g.lineStyle(1.5, 0xffffff, 0.9); g.strokeRect(cxl, cy, cw, ch);
        if (cast) { const nm = abilityName((i === 0 ? this.player : this.rivalId) as never, cast.def.slot); this.lastCast[i] = nm; ct.setText(`${nm} ${Math.max(0, cast.total - cast.t).toFixed(1)}s`).setColor('#ffffff'); }
        else ct.setText(t('fx.interrupt')).setColor('#ff9a8a');
        // v0.10.1: el texto va al costado de la barra (del lado con espacio) y no encima: arriba tapaba la etiqueta «TÚ»/«IA» que identifica al luchador
        const side = x > 860 ? -1 : 1;
        ct.setOrigin(side > 0 ? 0 : 1, 0.5).setPosition(x + side * (cw / 2 + 6), cy + ch / 2).setVisible(true);
      } else ct.setVisible(false);
      // iconos de estado
      const st: string[] = [];
      if (f.stunT > 0) st.push('icon_stun'); if (f.rootT > 0) st.push('icon_nova'); if (f.guardT > 0) st.push('icon_guard'); if (f.shield > 0) st.push('icon_barrier'); if (f.poison.stacks > 0) st.push('icon_venom'); if (f.weakT > 0) st.push('icon_roar');
      this.statusIcons[i].forEach((ic, k) => {
        if (k < st.length) ic.setVisible(true).setTexture(st[k]).setDisplaySize(18, 18).setPosition(x - ((st.length - 1) * 11) + k * 22, y - 14).setTint(0xffffff);
        else ic.setVisible(false);
      });
    }
  }

  destroy(): void { for (const o of this.objs) o.destroy(); this.tip.destroy(); }
}
