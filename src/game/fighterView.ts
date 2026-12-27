import Phaser from 'phaser';
import { settings } from './settings';
import { ClassId, SlotId } from '../sim/config';
import { Fighter, Match } from '../sim/match';
import { dummyReady, artTexKey } from './dummyArt';
import { dirIndex } from './dirs';
import { OUT, Painter, TILT, V3, add3, lerp3, mul3, norm3, planeAxes, shade, v3 } from './rig';

/** Lo mínimo que necesita la vista para dibujar a un luchador (la sim real o una vista previa de menú). */
export interface ViewState {
  x: number; y: number;
  /** Hacia dónde mira el personaje (ángulo en el plano de la simulación). */
  face: number;
  vx: number; vy: number;
  stun: boolean; root: boolean; slow: boolean; guard: boolean; shieldFrac: number;
  dashing: boolean; rolling: boolean;
  castSlot: SlotId | null; castFx: string | null; castProgress: number;
  /** Hechizo de zona en curso (definitiva del Mago preparándose). */
  zonePending: boolean;
  lastHitAgo: number; dead: boolean; victory: boolean; ended: boolean; hpFrac: number;
  /** v0.5: estados y movimientos nuevos (todos opcionales para no romper los llamadores antiguos). */
  /** Espacio de la habilidad que mueve al luchador ahora (salto, retirada, esquiva…), o null. */
  dashSlot?: SlotId | null; leaping?: boolean;
  /** Habilidad en ráfaga/canalización (Danza de las sombras). */
  channelSlot?: SlotId | null;
  poison?: number; weaken?: boolean; haste?: boolean; buff?: boolean; rage?: number;
}

export function viewState(f: Fighter, m: Match, alpha: number): ViewState {
  const x = f.px + (f.x - f.px) * alpha, y = f.py + (f.y - f.py) * alpha;
  const won = m.result ? m.result.winner === f.idx : false;
  return {
    x, y, face: f.face, vx: f.vx, vy: f.vy,
    stun: f.stunT > 0, root: f.rootT > 0, slow: f.slowT > 0 && f.rootT <= 0, guard: f.guardT > 0, shieldFrac: f.shield > 0 ? f.shield / 160 : 0,
    dashing: !!f.dash && f.dash.kind === 'charge', rolling: !!f.dash && f.dash.kind === 'roll',
    castSlot: f.cast ? f.cast.slot : null, castFx: f.cast ? f.cast.def.fx : null,
    castProgress: f.cast ? Math.min(1, f.cast.t / Math.max(0.01, f.cast.total)) : 0,
    zonePending: m.zones.some(z => z.owner === f.idx),
    lastHitAgo: m.time - f.lastHitT, dead: m.state === 'ended' && f.hp <= 0, victory: m.state === 'ended' && won,
    ended: m.state === 'ended', hpFrac: f.hp / f.maxHp,
    dashSlot: f.dash ? f.dash.slot : null, leaping: !!f.dash && f.dash.kind === 'leap', channelSlot: f.channel ? f.channel.slot : null,
    poison: f.poison.stacks, weaken: f.weakT > 0, haste: f.hasteT > 0, buff: f.buffT > 0, rage: f.cls.rage ? f.rage / 100 : 0,
  };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number): number => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeOut = (t: number): number => { t = clamp01(t); return 1 - (1 - t) * (1 - t); };
const angWrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Pose { rh: V3; rd: V3; lh: V3; ld?: V3 }
interface Anim { kind: string; t: number; dur: number }

/** Paleta del Guerrero y del Mago. */
const W = { steel: 0xa9b3c4, steelD: 0x5f6b80, gold: 0xe2b848, red: 0xb7271e, redD: 0x74130f, skin: 0xe9b98e, boot: 0x4b5364, leather: 0x6d4b2b, plume: 0xd0301f };
const M = { robe: 0x5b3bb0, robeD: 0x34206e, robeL: 0x8d6ae0, gold: 0xe2b848, hat: 0x3b2c8e, skin: 0xf0c7a1, beard: 0xeeeaf3, wood: 0x80552f, orb: 0x7fe0ff, boot: 0x3b2a1f };

/**
 * Personaje 2.5D: esqueleto de piezas en 3D que se giran hacia donde se mira, con animación procedural
 * (reposo, carrera con ciclo de pasos, ataques con poses de arma, preparación de hechizos, defensa, carga,
 * esquiva, golpe recibido, aturdimiento, inmovilización, derrota y victoria).
 */
export class FighterView {
  private shadow: Phaser.GameObjects.Graphics;
  readonly g: Phaser.GameObjects.Graphics;
  readonly glow: Phaser.GameObjects.Graphics;
  readonly trail: Phaser.GameObjects.Graphics;
  private t = 0; private phase = 0; private mv = 0;
  private yaw = 0; private yawInit = false;
  private anim: Anim | null = null;
  private blinkT = 99; private spinT = 99; private rollT = 99; private liedT = 0;
  private flashT = 0; private bump = { x: 0, y: 0 };
  private scale = 1.3;
  private tipHist: { x: number; y: number }[] = [];
  private tipS = { x: 0, y: 0 }; private handS = { x: 0, y: 0 };
  private turnLean = 0;
  /** Posición actual en pantalla de la cabeza, para interfaz y efectos. */
  headS = { x: 0, y: 0 };
  /** v0.10 (pack 08): el muñeco de entrenamiento se dibuja con su arte de 8 vistas; los estados (aturdimiento…), el destello y la estela siguen siendo los de esta clase. */
  private dummyImg: Phaser.GameObjects.Image | null = null;

