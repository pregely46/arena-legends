/**
 * Partida autoritativa de un duelo. Sólo la simulación (src/sim): sin Phaser, sin gráficos, sin recursos.
 * El servidor consume UNA trama de entrada por jugador y por paso (nunca más de 2 si hay atraso), así que ningún cliente
 * puede ir más rápido que el reloj del servidor. Daño, salud, cooldowns, proyectiles y resultado salen sólo de aquí.
 */
import { randomUUID } from 'node:crypto';
import { Match, Input, emptyInput } from '../src/sim/match';
import { RULES } from '../src/sim/config';
import { InputFrame, MatchEnd, MatchStartInfo, NET, ServerMsg, heldOf, unpackInput } from '../src/net/protocol';
import type { Player, Send } from './types';
import type { ServerConfig } from './config';
import type { RoomState } from '../src/net/protocol';
import { baseFighters, compactState } from '../src/net/snapshot';

const STAT_KEYS = ['damageDealt', 'damageTaken', 'blocked', 'casts', 'meleeThrown', 'meleeHit', 'projFired', 'projHit', 'interrupts', 'dodges', 'ccTime', 'distMoved', 'trapHits', 'dotDamage'] as const;

/** ¿Cambió algo que altere el movimiento del rival? (dirección, apuntar libre/básico, o mira libre > 40 px) */
const changed = (a: InputFrame | null, b: InputFrame): boolean => !a || a[1] !== b[1] || a[2] !== b[2] || (a[3] & 5) !== (b[3] & 5) || ((b[3] & 1) !== 0 && Math.hypot(a[5] - b[5], a[6] - b[6]) > 40);

let hostSeq = 0;   // escalona las partidas: no todas arman su estado en el mismo paso

export class MatchHost {
  readonly id = randomUUID();
  readonly match: Match;
  ended = false;
  end: MatchEnd | null = null;
  private q: [InputFrame[], InputFrame[]] = [[], []];
  private lastRecv: [number, number] = [0, 0];
  private ack: [number, number] = [0, 0];
  private lastFrame: [InputFrame | null, InputFrame | null] = [null, null];
  private discSince: [number | null, number | null] = [null, null];
  private pauseLeft: [number, number];
  private stepsSinceSnap = 0;
  /** Estado pendiente de enviar: se arma y envía una sola vez al final de la pasada del reloj (`flush`), aunque haya habido varios pasos de recuperación. */
  private snapDue: { pausedFor?: number } | null = null;
  private base: ReturnType<typeof baseFighters>;
  private relayed: [InputFrame | null, InputFrame | null] = [null, null];
  stalls = 0; merged = 0; dropped = 0; steps = 0;

  constructor(readonly players: [Player, Player], readonly kind: RoomState['kind'], arena: RoomState['arena'], private cfg: ServerConfig, private send: Send, private onEnd: (h: MatchHost, e: MatchEnd) => void) {
    this.match = new Match({ a: players[0].cls!, b: players[1].cls!, arena });
    this.pauseLeft = [cfg.pauseBudgetSec, cfg.pauseBudgetSec];
    this.stepsSinceSnap = hostSeq++ % Math.max(1, cfg.snapshotEvery);
    this.base = baseFighters(players[0].cls!, players[1].cls!, arena);
  }

  info(side: 0 | 1): MatchStartInfo {
    const p = this.players;
    return {
      id: this.id, side, arena: this.match.arena, kind: this.kind, grace: this.cfg.reconnectGraceSec,
      players: [{ id: p[0].id, name: p[0].name, cls: p[0].cls!, loadout: p[0].loadout }, { id: p[1].id, name: p[1].name, cls: p[1].cls!, loadout: p[1].loadout }],
    };
  }

  /** Entradas del cliente (ya validadas en forma por el protocolo). Descarta repetidas, viejas y el exceso de cola. */
  receive(side: 0 | 1, frames: InputFrame[]): void {
    if (this.ended) return;
    let newest: InputFrame | null = null;
    for (const f of frames) {
      if (f[0] <= this.lastRecv[side]) continue;
      this.lastRecv[side] = f[0];
      // cola llena (ráfaga tras un corte de red): se descarta lo más VIEJO, lo reciente es lo que importa
      if (this.q[side].length >= NET.maxQueue) { this.q[side].shift(); this.dropped++; }
      this.q[side].push(f);
      newest = f;
    }
    // el rival se entera YA de un cambio de dirección/acción (no espera al próximo estado): mensaje diminuto, sólo si cambió algo relevante
    if (newest && changed(this.relayed[side], newest)) {
      this.relayed[side] = newest;
      const other = this.players[1 - side]!;
      if (((other.conn?.caps ?? 0) & 2) && this.discSince[1 - side] === null) this.send(other, { t: 'pin', f: newest });
    }
  }

  private consume(side: 0 | 1): Input {
    const q = this.q[side];
    if (q.length === 0) { this.stalls++; return heldOf(this.lastFrame[side]); }
    // con atraso acumulado (ráfaga tras un tirón de red) se consumen 2, fundiendo las pulsaciones para no perder ninguna
    let f = q.shift()!;
    if (q.length > 4) {
      const g = q.shift()!;
      this.merged++;
      f = [g[0], g[1], g[2], f[3] | g[3], f[4] | g[4], g[5], g[6]];
    }
    this.ack[side] = f[0];
    this.lastFrame[side] = f;
    return unpackInput(f);
  }

  private connected(side: 0 | 1): boolean { return !!this.players[side].conn && this.players[side].discAt === null; }

