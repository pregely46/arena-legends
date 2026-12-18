/**
 * Puente entre la escena de combate y la partida en línea (v0.8). Sin Phaser.
 *   · `view`: la partida vista desde el jugador (siempre «yo» = luchador 0, azul, a la izquierda del HUD), aunque el servidor me haya
 *     asignado el lado 1. Es una vista: la simulación sigue en el orden del servidor.
 *   · Tiene la misma interfaz que MatchRunner, así que FightScene no cambia su bucle.
 */
import { Match, MatchResult, SimEvent, Input } from '../sim/match';
import { RULES } from '../sim/config';
import { Predictor } from '../net/predict';
import { NetClient } from '../net/client';
import { MatchEnd, NET, ServerMsg } from '../net/protocol';

const flip = (n: number | undefined): number | undefined => (n === 0 || n === 1 ? 1 - n : n);

/** Vista de la partida desde el lado `side`: intercambia los luchadores y el ganador. Con side 0 devuelve la partida tal cual. */
export function perspective(core: Match, side: 0 | 1): Match {
  if (side === 0) return core;
  return new Proxy(core, {
    get(t, k, r) {
      if (k === 'fighters') return [t.fighters[1], t.fighters[0]];
      if (k === 'result') { const x = t.result; return x ? { ...x, winner: flip(x.winner) } as MatchResult : null; }
      const v = Reflect.get(t, k, t);
      return typeof v === 'function' ? v.bind(t) : (k === 'passive' ? v : Reflect.get(t, k, r));
    },
  }) as Match;
}
export const flipEvent = (e: SimEvent, side: 0 | 1): SimEvent => {
  if (side === 0) return e;
  const o: SimEvent = { ...e };
  if (o.who !== undefined) o.who = 1 - o.who;
  if (o.target !== undefined) o.target = 1 - o.target;
  if (o.type === 'end' && o.n !== undefined && o.n >= 0) o.n = 1 - o.n;
  return o;
};

export class OnlineRunner {
  paused = false;
  /** Sube cada vez que la conexión se reanuda (el filtro visual del rival se reinicia para no arrastrar una posición vieja). */
  epoch = 0;
  human: number | null = 0;
  readonly view: Match;
  /** Último resultado oficial del servidor (llega justo después del último estado). */
  end: MatchEnd | null = null;
  peerGone: { side: number; since: number } | null = null;
  private acc = 0;
  private pending: SimEvent[] = [];
  private pendingPress: Input['press'] = {};
  private pendingLock = false;
  private stepN = 0;
  private needResend = false;
  private off: () => void;

  constructor(readonly pred: Predictor, readonly net: NetClient) {
    this.view = perspective(pred.core, pred.side);
    pred.metrics = net.metrics; net.metrics.reset();   // las métricas (y las tasas del panel ?netdebug=1) cuentan desde esta partida, no desde que se abrió la conexión
    this.off = net.onMessage(m => this.onMsg(m));
  }

  get side(): 0 | 1 { return this.pred.side; }
  get alpha(): number { return this.acc / RULES.fixedDt; }

  private onMsg(m: ServerMsg): void {
    if (m.t === 'snap') {
      for (const e of this.pred.onSnapshot(m)) this.pending.push(flipEvent(e, this.side));
      if (this.needResend) { this.needResend = false; this.pred.resendFrom(m.ack[this.side]); }
    }
    else if (m.t === 'pin') this.pred.onPeerInput(m.f);
    else if (m.t === 'end') this.end = m.e;
    else if (m.t === 'peer') { if (m.side !== this.side) this.peerGone = m.status === 'dc' ? { side: m.side, since: Date.now() - (m.left === undefined ? 0 : Math.max(0, this.net.graceMs / 1000 - m.left) * 1000) } : null; }   // sólo cuenta lo que se dice del RIVAL: el «volví» propio no puede borrar ni fijar su aviso
    else if (m.t === 'resumed') { this.epoch++; this.needResend = true; this.peerGone = null; }   // lo que se difundió mientras estábamos desconectados se perdió: el servidor reenvía el estado real del rival justo después
  }

  press(_side: number, slot: keyof Input['press']): void { this.pendingPress[slot] = true; }
  toggleLock(_side: number): void { this.pendingLock = true; }
  pause(): void { /* una partida en línea no se puede pausar */ }
  resume(): void { /* idem */ }

  advance(realDt: number, humanInput: Input | null): SimEvent[] {
    this.acc += Math.min(Math.max(realDt, 0), 0.1);
    const out: SimEvent[] = this.pending; this.pending = [];
    let steps = 0;
    while (this.acc >= RULES.fixedDt && steps < 8) {
      this.acc -= RULES.fixedDt; steps++;
      if (this.pred.core.state === 'ended') { this.acc = 0; break; }
      const inp = humanInput ? { ...humanInput, press: { ...humanInput.press } } : { mx: 0, my: 0, ax: 0, ay: 0, free: false, lockToggle: false, basic: false, press: {} } as Input;
      for (const k of Object.keys(this.pendingPress) as (keyof Input['press'])[]) inp.press[k] = true;
      this.pendingPress = {};
      if (this.pendingLock) { inp.lockToggle = true; this.pendingLock = false; }
      for (const e of this.pred.step(inp)) out.push(flipEvent(e, this.side));
      if (++this.stepN % NET.inputBatch === 0) this.flush();
    }
    if (steps === 8) this.acc = 0;
    if (this.pred.frozen) this.acc = 0;
    return out;
  }

  flush(): void {
    const f = this.pred.takeOutbox();
    if (f.length && !this.net.send({ t: 'in', f })) { this.pred.outbox.unshift(...f); if (this.pred.outbox.length > 4 * NET.maxQueue) this.pred.outbox.splice(0, this.pred.outbox.length - 4 * NET.maxQueue); }
  }

  destroy(): void { this.off(); }
}
