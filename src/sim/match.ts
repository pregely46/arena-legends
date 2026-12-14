import { ARENA, AbilityDef, CLASSES, ClassDef, ClassId, RULES, SLOTS, SlotId } from './config';
import { angDiff, clamp, dist, insideFloor, lerp, overlapsColumn, resolveStatic, segmentBlocked } from './geometry';

export interface Input {
  /** Movimiento (flechas): -1, 0 o 1 por eje; la simulación normaliza la diagonal. */
  mx: number; my: number;
  /** Punto de mira. Sólo se usa si `free` (modo alternativo con ratón y la IA). */
  ax: number; ay: number;
  /** true: apunta a (ax, ay). false (modo teclado): apunta al objetivo fijado o a la última orientación. */
  free: boolean;
  /** Pulsación de TAB en este paso: fijar o liberar el objetivo. */
  lockToggle: boolean;
  basic: boolean;
  /** Pulsaciones nuevas en este paso (se convierten en acciones una sola vez). */
  press: Partial<Record<SlotId, boolean>>;
}
export const emptyInput = (): Input => ({ mx: 0, my: 0, ax: 0, ay: 0, free: false, lockToggle: false, basic: false, press: {} });

export interface Stats {
  damageDealt: number; damageTaken: number; blocked: number;
  casts: number; meleeThrown: number; meleeHit: number;
  projFired: number; projHit: number; interrupts: number;
  abilitiesUsed: Partial<Record<SlotId, number>>;
}
const newStats = (): Stats => ({ damageDealt: 0, damageTaken: 0, blocked: 0, casts: 0, meleeThrown: 0, meleeHit: 0, projFired: 0, projHit: 0, interrupts: 0, abilitiesUsed: {} });

interface Cast { slot: SlotId; def: AbilityDef; t: number; total: number; aimAngle: number; tx: number; ty: number }
interface Dash { dx: number; dy: number; left: number; speed: number; damage: number; kind: 'charge' | 'roll'; hit: boolean }

export interface Fighter {
  idx: number;
  cls: ClassDef;
  x: number; y: number; vx: number; vy: number;
  /** Posición del paso anterior (para interpolar al dibujar). */
  px: number; py: number;
  /** Dirección de los ataques (según objetivo fijado, orientación o puntero). */
  aim: number; aimX: number; aimY: number;
  /** Última dirección de movimiento: la orientación "de reposo". */
  heading: number;
  /** Hacia dónde mira el personaje al dibujarlo (movimiento, o el ataque mientras dura). */
  face: number; faceHold: number;
  /** Objetivo fijado (TAB). Empieza fijado en los duelos 1 contra 1. */
  locked: boolean;
  /** Rendimiento decreciente de controles: nivel y tiempo restante hasta que se reinicia. */
  drLevel: number; drT: number;
  slowT: number; slowMul: number;
  hp: number; maxHp: number;
  shield: number; shieldT: number;
  guardT: number;
  stunT: number; rootT: number; ccImmune: number;
  cd: Record<SlotId, number>;
  gcd: number; recover: number;
  cast: Cast | null; dash: Dash | null;
  buffered: { slot: SlotId; ttl: number } | null;
  dead: boolean;
  stats: Stats;
  /** Datos para animación (no afectan la simulación). */
  lastHitT: number; lastActT: number; lastSlot: SlotId | null;
}

export interface Projectile {
  id: number; owner: number; x: number; y: number; vx: number; vy: number; r: number;
  damage: number; life: number; age: number; fx: string; alive: boolean; slot: SlotId;
}
export interface Zone { id: number; owner: number; x: number; y: number; r: number; t: number; delay: number; dmgMax: number; dmgMin: number; alive: boolean }

export type EventType =
  | 'countdown' | 'start' | 'cast' | 'interrupted' | 'swing' | 'hit' | 'damage' | 'projectile' | 'projHit' | 'projBlock'
  | 'dash' | 'dashEnd' | 'blink' | 'nova' | 'fury' | 'zone' | 'zoneBlast' | 'status' | 'shieldBreak' | 'guard' | 'shield'
  | 'ccResist' | 'lock' | 'ready' | 'denied' | 'end' | 'dummyReset' | 'roll';

