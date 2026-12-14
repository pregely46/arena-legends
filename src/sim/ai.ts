import { ARENA, Difficulty, SlotId } from './config';
import { dist, insideFloor, makeRng, overlapsColumn, segmentBlocked } from './geometry';
import { Fighter, Input, Match, Projectile, emptyInput } from './match';
import { NavField } from './nav';

const NAV = new NavField();

/** Rasgos de cada dificultad. Ninguna aumenta la salud ni el daño: sólo cambia cómo decide y cuánto tarda en reaccionar. */
export interface AiProfile {
  /** Retraso con el que percibe al rival y a los proyectiles (s). */
  reaction: number;
  /** Cada cuánto toma decisiones nuevas (s). */
  decision: number;
  /** Error de puntería (px, desviación). */
  aimNoise: number;
  /** Cuánto adelanta el blanco según la velocidad que percibe (0 a 1). */
  lead: number;
  /** Cuánto extrapola la posición ya vista del rival para compensar su retraso de reacción (0 a 1). Una persona estima dónde está ahora, no dónde estaba. */
  track: number;
  /** Cuánto anticipa el movimiento del rival al PERSEGUIRLO (0 a 1): va hacia donde estará, no hacia donde se lo vio. Sólo usa velocidad ya observada. */
  chase: number;
  /** Probabilidad de equivocarse al elegir una acción. */
  mistake: number;
  /** Probabilidad de advertir un proyectil entrante a tiempo (una persona no esquiva todos los disparos mientras hace otras cosas). */
  attention: number;
  dodge: boolean;
  cover: boolean;
  combos: boolean;
  /** En Fácil: probabilidad (por decisión) de encadenar habilidades como en Normal. */
  comboChance: number;
}
export const PROFILES: Record<Difficulty, AiProfile> = {
  easy: { reaction: 0.46, decision: 0.3, aimNoise: 44, lead: 0, track: 1, chase: 1, mistake: 0.3, attention: 0, dodge: false, cover: false, combos: false, comboChance: 0.5 },
  normal: { reaction: 0.27, decision: 0.17, aimNoise: 17, lead: 0.6, track: 0.85, chase: 1, mistake: 0.09, attention: 0.5, dodge: true, cover: false, combos: true, comboChance: 1 },
  hard: { reaction: 0.17, decision: 0.1, aimNoise: 6, lead: 1, track: 0.7, chase: 0.8, mistake: 0.025, attention: 0.7, dodge: true, cover: true, combos: true, comboChance: 1 },
};

interface Snap {
  t: number; x: number; y: number; vx: number; vy: number; hp: number;
  castSlot: SlotId | null; guard: boolean; shield: boolean; stun: boolean; root: boolean; dashing: boolean;
}

interface Threat { tHit: number; px: number; py: number; proj: Projectile }

export class AiController {
  private hist: Snap[] = [];
  private rng: () => number;
  private nextDecision = 0;
  private cmd: Input = emptyInput();
  private moveDir = { x: 0, y: 0 };
  private strafe = 1;
  private strafeUntil = 0;
  private aimX = 0;
  private aimY = 0;
  private noiseX = 0;
  private noiseY = 0;
  private prevDir = 0;
  /** Variación por partida: dos IA iguales no juegan igual (sale de la semilla, no de la dificultad). */
  private persona = { pref: 0, aggr: 1, ult: 1 };
  private lastExchange = 0;
  /** Qué proyectiles enemigos advirtió (decidido una vez por proyectil, no en cada paso). */
  private noticed = new Map<number, boolean>();
  private prevHp: [number, number] = [-1, -1];

  constructor(readonly side: number, readonly difficulty: Difficulty, seed = 1) {
    this.rng = makeRng(seed * 7919 + side * 31);
    this.persona = { pref: (this.rng() - 0.5) * 70, aggr: 0.8 + this.rng() * 0.4, ult: 0.75 + this.rng() * 0.5 };
  }

  /** 0 = tranquila; 1 = lleva 25 s sin intercambiar daño. */
  private impatience(now: number): number { return Math.min(1, Math.max(0, (now - this.lastExchange - 5) / 14)); }

  private gauss(): number { return (this.rng() + this.rng() + this.rng() - 1.5) * 1.6; }

