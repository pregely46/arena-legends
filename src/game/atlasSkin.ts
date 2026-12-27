import { settings } from './settings';
import Phaser from 'phaser';
import { CLASSES, ClassId, SlotId } from '../sim/config';
import { ViewState } from './fighterView';
import type { CharacterSkin } from './skin';
import { LoadedPack, frameName, layerOf } from './spritePacks';
import { ResolvedLook, TINTS, resolveLook } from '../shop/looks';
import { teamPipeline } from './teams';
import { GESTURE_ANIM, gestureCurve, isPilotClass, type Variant } from './pilotCore';

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Animación de cada habilidad según la clase (nombres del manifiesto del paquete). */
const SLOT_ANIM: Record<string, Partial<Record<SlotId, string>>> = {
  warrior: { basic: 'basic', a1: 'heavy', a2: 'charge', a3: 'bash', a4: 'guard', ult: 'fury', dodge: 'dodge' },
  mage: { basic: 'basic', a1: 'fireball', a2: 'blink', a3: 'nova', a4: 'barrier', ult: 'storm', dodge: 'dodge' },
  assassin: { basic: 'basic', a1: 'stab', a3: 'cripple', a4: 'evade', ult: 'dance', dodge: 'dodge' },
  archer: { basic: 'basic', a1: 'pierce', a2: 'leap', a3: 'snare', a4: 'smoke', ult: 'rain', dodge: 'dodge' },
  barbarian: { basic: 'basic', a1: 'devastate', a2: 'leap', a3: 'roar', a4: 'guard', ult: 'frenzy', dodge: 'dodge' },
  rogue: { basic: 'basic', a1: 'throw', a2: 'retreat', a3: 'trap', a4: 'smoke', ult: 'ambush', dodge: 'dodge' },
};

/** Estela del arma por clase: animaciones en que se dibuja, cuáles son "pesadas" y colores (ligero / pesado). */
const TRAILS: Record<string, { anims: string[]; heavy: string[]; light: number; strong: number }> = {
  warrior: { anims: ['basic', 'heavy', 'bash', 'fury', 'charge'], heavy: ['heavy', 'fury'], light: 0xeaf4ff, strong: 0xffb050 },
  assassin: { anims: ['basic', 'stab', 'cripple', 'dance'], heavy: ['stab', 'dance'], light: 0xd9c4ff, strong: 0xb06aff },
  barbarian: { anims: ['basic', 'devastate', 'roar', 'leap'], heavy: ['devastate', 'leap'], light: 0xffd0a0, strong: 0xff6a2a },
  rogue: { anims: ['basic', 'ambush'], heavy: ['ambush'], light: 0xc8ff9a, strong: 0x6aff3a },
};
/** Color del brillo propio de cada clase (aura de estados). */
const CLASS_GLOW: Record<string, number> = { warrior: 0xff6a4a, mage: 0x8f7aff, assassin: 0xb06aff, archer: 0xffd96a, barbarian: 0xff5a2a, rogue: 0x7aff4a };

import { dirAngle, dirIndex } from './dirs';
export { dirAngle, dirIndex };
const angDiff = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * Skin con sprites de 8 direcciones generados a partir de modelos 3D. Sólo lee `ViewState` (datos de la simulación) y
 * los eventos que le manda la escena; nunca decide daño, movimiento ni tiempos de combate.
 * Sincronía: durante la preparación (windup) los cuadros previos al golpe se reparten según el progreso real del lanzamiento,
 * de modo que el cuadro de impacto coincide con el instante en que la simulación resuelve el golpe; después se reproduce
 * la recuperación en la duración que indica la escena.
 */