  constructor(readonly scene: Phaser.Scene, readonly cls: ClassId, readonly side: number) {
    if (cls === 'dummy' && dummyReady(scene)) this.dummyImg = scene.add.image(0, 0, artTexKey, 'dS').setOrigin(112 / 224, 192.64 / 224);
    this.shadow = scene.add.graphics();
    this.g = scene.add.graphics();
    this.glow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.trail = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
  }

  destroy(): void { this.dummyImg?.destroy(); this.shadow.destroy(); this.g.destroy(); this.glow.destroy(); this.trail.destroy(); }
  setPreviewScale(k: number): void { this.scale = k * 1.3; }
  setVisible(v: boolean): void { this.dummyImg?.setVisible(v); this.shadow.setVisible(v); this.g.setVisible(v); this.glow.setVisible(v); this.trail.setVisible(v); }

  /** Un ataque o hechizo se resolvió: reproduce el golpe (el impacto visual coincide con el daño real). */
  triggerAction(slot: SlotId, dur: number): void { this.anim = { kind: slot, t: 0, dur }; this.tipHist.length = 0; }
  triggerSwing(heavy: boolean, dur: number): void { this.triggerAction(heavy ? 'a1' : 'basic', dur); }
  triggerSpin(): void { this.spinT = 0; }
  triggerBlink(): void { this.blinkT = 0; }
  flash(): void { this.flashT = 0.07; const a = Math.random() * 6.28; this.bump.x = Math.cos(a) * 3; this.bump.y = Math.sin(a) * 2; }
  tipWorld(): { x: number; y: number } { return this.tipS; }
  handWorld(): { x: number; y: number } { return this.handS; }

  // ------------------------------------------------------------------ bucle

  update(s: ViewState, dt: number, reduceFlash: boolean): void {
    this.t += dt;
    if (!this.yawInit) { this.yaw = s.face; this.yawInit = true; }
    const dyaw = angWrap(s.face - this.yaw);
    const step = Math.min(Math.abs(dyaw), 26 * dt);
    this.yaw += Math.sign(dyaw) * step;
    this.turnLean += (Math.max(-1, Math.min(1, dyaw * 1.5)) - this.turnLean) * Math.min(1, dt * 10);
    const speed = Math.hypot(s.vx, s.vy);
    const targetMv = s.dead || s.stun ? 0 : clamp01(speed / 220);
    this.mv += (targetMv - this.mv) * Math.min(1, dt * 16);
    if (speed > 20 && !s.dead) this.phase += dt * speed / 90 * Math.PI * 2;
    this.flashT = Math.max(0, this.flashT - dt);
    this.bump.x *= Math.exp(-dt * 22); this.bump.y *= Math.exp(-dt * 22);
    this.blinkT += dt; this.spinT += dt;
    this.rollT = s.rolling ? this.rollT + dt : 0;
    if (this.anim) { this.anim.t += dt; if (this.anim.t > this.anim.dur) this.anim = null; }
    this.liedT = s.dead ? Math.min(1, this.liedT + dt / 0.5) : Math.max(0, this.liedT - dt * 3);

    const g = this.g, gl = this.glow;
    g.clear(); gl.clear(); this.shadow.clear();
    const k = this.scale;
    const ox = s.x + this.bump.x, oy = s.y + this.bump.y;
    this.g.setDepth(oy + 0.1); gl.setDepth(oy + 0.2); this.shadow.setDepth(70); this.trail.setDepth(oy + 0.3);

    // sombra en el suelo
    if (settings.shadows) {
      this.shadow.fillStyle(0x000000, 0.34 * (1 - this.liedT * 0.3)); this.shadow.fillEllipse(s.x + 2 * k, s.y + 4 * k, 46 * k, 20 * k);
      this.shadow.fillStyle(0x000000, 0.22); this.shadow.fillEllipse(s.x + 2 * k, s.y + 4 * k, 30 * k, 13 * k);
    }

    // visibilidad en la teletransportación (aparece con un pequeño destello)
    const blinkIn = this.blinkT < 0.22 ? easeOut(this.blinkT / 0.22) : 1;
    g.setAlpha(blinkIn);
    const hurt = Math.exp(-Math.max(0, s.lastHitAgo) * 9);
    const lean = (this.cls === 'warrior' ? 0.1 : 0.08) * this.mv + (s.dashing ? 0.3 : 0) - hurt * 0.26 * (s.lastHitAgo >= 0 ? 1 : 0);
    let pitch = -lean + this.liedT * 1.45 + (s.stun ? -0.1 : 0);
    let crouch = s.guard ? 0.45 : 0;
    if (s.rolling) { const p = clamp01(this.rollT / 0.18); pitch = -p * Math.PI * 2 + 0; crouch = 1; }
    // giro de la Furia
    const spinA = this.spinT < 0.34 ? easeOut(this.spinT / 0.34) * Math.PI * 2 : 0;
    const yaw = this.yaw + spinA;

    const bobAmp = this.cls === 'warrior' ? 2.4 : 2;
    const bob = s.victory ? Math.abs(Math.sin(this.t * 6.5)) * 7 : Math.abs(Math.sin(this.phase)) * bobAmp * this.mv + Math.sin(this.t * 2.3) * 0.8 * (1 - this.mv);
    const sway = v3(Math.sin(this.t * 1.7) * 0.5 - this.turnLean * 3 * this.mv, -this.mv * 3 - (s.dashing ? 4 : 0) + hurt * 3, 0);
    const P = new Painter(g, ox, oy - bob * k, yaw, pitch, crouch, sway);
    P.scale = k;

    if (this.cls === 'dummy' && this.dummyImg) this.drawDummyArt(s, ox, oy, k, hurt, reduceFlash);
    else if (this.cls === 'dummy') this.drawDummy(P, s, hurt);
    else if (this.cls === 'warrior') this.drawWarrior(P, s, dt, hurt);
    else this.drawMage(P, s, dt, hurt);
    P.flush();

    // el destello de golpe tiñe todo el personaje durante un instante (con opción para reducir destellos)
    if (this.flashT > 0 && !reduceFlash) {
      const a = this.flashT / 0.07;
      gl.fillStyle(0xffb4a0, 0.34 * a); gl.fillEllipse(ox, oy - 34 * k, 50 * k, 74 * k);
    }
    this.overlays(s, ox, oy - bob * k, k);
    this.drawTrail();
  }