  /** Devuelve la entrada de este paso. Sólo usa información que un jugador podría ver, con retraso de reacción. */
  think(m: Match): Input {
    const me = m.fighters[this.side];
    const foe = m.fighters[1 - this.side];
    const P = PROFILES[this.difficulty];
    const now = m.time;
    this.hist.push({
      t: now, x: foe.x, y: foe.y, vx: foe.vx, vy: foe.vy, hp: foe.hp / foe.maxHp, castSlot: foe.cast ? foe.cast.slot : null,
      guard: foe.guardT > 0, shield: foe.shield > 0, stun: foe.stunT > 0, root: foe.rootT > 0, dashing: !!foe.dash,
    });
    while (this.hist.length > 90) this.hist.shift();
    // la IA ve las barras de vida: si pasa mucho tiempo sin intercambiar daño se vuelve más agresiva (evita empates eternos)
    if (this.prevHp[0] >= 0 && (me.hp < this.prevHp[0] - 0.5 || foe.hp < this.prevHp[1] - 0.5)) this.lastExchange = now;
    this.prevHp = [me.hp, foe.hp];
    const out = emptyInput();
    out.free = true;
    if (m.state !== 'fighting' || me.dead) { out.ax = foe.x; out.ay = foe.y; return out; }

    // lo que el rival "se ve haciendo" hace `reaction` segundos
    let seen = this.hist[0];
    for (const h of this.hist) { if (h.t <= now - P.reaction) seen = h; else break; }

    if (now >= this.nextDecision) {
      this.nextDecision = now + P.decision * (0.8 + this.rng() * 0.4);
      this.noiseX = this.gauss() * P.aimNoise; this.noiseY = this.gauss() * P.aimNoise;
      this.decide(m, me, foe, seen, P);
    }

    // apuntado continuo hacia el último punto decidido
    out.free = true; // la IA usa el control libre (mismas habilidades y reglas, puntería por coordenadas)
    out.mx = this.moveDir.x; out.my = this.moveDir.y;
    out.ax = this.aimX; out.ay = this.aimY;
    out.basic = this.cmd.basic;
    out.press = this.cmd.press;
    this.cmd = { ...this.cmd, press: {} };
    return out;
  }

  // ------------------------------------------------------------------ decisiones

  private decide(m: Match, me: Fighter, foe: Fighter, seenRaw: Snap, P0: AiProfile): void {
    const P: AiProfile = P0.combos || this.rng() >= P0.comboChance ? P0 : { ...P0, combos: true };
    // Lo que se ve está retrasado: se extrapola con la velocidad percibida (sólo información pasada).
    const seen: Snap = { ...seenRaw, x: seenRaw.x + seenRaw.vx * P.reaction * P.track, y: seenRaw.y + seenRaw.vy * P.reaction * P.track };
    const cmd = emptyInput();
    const d = dist(me.x, me.y, seen.x, seen.y);
    const los = !segmentBlocked(me.x, me.y, seen.x, seen.y, 0);
    const ready = (s: SlotId): boolean => me.cd[s] <= 0 && !!me.cls.abilities[s];
    const mistake = (): boolean => this.rng() < P.mistake;
    const press = (s: SlotId): void => { if (!mistake()) cmd.press[s] = true; };
    const threat = P.dodge ? this.threat(m, me, P.reaction) : null;

    // punto de mira: predicción con el retraso percibido
    const leadT = me.cls.id === 'mage' ? d / (me.cls.abilities.a1?.speed ?? 470) : 0.12;
    this.aimX = seen.x + seen.vx * leadT * P.lead + this.noiseX;
    this.aimY = seen.y + seen.vy * leadT * P.lead + this.noiseY;

    if (me.cls.id === 'warrior') this.warrior(m, me, seen, d, los, ready, press, cmd, P, threat);
    else this.mage(m, me, seen, d, los, ready, press, cmd, P, threat);
    cmd.press = { ...cmd.press };
    this.cmd = cmd;
    void foe;
  }

  /** Proyectil enemigo que va a alcanzarme (sólo los que llevan más de `reaction` segundos vivos). */
  private threat(m: Match, me: Fighter, reaction: number): Threat | null {
    let best: Threat | null = null;
    for (const p of m.projectiles) {
      if (p.owner === me.idx || p.age < reaction) continue;
      let nt = this.noticed.get(p.id);
      if (nt === undefined) { nt = this.rng() < PROFILES[this.difficulty].attention; this.noticed.set(p.id, nt); if (this.noticed.size > 64) this.noticed.delete(this.noticed.keys().next().value as number); }
      if (!nt) continue;
      const sp = Math.hypot(p.vx, p.vy);
      const ux = p.vx / sp, uy = p.vy / sp;
      const rx = me.x - p.x, ry = me.y - p.y;
      const along = rx * ux + ry * uy;
      if (along < 0 || along > sp * 0.7) continue;
      const lat = Math.abs(rx * -uy + ry * ux);
      if (lat > p.r + me.cls.radius + 10) continue;
      const tHit = along / sp;
      if (!best || tHit < best.tHit) best = { tHit, px: ux, py: uy, proj: p };
    }
    return best;
  }