export class AtlasSkin implements CharacterSkin {
  private spr: Phaser.GameObjects.Image;
  /** Capas de equipamiento (capa, arma, escudo, carcaj) sincronizadas con el cuerpo: misma posición, profundidad, transparencia y destello. */
  private layerSprs: { img: Phaser.GameObjects.Image; layer: string; tint?: string; order: number; backOrder: number }[] = [];
  private teamHue = -1; private look: ResolvedLook | null = null;
  private shadow: Phaser.GameObjects.Ellipse;
  private fx: Phaser.GameObjects.Graphics;
  private dir = 4;
  private anim = 'idle'; private t = 0;
  private one: { anim: string; t: number; dur: number; from: number } | null = null;
  private lastCastAnim = '';
  private running = false; private prevShield = 0; private rollT = 0; private dashT = 0; private time = 0;
  private trail: { x: number; y: number; t: number }[] = [];
  private blinkT = 9; private flashT = 0; private scaleK = 1; private vis = true;
  private readonly slotAnim: Partial<Record<SlotId, string>>;
  private readonly refSpeed: number;
  /** Apoyos de pie: dos por ciclo de carrera (cuadro 0 y mitad del ciclo); los pasos suenan con la animación, no con un temporizador aparte. */
  footsteps = 0; private stepIdx = -1;
  /** Duración visible de cada movimiento (distancia / velocidad de la habilidad), para repartir los cuadros. */
  private readonly moveDur: Partial<Record<SlotId, number>> = {};
  private dashSlotT = 0;
  headS = { x: 0, y: 0 };
  /** Estado visible para las pruebas de navegador. */
  debug: { anim: string; frame: number; dir: number; pv?: number; gt?: number } = { anim: 'idle', frame: 0, dir: 4 };
  /** Piloto (v0.10.1-piloto): animación del atlas que hace de gesto del ataque básico y deformación ligera del sprite. Sólo presentación. */
  private pilotAnim: string | null = null;
  private gest: { v: Variant; t: number; dur: number } | null = null;

  constructor(readonly scene: Phaser.Scene, readonly cls: ClassId, readonly side: number, private pack: LoadedPack, look?: ResolvedLook | null) {
    this.slotAnim = SLOT_ANIM[cls] ?? {};
    this.refSpeed = CLASSES[cls].speed;
    for (const sl of ['a2', 'dodge'] as SlotId[]) { const d = CLASSES[cls].abilities[sl]; if (d?.distance && d.speed) this.moveDur[sl] = d.distance / d.speed; }
    this.shadow = scene.add.ellipse(0, 0, 70, 24, 0x000000, 0.38);
    this.spr = scene.add.image(0, 0, pack.texKeys[0], frameName('idle', 4, 0));
    this.fx = scene.add.graphics();
    // la dirección inicial mira al rival (los dos arrancan enfrentados)
    this.dir = side === 0 ? 2 : 6;
    if (pack.m.layered) this.setLook(look ?? null);
  }

  /** Cambia el equipamiento visible (las capas deben estar cargadas: `ensureLayers`). Sin apariencia = la clásica de la clase. */
  setLook(look: ResolvedLook | null): void {
    for (const l of this.layerSprs) l.img.destroy();
    this.layerSprs = []; this.look = look;
    if (this.pack.m.layered) {
      const want = look ?? resolveLook(this.cls as never, undefined); // sin apariencia = la clásica de la clase (capa, arma y escudo originales)
      for (const l of want.layers) {
        const ld = layerOf(this.cls, l.layer); if (!ld) continue;
        const img = this.scene.add.image(0, 0, ld.texKeys[0], Object.keys(ld.m.frames)[0]).setVisible(this.vis);
        this.layerSprs.push({ img, layer: l.layer, tint: l.tint, order: ld.order, backOrder: ld.backOrder });
      }
    }
    if (this.teamHue >= 0) this.setTeam(this.teamHue); else this.previewTints();
  }
  /** Sin color de equipo (menús, tienda, guardarropa): sólo el recoloreo de la apariencia, sin tocar la banda de equipo. */
  private previewTints(): void {
    const g = this.scene.game, bt = this.look?.body ? TINTS[this.look.body] : undefined;
    const kb = bt ? teamPipeline(g, this.cls, 0, bt, this.look!.body!, true) : null; if (kb) this.spr.setPipeline(kb); else this.spr.resetPipeline();
    for (const l of this.layerSprs) { const rc = l.tint ? TINTS[l.tint] : undefined; const k = rc ? teamPipeline(g, this.cls, 0, rc, l.tint!, true) : null; if (k) l.img.setPipeline(k); else l.img.resetPipeline(); }
  }
  private allImages(): Phaser.GameObjects.Image[] { return [this.spr, ...this.layerSprs.map(l => l.img)]; }