  private drawTrail(): void {
    const g = this.trail; g.clear();
    const swinging = this.anim && (this.anim.kind === 'basic' || this.anim.kind === 'a1' || this.anim.kind === 'ult') && this.cls === 'warrior';
    if (swinging) this.tipHist.push({ x: this.tipS.x, y: this.tipS.y });
    else if (this.tipHist.length) this.tipHist.shift();
    while (this.tipHist.length > 9) this.tipHist.shift();
    const h = this.tipHist, heavy = this.anim?.kind === 'a1' || this.anim?.kind === 'ult';
    for (let i = 1; i < h.length; i++) {
      const a = i / h.length;
      g.lineStyle((3 + a * (heavy ? 9 : 6)) * this.scale, heavy ? 0xffb050 : 0xcfe0ff, a * 0.75);
      g.lineBetween(h[i - 1].x, h[i - 1].y, h[i].x, h[i].y);
    }
  }

  // ------------------------------------------------------------------ superposiciones de estado

  private overlays(s: ViewState, ox: number, oy: number, k: number): void {
    const g = this.glow, t = this.t;
    if (s.stun && !s.dead) {
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * Math.PI * 2) / 3;
        const x = ox + Math.cos(a) * 15 * k, y = oy - 88 * k + Math.sin(a) * 5 * k;
        g.fillStyle(0xffe680, 0.95); this.star(g, x, y, 4.4 * k);
      }
    }
    if (s.root && !s.dead) {
      g.lineStyle(2, 0xdff6ff, 0.9);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3, r = 20 * k;
        const bx = ox + Math.cos(a) * r, by = oy + 4 * k + Math.sin(a) * r * 0.45;
        g.fillStyle(0x9fe0ff, 0.55); g.fillTriangle(bx - 3.5 * k, by, bx + 3.5 * k, by, bx + Math.cos(a) * 3 * k, by - (14 + (i % 3) * 5) * k);
        g.strokeTriangle(bx - 3.5 * k, by, bx + 3.5 * k, by, bx + Math.cos(a) * 3 * k, by - (14 + (i % 3) * 5) * k);
      }
      g.fillStyle(0x8ad8ff, 0.2); g.fillEllipse(ox, oy + 4 * k, 48 * k, 22 * k);
    } else if (s.slow && !s.dead) {
      g.lineStyle(2.5, 0x9fe0ff, 0.6 + 0.2 * Math.sin(t * 8)); g.strokeEllipse(ox, oy + 4 * k, 44 * k, 20 * k);
    }
    if (s.guard && !s.dead) {
      const p = 0.5 + 0.5 * Math.sin(t * 9);
      g.lineStyle(3, 0xcfe0ff, 0.35 + 0.25 * p); g.strokeEllipse(ox, oy - 34 * k, 56 * k, 84 * k);
      g.fillStyle(0xcfe0ff, 0.06 + 0.05 * p); g.fillEllipse(ox, oy - 34 * k, 56 * k, 84 * k);
    }
    if (s.shieldFrac > 0 && !s.dead) {
      const p = 0.5 + 0.5 * Math.sin(t * 7);
      g.fillStyle(0xa488ff, 0.12 + 0.08 * p * s.shieldFrac); g.fillEllipse(ox, oy - 36 * k, 66 * k, 90 * k);
      g.lineStyle(3, 0xd8ccff, (0.4 + 0.3 * p) * (0.4 + 0.6 * s.shieldFrac)); g.strokeEllipse(ox, oy - 36 * k, 66 * k, 90 * k);
      g.lineStyle(1.5, 0xffffff, 0.35); g.strokeEllipse(ox - 6 * k, oy - 46 * k, 22 * k, 34 * k);
    }
    if (this.blinkT < 0.3) {
      const a = 1 - this.blinkT / 0.3;
      g.lineStyle(3, 0xc9a8ff, a); g.strokeEllipse(ox, oy - 30 * k, (30 + this.blinkT * 220) * k, (50 + this.blinkT * 260) * k);
    }
  }
  private star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fillPath();
  }

  // ------------------------------------------------------------------ poses

  /** ¿Qué acción de ataque se está mostrando? Preparación (cast en curso) o resolución (anim). */
  private actionInfo(s: ViewState): { slot: SlotId; phase: 'wind' | 'hit'; p: number } | null {
    if (s.castSlot) return { slot: s.castSlot, phase: 'wind', p: s.castProgress };
    if (this.anim) return { slot: this.anim.kind as SlotId, phase: 'hit', p: this.anim.t / this.anim.dur };
    return null;
  }

  private warriorPose(s: ViewState, a: { slot: SlotId; phase: 'wind' | 'hit'; p: number } | null, swingA: number): Pose {
    const rest: Pose = {
      rh: v3(17, 7 + swingA * 5, 34), rd: norm3(v3(0.25, 0.85, 0.5)),
      lh: v3(-15, 6 - swingA * 3, 35), ld: v3(-0.5, 0.85, 0),
    };
    if (s.dead) return { rh: v3(22, 4, 12), rd: norm3(v3(0.6, 0.5, -0.3)), lh: v3(-18, 4, 14), ld: v3(-0.6, 0.6, 0.2) };
    if (s.victory) return { rh: v3(15, 4, 80), rd: v3(0, 0.15, 1), lh: v3(-16, 2, 76), ld: v3(-0.6, 0.6, 0.4) };
    if (s.stun) return { rh: v3(17, 3, 22), rd: norm3(v3(0.4, 0.7, -0.5)), lh: v3(-15, 3, 24), ld: v3(-0.6, 0.6, 0) };
    if (s.dashing) return { rh: v3(18, -7, 44), rd: norm3(v3(0.2, -0.9, 0.3)), lh: v3(-8, 16, 42), ld: norm3(v3(-0.1, 1, 0)) };
    if (s.guard && !a) return { rh: v3(16, 4, 32), rd: norm3(v3(0.1, 0.9, 0.5)), lh: v3(-6, 15, 45), ld: norm3(v3(0, 1, 0.1)) };
    if (!a) return rest;
    const { slot, phase, p } = a;
    const lerpPose = (A: Pose, B: Pose, t: number): Pose => ({ rh: lerp3(A.rh, B.rh, t), rd: norm3(lerp3(A.rd, B.rd, t)), lh: lerp3(A.lh, B.lh, t), ld: A.ld && B.ld ? norm3(lerp3(A.ld, B.ld, t)) : A.ld });
    if (slot === 'basic') {
      const wind: Pose = { ...rest, rh: v3(21, -4, 55), rd: norm3(v3(0.4, -0.5, 0.8)) };
      const slash: Pose = { ...rest, rh: v3(-5, 17, 41), rd: norm3(v3(-0.85, 0.45, 0.1)) };
      if (phase === 'wind') return lerpPose(rest, wind, ease(p));
      return p < 0.55 ? lerpPose(wind, slash, easeOut(p / 0.55)) : lerpPose(slash, rest, ease((p - 0.55) / 0.45));
    }
    if (slot === 'a1') {
      const wind: Pose = { ...rest, rh: v3(11, -6, 80), rd: norm3(v3(0.1, -0.35, 1)), lh: v3(-13, 3, 44) };
      const slam: Pose = { ...rest, rh: v3(4, 22, 28), rd: norm3(v3(0.1, 0.9, -0.55)) };
      if (phase === 'wind') return lerpPose(rest, wind, ease(p));
      return p < 0.45 ? lerpPose(wind, slam, easeOut(p / 0.45)) : lerpPose(slam, rest, ease((p - 0.45) / 0.55));
    }
    if (slot === 'a3') {
      const wind: Pose = { ...rest, lh: v3(-17, -2, 40), ld: norm3(v3(-0.4, 0.5, 0)) };
      const bash: Pose = { ...rest, lh: v3(-5, 25, 41), ld: norm3(v3(0, 1, 0.05)) };
      if (phase === 'wind') return lerpPose(rest, wind, ease(p));
      return p < 0.4 ? lerpPose(wind, bash, easeOut(p / 0.4)) : lerpPose(bash, rest, ease((p - 0.4) / 0.6));
    }
    if (slot === 'ult') {
      const wind: Pose = { rh: v3(11, 0, 84), rd: v3(0, 0, 1), lh: v3(-11, 2, 78), ld: norm3(v3(-0.3, 0.5, 0.6)) };
      const spin: Pose = { rh: v3(21, 5, 45), rd: norm3(v3(0.96, 0.25, 0)), lh: v3(-17, 4, 42), ld: norm3(v3(-0.7, 0.5, 0)) };
      if (phase === 'wind') return lerpPose(rest, wind, ease(p));
      return p < 0.6 ? spin : lerpPose(spin, rest, ease((p - 0.6) / 0.4));
    }
    return rest;
  }

  private drawWarrior(P: Painter, s: ViewState, _dt: number, hurt: number): void {
    const a = this.actionInfo(s);
    const swingA = Math.sin(this.phase) * this.mv;
    const pose = this.warriorPose(s, a, swingA);
    const fl = this.flashT > 0;
    const steel = fl ? 0xffd8cc : W.steel, steelD = fl ? 0xf0b0a0 : W.steelD, red = fl ? 0xffc0b0 : W.red, gold = fl ? 0xfff0c0 : W.gold;
    const ph = this.phase, mv = this.mv;
    const rest = this.liedT > 0.5 ? 0 : 1;
    // ---- piernas
    for (const side of [-1, 1]) {
      const sw = Math.sin(ph + (side > 0 ? 0 : Math.PI)) * 10 * mv;
      const up = Math.max(0, Math.cos(ph + (side > 0 ? 0 : Math.PI))) * 5 * mv;
      const hip = v3(side * 5.5, 0, 29), ank = v3(side * 5.6, sw, 3 + up);
      const knee = v3(side * 6, (sw + 0) * 0.5 + 3 * mv, 16 + up * 0.6);
      P.limb(hip, knee, 9, 8, steelD, -0.2); P.limb(knee, ank, 8.2, 7.4, steel, -0.2);
      P.ball(knee, 4.2, gold, -0.15);
      P.limb(add3(ank, v3(0, -1, 0)), add3(ank, v3(0, 7, -0.5)), 8.6, 7.2, W.boot, 0.05);
    }
    // ---- tabardo (faldón delantero y trasero)
    const sk = Math.sin(ph) * 3 * mv, back = -mv * 3;
    P.quad([v3(-8, 5.5, 31), v3(8, 5.5, 31), v3(9.5, 6.5 + sk * 0.3 + back * -0.5, 13), v3(-9.5, 6.5 + sk * 0.3, 13)], red, { rim: gold, bias: 0.1 });
    P.quad([v3(-8, -5.5, 31), v3(8, -5.5, 31), v3(9.5, -7 + back, 12), v3(-9.5, -7 + back, 12)], W.redD, { rim: gold, bias: -0.1 });
    // ---- torso
    P.limb(v3(0, 0, 29), v3(0, 0, 49), 23, 25, steel, 0);
    P.limb(v3(0, 0, 29.5), v3(0, 0, 33), 24, 24, W.leather, 0.01);     // cinturón
    P.ball(v3(0, 5.8, 31.5), 2.6, gold, 0.06);
    const fwd = v3(0, 1, 0), bck = v3(0, -1, 0);
    { const { u, v } = planeAxes(fwd); P.disc(v3(0, 6, 42), u, v, 8.8, shade(steel, 0.18), { rim: gold, bias: 0.08 }); P.disc(v3(0, 6.2, 42), u, v, 3.3, red, { rim: gold, bias: 0.09, outline: false }); }
    { const { u, v } = planeAxes(bck); P.disc(v3(0, -6, 42), u, v, 8.6, steelD, { rim: gold, bias: -0.08 }); }
    // capa corta roja detrás
    P.quad([v3(-9, -6.5, 49), v3(9, -6.5, 49), v3(11, -8 + back * 1.4, 22 + sk * 0.2), v3(-11, -8 + back * 1.4, 22)], red, { bias: -0.2, rim: W.redD });
    // ---- hombros y brazos
    const shR = v3(14.5, 0, 48.5), shL = v3(-14.5, 0, 48.5);
    const elbow = (sh: V3, h: V3, side: number): V3 => add3(lerp3(sh, h, 0.5), v3(side * 4.5, -3, -3));
    P.limb(shR, elbow(shR, pose.rh, 1), 8.2, 7.6, steel, 0.12); P.limb(elbow(shR, pose.rh, 1), pose.rh, 7.4, 6.8, steelD, 0.14);
    P.limb(shL, elbow(shL, pose.lh, -1), 8.2, 7.6, steel, 0.12); P.limb(elbow(shL, pose.lh, -1), pose.lh, 7.4, 6.8, steelD, 0.14);
    P.ball(add3(shR, v3(1.5, 0, 1.5)), 8, steel, 0.16, steelD); P.ball(add3(shL, v3(-1.5, 0, 1.5)), 8, steel, 0.16, steelD);
    P.ball(add3(shR, v3(2, 0, 3.2)), 3, gold, 0.2); P.ball(add3(shL, v3(-2, 0, 3.2)), 3, gold, 0.2);
    // ---- espada
    const rd = pose.rd, grip = pose.rh;
    const bladeBase = add3(grip, mul3(rd, 3));
    const tip = add3(grip, mul3(rd, 42));
    const side = norm3(v3(-rd.y, rd.x, 0.25));
    const bw = 2.4;
    P.quad([add3(bladeBase, mul3(side, bw)), add3(tip, mul3(side, 0.4)), add3(tip, mul3(side, -0.4)), add3(bladeBase, mul3(side, -bw))], fl ? 0xffffff : 0xe3ecf7, { bias: 0.3, rim: 0x7f8aa0 });
    P.line(add3(bladeBase, mul3(rd, 2)), add3(tip, mul3(rd, -3)), 1.1, 0xffffff, 0.31, 0.85);
    P.line(add3(grip, mul3(side, -5.5)), add3(grip, mul3(side, 5.5)), 3.2, gold, 0.29);   // guarda
    P.line(add3(grip, mul3(rd, -5)), grip, 3.4, W.leather, 0.28);                              // empuñadura
    P.ball(add3(grip, mul3(rd, -6)), 2.2, gold, 0.28);
    P.ball(grip, 4.4, shade(steel, -0.05), 0.32, steelD);
    // ---- escudo
    const sn = norm3(add3(pose.ld ?? v3(-0.5, 0.85, 0), v3(-0.25, 0, 0)));
    const { u: su, v: sv } = planeAxes(sn);
    const sc = add3(pose.lh, add3(mul3(sn, 3.5), v3(-1.5, 1, 0)));
    const sd = P.dirScreen(sn).toCam;       // > 0: la cara del escudo mira a la cámara
    P.disc(sc, su, sv, 12.5, sd >= 0 ? red : W.steelD, { rim: gold, bias: 0.26, ring: sd >= 0 ? gold : undefined });
    if (sd >= 0) P.disc(add3(sc, mul3(sn, 0.6)), su, sv, 3.8, gold, { bias: 0.27, outline: false });
    P.ball(pose.lh, 4.4, shade(steel, -0.05), 0.35, steelD);
    // ---- cabeza con casco
    const hc = v3(0, 0.5 - hurt * 1.5, 63);
    P.limb(v3(0, 0, 49), v3(0, 0, 58), 8, 8, W.skin, 0.02);
    P.ball(hc, 11.2, steel, 0.05, steelD);
    const front = P.dirScreen(v3(0, 1, 0)).toCam;
    if (front > -0.15) {
      // visor y ojos (sólo visibles si el casco mira hacia la cámara)
      const vis = v3(0, 9.6, 63.5);
      const ax = planeAxes(v3(0, 1, 0));
      P.disc(vis, ax.u, ax.v, 5.6, 0x1a1118, { outline: false, bias: 0.12 });
      P.dot(v3(-2.2, 10.2, 63.8), 1.2, 0xfff2b0, 0.13); P.dot(v3(2.2, 10.2, 63.8), 1.2, 0xfff2b0, 0.13);
      P.limb(v3(0, 10.4, 71), v3(0, 10.2, 62), 2.4, 2.8, shade(steel, 0.2), 0.13);
    }
    P.disc(v3(0, 0, 73), v3(1, 0, 0), v3(0, 1, 0), 7.2, gold, { rim: gold, bias: 0.06, outline: false, alpha: 0.0 });
    // penacho: se arrastra al correr
    const pl = this.mv * 5 + (s.dashing ? 7 : 0);
    P.limb(v3(0, -1, 75), v3(0, -6 - pl, 82 - pl * 0.3), 4.6, 4.2, W.plume, 0.1);
    P.limb(v3(0, -6 - pl, 82 - pl * 0.3), v3(0, -13 - pl * 1.6, 79 - pl * 0.8 + Math.sin(this.t * 6) * 1.2), 4.2, 2, shade(W.plume, -0.2), 0.1);
    P.ball(v3(0, 1, 76), 3.4, gold, 0.1);
    void rest;
    // posiciones útiles para efectos
    const pt = P.P(tip), ph0 = P.P(grip), hd = P.P(hc);
    this.tipS = { x: pt.x, y: pt.y }; this.handS = { x: ph0.x, y: ph0.y }; this.headS = { x: hd.x, y: hd.y };
    // brillo de la espada durante la preparación de ataques potentes
    if (a && a.phase === 'wind' && (a.slot === 'a1' || a.slot === 'ult')) {
      const q = a.p; const col = a.slot === 'ult' ? 0xff5a28 : 0xffb050;
      this.glow.fillStyle(col, 0.12 + 0.3 * q); this.glow.fillCircle(pt.x, pt.y, (10 + 18 * q) * this.scale);
      this.glow.fillStyle(0xffffff, 0.25 * q); this.glow.fillCircle(pt.x, pt.y, 6 * this.scale);
      if (a.slot === 'ult') { this.glow.lineStyle(3, 0xff7a38, 0.3 + 0.5 * q); this.glow.strokeEllipse(P.ox, P.oy + 2, (50 + 150 * (1 - q)) * this.scale, (22 + 66 * (1 - q)) * this.scale); }
    }
  }

  private magePose(s: ViewState, a: { slot: SlotId; phase: 'wind' | 'hit'; p: number } | null): { rh: V3; sd: V3; lh: V3; orbLeft: number; orbTop: number } {
    const sw = Math.sin(this.phase) * this.mv;
    const rest = { rh: v3(15, 6 + sw * 3, 34), sd: norm3(v3(0.05, 0.12, 1)), lh: v3(-14, 5 - sw * 3, 36), orbLeft: 0, orbTop: 0.3 };
    if (s.dead) return { rh: v3(20, 5, 10), sd: norm3(v3(1, 0.3, 0.1)), lh: v3(-16, 4, 12), orbLeft: 0, orbTop: 0 };
    if (s.victory) return { rh: v3(13, 4, 74), sd: norm3(v3(0, 0.1, 1)), lh: v3(-14, 3, 70), orbLeft: 0, orbTop: 1 };
    if (s.stun) return { rh: v3(15, 4, 22), sd: norm3(v3(0.7, 0.4, 0.6)), lh: v3(-14, 4, 24), orbLeft: 0, orbTop: 0 };
    if (s.zonePending || (a && a.slot === 'ult')) {
      const q = a && a.slot === 'ult' && a.phase === 'wind' ? ease(a.p) : 1;
      return { rh: lerp3(rest.rh, v3(10, 5, 74), q), sd: norm3(lerp3(rest.sd, v3(0.05, 0.05, 1), q)), lh: lerp3(rest.lh, v3(-10, 5, 72), q), orbLeft: 0, orbTop: 1.4 * q };
    }
    if (!a) return s.guard ? rest : rest;
    const { slot, phase, p } = a;
    const mix = (A: typeof rest, B: typeof rest, t: number): typeof rest => ({ rh: lerp3(A.rh, B.rh, t), sd: norm3(lerp3(A.sd, B.sd, t)), lh: lerp3(A.lh, B.lh, t), orbLeft: lerp(A.orbLeft, B.orbLeft, t), orbTop: lerp(A.orbTop, B.orbTop, t) });
    if (slot === 'basic') {
      const point = { rh: v3(16, 12, 48), sd: norm3(v3(0.0, 0.9, 0.45)), lh: rest.lh, orbLeft: 0, orbTop: 1 };
      return phase === 'wind' ? mix(rest, point, ease(p)) : mix(point, rest, ease(p * p));
    }
    if (slot === 'a1') {
      const raise = { rh: v3(13, 6, 62), sd: norm3(v3(0.1, 0.4, 1)), lh: v3(-9, 15, 56), orbLeft: 1, orbTop: 0.6 };
      const thrust = { rh: v3(14, 18, 50), sd: norm3(v3(0, 1, 0.15)), lh: v3(-8, 22, 52), orbLeft: 0, orbTop: 0.8 };
      return phase === 'wind' ? mix(rest, raise, ease(p)) : p < 0.35 ? mix(raise, thrust, easeOut(p / 0.35)) : mix(thrust, rest, ease((p - 0.35) / 0.65));
    }
    if (slot === 'a3') {
      const wide = { rh: v3(26, 3, 54), sd: norm3(v3(0.2, 0.1, 1)), lh: v3(-26, 3, 54), orbLeft: 0, orbTop: 0.4 };
      const slam = { rh: v3(8, 14, 32), sd: norm3(v3(0, 0.15, -1)), lh: v3(-12, 14, 30), orbLeft: 0, orbTop: 1.2 };
      return phase === 'wind' ? mix(rest, wide, ease(p)) : p < 0.3 ? mix(wide, slam, easeOut(p / 0.3)) : mix(slam, rest, ease((p - 0.3) / 0.7));
    }
    if (slot === 'a4') {
      const cross = { rh: v3(7, 10, 54), sd: norm3(v3(0.4, 0.2, 1)), lh: v3(-7, 10, 52), orbLeft: 0, orbTop: 0.7 };
      return mix(cross, rest, ease(Math.max(0, (p - 0.3) / 0.7)));
    }
    return rest;
  }

  private drawMage(P: Painter, s: ViewState, _dt: number, hurt: number): void {
    const a = this.actionInfo(s);
    const pose = this.magePose(s, a);
    const fl = this.flashT > 0;
    const robe = fl ? 0xffc8c0 : M.robe, robeL = fl ? 0xffe0d8 : M.robeL, robeD = fl ? 0xe0a8a0 : M.robeD;
    const mv = this.mv, ph = this.phase;
    // ---- botas asomando bajo la túnica
    for (const side of [-1, 1]) {
      const sw = Math.sin(ph + (side > 0 ? 0 : Math.PI)) * 9 * mv, up = Math.max(0, Math.cos(ph + (side > 0 ? 0 : Math.PI))) * 4 * mv;
      P.limb(v3(side * 5, sw - 2, 4 + up), v3(side * 5, sw + 7, 3 + up), 8, 6.6, M.boot, 0.0);
    }
    // ---- túnica: campana desde los hombros hasta el suelo
    const flare = mv * 3;
    const hem = 6 + Math.sin(this.t * 2.1) * 0.3;
    P.disc(v3(0, -flare * 0.6, hem), v3(1, 0, 0), v3(0, 1, 0), 16.5 + flare * 0.6, robeD, { rim: M.gold, bias: -0.3 });
    P.limb(v3(0, -flare * 0.3, 10), v3(0, 0, 46), 30 + flare, 19, robe, -0.1);
    P.limb(v3(0, -flare * 0.3, 10), v3(0, 0, 16), 31 + flare, 29 + flare, robeD, -0.09);
    const { u: fu, v: fv } = planeAxes(v3(0, 1, 0));
    P.disc(v3(0, 6.6, 28), fu, fv, 3.6, robeL, { outline: false, bias: 0.05, alpha: 0.7 });
    P.limb(v3(0, 0, 29), v3(0, 0, 32), 22, 21.5, M.gold, 0.04);                      // fajín dorado
    P.ball(v3(0, 9, 31), 2.6, M.gold, 0.08);
    P.ball(v3(0, 8, 41), 2.8, M.orb, 0.08, 0x3a8ac0);                                  // amuleto
    P.limb(v3(-9, 1, 48), v3(9, 1, 48), 8, 8, robeL, 0.02);                            // hombros
    // ---- brazos con mangas anchas
    const shR = v3(11, 0, 47), shL = v3(-11, 0, 47);
    const el = (sh: V3, h: V3, side: number): V3 => add3(lerp3(sh, h, 0.5), v3(side * 4, -2, -3));
    P.limb(shR, el(shR, pose.rh, 1), 8, 8.5, robe, 0.1); P.limb(el(shR, pose.rh, 1), pose.rh, 9, 11, robeL, 0.12);
    P.limb(shL, el(shL, pose.lh, -1), 8, 8.5, robe, 0.1); P.limb(el(shL, pose.lh, -1), pose.lh, 9, 11, robeL, 0.12);
    P.ball(pose.rh, 3.6, M.skin, 0.2); P.ball(pose.lh, 3.6, M.skin, 0.2);
    // ---- bastón
    const sd = pose.sd, base = add3(pose.rh, mul3(sd, -34)), top = add3(pose.rh, mul3(sd, 38));
    P.limb(base, top, 3.2, 3.6, M.wood, 0.3);
    P.ball(add3(top, mul3(sd, 3)), 5.6, M.orb, 0.34, 0x3a8ac0);
    P.line(add3(top, mul3(sd, -2)), add3(top, mul3(sd, 6)), 1.4, M.gold, 0.36);
    // ---- cabeza, barba y sombrero
    const hc = v3(0, 0.8 - hurt * 1.6, 61);
    P.limb(v3(0, 0, 48), v3(0, 0, 55), 7, 7, M.skin, 0.02);
    P.ball(hc, 9.6, fl ? 0xffd8c8 : M.skin, 0.05);
    const front = P.dirScreen(v3(0, 1, 0)).toCam;
    if (front > -0.1) {
      P.dot(v3(-3.4, 8.2, 62), 1.3, 0x1a1020, 0.14); P.dot(v3(3.4, 8.2, 62), 1.3, 0x1a1020, 0.14);
      P.limb(v3(-4.5, 8, 63.8), v3(-2, 8.2, 63.6), 1.2, 1.2, 0xdcd8e6, 0.15); P.limb(v3(4.5, 8, 63.8), v3(2, 8.2, 63.6), 1.2, 1.2, 0xdcd8e6, 0.15);
      P.ball(v3(0, 6.8, 54.5), 5.4, M.beard, 0.12, 0xb8b2c8);
      P.limb(v3(0, 7.2, 58), v3(0, 7.8, 61), 2.8, 2.2, M.skin, 0.14);
    }
    const tilt = this.mv * 3;
    P.disc(v3(0, 0, 69), v3(1, 0, 0), v3(0, 1, 0), 16.5, M.hat, { rim: M.gold, bias: 0.16 });
    P.limb(v3(0, 0 - tilt * 0.3, 70), v3(0, -3 - tilt, 88), 15, 5.5, M.hat, 0.18);
    P.limb(v3(0, -3 - tilt, 88), v3(0, -9 - tilt * 1.6 - hurt * 3, 97 - tilt * 0.4), 5.5, 2, shade(M.hat, -0.1), 0.19);
    P.limb(v3(0, 0, 70.5), v3(0, 0, 72), 18, 18, M.gold, 0.17);
    P.ball(v3(0, 8.5, 72), 2.4, M.orb, 0.21, 0x3a8ac0);
    const pt = P.P(add3(top, mul3(sd, 3))), ph0 = P.P(pose.rh), hd = P.P(hc), lhs = P.P(pose.lh);
    this.tipS = { x: pt.x, y: pt.y }; this.handS = { x: ph0.x, y: ph0.y }; this.headS = { x: hd.x, y: hd.y };
    // ---- luces mágicas
    const gl = this.glow, k = this.scale;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 4);
    const orbBoost = 1 + pose.orbTop * 1.6 + (a && a.slot === 'a3' ? 0.8 : 0);
    const castFire = a && a.slot === 'a1';
    const oc = castFire ? 0xff8a2a : M.orb;
    gl.fillStyle(oc, 0.2 + 0.14 * pulse + 0.1 * pose.orbTop); gl.fillCircle(pt.x, pt.y, (9 + 5 * orbBoost) * k);
    gl.fillStyle(0xffffff, 0.5); gl.fillCircle(pt.x, pt.y, 3 * k);
    if (pose.orbLeft > 0) {
      const q = pose.orbLeft * (a && a.phase === 'wind' ? a.p : 1);
      gl.fillStyle(0xff7a22, 0.22 + 0.3 * q); gl.fillCircle(lhs.x, lhs.y - 6 * k, (6 + 16 * q) * k);
      gl.fillStyle(0xffe8a0, 0.5 * q); gl.fillCircle(lhs.x, lhs.y - 6 * k, (3 + 8 * q) * k);
    }
    if (s.zonePending || (a && a.slot === 'ult')) {
      // runas orbitando sobre la cabeza mientras prepara la definitiva
      for (let i = 0; i < 6; i++) {
        const an = this.t * 3 + (i * Math.PI) / 3;
        const rx = pt.x + Math.cos(an) * 22 * k, ry = pt.y - 4 * k + Math.sin(an) * 8 * k;
        gl.fillStyle(i % 2 ? 0xc9a4ff : 0xffb35a, 0.8); gl.fillCircle(rx, ry, 2.4 * k);
      }
      gl.lineStyle(2, 0xc9a4ff, 0.5); gl.strokeEllipse(pt.x, pt.y - 4 * k, 44 * k, 16 * k);
      gl.fillStyle(0xb08aff, 0.25); gl.fillCircle(pt.x, pt.y, 22 * k);
    }
  }

  /** Muñeco del pack 08: la vista (de 8) sale de hacia dónde mira; al recibir un golpe se balancea sobre su base. Sólo dibujo: no toca vida, hitbox ni daño. */
  private drawDummyArt(s: ViewState, ox: number, oy: number, k: number, hurt: number, reduceFlash: boolean): void {
    const im = this.dummyImg!;
    const d = ['dN', 'dNE', 'dE', 'dSE', 'dS', 'dSW', 'dW', 'dNW'][dirIndex(s.face)];
    im.setFrame(d).setPosition(ox, oy).setScale(k / 1.3).setDepth(oy + 0.1).setAngle(Math.sin(this.t * 14) * hurt * 7);
    if (this.flashT > 0 && !reduceFlash) im.setTintFill(0xffffff); else im.clearTint();
    this.headS = { x: ox, y: oy - 118 * (k / 1.3) };
  }

  private drawDummy(P: Painter, s: ViewState, hurt: number): void {
    void s;
    const wob = Math.sin(this.t * 14) * hurt * 5;
    P.ball(v3(0, 0, 4), 12, 0x6b5a48, -0.2);
    P.limb(v3(0, 0, 6), v3(wob * 0.3, 0, 58), 9, 8, 0x8a6a42, 0);
    P.limb(v3(-18, 0, 46), v3(18, 0, 46), 6, 6, 0x8a6a42, 0.05);
    P.ball(v3(wob * 0.4, 0, 50), 13, 0xd8c08a, 0.08, 0x9a7a40);
    const ax = planeAxes(v3(0, 1, 0));
    P.disc(v3(wob * 0.4, 12.6, 50), ax.u, ax.v, 10.5, 0xf2ead2, { rim: 0xb02a1e, bias: 0.12, ring: 0xb02a1e });
    P.disc(v3(wob * 0.4, 12.8, 50), ax.u, ax.v, 4, 0xb02a1e, { outline: false, bias: 0.13 });
    P.ball(v3(wob * 0.5, 0, 68), 8.5, 0xc7ad74, 0.06, 0x8c6c36);
    this.headS = { x: P.ox, y: P.oy - 70 * this.scale };
  }
}

export { OUT, TILT };