  /** Elige una dirección de movimiento que maximice `score`, esquivando columnas y paredes. */
  private steer(me: Fighter, score: (x: number, y: number) => number): void {
    let best = -1e9, bx = 0, by = 0, bi = 0;
    const N = 16, step = 80;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = me.x + Math.cos(a) * step, y = me.y + Math.sin(a) * step;
      if (!insideFloor(x, y, me.cls.radius + 4)) continue;
      if (overlapsColumn(x, y, me.cls.radius + 6)) continue;
      // el camino también debe estar libre
      if (segmentBlocked(me.x, me.y, x, y, me.cls.radius)) continue;
      let sc = score(x, y);
      if (i === this.prevDir) sc += 6; // inercia: evita temblar
      if (sc > best) { best = sc; bx = Math.cos(a); by = Math.sin(a); bi = i; }
    }
    this.prevDir = bi;
    this.moveDir = { x: bx, y: by };
  }

  private sidestep(me: Fighter, t: Threat): void {
    // perpendicular a la trayectoria, hacia el lado con más espacio
    const nx = -t.py, ny = t.px;
    const sign = insideFloor(me.x + nx * 90, me.y + ny * 90, 30) && !overlapsColumn(me.x + nx * 90, me.y + ny * 90, 30) ? 1 : -1;
    this.moveDir = { x: nx * sign, y: ny * sign };
  }

  private warrior(m: Match, me: Fighter, seen: Snap, d: number, los: boolean, ready: (s: SlotId) => boolean, press: (s: SlotId) => void, cmd: Input, P: AiProfile, threat: Threat | null): void {
    const hpPct = me.hp / me.maxHp;
    const foeCasting = seen.castSlot === 'a1' || seen.castSlot === 'ult';

    if (threat && threat.proj.damage >= 100) {
      if (ready('a4') && threat.proj.damage >= 100 && threat.tHit < 0.5 && hpPct < 0.9) press('a4');
      else if (ready('dodge') && threat.tHit < 0.32 && P.cover) { this.aimXY(me, threat); press('dodge'); }
      this.sidestep(me, threat);
      if (threat.tHit < 0.5) { cmd.basic = false; return this.finishMove(cmd, me, seen, d, los, P); }
    }
    if (hpPct < 0.45 && ready('a4') && d < 220) press('a4');

    // el rival prepara su Furia (preparación visible de 0,7 s): se sale del círculo rodando, o se cubre si no hay esquiva
    if (seen.castSlot === 'ult' && d < 150 && los && P.dodge) {
      const away = { x: me.x - seen.x, y: me.y - seen.y }; const l = Math.hypot(away.x, away.y) || 1;
      if (ready('dodge')) { this.moveDir = { x: away.x / l, y: away.y / l }; press('dodge'); return this.finishAim(cmd); }
      if (ready('a4') && hpPct < 0.95) press('a4');
    }

    // el Mago prepara algo: interrumpir o romper la línea de visión
    if (foeCasting && P.combos) {
      if (d <= 100 && ready('a3')) press('a3');
      else if (d > 100 && ready('a2') && los && d < 400 && d > 150) { press('a2'); }
      else if (P.cover && !ready('a3')) {
        this.steer(me, (x, y) => (segmentBlocked(x, y, seen.x, seen.y, 0) ? 50 : 0) - dist(x, y, seen.x, seen.y) * 0.05);
        return this.finishAim(cmd);
      }
    }

    if (d <= 105 && los) {
      cmd.basic = true;
      if (ready('ult') && (seen.stun || seen.root || this.rng() < 0.45) && (P.combos || this.rng() < 0.35)) press('ult');
      else if (ready('a3') && (P.combos || this.rng() < 0.3) && !seen.stun) press('a3');
      else if (ready('a1')) press('a1');
      if (hpPct < 0.35 && ready('a4')) press('a4');
      // pegado: mantiene la distancia ideal
      this.steer(me, (x, y) => -Math.abs(dist(x, y, seen.x, seen.y) - 62));
    } else {
      const imp = this.impatience(m.time);
      if (d > 190 / this.persona.aggr - imp * 60 && d < 340 && ready('a2') && los && !seen.dashing) { this.moveDir = { x: (seen.x - me.x) / (d || 1), y: (seen.y - me.y) / (d || 1) }; press('a2'); }
      else if (d > 200 && ready('dodge') && P.combos && los) press('dodge');
      if (d > 160 && ready('a4') && P.combos && hpPct < 0.8 && los && (m.projectiles.some(p => p.owner !== me.idx) || seen.castSlot)) press('a4');
      cmd.basic = false;
      // persecución: va hacia donde estará el rival (intercepción) por el camino más corto que rodea las columnas
      const tt = (Math.min(0.55, d / (me.cls.speed || 250)) + P.reaction * (1 - P.track)) * P.chase;
      const ix = seen.x + seen.vx * tt, iy = seen.y + seen.vy * tt;
      NAV.build(ix, iy);
      this.steer(me, (x, y) => -NAV.at(x, y) * 1.0 + (segmentBlocked(x, y, ix, iy, 0) ? 0 : 10));
    }
    this.finishAim(cmd);
  }

  private mage(m: Match, me: Fighter, seen: Snap, d: number, los: boolean, ready: (s: SlotId) => boolean, press: (s: SlotId) => void, cmd: Input, P: AiProfile, threat: Threat | null): void {
    const hpPct = me.hp / me.maxHp;
    const imp = this.impatience(m.time);
    const pref = (this.difficulty === 'easy' ? 270 : this.difficulty === 'normal' ? 310 : 310) + this.persona.pref - imp * 230;
    const foeClosing = seen.dashing || seen.castSlot === 'ult' || seen.castSlot === 'a1' || seen.castSlot === 'a3';

    // defensa
    if (ready('a4') && ((foeClosing && d < 230) || (hpPct < 0.5 && d < 200) || (threat && threat.proj.damage >= 100 && threat.tHit < 0.4)) && !me.shield) press('a4');
    if (threat && ready('dodge') && threat.tHit < 0.3 && P.cover) { this.aimXY(me, threat); press('dodge'); }

    // demasiado cerca: control y escape
    if (d < 150 && !seen.stun) {
      if (ready('a3') && los) press('a3');
      else if (ready('a2')) { press('a2'); this.aimAwayFrom(me, seen); }
      else if (ready('dodge')) { this.aimAwayFrom(me, seen); press('dodge'); }
    }

    if (los && d < 520) {
      const rooted = seen.root || seen.stun;
      if (ready('ult') && (rooted || (P.combos && d < 400 && this.rng() < 0.5 * this.persona.ult + imp * 0.5) || (this.difficulty === 'normal' && this.rng() < 0.25))) {
        // la zona se marca donde estará: parado (inmovilizado) o según su velocidad
        const lead = rooted ? 0 : P.lead * (this.difficulty === 'hard' ? 1.25 : 0.8);
        this.aimX = seen.x + seen.vx * lead + this.noiseX; this.aimY = seen.y + seen.vy * lead + this.noiseY;
        press('ult');
      } else if (ready('a1') && d > 160 && (rooted || P.combos || this.rng() < 0.5 + imp) && !seen.dashing) press('a1');
      // no dispara contra una columna que ve delante
      cmd.basic = d > 90 && !segmentBlocked(me.x, me.y, this.aimX, this.aimY, 0);
    } else cmd.basic = false;

    // posicionamiento: distancia de combate, línea de visión y columnas
    const t = m.time;
    if (t > this.strafeUntil) { this.strafe = this.rng() < 0.5 ? -1 : 1; this.strafeUntil = t + 1 + this.rng(); }
    const fx = seen.x, fy = seen.y;
    const fleeing = d < pref - 60;
    this.steer(me, (x, y) => {
      const dd = dist(x, y, fx, fy);
      let sc = -Math.abs(dd - pref) * 0.5;
      const vis = !segmentBlocked(x, y, fx, fy, 0);
      sc += vis ? (fleeing ? 0 : 14) : (fleeing && P.cover ? 20 : -16);
      // rodear al rival (strafe) en lugar de quedarse quieto
      const tx = -(fy - me.y), ty = fx - me.x;
      const tl = Math.hypot(tx, ty) || 1;
      sc += ((x - me.x) * tx + (y - me.y) * ty) / tl * 0.08 * this.strafe;
      // no acorralarse contra paredes
      const f = ARENA.floor;
      sc -= Math.max(0, 70 - Math.min(x - f.x0, f.x1 - x, y - f.y0, f.y1 - y)) * 0.4;
      return sc;
    });
    if (threat) this.sidestep(me, threat);
    this.finishAim(cmd);
  }

  private aimXY(me: Fighter, t: Threat): void {
    // para esquivar con espacio: rodar en perpendicular a la trayectoria
    const nx = -t.py, ny = t.px;
    this.moveDir = { x: nx, y: ny };
    void me;
  }
  private aimAwayFrom(me: Fighter, seen: Snap): void {
    const dx = me.x - seen.x, dy = me.y - seen.y, l = Math.hypot(dx, dy) || 1;
    this.aimX = me.x + (dx / l) * 200; this.aimY = me.y + (dy / l) * 200;
  }
  private finishAim(cmd: Input): void { cmd.ax = this.aimX; cmd.ay = this.aimY; }
  private finishMove(cmd: Input, me: Fighter, seen: Snap, d: number, los: boolean, P: AiProfile): void {
    void me; void seen; void d; void los; void P;
    this.finishAim(cmd);
  }
}