  private get k(): number { return this.scaleK / this.pack.m.scale; }
  setPreviewScale(k: number): void { this.scaleK = k; }
  setVisible(v: boolean): void { this.vis = v; for (const i of this.allImages()) i.setVisible(v); this.shadow.setVisible(v && settings.shadows); this.fx.setVisible(v); }
  destroy(): void { for (const l of this.layerSprs) l.img.destroy(); this.spr.destroy(); this.shadow.destroy(); this.fx.destroy(); }
  flash(): void { this.flashT = 0.07; }
  setTeam(hue: number): void {
    this.teamHue = hue; const g = this.scene.game, bt = this.look?.body ? TINTS[this.look.body] : undefined;
    const kb = teamPipeline(g, this.cls, hue, bt, this.look?.body ?? ''); if (kb) this.spr.setPipeline(kb);
    for (const l of this.layerSprs) {
      const rc = l.tint ? TINTS[l.tint] : undefined;
      const k = rc ? teamPipeline(g, this.cls, hue, rc, l.tint, true) : teamPipeline(g, this.cls, hue);
      if (k) l.img.setPipeline(k);
    }
  }
  triggerSpin(): void { /* el giro está en la propia animación de la furia */ }
  triggerSwing(heavy: boolean, dur: number): void { this.start(heavy ? 'a1' : 'basic', dur); }
  triggerAction(slot: SlotId, dur: number): void { this.start(slot, dur); }
  /** Piloto: elige la variante del ataque básico (null = la de siempre). Se llama al empezar el lanzamiento, antes de que se dibuje. */
  setBasicVariant(v: Variant | null, dur = 0.42): void {
    if (v === null || !isPilotClass(this.cls)) { this.pilotAnim = null; this.gest = null; return; }
    const a = GESTURE_ANIM[this.cls][v];
    this.pilotAnim = this.pack.m.anims[a] ? a : null; this.gest = { v, t: 0, dur };
  }
  private animOf(slot: SlotId): string | undefined { return slot === 'basic' && this.pilotAnim ? this.pilotAnim : this.slotAnim[slot]; }
  triggerBlink(): void { this.blinkT = 0; if (this.pack.m.anims.blink) this.one = { anim: 'blink', t: 0, dur: 0.32, from: 0 }; }

  private start(slot: SlotId, dur: number): void {
    const a = this.animOf(slot); const def = a ? this.pack.m.anims[a] : undefined;
    if (!a || !def || a === 'guard') return;
    // continúa justo después del cuadro de impacto (si el lanzamiento tuvo preparación) o desde el principio
    const hit = def.hitFrame ?? 0;
    const from = this.lastCastAnim === a ? Math.min(def.frames - 1, hit + 1) : 0;
    this.one = { anim: a, t: 0, dur: Math.max(0.08, dur), from };
  }

  private tipAt(anim: string, i: number): number[] | undefined { return this.pack.m.tips[anim]?.[this.dir]?.[i]; }
  tipWorld(): { x: number; y: number } {
    const p = this.tipAt(this.debug.anim, this.debug.frame); const S = this.pack.m.scale * this.k;
    return p ? { x: this.spr.x + p[0] * S, y: this.spr.y + p[1] * S } : { x: this.spr.x, y: this.spr.y - 40 };
  }
  handWorld(): { x: number; y: number } {
    const p = this.tipAt(this.debug.anim, this.debug.frame); const S = this.pack.m.scale * this.k;
    return p ? { x: this.spr.x + p[2] * S, y: this.spr.y + p[3] * S } : { x: this.spr.x, y: this.spr.y - 40 };
  }