export interface SimEvent {
  type: EventType;
  who?: number; target?: number; slot?: SlotId;
  x?: number; y?: number; x2?: number; y2?: number;
  amount?: number; mitigated?: number; absorbed?: number;
  angle?: number; radius?: number; arc?: number; windup?: number; dur?: number;
  fx?: string; n?: number; text?: string;
}

export type MatchState = 'countdown' | 'fighting' | 'ended';
export interface MatchResult { winner: number; reason: 'ko' | 'time' | 'draw' | 'double-ko' }
export type MatchMode = 'duel' | 'training';

export interface MatchOptions { a: ClassId; b: ClassId; mode?: MatchMode; roundTime?: number }

export class Match {
  readonly dt = RULES.fixedDt;
  readonly mode: MatchMode;
  readonly fighters: [Fighter, Fighter];
  readonly projectiles: Projectile[] = [];
  readonly zones: Zone[] = [];
  state: MatchState = 'countdown';
  countdownLeft: number = RULES.countdown;
  time = 0;
  tick = 0;
  roundTime: number;
  result: MatchResult | null = null;
  private events: SimEvent[] = [];
  private nextId = 1;
  private lastCountdownShown = 99;

  constructor(opts: MatchOptions) {
    this.mode = opts.mode ?? 'duel';
    this.roundTime = opts.roundTime ?? RULES.roundTime;
    this.fighters = [this.makeFighter(0, opts.a), this.makeFighter(1, this.mode === 'training' ? 'dummy' : opts.b)];
    if (this.mode === 'training') {
      for (const f of this.fighters) for (const s of SLOTS) f.cd[s] = 0;
      this.countdownLeft = 0.6;
    }
  }

  private makeFighter(idx: number, id: ClassId): Fighter {
    const cls = CLASSES[id];
    const sp = ARENA.spawns[idx];
    const cd = {} as Record<SlotId, number>;
    for (const s of SLOTS) cd[s] = 0;
    cd.ult = cls.abilities.ult ? RULES.ultInitialCd : 0;
    const face = idx === 0 ? 0 : Math.PI;
    return {
      idx, cls, x: sp.x, y: sp.y, px: sp.x, py: sp.y, vx: 0, vy: 0, aim: face, aimX: sp.x + Math.cos(face) * 100, aimY: sp.y,
      heading: face, face, faceHold: 0, locked: true, drLevel: 0, drT: 0, slowT: 0, slowMul: 1,
      hp: cls.hp, maxHp: cls.hp, shield: 0, shieldT: 0, guardT: 0, stunT: 0, rootT: 0, ccImmune: 0,
      cd, gcd: 0, recover: 0, cast: null, dash: null, buffered: null, dead: false, stats: newStats(),
      lastHitT: -99, lastActT: -99, lastSlot: null,
    };
  }

