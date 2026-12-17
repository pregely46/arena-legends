/**
 * Predicción local y reconciliación (cliente de un duelo en línea). Pura: sin Phaser, sin DOM, sin red.
 *
 * El cliente simula la partida entera con las mismas reglas que el servidor: aplica SU entrada al instante (el personaje responde sin
 * esperar a la red) y supone que el rival mantiene lo último que hacía. Cada corrección del servidor trae el estado autoritativo y
 * cuántas tramas de entrada nuestras ya procesó (`ack`): se restaura ese estado y se vuelven a aplicar las tramas aún no confirmadas.
 * Si la predicción acertó no se nota nada; si falló, la posición se suaviza en lugar de teletransportarse.
 */
import { Input, Match, SimEvent } from '../sim/match';
import { InputFrame, MatchStartInfo, NET, ServerMsg, heldOf, packInput, unpackInput } from './protocol';

export interface SmoothOpts { /** fracción del error que se corrige de golpe (0 a 1) */ blend: number; /** a partir de este error (px) se corrige de golpe */ snapAt: number }
const DEFAULT_SMOOTH: SmoothOpts = { blend: 0.4, snapAt: 90 };

export class Predictor {
  readonly core: Match;
  readonly side: 0 | 1;
  seq = 0;
  frozen = false;
  /** Tramas generadas y aún no enviadas. */
  outbox: InputFrame[] = [];
  private hist = new Map<number, InputFrame>();
  private remote: Input;
  private recent: { seq: number; sig: string }[] = [];
  private endedEmitted = false;
  lastK = -1;
  /** Métricas de calidad de la predicción (para pruebas y para el indicador de red). */
  stats = { snaps: 0, replayed: 0, maxErr: 0, sumErr: 0, snapped: 0, stale: 0 };

  constructor(readonly info: MatchStartInfo, private smooth: SmoothOpts = DEFAULT_SMOOTH) {
    this.side = info.side;
    this.core = new Match({ a: info.players[0].cls, b: info.players[1].cls, arena: info.arena });
    this.core.passive = true;
    this.remote = heldOf(null);
  }

  private sig(e: SimEvent): string { return `${e.type}|${e.who ?? ''}|${e.target ?? ''}|${e.slot ?? ''}|${e.text ?? ''}|${e.n ?? ''}`; }
  private fresh(e: SimEvent, seq: number): boolean {
    const s = this.sig(e);
    for (const r of this.recent) if (r.sig === s && Math.abs(r.seq - seq) <= 12) return false;
    return true;
  }
  private note(e: SimEvent, seq: number): void {
    this.recent.push({ seq, sig: this.sig(e) });
    if (this.recent.length > 200) this.recent.splice(0, 100);
  }

  private stepWith(mine: Input): SimEvent[] {
    const inputs: [Input, Input] = this.side === 0 ? [mine, this.remote] : [this.remote, mine];
    this.core.step([inputs[0], { ...inputs[1], press: { ...inputs[1].press } }]);
    return this.core.drain();
  }

  /** Un paso local (1/60 s) con la entrada actual del jugador. */
  step(input: Input): SimEvent[] {
    if (this.frozen) return [];
    const seq = ++this.seq;
    const frame = packInput(seq, input);
    this.hist.set(seq, frame); this.hist.delete(seq - 600);
    this.outbox.push(frame);
    const ev = this.stepWith(unpackInput(frame));
    for (const e of ev) this.note(e, seq);
    return ev;
  }

  /** Corrección del servidor. Devuelve sólo los eventos NUEVOS (los que ya se mostraron por predicción no se repiten). */
  onSnapshot(m: Extract<ServerMsg, { t: 'snap' }>): SimEvent[] {
    if (m.k < this.lastK) { this.stats.stale++; return []; }
    this.lastK = m.k;
    const out: SimEvent[] = [];
    const before = this.core.fighters.map(f => ({ x: f.x, y: f.y, px: f.px, py: f.py }));
    this.core.importState(m.st);
    this.remote = heldOf(m.last[1 - this.side]);
    this.frozen = m.pausedFor !== undefined;
    this.stats.snaps++;
    const ack = m.ack[this.side];
    if (!this.frozen && this.core.state !== 'ended') {
      // si el servidor ya procesó tramas que este cliente no tiene (p. ej. tras recargar la página), se continúa desde su cuenta
      if (ack > this.seq) this.seq = ack;
      for (let s = Math.max(ack + 1, this.seq - NET.maxQueue + 1); s <= this.seq; s++) {
        const f = this.hist.get(s);
        const ev = this.stepWith(f ? unpackInput(f) : heldOf(this.hist.get(s - 1) ?? null));
        this.stats.replayed++;
        for (const e of ev) if (this.fresh(e, s)) { this.note(e, s); out.push(e); }
      }
    }
    // suavizado: el error de posición se reparte entre varios pasos en lugar de un salto
    this.core.fighters.forEach((f, i) => {
      const b = before[i]!, err = Math.hypot(f.x - b.x, f.y - b.y);
      this.stats.maxErr = Math.max(this.stats.maxErr, err); this.stats.sumErr += err;
      if (err > 0 && err < this.smooth.snapAt && this.core.state !== 'ended') {
        const k = this.smooth.blend;
        f.x = b.x + (f.x - b.x) * k; f.y = b.y + (f.y - b.y) * k;
        f.px = b.px + (f.px - b.px) * k; f.py = b.py + (f.py - b.py) * k;
      } else if (err >= this.smooth.snapAt) { this.stats.snapped++; f.px = f.x; f.py = f.y; }
    });
    if (this.core.state === 'ended' && !this.endedEmitted) {
      this.endedEmitted = true;
      const r = this.core.result;
      out.push({ type: 'end', n: r ? r.winner : -1, text: r ? r.reason : 'draw' });
    }
    return out;
  }

  /** Entrega las tramas pendientes (para enviarlas en un lote). */
  takeOutbox(max = 12): InputFrame[] {
    // tras un corte de red se acumulan cientos de tramas viejas: el servidor sólo admite NET.maxQueue en cola y las demás se pierdan igual, y
    // enviarlas de golpe rebasa su límite de tasa (cierre 1008). Se conservan las más recientes y las pulsaciones de las descartadas se funden en la primera.
    const extra = this.outbox.length - NET.maxQueue;
    if (extra > 0) {
      const gone = this.outbox.splice(0, extra);
      let flags = 0, press = 0;
      for (const g of gone) { flags |= g[3]; press |= g[4]; }
      const k = this.outbox[0]!;
      this.outbox[0] = [k[0], k[1], k[2], k[3] | flags, k[4] | press, k[5], k[6]];
    }
    return this.outbox.splice(0, max);
  }
  /** Tras reconectar: vuelve a ofrecer las tramas que el servidor no confirmó. */
  resendFrom(ack: number): void {
    const keep = this.outbox.map(f => f[0]);
    for (let s = ack + 1; s <= this.seq; s++) { const f = this.hist.get(s); if (f && !keep.includes(s)) this.outbox.push(f); }
    this.outbox.sort((a, b) => a[0] - b[0]);
  }
}