  update(s: ViewState, dt: number, reduceFlash: boolean): void {
    this.time += dt; this.blinkT += dt;
    const P = this.pack, A = P.m.anims;
    const speed = Math.hypot(s.vx, s.vy);
    const acting = !!s.castSlot || !!this.one || s.dashing || s.rolling || !!s.leaping || !!s.channelSlot || s.guard || s.stun || s.dead || s.victory;
    // ---- qué animación toca (prioridad: muerte > victoria > aturdido > esquiva/carga > lanzamiento > recuperación > guardia > golpe > movimiento)
    let anim = 'idle'; let frame = 0; let play = true;
    const nf = (n: string): number => A[n]?.frames ?? 1;
    if (this.one) { this.one.t += dt; if (this.one.t >= this.one.dur) this.one = null; }
    if (s.rolling) this.rollT += dt; else this.rollT = 0;
    if (s.dashing) this.dashT += dt; else this.dashT = 0;
    if (s.rolling || s.leaping) this.dashSlotT += dt; else this.dashSlotT = 0;
    if (s.dead && A.death) { anim = 'death'; frame = Math.min(nf('death') - 1, Math.floor(this.deathT(s) / (A.death.dur / nf('death')))); }
    else if (s.victory && A.victory) { anim = 'victory'; frame = Math.floor((this.time * nf('victory')) / A.victory.dur) % nf('victory'); }
    else if (s.stun && A.stun) { anim = 'stun'; frame = Math.floor((this.time * nf('stun')) / A.stun.dur) % nf('stun'); this.one = null; }
    else if ((s.rolling || s.leaping) && s.dashSlot && s.dashSlot !== 'dodge' && this.slotAnim[s.dashSlot] && A[this.slotAnim[s.dashSlot]!]) {
      // salto / retirada con animación propia (Salto evasivo, Salto de guerra, Retirada astuta): los cuadros se reparten en la duración real del movimiento
      anim = this.slotAnim[s.dashSlot]!; const dur = this.moveDur[s.dashSlot] ?? 0.3;
      frame = clamp(Math.floor((this.dashSlotT / dur) * nf(anim)), 0, nf(anim) - 1); this.one = null;
    }
    else if (s.rolling && A.dodge) { anim = 'dodge'; frame = clamp(Math.floor((this.rollT / 0.2) * nf('dodge')), 0, nf('dodge') - 1); this.one = null; }
    else if (s.dashing && A.charge) { anim = 'charge'; frame = clamp(Math.floor((this.dashT / 0.26) * nf('charge')), 0, nf('charge') - 1); this.one = null; }
    else if (s.channelSlot && this.slotAnim[s.channelSlot] && A[this.slotAnim[s.channelSlot]!]) {
      // ráfaga (Danza de las sombras): la animación se repite mientras dura la canalización
      anim = this.slotAnim[s.channelSlot]!; frame = Math.floor((this.time * nf(anim)) / Math.max(0.3, A[anim].dur * 0.5)) % nf(anim); this.one = null;
    }
    else if (s.castSlot && this.animOf(s.castSlot) && A[this.animOf(s.castSlot)!]) {
      anim = this.animOf(s.castSlot)!; const d = A[anim]; const hit = d.hitFrame ?? d.frames - 1;
      frame = clamp(Math.round(s.castProgress * hit), 0, hit); this.lastCastAnim = anim; this.one = null;
    } else if (this.one) {
      anim = this.one.anim; const d = A[anim]; const span = d.frames - 1 - this.one.from;
      frame = clamp(this.one.from + Math.round((this.one.t / this.one.dur) * span), 0, d.frames - 1);
    } else if (s.guard && A.guard) { anim = 'guard'; frame = Math.floor((this.time * nf('guard')) / A.guard.dur) % nf('guard'); this.lastCastAnim = ''; }
    else if (s.shieldFrac > 0 && this.prevShield === 0 && A.barrier) { this.one = { anim: 'barrier', t: 0, dur: 0.45, from: 0 }; anim = 'barrier'; frame = 0; }
    else if (s.lastHitAgo >= 0 && s.lastHitAgo < 0.3 && A.hurt && !s.ended) { anim = 'hurt'; frame = clamp(Math.floor((s.lastHitAgo / 0.3) * nf('hurt')), 0, nf('hurt') - 1); }
    else {
      this.lastCastAnim = '';
      if (this.running ? speed < 14 : speed > 30) this.running = !this.running;
      if (this.running && A.run) {
        anim = 'run';
        if (this.anim !== 'run') { this.t = 0; this.stepIdx = 0; }
        this.t += dt * clamp(speed / this.refSpeed, 0.5, 1.35);
        frame = Math.floor((this.t * nf('run')) / A.run.dur) % nf('run');
        const si = Math.floor((this.t / A.run.dur) * 2); // apoyo cada medio ciclo
        if (si !== this.stepIdx) { this.stepIdx = si; this.footsteps++; }
      } else { anim = 'idle'; frame = Math.floor((this.time * nf('idle')) / A.idle.dur) % nf('idle'); }
    }
    this.prevShield = s.shieldFrac;
    if (anim !== 'run') this.t = 0;
    // ---- dirección: quieto o en acción mira hacia donde indica la simulación; corriendo, hacia donde se mueve (nunca corre de espaldas)
    const heading = this.running && !acting && speed > 14 ? Math.atan2(s.vy, s.vx) : s.face;
    if (angDiff(heading, dirAngle(this.dir)) > Math.PI / 4 * 0.62) this.dir = dirIndex(heading);
    this.anim = anim;
    // ---- dibujo
    let name = frameName(anim, this.dir, frame);
    if (!P.texOf.has(name)) name = frameName('idle', this.dir, 0);
    const fr = P.m.frames[name];
    this.spr.setTexture(P.texKeys[fr[0]], name);
    const sc = this.k;
    this.spr.setScale(sc).setOrigin((P.ax - fr[5]) / fr[3], (P.ay - fr[6]) / fr[4]);
    this.flashT = Math.max(0, this.flashT - dt);
    const flash = this.flashT > 0 && !reduceFlash;
    // gesto del piloto: desplazamiento, elevación, inclinación y estiramiento SÓLO del dibujo (la posición simulada no cambia)
    let gx = 0, gy = 0, grot = 0, gsy = 1;
    if (this.gest) {
      this.gest.t += dt;
      if (this.gest.t >= this.gest.dur) this.gest = null;
      else if (isPilotClass(this.cls)) {
        const c = gestureCurve(this.cls, this.gest.v, this.gest.t / this.gest.dur), fx = Math.cos(s.face), fy = Math.sin(s.face);
        gx = fx * c.lunge * this.scaleK; gy = (fy * 0.5 * c.lunge - c.lift) * this.scaleK; grot = c.tilt * (fx >= 0 ? 1 : -1); gsy = 1 + c.stretch;
      }
    }
    const alpha = (this.blinkT < 0.16 ? 0.25 + this.blinkT * 4 : 1) * (this.cls === 'assassin' && s.guard ? 0.55 : 1);
    const back = this.dir === 0 || this.dir === 1 || this.dir === 7;
    for (const l of this.layerSprs) {
      const lm = layerOf(this.cls, l.layer); const f = lm?.m.frames[name];
      if (!lm || !f) { l.img.setVisible(false); continue; }
      l.img.setVisible(this.vis).setTexture(lm.texKeys[f[0]], name).setScale(sc).setOrigin((P.ax - f[5]) / f[3], (P.ay - f[6]) / f[4]);
      if (flash) l.img.setTintFill(0xffffff); else l.img.clearTint();
      l.img.setScale(sc, sc * gsy).setRotation(grot);
      l.img.setAlpha(alpha).setPosition(s.x + gx, s.y + gy).setDepth(s.y + 0.1 + (back ? l.backOrder : l.order) * 0.0005);
    }
    if (flash) this.spr.setTintFill(0xffffff); else this.spr.clearTint();
    this.spr.setAlpha(alpha);
    this.spr.setScale(sc, sc * gsy).setRotation(grot);
    this.spr.setPosition(s.x + gx, s.y + gy).setDepth(s.y + 0.1);
    this.shadow.setPosition(s.x, s.y + 2).setScale(sc * P.m.scale).setDepth(70).setAlpha(s.dead ? 0.25 : 1).setVisible(this.vis && settings.shadows);
    this.fx.setPosition(0, 0).setDepth(s.y + 0.2);
    this.headS = { x: s.x, y: s.y - 2.55 * P.m.pxPerUnit * P.m.scale * sc };
    this.debug = { anim, frame, dir: this.dir, pv: this.gest ? this.gest.v : undefined, gt: this.gest ? this.gest.t / this.gest.dur : undefined };
    this.updateTrail(s, anim, frame);
    if (play) this.drawAuras(s);
  }

