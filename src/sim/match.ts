import { ARENA, AbilityDef, ArenaId, CLASSES, ClassDef, ClassId, RULES, SLOTS, SlotId, useArena } from './config';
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
  // v0.5 (informes de equilibrio)
  /** Daño por veneno (pasa por encima de guardias y escudos). */
  dotDamage: number;
  /** Veces que el rival activó una trampa propia / segundos que este luchador pasó controlado (aturdido o inmovilizado). */
  trapHits: number; ccTime: number;
  /** Distancia recorrida (px) y segundos con una columna entre ambos (cobertura). */
  distMoved: number; coverTime: number;
  /** Proyectiles propios detenidos por columnas / por humo. */
  projBlockedCol: number; projBlockedSmoke: number;
  /** Disparos y golpes propios que fallaron por estar el rival fuera de alcance. */
  poisonApplied: number;
  /** v0.6: ataques del rival que pasaron cerca sin acertar (esquivas reales), los potentes entre ellos, e interrupciones de definitivas. */
  dodges: number; bigDodges: number; ultInterrupts: number;
}
const newStats = (): Stats => ({ damageDealt: 0, damageTaken: 0, blocked: 0, casts: 0, meleeThrown: 0, meleeHit: 0, projFired: 0, projHit: 0, interrupts: 0, abilitiesUsed: {}, dotDamage: 0, trapHits: 0, ccTime: 0, distMoved: 0, coverTime: 0, projBlockedCol: 0, projBlockedSmoke: 0, poisonApplied: 0, dodges: 0, bigDodges: 0, ultInterrupts: 0 });

/** Umbral de ataque «potente» y margen de una esquiva ajustada (px). Sólo para estadísticas, no afecta al combate. */
const BIG_ATTACK = 35, DODGE_MARGIN = 46;

interface Cast { slot: SlotId; def: AbilityDef; t: number; total: number; aimAngle: number; tx: number; ty: number }
interface Dash { dx: number; dy: number; left: number; speed: number; damage: number; kind: 'charge' | 'roll' | 'leap'; hit: boolean; slot: SlotId }
/** Golpe pendiente de un combo (Corte doble) o de una ráfaga canalizada (Danza de las sombras). */
interface Strike { t: number; def: AbilityDef; slot: SlotId; n: number }
interface Channel { slot: SlotId; def: AbilityDef; left: number; next: number }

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
  guardT: number; guardRed: number;
  stunT: number; rootT: number; ccImmune: number;
  /** v0.5: veneno (acumulaciones y tiempo), debilitar (daño propio reducido), aceleración, potenciación, furia y reducción por humo. */
  poison: { stacks: number; t: number; tick: number; src: number };
  weakT: number; weakMul: number; hasteT: number; hasteMul: number;
  buffT: number; buff: { dmgMul: number; speedMul: number; cdRate: number } | null;
  rage: number; rageIdle: number; smokeRed: number;
  strikes: Strike[]; channel: Channel | null;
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
  /** Definición de la habilidad (efectos al impactar: inmovilizar, veneno, perforar). */
  def?: AbilityDef;
  /** Distancia mínima (libre) al rival durante el vuelo: sirve para contar esquivas. */
  near?: number;
}
export interface Zone {
  id: number; owner: number; x: number; y: number; r: number; t: number; delay: number; dmgMax: number; dmgMin: number; alive: boolean;
  /** Lluvia: oleadas restantes, separación y reloj de la siguiente. `kind` 'storm' = una sola explosión con caída de daño. */
  kind: 'storm' | 'rain'; pulses: number; gap: number; next: number; fx: string; slot: SlotId;
}
/** Trampa visible: se arma tras `arm` s, dura `life` s y se activa cuando el rival PISA el círculo (rodar, cargar o saltar sobre ella no la activa). */
export interface Trap { id: number; owner: number; x: number; y: number; r: number; arm: number; life: number; alive: boolean; def: AbilityDef }
/** Nube de humo. */
export interface Smoke { id: number; owner: number; x: number; y: number; r: number; t: number; dur: number; kind: 'cover' | 'choke'; def: AbilityDef }

export type EventType =
  | 'countdown' | 'start' | 'cast' | 'interrupted' | 'swing' | 'hit' | 'damage' | 'projectile' | 'projHit' | 'projBlock'
  | 'dash' | 'dashEnd' | 'blink' | 'nova' | 'fury' | 'zone' | 'zoneBlast' | 'status' | 'shieldBreak' | 'guard' | 'shield'
  | 'ccResist' | 'lock' | 'ready' | 'denied' | 'end' | 'dummyReset' | 'roll'
  // v0.5
  | 'leapLand' | 'trap' | 'trapTrigger' | 'trapGone' | 'smoke' | 'smokeEnd' | 'zonePulse' | 'poison' | 'cleanse' | 'buff' | 'buffEnd'
  | 'rage' | 'ambush' | 'channel' | 'flurryHit' | 'shadow' | 'weaken';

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
/** Estado serializable de una partida (v0.8, red). */
export interface MatchSnapshot {
  tick: number; time: number; state: MatchState; cdn: number; nid: number; lcs: number; result: MatchResult | null;
  f: Omit<Fighter, 'cls' | 'stats'>[]; p: (Projectile & { ds?: SlotId })[]; z: Zone[]; tr: (Trap & { ds?: SlotId })[]; sm: (Smoke & { ds?: SlotId })[];
}

export interface MatchOptions { a: ClassId; b: ClassId; mode?: MatchMode; roundTime?: number; arena?: ArenaId }

export class Match {
  readonly dt = RULES.fixedDt;
  readonly mode: MatchMode;
  readonly fighters: [Fighter, Fighter];
  readonly projectiles: Projectile[] = [];
  readonly zones: Zone[] = [];
  readonly traps: Trap[] = [];
  readonly smokes: Smoke[] = [];
  readonly arena: ArenaId;
  state: MatchState = 'countdown';
  countdownLeft: number = RULES.countdown;
  time = 0;
  tick = 0;
  roundTime: number;
  result: MatchResult | null = null;
  /** v0.8: réplica de un cliente en línea. No decide el final (lo dicta el servidor autoritativo). */
  passive = false;
  private events: SimEvent[] = [];
  private nextId = 1;
  private lastCountdownShown = 99;