  /** Un paso del reloj del servidor (1/60 s). */
  tick(now = Date.now()): void {
    if (this.ended) return;
    const dt = RULES.fixedDt;
    let paused = false, pausedFor = 0;
    for (const s of [0, 1] as const) {
      if (this.connected(s)) {
        if (this.discSince[s] !== null) { this.discSince[s] = null; this.broadcast({ t: 'peer', status: 'back', side: s }); }
      } else {
        if (this.discSince[s] === null) { this.discSince[s] = now; this.broadcast({ t: 'peer', status: 'dc', side: s, left: this.cfg.reconnectGraceSec }); }
        const away = (now - this.discSince[s]!) / 1000;
        if (away > this.cfg.reconnectGraceSec) { this.finishForfeit(s, 'disconnect'); return; }
        // pausa justa con tope por jugador: no se puede ganar tiempo desconectándose indefinidamente
        if (this.pauseLeft[s] > 0) { this.pauseLeft[s] = Math.max(0, this.pauseLeft[s] - dt); paused = true; pausedFor = Math.max(pausedFor, this.pauseLeft[s]); }
      }
    }
    if (paused) {
      if (++this.stepsSinceSnap >= 15) { this.stepsSinceSnap = 0; this.snapDue = { pausedFor }; }
      return;
    }
    const inputs: [Input, Input] = [emptyInput(), emptyInput()];
    for (const s of [0, 1] as const) inputs[s] = this.discSince[s] !== null ? emptyInput() : this.consume(s);
    this.match.step(inputs);
    this.match.drain();
    this.steps++;
    if (this.match.state === 'ended') { this.finish('finished'); return; }
    if (++this.stepsSinceSnap >= this.cfg.snapshotEvery) { this.stepsSinceSnap = 0; this.snapDue = {}; }
  }

  /** Envía el estado pendiente (si lo hay). El reloj lo llama una vez por pasada, DESPUÉS de simular: tras un pico no salen varios estados viejos de golpe, sólo el más nuevo. */
  flush(): void {
    const d = this.snapDue; if (!d || this.ended) { this.snapDue = null; return; }
    this.snapDue = null; this.snapshot(d.pausedFor);
  }

  /** Estado actual del rival para quien acaba de reanudar la sesión: lo que se difundió mientras estaba desconectado se perdió (si no, el aviso de «rival desconectado» podía quedar pegado). */
  peerStateTo(p: Player): void {
    const mine = this.players.indexOf(p), other = (1 - mine) as 0 | 1;
    if (mine < 0) return;
    this.send(p, this.discSince[other] !== null ? { t: 'peer', status: 'dc', side: other, left: Math.max(0, Math.round(this.cfg.reconnectGraceSec - (Date.now() - this.discSince[other]!) / 1000)) } : { t: 'peer', status: 'back', side: other });
  }

  snapshot(pausedFor?: number, only?: Player): void {
    const m: ServerMsg = { t: 'snap', k: this.match.tick, ack: [this.ack[0], this.ack[1]], last: [this.lastFrame[0], this.lastFrame[1]], st: this.match.exportState(3) };
    if (pausedFor !== undefined) (m as { pausedFor?: number }).pausedFor = Math.round(pausedFor * 10) / 10;
    // el estado compacto se arma una sola vez y sólo va a quien declaró entenderlo (hello.caps bit 0): un cliente viejo sigue recibiendo el completo
    let compact: ServerMsg | null = null;
    for (const p of only ? [only] : this.players) {
      if ((p.conn?.caps ?? 0) & 1) { compact ??= { ...m, st: compactState((m as Extract<ServerMsg, { t: 'snap' }>).st, this.base), c: 1 } as ServerMsg; this.send(p, compact); }
      else this.send(p, m);
    }
  }

  private broadcast(m: ServerMsg): void { for (const p of this.players) this.send(p, m); }

  forfeit(side: 0 | 1): void { if (!this.ended) this.finishForfeit(side, 'forfeit'); }

  private finishForfeit(loser: 0 | 1, reason: 'forfeit' | 'disconnect'): void {
    if (this.match.state !== 'ended') this.match.finish({ winner: 1 - loser, reason: 'ko' });
    this.finish(reason);
  }

  /** Cancela sin ganador ni recompensas (p. ej. cierre del servidor): nunca se aplica una derrota injusta. */
  cancel(): void {
    if (this.ended) return;
    if (this.match.state !== 'ended') this.match.finish({ winner: -1, reason: 'draw' });
    this.finish('cancelled');
  }

  private finish(reason: MatchEnd['reason']): void {
    if (this.ended) return;
    this.ended = true;
    const m = this.match, [a, b] = m.fighters;
    const mk = (f: typeof a, p: Player): MatchEnd['players'][0] => ({ name: p.name, cls: p.cls!, damageDealt: Math.round(f.stats.damageDealt), damageTaken: Math.round(f.stats.damageTaken), hpFrac: Math.max(0, Math.round((f.hp / f.maxHp) * 1000) / 1000) });
    const pick = (f: typeof a): Record<string, number> => { const o: Record<string, number> = {}; for (const k of STAT_KEYS) o[k] = Math.round((f.stats[k] as number) * 10) / 10; return o; };
    this.end = {
      id: this.id, result: m.result ?? { winner: -1, reason: 'draw' }, time: Math.round(m.time * 10) / 10, reason,
      players: [mk(a, this.players[0]), mk(b, this.players[1])], stats: [pick(a), pick(b)],
      counted: reason !== 'cancelled' && this.kind !== 'private',
    };
    this.snapshot();
    this.onEnd(this, this.end);
  }
}