  /** Estela del arma (espada) y destello del bastón durante los ataques y hechizos: se apoya en la posición real de la punta del arma. */
  private updateTrail(s: ViewState, anim: string, frame: number): void {
    const A = this.pack.m.anims[anim], T = TRAILS[this.cls];
    const attack = !!T && T.anims.includes(anim);
    const hit = A?.hitFrame ?? 0;
    // la estela sólo se dibuja desde un poco antes del impacto: es el golpe, no la preparación
    const live = attack && (anim === 'dance' || anim === 'leap' ? true : frame >= Math.max(0, hit - 2)) && !s.dead && !s.stun;
    const p = this.tipWorld();
    if (live) this.trail.push({ x: p.x, y: p.y, t: this.time });
    while (this.trail.length && (this.time - this.trail[0].t > 0.16 || (!live && this.trail.length > 0 && this.time - this.trail[this.trail.length - 1].t > 0.03))) this.trail.shift();
    if (this.trail.length > 14) this.trail.shift();
  }

  private drawTrail(g: Phaser.GameObjects.Graphics, heavy: boolean): void {
    const T = this.trail; if (T.length < 2) return;
    const col = TRAILS[this.cls] ?? TRAILS.warrior;
    for (let i = 1; i < T.length; i++) {
      const a = (i / T.length) * (1 - (this.time - T[i].t) / 0.16);
      g.lineStyle((heavy ? 9 : 6) * a + 1, heavy ? col.strong : col.light, Math.max(0, a) * 0.9); g.lineBetween(T[i - 1].x, T[i - 1].y, T[i].x, T[i].y);
    }
  }
  private deadAt = -1;
  private deathT(s: ViewState): number { if (this.deadAt < 0) this.deadAt = this.time; void s; return this.time - this.deadAt; }