  constructor(opts: MatchOptions) {
    this.arena = useArena(opts.arena ?? 'coliseum').id;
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
      hp: cls.hp, maxHp: cls.hp, shield: 0, shieldT: 0, guardT: 0, guardRed: 0, stunT: 0, rootT: 0, ccImmune: 0,
      poison: { stacks: 0, t: 0, tick: 0, src: 1 - idx }, weakT: 0, weakMul: 1, hasteT: 0, hasteMul: 1, buffT: 0, buff: null, rage: 0, rageIdle: 0, smokeRed: 0, strikes: [], channel: null,
      cd, gcd: 0, recover: 0, cast: null, dash: null, buffered: null, dead: false, stats: newStats(),
      lastHitT: -99, lastActT: -99, lastSlot: null,
    };
  }

  /**
   * v0.8: estado completo y serializable de la partida (sin estadísticas ni referencias a definiciones), para que el servidor
   * autoritativo corrija a los clientes. `prec` redondea los decimales (menos bytes; 3 = milésimas; negativo = exacto).
   * La simulación no tiene azar: con el mismo estado y las mismas entradas, todos los pasos siguientes son iguales.
   */
  exportState(prec = 3): MatchSnapshot {
    const k = Math.pow(10, prec);
    const r = (v: number): number => (prec < 0 ? v : Math.round(v * k) / k);
    const clone = (o: unknown): unknown => {
      if (typeof o === 'number') return prec < 0 || Number.isInteger(o) ? o : r(o);
      if (Array.isArray(o)) return o.map(clone);
      if (o && typeof o === 'object') {
        const out: Record<string, unknown> = {};
        for (const [key, v] of Object.entries(o as Record<string, unknown>)) {
          if (key === 'def' || key === 'cls' || key === 'stats') continue;
          out[key] = clone(v);
        }
        return out;
      }
      return o;
    };
    const slotOf = (owner: number, def: AbilityDef | undefined): SlotId | undefined => {
      if (!def) return undefined;
      const ab = this.fighters[owner].cls.abilities;
      for (const s of SLOTS) if (ab[s] === def) return s;
      return undefined;
    };
    return {
      tick: this.tick, time: r(this.time), state: this.state, cdn: r(this.countdownLeft), nid: this.nextId, lcs: this.lastCountdownShown,
      result: this.result ? { ...this.result } : null,
      f: this.fighters.map(f => clone(f) as MatchSnapshot['f'][0]),
      p: this.projectiles.map(p => ({ ...(clone(p) as Projectile), ds: slotOf(p.owner, p.def) })),
      z: this.zones.map(z => clone(z) as Zone),
      tr: this.traps.map(t => ({ ...(clone(t) as Trap), ds: slotOf(t.owner, t.def) })),
      sm: this.smokes.map(m => ({ ...(clone(m) as Smoke), ds: slotOf(m.owner, m.def) })),
    } as MatchSnapshot;
  }

  /** Reemplaza el estado por uno exportado (conserva la clase de cada luchador y las referencias a habilidades). */
  importState(s: MatchSnapshot): void {
    useArena(this.arena);
    this.tick = s.tick; this.time = s.time; this.state = s.state; this.countdownLeft = s.cdn; this.nextId = s.nid; this.lastCountdownShown = s.lcs;
    this.result = s.result ? { ...s.result } : null;
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i], src = s.f[i] as unknown as Record<string, unknown>;
      const keep = { cls: f.cls, stats: f.stats };
      for (const key of Object.keys(src)) (f as unknown as Record<string, unknown>)[key] = structuredClone(src[key]);
      Object.assign(f, keep);
      if (f.cast) f.cast.def = f.cls.abilities[f.cast.slot]!;
      if (f.channel) f.channel.def = f.cls.abilities[f.channel.slot]!;
      for (const k of f.strikes) k.def = f.cls.abilities[k.slot]!;
    }
    const def = (owner: number, ds?: SlotId): AbilityDef | undefined => (ds ? this.fighters[owner].cls.abilities[ds] : undefined);
    this.projectiles.length = 0; for (const p of s.p) { const { ds, ...rest } = p as Projectile & { ds?: SlotId }; this.projectiles.push({ ...structuredClone(rest), def: def(p.owner, ds) }); }
    this.zones.length = 0; for (const z of s.z) this.zones.push(structuredClone(z));
    this.traps.length = 0; for (const t of s.tr) { const { ds, ...rest } = t as Trap & { ds?: SlotId }; this.traps.push({ ...structuredClone(rest), def: def(t.owner, ds)! }); }
    this.smokes.length = 0; for (const m of s.sm) { const { ds, ...rest } = m as Smoke & { ds?: SlotId }; this.smokes.push({ ...structuredClone(rest), def: def(m.owner, ds)! }); }
    this.events = [];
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
    useArena(this.arena);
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
      this.updateSmokes(dt);
      this.updateProjectiles(dt);
      this.updateZones(dt);
      this.updateTraps(dt);
      const [fa, fb] = this.fighters;
      if (segmentBlocked(fa.x, fa.y, fb.x, fb.y, 0)) { fa.stats.coverTime += dt; fb.stats.coverTime += dt; }
    }
    this.separate();
    if (live) this.checkEnd();
  }

  // ------------------------------------------------------------------ fighters

  private updateFighter(f: Fighter, inp: Input, dt: number, live: boolean): void {
    this.updateAim(f, inp, dt, live);

    // reutilizaciones
    const cdRate = f.buff ? f.buff.cdRate : 1;
    for (const s of SLOTS) {
      if (f.cd[s] > 0) {
        f.cd[s] = Math.max(0, f.cd[s] - dt * cdRate);
        if (f.cd[s] === 0 && live) this.emit({ type: 'ready', who: f.idx, slot: s });
      }
    }
    f.gcd = Math.max(0, f.gcd - dt);
    f.recover = Math.max(0, f.recover - dt);
    f.ccImmune = Math.max(0, f.ccImmune - dt);
    if (f.guardT > 0) { f.guardT = Math.max(0, f.guardT - dt); if (f.guardT === 0) { f.guardRed = 0; this.emit({ type: 'status', who: f.idx, text: 'guardEnd' }); } }
    if (live) this.tickStatus(f, dt);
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
      if (!f.cast && !f.dash && !f.channel && f.gcd <= 0 && f.recover <= 0) {
        if (f.buffered && this.canStart(f, f.buffered.slot)) { const s = f.buffered.slot; f.buffered = null; this.startAbility(f, s, inp); }
        else if (inp.basic && f.cls.abilities.basic && f.cd.basic <= 0) this.startAbility(f, 'basic', inp);
      }
    }

    // golpes pendientes de un combo y ráfaga canalizada (se cancelan al aturdir)
    if (can && !stunned) this.stepStrikes(f, dt);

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

  /** Veneno, debilitar, aceleración, potenciación, furia y reducción por humo. */
  private tickStatus(f: Fighter, dt: number): void {
    if (f.stunT > 0 || f.rootT > 0) f.stats.ccTime += dt;
    if (f.weakT > 0) { f.weakT = Math.max(0, f.weakT - dt); if (f.weakT === 0) { f.weakMul = 1; this.emit({ type: 'status', who: f.idx, text: 'weakEnd' }); } }
    if (f.hasteT > 0) { f.hasteT = Math.max(0, f.hasteT - dt); if (f.hasteT === 0) f.hasteMul = 1; }
    if (f.buffT > 0) {
      f.buffT = Math.max(0, f.buffT - dt);
      if (f.buffT === 0) { f.buff = null; this.emit({ type: 'buffEnd', who: f.idx, slot: 'ult' }); }
    }
    if (f.cls.rage) {
      f.rageIdle += dt;
      if (f.buff) f.rage = 100;
      else if (f.rageIdle > 3 && f.rage > 0) f.rage = Math.max(0, f.rage - RULES.rageDecay * dt);
    }
    if (f.poison.stacks > 0 && !f.dead) {
      f.poison.t -= dt; f.poison.tick -= dt;
      if (f.poison.tick <= 0) {
        f.poison.tick += RULES.poisonTick;
        this.dot(this.fighters[f.poison.src], f, f.poison.stacks * RULES.poisonDps * RULES.poisonTick);
      }
      if (f.poison.t <= 0) { f.poison.stacks = 0; this.emit({ type: 'poison', target: f.idx, text: 'end', n: 0 }); }
    }
    // humo asfixiante propio: reducción de daño mientras el dueño está dentro (se recalcula cada paso)
    f.smokeRed = 0;
    for (const sm of this.smokes) if (sm.owner === f.idx && sm.kind === 'choke' && dist(f.x, f.y, sm.x, sm.y) <= sm.r) f.smokeRed = Math.max(f.smokeRed, sm.def.reduction ?? 0);
  }

  private stepStrikes(f: Fighter, dt: number): void {
    if (f.strikes.length) {
      for (const k of f.strikes) k.t -= dt;
      while (f.strikes.length && f.strikes[0].t <= 0) { const k = f.strikes.shift()!; this.strikeMelee(f, k.def, k.slot, k.n); }
    }
    const ch = f.channel;
    if (ch) {
      ch.next -= dt;
      f.face = f.aim; f.faceHold = 0.2;
      while (f.channel && ch.next <= 0 && ch.left > 0) {
        ch.next += ch.def.interval ?? 0.14; ch.left--;
        const foe = this.opponent(f);
        const d = dist(f.x, f.y, foe.x, foe.y);
        const ok = !foe.dead && d <= (ch.def.range ?? 100) + foe.cls.radius && !segmentBlocked(f.x, f.y, foe.x, foe.y, 0);
        this.emit({ type: 'flurryHit', who: f.idx, slot: ch.slot, x: f.x, y: f.y, angle: f.aim, n: ok ? 1 : 0, fx: ch.def.fx });
        if (ok) this.hit(f, foe, ch.def.damage ?? 0, ch.slot, ch.def.fx);
      }
      if (f.channel && ch.left <= 0) { f.channel = null; f.recover = Math.max(f.recover, ch.def.recover ?? 0); }
    }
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
    // regla común: toda habilidad defensiva (Q) purga el veneno propio
    if (slot === 'a4') this.cleanse(f);
    switch (def.kind) {
      case 'guard':
        f.guardT = def.duration!; f.guardRed = def.reduction ?? 0;
        this.emit({ type: 'guard', who: f.idx, dur: def.duration, slot, fx: def.fx });
        if (def.haste) this.giveHaste(f, def.haste.dur, def.haste.mul);
        f.gcd = RULES.gcd;
        return;
      case 'smoke':
        this.placeSmoke(f, def, slot);
        f.gcd = RULES.gcd; f.recover = def.recover ?? 0;
        return;
      case 'shield':
        f.shield = def.absorb!; f.shieldT = def.duration!;
        this.emit({ type: 'shield', who: f.idx, amount: def.absorb, dur: def.duration, slot, fx: def.fx });
        f.gcd = RULES.gcd;
        return;
      case 'dash': {
        const a = this.moveAngle(f, inp);
        f.face = a; f.faceHold = 0.25;
        f.dash = { dx: Math.cos(a), dy: Math.sin(a), left: def.distance!, speed: def.speed!, damage: def.damage ?? 0, kind: 'charge', hit: false, slot };
        this.emit({ type: 'dash', who: f.idx, slot, angle: a, fx: def.fx, x: f.x, y: f.y });
        return;
      }
      case 'leap': {
        const a = this.moveAngle(f, inp);
        f.face = a; f.faceHold = 0.35;
        f.dash = { dx: Math.cos(a), dy: Math.sin(a), left: def.distance!, speed: def.speed!, damage: def.damage ?? 0, kind: 'leap', hit: false, slot };
        this.emit({ type: 'dash', who: f.idx, slot, angle: a, fx: def.fx, x: f.x, y: f.y, text: 'leap' });
        return;
      }
      case 'retreat': {
        // se aleja del rival; si el jugador corre en un sentido que no lo acerca al rival, respeta ese sentido
        const foe = this.opponent(f);
        let a = Math.atan2(f.y - foe.y, f.x - foe.x);
        if (Math.hypot(inp.mx, inp.my) > 0.1) { const ia = Math.atan2(inp.my, inp.mx); if (Math.abs(angDiff(a, ia)) < (100 * Math.PI) / 180) a = ia; }
        f.face = a + Math.PI; f.faceHold = 0.3;
        f.dash = { dx: Math.cos(a), dy: Math.sin(a), left: def.distance!, speed: def.speed!, damage: 0, kind: 'roll', hit: false, slot };
        if (def.haste) this.giveHaste(f, def.haste.dur, def.haste.mul);
        this.emit({ type: 'roll', who: f.idx, slot, angle: a, fx: def.fx, x: f.x, y: f.y });
        return;
      }
      case 'roll': {
        let dx = inp.mx, dy = inp.my;
        const l = Math.hypot(dx, dy);
        if (l < 0.1) { const a0 = this.moveAngle(f, inp); dx = Math.cos(a0); dy = Math.sin(a0); } else { dx /= l; dy /= l; }
        f.face = Math.atan2(dy, dx); f.faceHold = 0.2;
        f.dash = { dx, dy, left: def.distance!, speed: def.speed!, damage: 0, kind: 'roll', hit: false, slot };
        this.emit({ type: 'roll', who: f.idx, slot, angle: Math.atan2(dy, dx), fx: def.fx, x: f.x, y: f.y });
        return;
      }
      case 'blink':
        this.doBlink(f, def, slot, this.moveAngle(f, inp));
        f.recover = def.recover ?? 0; f.gcd = RULES.gcd;
        if (def.haste) this.giveHaste(f, def.haste.dur, def.haste.mul);
        return;
      default: {
        let tx = f.aimX, ty = f.aimY;
        if (def.kind === 'zone' || def.kind === 'rain' || def.kind === 'ambush') {
          const d = dist(f.x, f.y, tx, ty);
          const k = d > def.range! ? def.range! / d : 1;
          tx = f.x + (tx - f.x) * k; ty = f.y + (ty - f.y) * k;
          tx = clamp(tx, ARENA.floor.x0 + 20, ARENA.floor.x1 - 20); ty = clamp(ty, ARENA.floor.y0 + 20, ARENA.floor.y1 - 20);
        } else if (def.kind === 'trap') {
          tx = f.x + Math.cos(f.aim) * (def.place ?? 80); ty = f.y + Math.sin(f.aim) * (def.place ?? 80);
          tx = clamp(tx, ARENA.floor.x0 + 24, ARENA.floor.x1 - 24); ty = clamp(ty, ARENA.floor.y0 + 24, ARENA.floor.y1 - 24);
          if (overlapsColumn(tx, ty, (def.radius ?? 36) * 0.6)) { tx = f.x; ty = f.y; }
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
        this.strikeMelee(f, def, c.slot, 0);
        if (def.combo) for (let i = 1; i < def.combo.hits; i++) f.strikes.push({ t: def.combo.gap * i, def, slot: c.slot, n: i });
        break;
      }
      case 'projectile': {
        const a = f.aim;
        const p: Projectile = {
          id: this.nextId++, owner: f.idx, x: f.x + Math.cos(a) * (f.cls.radius + 6), y: f.y + Math.sin(a) * (f.cls.radius + 6),
          vx: Math.cos(a) * def.speed!, vy: Math.sin(a) * def.speed!, r: def.radius!, damage: def.damage!, life: Math.min(def.life ?? 1.5, RULES.maxProjectileLife), age: 0, fx: def.fx, alive: true, slot: c.slot, def,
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
          if (def.stun) this.applyCC(f, foe, 'stun', def.stun);
          if (def.root) this.applyCC(f, foe, 'root', def.root);
          if (def.slow) this.applySlow(f, foe, (def.root ?? 0) + def.slow.dur, def.slow.mul);
          if (def.weaken) this.applyWeaken(f, foe, def.weaken.dur, def.weaken.mul);
        }
        break;
      }
      case 'rain': {
        const z: Zone = { id: this.nextId++, owner: f.idx, x: c.tx, y: c.ty, r: def.radius!, t: 0, delay: def.duration!, dmgMax: def.damage!, dmgMin: def.damage!, alive: true, kind: 'rain', pulses: def.pulses ?? 4, gap: def.gap ?? 0.35, next: 0, fx: def.fx, slot: c.slot };
        this.zones.push(z);
        this.emit({ type: 'zone', who: f.idx, slot: c.slot, x: z.x, y: z.y, radius: z.r, dur: z.delay, fx: def.fx, n: z.id });
        break;
      }
      case 'trap': {
        const mine = this.traps.filter(t => t.owner === f.idx);
        if (mine.length >= (def.trap?.max ?? 2)) { const old = mine[0]; old.alive = false; this.emit({ type: 'trapGone', who: f.idx, x: old.x, y: old.y, n: old.id, text: 'replaced' }); this.traps.splice(this.traps.indexOf(old), 1); }
        const t: Trap = { id: this.nextId++, owner: f.idx, x: c.tx, y: c.ty, r: def.radius ?? 36, arm: def.trap?.arm ?? 0.7, life: def.trap?.life ?? 14, alive: true, def };
        this.traps.push(t);
        this.emit({ type: 'trap', who: f.idx, slot: c.slot, x: t.x, y: t.y, radius: t.r, dur: t.arm, fx: def.fx, n: t.id });
        break;
      }
      case 'buff': {
        const b = def.buff!;
        f.buffT = b.dur; f.buff = { dmgMul: b.dmgMul, speedMul: b.speedMul, cdRate: b.cdRate };
        if (f.cls.rage) { f.rage = 100; f.rageIdle = 0; }
        this.emit({ type: 'buff', who: f.idx, slot: c.slot, dur: b.dur, fx: def.fx, x: f.x, y: f.y });
        break;
      }
      case 'ambush': {
        // el marcador quedó fijado al empezar la preparación; el rival puede salir de él
        const hitSpot = !foe.dead && dist(c.tx, c.ty, foe.x, foe.y) <= def.radius! + foe.cls.radius * 0.5;
        const fromX = f.x, fromY = f.y;
        const ang = Math.atan2(c.ty - f.y, c.tx - f.x);
        let nx = c.tx, ny = c.ty;
        if (hitSpot) { // aparece pegado a la espalda del rival, sin invadir su círculo
          const back = f.cls.radius + foe.cls.radius + 4;
          nx = foe.x + Math.cos(ang) * back; ny = foe.y + Math.sin(ang) * back;
          if (!insideFloor(nx, ny, f.cls.radius) || overlapsColumn(nx, ny, f.cls.radius + 2)) { nx = foe.x - Math.cos(ang) * back; ny = foe.y - Math.sin(ang) * back; }
        }
        if (insideFloor(nx, ny, f.cls.radius) && !overlapsColumn(nx, ny, f.cls.radius + 2) && dist(nx, ny, foe.x, foe.y) >= f.cls.radius + foe.cls.radius) { f.x = nx; f.y = ny; }
        else { const p = { x: nx, y: ny }; resolveStatic(p, f.cls.radius); f.x = p.x; f.y = p.y; }
        f.vx = f.vy = 0;
        f.face = Math.atan2(foe.y - f.y, foe.x - f.x); f.faceHold = 0.4;
        this.emit({ type: 'ambush', who: f.idx, slot: c.slot, x: fromX, y: fromY, x2: f.x, y2: f.y, n: hitSpot ? 1 : 0, radius: def.radius, fx: def.fx });
        if (hitSpot) {
          const st = foe.poison.stacks;
          this.hit(f, foe, (def.damage ?? 0) + (def.perStack ?? 0) * st, c.slot, def.fx);
          if (st > 0) { foe.poison.stacks = 0; foe.poison.t = 0; this.emit({ type: 'poison', target: foe.idx, text: 'cashed', n: st, x: foe.x, y: foe.y }); }
        } else f.recover = Math.max(f.recover, 0.8); // falló: queda expuesto
        break;
      }
      case 'flurry': {
        this.pullToFoe(f, def);
        f.channel = { slot: c.slot, def, left: def.hits ?? 6, next: 0.04 };
        f.face = f.aim; f.faceHold = 0.3;
        this.emit({ type: 'channel', who: f.idx, slot: c.slot, x: f.x, y: f.y, dur: (def.hits ?? 6) * (def.interval ?? 0.14), fx: def.fx });
        f.recover = 0; // el tiempo de recuperación llega al terminar la ráfaga
        break;
      }
      case 'zone': {
        const z: Zone = { id: this.nextId++, owner: f.idx, x: c.tx, y: c.ty, r: def.radius!, t: 0, delay: def.duration!, dmgMax: def.damage!, dmgMin: def.damageMin ?? 0, alive: true, kind: 'storm', pulses: 1, gap: 0, next: 0, fx: def.fx, slot: c.slot };
        this.zones.push(z);
        this.emit({ type: 'zone', who: f.idx, slot: c.slot, x: z.x, y: z.y, radius: z.r, dur: z.delay, fx: def.fx, n: z.id });
        break;
      }
      default: break;
    }
  }

  /** Un golpe cuerpo a cuerpo (el primero de la habilidad o un golpe extra de combo). */
  private strikeMelee(f: Fighter, def: AbilityDef, slot: SlotId, n: number): void {
    const foe = this.opponent(f);
    f.stats.meleeThrown++;
    const landed = this.meleeHits(f, foe, def.range!, def.arcDeg!);
    this.emit({ type: 'swing', who: f.idx, slot, angle: f.aim, radius: def.range, arc: def.arcDeg, fx: def.fx, x: f.x, y: f.y, n: landed ? 1 : 0, dur: n });
    if (!landed) { this.noteMeleeDodge(f, foe, def); return; }
    f.stats.meleeHit++;
    const vuln = def.bonusVuln && this.vulnerable(foe);
    this.hit(f, foe, (def.damage ?? 0) * (vuln ? def.bonusVuln! : 1), slot, vuln ? def.fx + 'Crit' : def.fx);
    if (def.stun) this.applyCC(f, foe, 'stun', def.stun);
    if (def.slow) this.applySlow(f, foe, def.slow.dur, def.slow.mul);
    if (def.weaken) this.applyWeaken(f, foe, def.weaken.dur, def.weaken.mul);
    if (def.poison) this.applyPoison(f, foe, def.poison);
  }

  /** Esquiva real: el golpe iba dirigido al rival (a su alcance, de frente) y éste se movió fuera a tiempo. */
  private noteMeleeDodge(f: Fighter, foe: Fighter, def: AbilityDef): void {
    if (foe.dead) return;
    const d = dist(f.x, f.y, foe.x, foe.y), reach = (def.range ?? 0) + foe.cls.radius;
    if (d > reach * 1.3 || (!foe.dash && Math.hypot(foe.vx, foe.vy) < 40)) return;
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(foe.y - f.y, foe.x - f.x) - f.aim), Math.cos(Math.atan2(foe.y - f.y, foe.x - f.x) - f.aim)));
    if (diff > ((def.arcDeg ?? 0) / 2 + 28) * Math.PI / 180) return;
    foe.stats.dodges++;
    if ((def.damage ?? 0) >= BIG_ATTACK) foe.stats.bigDodges++;
  }

  /** Vulnerable: aturdido, inmovilizado, ralentizado o preparando una habilidad. */
  vulnerable(t: Fighter): boolean { return t.stunT > 0 || t.rootT > 0 || (t.slowT > 0 && t.slowMul < 0.95) || !!t.cast; }

  private giveHaste(f: Fighter, dur: number, mul: number): void {
    f.hasteT = Math.max(f.hasteT, dur); f.hasteMul = Math.max(f.hasteMul, mul);
  }

  /** Purga el veneno propio (habilidades defensivas). */
  private cleanse(f: Fighter): void {
    if (f.poison.stacks > 0) { f.poison.stacks = 0; f.poison.t = 0; this.emit({ type: 'cleanse', who: f.idx, x: f.x, y: f.y }); }
  }

  applyPoison(src: Fighter, tgt: Fighter, stacks: number): void {
    if (tgt.dead) return;
    tgt.poison.stacks = Math.min(RULES.poisonMax, tgt.poison.stacks + stacks);
    if (tgt.poison.t <= 0) tgt.poison.tick = RULES.poisonTick;
    tgt.poison.t = RULES.poisonDur; tgt.poison.src = src.idx;
    src.stats.poisonApplied += stacks;
    this.emit({ type: 'poison', who: src.idx, target: tgt.idx, n: tgt.poison.stacks, text: 'apply', x: tgt.x, y: tgt.y });
  }

  applyWeaken(src: Fighter, tgt: Fighter, dur: number, mul: number): void {
    if (tgt.dead) return;
    tgt.weakT = Math.max(tgt.weakT, dur); tgt.weakMul = tgt.weakMul < 1 ? Math.min(tgt.weakMul, mul) : mul;
    this.emit({ type: 'weaken', who: src.idx, target: tgt.idx, dur, x: tgt.x, y: tgt.y });
  }

  /** Daño por veneno: pasa por encima de guardias y escudos (la defensa es purgarlo con una habilidad Q). */
  private dot(src: Fighter, tgt: Fighter, amount: number): void {
    if (tgt.dead || this.state === 'ended') return;
    const loss = Math.min(tgt.hp, amount);
    tgt.hp -= loss; src.stats.damageDealt += loss; src.stats.dotDamage += loss; tgt.stats.damageTaken += loss;
    this.emit({ type: 'damage', who: src.idx, target: tgt.idx, x: tgt.x, y: tgt.y, amount: loss, text: 'poison', mitigated: 0, absorbed: 0 });
    if (tgt.hp <= 0) {
      if (this.mode === 'training' && tgt.cls.id === 'dummy') { tgt.hp = tgt.maxHp; this.emit({ type: 'dummyReset', target: tgt.idx }); }
      else tgt.hp = 0;
    }
  }

  /** Ráfaga y Paso sombrío: se coloca pegado al rival si está al alcance y a la vista. */
  private pullToFoe(f: Fighter, def: AbilityDef): void {
    const foe = this.opponent(f);
    if (!def.toward || foe.dead) return;
    const d = dist(f.x, f.y, foe.x, foe.y);
    if (d > def.toward || segmentBlocked(f.x, f.y, foe.x, foe.y, 0)) return;
    const a = Math.atan2(foe.y - f.y, foe.x - f.x), gap = f.cls.radius + foe.cls.radius + 4;
    // por detrás del rival (el lado opuesto al que está); si no cabe, por delante
    for (const sgn of [1, -1]) {
      const px = sgn === 1 ? foe.x + Math.cos(a) * gap : foe.x - Math.cos(a) * gap, py = sgn === 1 ? foe.y + Math.sin(a) * gap : foe.y - Math.sin(a) * gap;
      if (insideFloor(px, py, f.cls.radius) && !overlapsColumn(px, py, f.cls.radius + 2)) {
        const fx = f.x, fy = f.y; f.x = px; f.y = py; f.vx = f.vy = 0;
        f.aim = Math.atan2(foe.y - f.y, foe.x - f.x); f.face = f.aim; f.faceHold = 0.35;
        this.emit({ type: 'shadow', who: f.idx, x: fx, y: fy, x2: f.x, y2: f.y, fx: def.fx });
        return;
      }
    }
  }

  private placeSmoke(f: Fighter, def: AbilityDef, slot: SlotId): void {
    const d = def.place ?? 0;
    let x = f.x + Math.cos(f.aim) * d, y = f.y + Math.sin(f.aim) * d;
    x = clamp(x, ARENA.floor.x0 + 10, ARENA.floor.x1 - 10); y = clamp(y, ARENA.floor.y0 + 10, ARENA.floor.y1 - 10);
    const sm: Smoke = { id: this.nextId++, owner: f.idx, x, y, r: def.radius ?? 105, t: 0, dur: def.duration ?? 4, kind: def.smoke ?? 'cover', def };
    for (let i = this.smokes.length - 1; i >= 0; i--) if (this.smokes[i].owner === f.idx) { this.emit({ type: 'smokeEnd', who: f.idx, n: this.smokes[i].id }); this.smokes.splice(i, 1); }
    this.smokes.push(sm);
    f.face = f.aim; f.faceHold = 0.3;
    this.emit({ type: 'smoke', who: f.idx, slot, x, y, radius: sm.r, dur: sm.dur, fx: def.fx, n: sm.id, text: sm.kind });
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
    if (def.toward && !foe.dead && dist(f.x, f.y, foe.x, foe.y) <= def.toward && !segmentBlocked(f.x, f.y, foe.x, foe.y, 0)) {
      const before = { x: f.x, y: f.y };
      this.pullToFoe(f, def);
      if (f.x !== before.x || f.y !== before.y) { this.emit({ type: 'blink', who: f.idx, slot, x: before.x, y: before.y, x2: f.x, y2: f.y, fx: def.fx }); return; }
    }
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
    let dmg = amount * this.damageMul(src);
    let mitigated = 0;
    const pierce = !!src.cls.abilities[slot]?.pierce;
    const red = pierce ? 0 : Math.max(tgt.guardT > 0 ? tgt.guardRed : 0, tgt.smokeRed);
    if (red > 0) {
      mitigated += dmg * red;
      dmg -= dmg * red;
    }
    let absorbed = 0;
    if (tgt.shield > 0 && !pierce) {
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
    if (src.cls.rage && hpLoss > 0) { src.rage = Math.min(100, src.rage + hpLoss * RULES.rageDealt); src.rageIdle = 0; }
    if (tgt.cls.rage && hpLoss > 0) { tgt.rage = Math.min(100, tgt.rage + hpLoss * RULES.rageTaken); tgt.rageIdle = 0; }
    const px = x ?? tgt.x, py = y ?? tgt.y;
    this.emit({ type: 'hit', who: src.idx, target: tgt.idx, slot, fx, x: px, y: py, amount: hpLoss, mitigated, absorbed });
    this.emit({ type: 'damage', who: src.idx, target: tgt.idx, slot, x: px, y: py, amount: hpLoss, mitigated, absorbed });
    if (tgt.hp <= 0) {
      if (this.mode === 'training' && tgt.cls.id === 'dummy') { tgt.hp = tgt.maxHp; this.emit({ type: 'dummyReset', target: tgt.idx }); }
      else tgt.hp = 0;
    }
    return hpLoss;
  }

  /** Multiplicador de daño de quien ataca: debilitado (Rugido, trampa), potenciado (Frenesí) y furia acumulada (Bárbaro). */
  damageMul(src: Fighter): number {
    let m = 1;
    if (src.weakT > 0) m *= src.weakMul;
    if (src.buff) m *= src.buff.dmgMul;
    if (src.cls.rage && !src.buff) m *= 1 + (src.rage / 100) * RULES.rageMaxBonus;
    return m;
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
        if (c.slot === 'ult') src.stats.ultInterrupts++;
        tgt.cd[c.slot] = c.def.cooldown * RULES.interruptCdFactor;
        this.emit({ type: 'interrupted', who: src.idx, target: tgt.idx, slot: c.slot, x: tgt.x, y: tgt.y });
      }
      if (tgt.dash) { tgt.dash = null; }
      if (tgt.channel) { tgt.channel = null; src.stats.interrupts++; src.stats.ultInterrupts++; this.emit({ type: 'interrupted', who: src.idx, target: tgt.idx, slot: 'ult', x: tgt.x, y: tgt.y }); }
      tgt.strikes.length = 0;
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
      const cm = f.cast ? f.cast.def.castMove : f.channel ? f.channel.def.castMove : 1;
      const mult = cm * (f.slowT > 0 ? f.slowMul : 1) * (f.hasteT > 0 ? f.hasteMul : 1) * (f.buff ? f.buff.speedMul : 1);
      tx = mx * f.cls.speed * mult; ty = my * f.cls.speed * mult;
    }
    const k = 1 - Math.exp(-16 * dt);
    f.vx += (tx - f.vx) * k; f.vy += (ty - f.vy) * k;
    if (Math.abs(f.vx) < 0.5 && tx === 0) f.vx = 0;
    if (Math.abs(f.vy) < 0.5 && ty === 0) f.vy = 0;
    const ox = f.x, oy = f.y;
    f.x += f.vx * dt; f.y += f.vy * dt;
    resolveStatic(f, f.cls.radius);
    f.stats.distMoved += Math.hypot(f.x - ox, f.y - oy);
  }

  private stepDash(f: Fighter, dt: number): void {
    const d = f.dash!;
    const foe = this.opponent(f);
    const def = f.cls.abilities[d.slot];
    const steps = 3;
    for (let i = 0; i < steps && f.dash; i++) {
      const len = Math.min(d.left, (d.speed * dt) / steps);
      f.x += d.dx * len; f.y += d.dy * len;
      f.stats.distMoved += len;
      d.left -= len;
      const pushed = resolveStatic(f, f.cls.radius);
      if (d.kind === 'charge' && !d.hit && !foe.dead && dist(f.x, f.y, foe.x, foe.y) <= f.cls.radius + foe.cls.radius + 3) {
        d.hit = true;
        this.hit(f, foe, d.damage, d.slot, 'charge');
        const cs = def?.slow;
        if (cs) this.applySlow(f, foe, cs.dur, cs.mul);
        this.emit({ type: 'dashEnd', who: f.idx, text: 'hit', x: f.x, y: f.y });
        f.dash = null;
      } else if (pushed || d.left <= 0.01) {
        this.emit({ type: 'dashEnd', who: f.idx, text: pushed ? 'blocked' : 'done', x: f.x, y: f.y });
        if (d.kind === 'leap') this.land(f, foe, d, def);
        f.dash = null;
      }
    }
    if (!f.dash) { f.vx = f.vy = 0; f.recover = Math.max(f.recover, def?.recover ?? 0); f.gcd = RULES.gcd; }
  }

  /** Aterrizaje de un salto: daño en área opcional (Salto de guerra). El Salto evasivo del Arquero no hace daño. */
  private land(f: Fighter, foe: Fighter, d: Dash, def: AbilityDef | undefined): void {
    const r = def?.radius ?? 0;
    this.emit({ type: 'leapLand', who: f.idx, slot: d.slot, x: f.x, y: f.y, radius: r, fx: def?.fx });
    if (!def || r <= 0 || foe.dead) return;
    if (dist(f.x, f.y, foe.x, foe.y) <= r + foe.cls.radius && !segmentBlocked(f.x, f.y, foe.x, foe.y, 0)) {
      this.hit(f, foe, def.damage ?? 0, d.slot, def.fx);
      if (def.stun) this.applyCC(f, foe, 'stun', def.stun);
      if (def.slow) this.applySlow(f, foe, def.slow.dur, def.slow.mul);
    }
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
        if (p.x < f.x0 || p.x > f.x1 || p.y < f.y0 || p.y > f.y1) { this.noteProjDodge(p, foe); this.killProjectile(p, 'wall'); break; }
        if (overlapsColumn(p.x, p.y, p.r * 0.6)) { this.fighters[p.owner].stats.projBlockedCol++; this.killProjectile(p, 'column'); break; }
        if (this.smokes.some(sm => sm.owner !== p.owner && dist(p.x, p.y, sm.x, sm.y) <= sm.r)) { this.fighters[p.owner].stats.projBlockedSmoke++; this.killProjectile(p, 'smoke'); break; }
        if (!foe.dead) p.near = Math.min(p.near ?? 1e9, dist(p.x, p.y, foe.x, foe.y) - (p.r + foe.cls.radius));
        if (!foe.dead && dist(p.x, p.y, foe.x, foe.y) <= p.r + foe.cls.radius) {
          p.alive = false;
          const src = this.fighters[p.owner];
          src.stats.projHit++;
          this.emit({ type: 'projHit', who: p.owner, target: foe.idx, x: p.x, y: p.y, fx: p.fx, n: p.id });
          this.hit(src, foe, p.damage, p.slot, p.fx, p.x, p.y);
          const d = p.def;
          if (d) {
            if (d.root) this.applyCC(src, foe, 'root', d.root);
            if (d.stun) this.applyCC(src, foe, 'stun', d.stun);
            if (d.slow) this.applySlow(src, foe, d.slow.dur, d.slow.mul);
            if (d.poison) this.applyPoison(src, foe, d.poison);
          }
          break;
        }
      }
      p.age += dt;
      if (p.alive && p.age >= p.life) { p.alive = false; this.noteProjDodge(p, foe); this.emit({ type: 'projBlock', x: p.x, y: p.y, fx: p.fx, text: 'expired', n: p.id }); }
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) if (!this.projectiles[i].alive) this.projectiles.splice(i, 1);
  }
  /** Un proyectil que terminó su vuelo sin acertar pero pasó muy cerca del rival cuenta como esquivado. */
  private noteProjDodge(p: Projectile, foe: Fighter): void {
    if (foe.dead || p.near === undefined || p.near > DODGE_MARGIN) return;
    foe.stats.dodges++;
    if (p.damage >= BIG_ATTACK || p.slot === 'ult') foe.stats.bigDodges++;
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
      const src = this.fighters[z.owner];
      const foe = this.fighters[1 - z.owner];
      if (z.kind === 'rain') {
        // varias oleadas separadas `gap` s; cada una golpea si el rival sigue dentro del círculo (aviso previo = `delay`)
        z.next -= dt;
        if (z.next <= 0 && z.pulses > 0) {
          z.next += z.gap; z.pulses--;
          this.emit({ type: 'zonePulse', who: z.owner, x: z.x, y: z.y, radius: z.r, fx: z.fx, n: z.id });
          if (!foe.dead && dist(z.x, z.y, foe.x, foe.y) <= z.r + foe.cls.radius * 0.5) this.hit(src, foe, z.dmgMax, z.slot, z.fx, foe.x, foe.y);
        }
        if (z.pulses <= 0) z.alive = false;
        continue;
      }
      z.alive = false;
      this.emit({ type: 'zoneBlast', who: z.owner, x: z.x, y: z.y, radius: z.r, fx: 'storm', n: z.id });
      const d = dist(z.x, z.y, foe.x, foe.y);
      if (!foe.dead && d <= z.r + foe.cls.radius * 0.5) {
        const k = clamp(d / z.r, 0, 1);
        this.hit(src, foe, lerp(z.dmgMax, z.dmgMin, k), 'ult', 'storm', foe.x, foe.y);
      } else if (!foe.dead && d <= z.r + DODGE_MARGIN * 2) { foe.stats.dodges++; foe.stats.bigDodges++; }
    }
    for (let i = this.zones.length - 1; i >= 0; i--) if (!this.zones[i].alive) this.zones.splice(i, 1);
  }

  private updateTraps(dt: number): void {
    for (const t of this.traps) {
      if (!t.alive) continue;
      t.life -= dt;
      if (t.arm > 0) { t.arm = Math.max(0, t.arm - dt); continue; }
      if (t.life <= 0) { t.alive = false; this.emit({ type: 'trapGone', who: t.owner, x: t.x, y: t.y, n: t.id, text: 'expired' }); continue; }
      const src = this.fighters[t.owner], foe = this.fighters[1 - t.owner];
      // sólo se activa al pisarla: quien rueda, carga o salta por encima no la activa
      if (foe.dead || foe.dash || dist(t.x, t.y, foe.x, foe.y) > t.r + foe.cls.radius * 0.4) continue;
      t.alive = false;
      src.stats.trapHits++;
      this.emit({ type: 'trapTrigger', who: t.owner, target: foe.idx, x: t.x, y: t.y, radius: t.r, n: t.id, fx: t.def.fx });
      const d = t.def;
      if (d.root) this.applyCC(src, foe, 'root', d.root);
      if (d.slow) this.applySlow(src, foe, (d.root ?? 0) + d.slow.dur, d.slow.mul);
      if (d.weaken) this.applyWeaken(src, foe, d.weaken.dur, d.weaken.mul);
      if (d.poison) this.applyPoison(src, foe, d.poison);
    }
    for (let i = this.traps.length - 1; i >= 0; i--) if (!this.traps[i].alive) this.traps.splice(i, 1);
  }

  private updateSmokes(dt: number): void {
    for (const sm of this.smokes) {
      sm.t += dt;
      if (sm.kind === 'choke') {
        const foe = this.fighters[1 - sm.owner];
        const sl = sm.def.slow;
        if (!foe.dead && sl && dist(sm.x, sm.y, foe.x, foe.y) <= sm.r) { foe.slowT = Math.max(foe.slowT, sl.dur); foe.slowMul = Math.min(foe.slowMul, sl.mul); }
      }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) if (this.smokes[i].t >= this.smokes[i].dur) { this.emit({ type: 'smokeEnd', who: this.smokes[i].owner, n: this.smokes[i].id }); this.smokes.splice(i, 1); }
  }

  // ------------------------------------------------------------------ fin de partida

  private checkEnd(): void {
    if (this.mode === 'training' || this.passive) return;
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
      f.cast = null; f.dash = null; f.buffered = null; f.channel = null; f.strikes.length = 0;
    }
    for (const p of this.projectiles) p.alive = false;
    this.projectiles.length = 0;
    this.zones.length = 0;
    this.traps.length = 0;
    this.smokes.length = 0;
    this.emit({ type: 'end', n: res.winner, text: res.reason });
  }

  get timeLeft(): number { return Math.max(0, this.roundTime - this.time); }
}