  /** Entrega y vacía los eventos acumulados (para efectos y sonido). */
  drain(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
  private emit(e: SimEvent): void { this.events.push(e); }

  opponent(f: Fighter): Fighter { return this.fighters[1 - f.idx]; }

  /** Un paso fijo de simulación (1/60 s). */
  step(inputs: [Input, Input]): void {
    const dt = this.dt;
    this.tick++;
    for (const f of this.fighters) { f.px = f.x; f.py = f.y; }
    if (this.state === 'countdown') {
      this.countdownLeft -= dt;
      const n = Math.ceil(this.countdownLeft);
      if (n < this.lastCountdownShown && n > 0) { this.lastCountdownShown = n; this.emit({ type: 'countdown', n }); }
      if (this.countdownLeft <= 0) { this.state = 'fighting'; this.emit({ type: 'start' }); }
    }
    const live = this.state === 'fighting';
    // el orden de proceso alterna en cada paso para que ninguno de los lados gane siempre los empates del mismo instante
    const order = this.tick % 2 === 0 ? this.fighters : [this.fighters[1], this.fighters[0]];
    for (const f of order) this.updateFighter(f, inputs[f.idx], dt, live);
    if (live) {
      this.time += dt;
      this.updateProjectiles(dt);
      this.updateZones(dt);
    }
    this.separate();
    if (live) this.checkEnd();
  }

  // ------------------------------------------------------------------ fighters

  private updateFighter(f: Fighter, inp: Input, dt: number, live: boolean): void {
    this.updateAim(f, inp, dt, live);

    // reutilizaciones
    for (const s of SLOTS) {
      if (f.cd[s] > 0) {
        f.cd[s] = Math.max(0, f.cd[s] - dt);
        if (f.cd[s] === 0 && live) this.emit({ type: 'ready', who: f.idx, slot: s });
      }
    }
    f.gcd = Math.max(0, f.gcd - dt);
    f.recover = Math.max(0, f.recover - dt);
    f.ccImmune = Math.max(0, f.ccImmune - dt);
    if (f.guardT > 0) { f.guardT = Math.max(0, f.guardT - dt); if (f.guardT === 0) this.emit({ type: 'status', who: f.idx, text: 'guardEnd' }); }
    if (f.shieldT > 0) {
      f.shieldT = Math.max(0, f.shieldT - dt);
      if (f.shieldT === 0 && f.shield > 0) { f.shield = 0; this.emit({ type: 'shieldBreak', who: f.idx, text: 'expired' }); }
    }
    const wasStun = f.stunT > 0, wasRoot = f.rootT > 0;
    f.stunT = Math.max(0, f.stunT - dt);
    f.rootT = Math.max(0, f.rootT - dt);
    if (f.slowT > 0) { f.slowT = Math.max(0, f.slowT - dt); if (f.slowT === 0) f.slowMul = 1; }
    if (f.drT > 0) { f.drT = Math.max(0, f.drT - dt); if (f.drT === 0) f.drLevel = 0; }
    if ((wasStun && f.stunT === 0) || (wasRoot && f.rootT === 0)) {
      if (f.stunT === 0 && f.rootT === 0) f.ccImmune = RULES.ccImmunity;
      this.emit({ type: 'status', who: f.idx, text: 'ccEnd' });
    }
    if (f.buffered) { f.buffered.ttl -= dt; if (f.buffered.ttl <= 0) f.buffered = null; }

    if (f.dead || f.cls.speed === 0 && !f.cls.abilities.basic) { f.vx = f.vy = 0; return; }

    const can = live && !f.dead && this.state === 'fighting';
    const stunned = f.stunT > 0;

    // pulsaciones
    if (can && !stunned) {
      for (const s of SLOTS) {
        if (!inp.press[s]) continue;
        const def = f.cls.abilities[s];
        if (!def) continue;
        if (f.cd[s] > 0) { this.emit({ type: 'denied', who: f.idx, slot: s }); continue; }
        f.buffered = { slot: s, ttl: RULES.inputBuffer };
      }
      if (!f.cast && !f.dash && f.gcd <= 0 && f.recover <= 0) {
        if (f.buffered && this.canStart(f, f.buffered.slot)) { const s = f.buffered.slot; f.buffered = null; this.startAbility(f, s, inp); }
        else if (inp.basic && f.cls.abilities.basic && f.cd.basic <= 0) this.startAbility(f, 'basic', inp);
      }
    }

    // preparación en curso
    if (f.cast) {
      if (stunned) { /* la interrupción ya se resolvió al aturdir */ }
      else {
        f.cast.t += dt;
        if (f.cast.t >= f.cast.total) { const c = f.cast; f.cast = null; this.resolveCast(f, c); }
      }
    }

    this.move(f, inp, dt, can && !stunned);
  }

  /**
   * Orientación y puntería. Modo teclado: el personaje mira hacia donde corre; los ataques van al objetivo
   * fijado (TAB) o, sin objetivo, hacia la última orientación. El ratón no interviene.
   * Modo libre (ratón alternativo e IA): se apunta a (ax, ay).
   */
  private updateAim(f: Fighter, inp: Input, dt: number, live: boolean): void {
    const foe = this.opponent(f);
    if (inp.lockToggle && live && !f.dead) { f.locked = !f.locked; this.emit({ type: 'lock', who: f.idx, text: f.locked ? 'on' : 'off' }); }
    f.faceHold = Math.max(0, f.faceHold - dt);
    if (f.dead) return;
    if (inp.free) {
      f.aimX = inp.ax; f.aimY = inp.ay;
      if (inp.ax !== f.x || inp.ay !== f.y) f.aim = Math.atan2(inp.ay - f.y, inp.ax - f.x);
      f.heading = f.aim;
    } else {
      if (Math.hypot(inp.mx, inp.my) > 0.1) f.heading = Math.atan2(inp.my, inp.mx);
      if (f.locked && !foe.dead) { f.aimX = foe.x; f.aimY = foe.y; f.aim = Math.atan2(foe.y - f.y, foe.x - f.x); }
      else { f.aim = f.heading; f.aimX = f.x + Math.cos(f.heading) * RULES.defaultAimDistance; f.aimY = f.y + Math.sin(f.heading) * RULES.defaultAimDistance; }
    }
    if (f.faceHold <= 0) f.face = f.heading;
  }

  /** Dirección de carga, esquiva y teletransportación. Teclado: movimiento actual o última orientación. */
  private moveAngle(f: Fighter, inp: Input): number {
    if (inp.free) return f.aim;
    return Math.hypot(inp.mx, inp.my) > 0.1 ? Math.atan2(inp.my, inp.mx) : f.heading;
  }

  private canStart(f: Fighter, slot: SlotId): boolean {
    const def = f.cls.abilities[slot];
    if (!def || f.dead || f.stunT > 0 || f.cd[slot] > 0) return false;
    if (def.needsMove && f.rootT > 0) return false;
    return true;
  }

  private startAbility(f: Fighter, slot: SlotId, inp: Input): void {
    const def = f.cls.abilities[slot]!;
    if (!this.canStart(f, slot)) return;
    f.cd[slot] = def.cooldown;
    f.lastActT = this.time; f.lastSlot = slot;
    f.stats.abilitiesUsed[slot] = (f.stats.abilitiesUsed[slot] ?? 0) + 1;
    if (slot !== 'basic') f.stats.casts++;
    switch (def.kind) {
      case 'guard':
        f.guardT = def.duration!;
        this.emit({ type: 'guard', who: f.idx, dur: def.duration, slot, fx: def.fx });
        f.gcd = RULES.gcd;
        return;
      case 'shield':
        f.shield = def.absorb!; f.shieldT = def.duration!;
        this.emit({ type: 'shield', who: f.idx, amount: def.absorb, dur: def.duration, slot, fx: def.fx });
        f.gcd = RULES.gcd;
        return;
      case 'dash': {
        const a = this.moveAngle(f, inp);
        f.face = a; f.faceHold = 0.25;
        f.dash = { dx: Math.cos(a), dy: Math.sin(a), left: def.distance!, speed: def.speed!, damage: def.damage ?? 0, kind: 'charge', hit: false };
        this.emit({ type: 'dash', who: f.idx, slot, angle: a, fx: def.fx, x: f.x, y: f.y });
        return;
      }
      case 'roll': {
        let dx = inp.mx, dy = inp.my;
        const l = Math.hypot(dx, dy);
        if (l < 0.1) { const a0 = this.moveAngle(f, inp); dx = Math.cos(a0); dy = Math.sin(a0); } else { dx /= l; dy /= l; }
        f.face = Math.atan2(dy, dx); f.faceHold = 0.2;
        f.dash = { dx, dy, left: def.distance!, speed: def.speed!, damage: 0, kind: 'roll', hit: false };
        this.emit({ type: 'roll', who: f.idx, slot, angle: Math.atan2(dy, dx), fx: def.fx, x: f.x, y: f.y });
        return;
      }
      case 'blink':
        this.doBlink(f, def, slot, this.moveAngle(f, inp));
        f.recover = def.recover ?? 0; f.gcd = RULES.gcd;
        return;
      default: {
        let tx = f.aimX, ty = f.aimY;
        if (def.kind === 'zone') {
          const d = dist(f.x, f.y, tx, ty);
          const k = d > def.range! ? def.range! / d : 1;
          tx = f.x + (tx - f.x) * k; ty = f.y + (ty - f.y) * k;
          tx = clamp(tx, ARENA.floor.x0 + 20, ARENA.floor.x1 - 20); ty = clamp(ty, ARENA.floor.y0 + 20, ARENA.floor.y1 - 20);
        }
        f.face = f.aim; f.faceHold = Math.max(0.35, def.windup + 0.25);
        f.cast = { slot, def, t: 0, total: def.windup, aimAngle: f.aim, tx, ty };
        this.emit({ type: 'cast', who: f.idx, slot, windup: def.windup, fx: def.fx, angle: f.aim, radius: def.radius, x: tx, y: ty, arc: def.arcDeg });
        if (def.windup <= 0) { const c = f.cast; f.cast = null; this.resolveCast(f, c); }
      }
    }
  }

  private resolveCast(f: Fighter, c: Cast): void {
    const def = c.def;
    const foe = this.opponent(f);
    f.recover = def.recover ?? 0;
    f.gcd = RULES.gcd;
    switch (def.kind) {
      case 'melee': {
        f.stats.meleeThrown++;
        const landed = this.meleeHits(f, foe, def.range!, def.arcDeg!);
        this.emit({ type: 'swing', who: f.idx, slot: c.slot, angle: f.aim, radius: def.range, arc: def.arcDeg, fx: def.fx, x: f.x, y: f.y, n: landed ? 1 : 0 });
        if (landed) {
          f.stats.meleeHit++;
          this.hit(f, foe, def.damage ?? 0, c.slot, def.fx);
          if (def.stun) this.applyCC(f, foe, 'stun', def.stun);
          if (def.slow) this.applySlow(f, foe, def.slow.dur, def.slow.mul);
        }
        break;
      }
      case 'projectile': {
        const a = f.aim;
        const p: Projectile = {
          id: this.nextId++, owner: f.idx, x: f.x + Math.cos(a) * (f.cls.radius + 6), y: f.y + Math.sin(a) * (f.cls.radius + 6),
          vx: Math.cos(a) * def.speed!, vy: Math.sin(a) * def.speed!, r: def.radius!, damage: def.damage!, life: Math.min(def.life ?? 1.5, RULES.maxProjectileLife), age: 0, fx: def.fx, alive: true, slot: c.slot,
        };
        this.projectiles.push(p);
        f.stats.projFired++;
        this.emit({ type: 'projectile', who: f.idx, slot: c.slot, x: p.x, y: p.y, angle: a, fx: def.fx, radius: p.r, n: p.id });
        break;
      }
      case 'fury':
      case 'nova': {
        this.emit({ type: def.kind, who: f.idx, slot: c.slot, x: f.x, y: f.y, radius: def.radius, fx: def.fx });
        if (!foe.dead && dist(f.x, f.y, foe.x, foe.y) <= def.radius! + foe.cls.radius && !segmentBlocked(f.x, f.y, foe.x, foe.y, 0)) {
          this.hit(f, foe, def.damage ?? 0, c.slot, def.fx);
          if (def.root) this.applyCC(f, foe, 'root', def.root);
          if (def.slow) this.applySlow(f, foe, (def.root ?? 0) + def.slow.dur, def.slow.mul);
        }
        break;
      }
      case 'zone': {
        const z: Zone = { id: this.nextId++, owner: f.idx, x: c.tx, y: c.ty, r: def.radius!, t: 0, delay: def.duration!, dmgMax: def.damage!, dmgMin: def.damageMin ?? 0, alive: true };
        this.zones.push(z);
        this.emit({ type: 'zone', who: f.idx, slot: c.slot, x: z.x, y: z.y, radius: z.r, dur: z.delay, fx: def.fx, n: z.id });
        break;
      }
      default: break;
    }
  }

  private meleeHits(f: Fighter, foe: Fighter, range: number, arcDeg: number): boolean {
    if (foe.dead) return false;
    const d = dist(f.x, f.y, foe.x, foe.y);
    if (d > range + foe.cls.radius) return false;
    const ang = Math.atan2(foe.y - f.y, foe.x - f.x);
    const slack = d > 1 ? Math.asin(Math.min(1, foe.cls.radius / d)) : Math.PI;
    if (Math.abs(angDiff(f.aim, ang)) > (arcDeg * Math.PI) / 360 + slack) return false;
    return !segmentBlocked(f.x, f.y, foe.x, foe.y, 0);
  }

  private doBlink(f: Fighter, def: AbilityDef, slot: SlotId, a: number): void {
    const foe = this.opponent(f);
    f.face = a; f.faceHold = 0.25;
    const cx = Math.cos(a), cy = Math.sin(a);
    const fromX = f.x, fromY = f.y;
    let t = def.distance!;
    // retrocede desde el destino hasta encontrar un punto válido (dentro de la arena, fuera de columnas y del rival)
    for (; t > 0; t -= 6) {
      const px = f.x + cx * t, py = f.y + cy * t;
      if (insideFloor(px, py, f.cls.radius) && !overlapsColumn(px, py, f.cls.radius + 2) && dist(px, py, foe.x, foe.y) > f.cls.radius + foe.cls.radius + 2) {
        f.x = px; f.y = py; break;
      }
    }
    f.vx = f.vy = 0;
    this.emit({ type: 'blink', who: f.idx, slot, x: fromX, y: fromY, x2: f.x, y2: f.y, fx: def.fx });
  }

  // ------------------------------------------------------------------ daño y estados

  /** Daño con reducción (Defensa de acero) y absorción (Barrera). Devuelve la vida realmente perdida. */
  hit(src: Fighter, tgt: Fighter, amount: number, slot: SlotId, fx: string, x?: number, y?: number): number {
    if (tgt.dead || this.state === 'ended') return 0;
    let dmg = amount;
    let mitigated = 0;
    if (tgt.guardT > 0) {
      const red = tgt.cls.abilities.a4?.reduction ?? 0;
      mitigated += dmg * red;
      dmg -= dmg * red;
    }
    let absorbed = 0;
    if (tgt.shield > 0) {
      absorbed = Math.min(tgt.shield, dmg);
      tgt.shield -= absorbed;
      dmg -= absorbed;
      if (tgt.shield <= 0) { tgt.shield = 0; tgt.shieldT = 0; this.emit({ type: 'shieldBreak', who: tgt.idx, text: 'broken' }); }
    }
    const hpLoss = Math.min(tgt.hp, dmg);
    tgt.hp -= hpLoss;
    src.stats.damageDealt += hpLoss;
    tgt.stats.damageTaken += hpLoss;
    tgt.stats.blocked += mitigated + absorbed;
    tgt.lastHitT = this.time;
    const px = x ?? tgt.x, py = y ?? tgt.y;
    this.emit({ type: 'hit', who: src.idx, target: tgt.idx, slot, fx, x: px, y: py, amount: hpLoss, mitigated, absorbed });
    this.emit({ type: 'damage', who: src.idx, target: tgt.idx, slot, x: px, y: py, amount: hpLoss, mitigated, absorbed });
    if (tgt.hp <= 0) {
      if (this.mode === 'training' && tgt.cls.id === 'dummy') { tgt.hp = tgt.maxHp; this.emit({ type: 'dummyReset', target: tgt.idx }); }
      else tgt.hp = 0;
    }
    return hpLoss;
  }

  /** Ralentización: no está sujeta al rendimiento decreciente, pero no se acumula (se queda la más fuerte). */
  private applySlow(src: Fighter, tgt: Fighter, dur: number, mul: number): void {
    if (tgt.dead) return;
    tgt.slowT = Math.max(tgt.slowT, dur); tgt.slowMul = Math.min(tgt.slowMul, mul);
    this.emit({ type: 'status', target: tgt.idx, who: src.idx, text: 'slow', dur, x: tgt.x, y: tgt.y });
  }

  private applyCC(src: Fighter, tgt: Fighter, kind: 'stun' | 'root', dur0: number): void {
    if (tgt.dead) return;
    if (tgt.ccImmune > 0 || (kind === 'stun' && tgt.stunT > 0) || (kind === 'root' && tgt.rootT > 0)) {
      this.emit({ type: 'ccResist', target: tgt.idx, x: tgt.x, y: tgt.y });
      return;
    }
    // rendimiento decreciente: cada control seguido dura menos (100 %, 50 %, 25 %) hasta 8 s sin controles
    const dur = dur0 * RULES.drFactors[Math.min(tgt.drLevel, RULES.drFactors.length - 1)];
    tgt.drLevel++; tgt.drT = RULES.drWindow;
    if (kind === 'stun') {
      tgt.stunT = dur;
      if (tgt.cast) {
        const c = tgt.cast;
        tgt.cast = null;
        if (c.def.windup > 0.15) src.stats.interrupts++;
        tgt.cd[c.slot] = c.def.cooldown * RULES.interruptCdFactor;
        this.emit({ type: 'interrupted', who: src.idx, target: tgt.idx, slot: c.slot, x: tgt.x, y: tgt.y });
      }
      if (tgt.dash) { tgt.dash = null; }
      tgt.vx = tgt.vy = 0;
      tgt.buffered = null;
    } else {
      tgt.rootT = dur;
      if (tgt.dash) tgt.dash = null;
    }
    this.emit({ type: 'status', target: tgt.idx, who: src.idx, text: kind, dur, x: tgt.x, y: tgt.y });
  }

  // ------------------------------------------------------------------ movimiento

  private move(f: Fighter, inp: Input, dt: number, controllable: boolean): void {
    if (f.dash) { this.stepDash(f, dt); return; }
    let tx = 0, ty = 0;
    if (controllable && f.rootT <= 0) {
      let mx = inp.mx, my = inp.my;
      const l = Math.hypot(mx, my);
      if (l > 1) { mx /= l; my /= l; }
      const mult = (f.cast ? f.cast.def.castMove : 1) * (f.slowT > 0 ? f.slowMul : 1);
      tx = mx * f.cls.speed * mult; ty = my * f.cls.speed * mult;
    }
    const k = 1 - Math.exp(-16 * dt);
    f.vx += (tx - f.vx) * k; f.vy += (ty - f.vy) * k;
    if (Math.abs(f.vx) < 0.5 && tx === 0) f.vx = 0;
    if (Math.abs(f.vy) < 0.5 && ty === 0) f.vy = 0;
    f.x += f.vx * dt; f.y += f.vy * dt;
    resolveStatic(f, f.cls.radius);
  }

  private stepDash(f: Fighter, dt: number): void {
    const d = f.dash!;
    const foe = this.opponent(f);
    const steps = 3;
    for (let i = 0; i < steps && f.dash; i++) {
      const len = Math.min(d.left, (d.speed * dt) / steps);
      f.x += d.dx * len; f.y += d.dy * len;
      d.left -= len;
      const pushed = resolveStatic(f, f.cls.radius);
      if (d.kind === 'charge' && !d.hit && !foe.dead && dist(f.x, f.y, foe.x, foe.y) <= f.cls.radius + foe.cls.radius + 3) {
        d.hit = true;
        this.hit(f, foe, d.damage, 'a2', 'charge');
        const cs = f.cls.abilities.a2?.slow;
        if (cs) this.applySlow(f, foe, cs.dur, cs.mul);
        this.emit({ type: 'dashEnd', who: f.idx, text: 'hit', x: f.x, y: f.y });
        f.dash = null;
      } else if (pushed || d.left <= 0.01) {
        this.emit({ type: 'dashEnd', who: f.idx, text: pushed ? 'blocked' : 'done', x: f.x, y: f.y });
        f.dash = null;
      }
    }
    if (!f.dash) { f.vx = f.vy = 0; f.recover = Math.max(f.recover, f.cls.abilities[d.kind === 'charge' ? 'a2' : 'dodge']?.recover ?? 0); f.gcd = RULES.gcd; }
  }

  private separate(): void {
    const [a, b] = this.fighters;
    if (a.dead || b.dead) return;
    const d = dist(a.x, a.y, b.x, b.y), min = a.cls.radius + b.cls.radius;
    if (d < min) {
      const nx = d > 1e-6 ? (b.x - a.x) / d : 1, ny = d > 1e-6 ? (b.y - a.y) / d : 0;
      const push = (min - d) / 2;
      const aStatic = a.cls.speed === 0, bStatic = b.cls.speed === 0;
      const wa = aStatic ? 0 : bStatic ? 1 : 0.5, wb = bStatic ? 0 : aStatic ? 1 : 0.5;
      a.x -= nx * push * 2 * wa; a.y -= ny * push * 2 * wa;
      b.x += nx * push * 2 * wb; b.y += ny * push * 2 * wb;
      resolveStatic(a, a.cls.radius); resolveStatic(b, b.cls.radius);
    }
  }

  // ------------------------------------------------------------------ proyectiles y zonas

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      const foe = this.fighters[1 - p.owner];
      const sp = Math.hypot(p.vx, p.vy);
      const steps = Math.max(1, Math.ceil((sp * dt) / (p.r * 0.9)));
      for (let i = 0; i < steps && p.alive; i++) {
        p.x += (p.vx * dt) / steps; p.y += (p.vy * dt) / steps;
        const f = ARENA.floor;
        if (p.x < f.x0 || p.x > f.x1 || p.y < f.y0 || p.y > f.y1) { this.killProjectile(p, 'wall'); break; }
        if (overlapsColumn(p.x, p.y, p.r * 0.6)) { this.killProjectile(p, 'column'); break; }
        if (!foe.dead && dist(p.x, p.y, foe.x, foe.y) <= p.r + foe.cls.radius) {
          p.alive = false;
          const src = this.fighters[p.owner];
          src.stats.projHit++;
          this.emit({ type: 'projHit', who: p.owner, target: foe.idx, x: p.x, y: p.y, fx: p.fx, n: p.id });
          this.hit(src, foe, p.damage, p.slot, p.fx, p.x, p.y);
          break;
        }
      }
      p.age += dt;
      if (p.alive && p.age >= p.life) { p.alive = false; this.emit({ type: 'projBlock', x: p.x, y: p.y, fx: p.fx, text: 'expired', n: p.id }); }
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) if (!this.projectiles[i].alive) this.projectiles.splice(i, 1);
  }
  private killProjectile(p: Projectile, why: string): void {
    p.alive = false;
    this.emit({ type: 'projBlock', x: p.x, y: p.y, fx: p.fx, text: why, n: p.id });
  }

  private updateZones(dt: number): void {
    for (const z of this.zones) {
      if (!z.alive) continue;
      z.t += dt;
      if (z.t < z.delay) continue;
      z.alive = false;
      const src = this.fighters[z.owner];
      const foe = this.fighters[1 - z.owner];
      this.emit({ type: 'zoneBlast', who: z.owner, x: z.x, y: z.y, radius: z.r, fx: 'storm', n: z.id });
      const d = dist(z.x, z.y, foe.x, foe.y);
      if (!foe.dead && d <= z.r + foe.cls.radius * 0.5) {
        const k = clamp(d / z.r, 0, 1);
        this.hit(src, foe, lerp(z.dmgMax, z.dmgMin, k), 'ult', 'storm', foe.x, foe.y);
      }
    }
    for (let i = this.zones.length - 1; i >= 0; i--) if (!this.zones[i].alive) this.zones.splice(i, 1);
  }

  // ------------------------------------------------------------------ fin de partida

  private checkEnd(): void {
    if (this.mode === 'training') return;
    const [a, b] = this.fighters;
    let res: MatchResult | null = null;
    if (a.hp <= 0 && b.hp <= 0) res = { winner: -1, reason: 'double-ko' };
    else if (a.hp <= 0) res = { winner: 1, reason: 'ko' };
    else if (b.hp <= 0) res = { winner: 0, reason: 'ko' };
    else if (this.time >= this.roundTime) {
      const pa = a.hp / a.maxHp, pb = b.hp / b.maxHp;
      res = Math.abs(pa - pb) < 1e-9 ? { winner: -1, reason: 'draw' } : { winner: pa > pb ? 0 : 1, reason: 'time' };
    }
    if (res) this.finish(res);
  }

  finish(res: MatchResult): void {
    this.result = res;
    this.state = 'ended';
    for (const f of this.fighters) {
      f.dead = f.hp <= 0;
      f.cast = null; f.dash = null; f.buffered = null;
    }
    for (const p of this.projectiles) p.alive = false;
    this.projectiles.length = 0;
    this.zones.length = 0;
    this.emit({ type: 'end', n: res.winner, text: res.reason });
  }

  get timeLeft(): number { return Math.max(0, this.roundTime - this.time); }
}