  private drawAuras(s: ViewState): void {
    const g = this.fx; g.clear();
    if (!this.vis || s.dead) return;
    const ox = s.x, oy = s.y, t = this.time, k = 1.5 * this.scaleK;
    this.drawTrail(g, !!TRAILS[this.cls]?.heavy.includes(this.anim));
    if (this.cls === 'mage' && (s.castSlot || this.one) && this.anim !== 'barrier') {
      // el bastón se enciende mientras prepara un hechizo: más grande y más cálido cuanto más poderoso es
      const big = this.anim === 'fireball' || this.anim === 'storm', tip = this.tipWorld();
      const col = this.anim === 'fireball' ? 0xff8a2a : this.anim === 'storm' ? 0xc080ff : this.anim === 'nova' ? 0x9ce4ff : 0x8fd6ff;
      const pr = s.castSlot ? s.castProgress : 1;
      g.fillStyle(col, 0.18 + 0.3 * pr); g.fillCircle(tip.x, tip.y, (big ? 26 : 16) * (0.6 + pr * 0.6) * this.scaleK);
      g.fillStyle(0xffffff, 0.5 + 0.4 * pr); g.fillCircle(tip.x, tip.y, (big ? 9 : 6) * this.scaleK);
    }
    if (s.stun) {
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * TAU) / 3;
        g.fillStyle(0xffe680, 0.95); this.star(g, ox + Math.cos(a) * 18 * k, oy - 82 * k + Math.sin(a) * 6 * k, 5 * k);
      }
    }
    if (s.root) {
      g.lineStyle(2, 0xdff6ff, 0.9);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.3, r = 22 * k, bx = ox + Math.cos(a) * r, by = oy + 4 * k + Math.sin(a) * r * 0.45, hh = (14 + (i % 3) * 5) * k;
        g.fillStyle(0x9fe0ff, 0.55); g.fillTriangle(bx - 3.5 * k, by, bx + 3.5 * k, by, bx + Math.cos(a) * 3 * k, by - hh);
        g.strokeTriangle(bx - 3.5 * k, by, bx + 3.5 * k, by, bx + Math.cos(a) * 3 * k, by - hh);
      }
      g.fillStyle(0x8ad8ff, 0.2); g.fillEllipse(ox, oy + 4 * k, 52 * k, 24 * k);
    } else if (s.slow) { g.lineStyle(2.5, 0x9fe0ff, 0.6 + 0.2 * Math.sin(t * 8)); g.strokeEllipse(ox, oy + 4 * k, 48 * k, 22 * k); }
    if (s.guard) {
      const p = 0.5 + 0.5 * Math.sin(t * 9);
      g.lineStyle(3, 0xcfe0ff, 0.35 + 0.25 * p); g.strokeEllipse(ox, oy - 38 * k, 60 * k, 92 * k);
      g.fillStyle(0xcfe0ff, 0.06 + 0.05 * p); g.fillEllipse(ox, oy - 38 * k, 60 * k, 92 * k);
    }
    if (s.shieldFrac > 0) {
      const p = 0.5 + 0.5 * Math.sin(t * 7);
      g.fillStyle(0xa488ff, 0.12 + 0.08 * p * s.shieldFrac); g.fillEllipse(ox, oy - 40 * k, 70 * k, 98 * k);
      g.lineStyle(3, 0xd8ccff, (0.4 + 0.3 * p) * (0.4 + 0.6 * s.shieldFrac)); g.strokeEllipse(ox, oy - 40 * k, 70 * k, 98 * k);
      g.lineStyle(1.5, 0xffffff, 0.35); g.strokeEllipse(ox - 6 * k, oy - 50 * k, 24 * k, 36 * k);
    }
    this.drawClassAuras(g, s, ox, oy, t, k);
    if (this.blinkT < 0.3) {
      const a = 1 - this.blinkT / 0.3;
      g.lineStyle(3, 0xc9a8ff, a); g.strokeEllipse(ox, oy - 34 * k, (30 + this.blinkT * 220) * k, (50 + this.blinkT * 260) * k);
    }
  }

  /** Estados y brillos de las clases nuevas: veneno, debilidad, celeridad, frenesí, furia, tensado del arco, evasión y danza. */
  private drawClassAuras(g: Phaser.GameObjects.Graphics, s: ViewState, ox: number, oy: number, t: number, k: number): void {
    const glow = CLASS_GLOW[this.cls] ?? 0xffffff;
    if (s.haste) {
      // rayas de velocidad detrás del luchador
      const a = Math.atan2(s.vy, s.vx), sp = Math.hypot(s.vx, s.vy);
      if (sp > 40) for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * 12 * k, bx = ox - Math.cos(a) * 20 * k + Math.cos(a + 1.57) * off, by = oy - 30 * k + Math.sin(a) * -20 * k + Math.sin(a + 1.57) * off * 0.6;
        g.lineStyle(2.2, 0xffffff, 0.35); g.lineBetween(bx, by, bx - Math.cos(a) * 28 * k, by - Math.sin(a) * 18 * k);
      }
    }
    if (s.buff) {
      const p = 0.5 + 0.5 * Math.sin(t * 10);
      g.fillStyle(0xff3a14, 0.1 + 0.07 * p); g.fillEllipse(ox, oy - 40 * k, 78 * k, 108 * k);
      for (let i = 0; i < 5; i++) {
        const ph = (t * 1.7 + i * 0.37) % 1, fx = ox + Math.sin(i * 2.4 + t * 3) * 22 * k;
        g.fillStyle(i % 2 ? 0xffb050 : 0xff5a1a, 0.7 * (1 - ph)); g.fillTriangle(fx - 4 * k, oy - 10 * k - ph * 70 * k, fx + 4 * k, oy - 10 * k - ph * 70 * k, fx, oy - 30 * k - ph * 80 * k);
      }
    } else if ((s.rage ?? 0) > 0.25) {
      // furia acumulada: un anillo rojo en el suelo que crece con la furia
      const r = s.rage!, p = 0.5 + 0.5 * Math.sin(t * 6);
      g.lineStyle(2 + 2 * r, 0xff4a2a, 0.25 + 0.35 * r * (0.7 + 0.3 * p)); g.strokeEllipse(ox, oy + 3 * k, (46 + 20 * r) * k, (20 + 8 * r) * k);
    }
    if ((s.poison ?? 0) > 0) {
      // burbujas verdes que suben de la cabeza: una por acumulación
      const n = Math.min(5, s.poison!);
      for (let i = 0; i < n; i++) {
        const ph = (t * 0.9 + i * 0.23) % 1, bx = ox + Math.sin(i * 2.1 + t * 2) * 14 * k, by = oy - 60 * k - ph * 34 * k;
        g.fillStyle(0x7aff3a, 0.75 * (1 - ph)); g.fillCircle(bx, by, (2.5 + (i % 3)) * k); g.lineStyle(1, 0x2a6a10, 0.6 * (1 - ph)); g.strokeCircle(bx, by, (2.5 + (i % 3)) * k);
      }
      g.lineStyle(2, 0x7aff3a, 0.22 + 0.1 * Math.sin(t * 6)); g.strokeEllipse(ox, oy - 38 * k, 56 * k, 88 * k);
    }
    if (s.weaken) {
      for (let i = 0; i < 2; i++) {
        const yy = oy - 92 * k + i * 9 * k + ((t * 14) % 9) * 0.4;
        g.fillStyle(0xc060ff, 0.85 - i * 0.3); g.fillTriangle(ox - 7 * k, yy, ox + 7 * k, yy, ox, yy + 8 * k);
      }
    }
    if (this.cls === 'archer' && s.castSlot && (s.castSlot === 'a1' || s.castSlot === 'a3' || s.castSlot === 'basic')) {
      // flecha cargándose: destello en la punta, más fuerte cuanto más tensa el arco
      const tip = this.tipWorld(), pr = s.castProgress;
      const col = s.castSlot === 'a1' ? 0xffd040 : s.castSlot === 'a3' ? 0x9ce4ff : 0xffffff;
      g.fillStyle(col, 0.2 + 0.4 * pr); g.fillCircle(tip.x, tip.y, (s.castSlot === 'a1' ? 14 : 8) * (0.6 + pr * 0.6) * this.scaleK);
    }
    if (this.cls === 'barbarian' && s.castSlot === 'a1') {
      // Golpe devastador: halo rojizo creciente durante la preparación larga
      const pr = s.castProgress; g.lineStyle(3, 0xff6a2a, 0.2 + 0.5 * pr); g.strokeEllipse(ox, oy - 38 * k, (54 + 26 * pr) * k, (88 + 14 * pr) * k);
    }
    if (this.cls === 'rogue' && s.castSlot === 'ult') {
      const pr = s.castProgress; g.lineStyle(3, 0x7aff3a, 0.2 + 0.5 * pr); g.strokeEllipse(ox, oy - 38 * k, (50 + 30 * pr) * k, (80 + 20 * pr) * k);
    }
    if (this.cls === 'assassin' && (s.guard || s.channelSlot)) {
      // sombras: dos siluetas desplazadas y un velo púrpura
      const p = 0.5 + 0.5 * Math.sin(t * 12);
      g.fillStyle(0x7a3aff, 0.14 + 0.1 * p); g.fillEllipse(ox, oy - 38 * k, 66 * k, 98 * k);
      for (let i = 0; i < 4; i++) { const a = t * 6 + i * 1.57; g.fillStyle(0xc9a8ff, 0.5); g.fillCircle(ox + Math.cos(a) * 26 * k, oy - 34 * k + Math.sin(a) * 30 * k, 3 * k); }
    }
    if (s.buff || s.haste) { g.lineStyle(1.5, glow, 0.25); g.strokeEllipse(ox, oy + 3 * k, 54 * k, 22 * k); }
  }

  private star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr)); }
    g.fillPoints(pts, true);
  }
}
