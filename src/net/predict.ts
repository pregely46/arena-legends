/**
 * Predicción local y reconciliación (cliente de un duelo en línea). Pura: sin Phaser, sin DOM, sin red.
 *
 * El cliente simula la partida entera con las mismas reglas que el servidor: aplica SU entrada al instante (el personaje responde sin
 * esperar a la red) y supone que el rival mantiene lo último que hacía. Cada corrección del servidor trae el estado autoritativo y
 * cuántas tramas de entrada nuestras ya procesó (`ack`): se restaura ese estado y se vuelven a aplicar las tramas aún no confirmadas.
 * Si la predicción acertó no se nota nada; si falló, la posición se suaviza en lugar de teletransportarse.
 */
import { Input, Match, SimEvent } from '../sim/match';
import { RULES } from '../sim/config';
import { NetMetrics } from './metrics';
import { FighterState, baseFighters, expandState } from './snapshot';
import { InputFrame, MatchStartInfo, NET, ServerMsg, heldOf, packInput, unpackInput } from './protocol';

export interface SmoothOpts {
  /** constante de tiempo base (s) con la que el error visible decae; no depende de cuántos estados lleguen por segundo */ tau: number;
  /** ventana adaptativa: tau = clamp(tauMin + tauPorMs × jitter de llegada de estados, tauMin, tauMax). Con red estable se corrige rápido (poco rezago); con jitter se suaviza más. */ tauMin: number; tauMax: number; tauPorMs: number;
  /** tope de corrección por paso (px): un error grande se absorbe en un deslizamiento, no en un salto */ maxStep: number;
  /** a partir de este error (px) se corrige de golpe (teletransportes reales: parpadeo, embestida) */ snapAt: number;
}
const DEFAULT_SMOOTH: SmoothOpts = { tau: 0.045, tauMin: 0.025, tauMax: 0.07, tauPorMs: 0.0015, maxStep: 8, snapAt: 220 };

export class Predictor {
  readonly core: Match;
  readonly side: 0 | 1;
  seq = 0;
  frozen = false;
  /** Tramas generadas y aún no enviadas. */
  outbox: InputFrame[] = [];
  private hist = new Map<number, InputFrame>();
  private remote: Input;
  /** Número de la trama más nueva del rival que conocemos (de un estado o de un `pin`): nunca se vuelve a una más vieja. */
  private peerSeq = 0;
  private recent: { seq: number; sig: string }[] = [];
  private endedEmitted = false;
  lastK = -1;
  private base: FighterState[];
  /** Error visible que falta por absorber por luchador (hacia dónde deben moverse x,y para coincidir con la predicción corregida). */
  private resid: { x: number; y: number }[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  /** Métricas opcionales (las pone OnlineRunner): error de predicción, correcciones y coste de rehacer pasos. */
  metrics: NetMetrics | null = null;
  /** Métricas de calidad de la predicción (para pruebas y para el indicador de red). */
  stats = { snaps: 0, replayed: 0, maxErr: 0, sumErr: 0, snapped: 0, stale: 0 };

  constructor(readonly info: MatchStartInfo, private smooth: SmoothOpts = { ...DEFAULT_SMOOTH }) {
    this.side = info.side;
    this.core = new Match({ a: info.players[0].cls, b: info.players[1].cls, arena: info.arena });
    this.core.passive = true;
    this.base = baseFighters(info.players[0].cls, info.players[1].cls, info.arena);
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
    const frame = packInput(seq, input, this.hist.get(seq - 1));
    this.hist.set(seq, frame); this.hist.delete(seq - 600);
    this.outbox.push(frame);
    const ev = this.stepWith(unpackInput(frame));
    for (const e of ev) this.note(e, seq);
    this.absorb();
    return ev;
  }

  /** Absorbe un trozo del error visible pendiente (se llama en cada paso). Mueve x,y y también px,py para no crear un tirón en la interpolación. */
  private absorb(): void {
    const j = this.metrics ? this.metrics.gapJitter : -1;
    const tau = j < 0 || this.metrics!.snapGap.n < 10 ? this.smooth.tau : Math.min(this.smooth.tauMax, Math.max(this.smooth.tauMin, this.smooth.tauMin + this.smooth.tauPorMs * j));
    const k = 1 - Math.exp(-RULES.fixedDt / tau);
    this.core.fighters.forEach((f, i) => {
      const r = this.resid[i]!, m = Math.hypot(r.x, r.y);
      if (m < 0.05) { r.x = 0; r.y = 0; return; }
      const take = Math.min(m * k, this.smooth.maxStep), s = take / m;
      const dx = r.x * s, dy = r.y * s;
      f.x += dx; f.y += dy; f.px += dx; f.py += dy; r.x -= dx; r.y -= dy;
      if (this.metrics) this.metrics.jump.push(take);
    });
  }

  /** Entrada nueva del rival llegada por `pin`: desde ya se lo predice con ella. */
  onPeerInput(f: InputFrame): void {
    if (f[0] <= this.peerSeq) return;
    this.peerSeq = f[0]; this.setRemote(f);
  }

  /** Ajustes del suavizado de la entrada del rival: si cambia de dirección `minChanges` veces en `span` pasos (stick táctil temblando entre direcciones vecinas)
   *  se lo predice con la dirección PROMEDIO de los últimos `window` pasos en vez de la última, que a esa frecuencia suele ser la contraria a la que ya tiene. */
  peerSmooth = { span: 30, minChanges: 4, window: 12, hold: 6 };
  private peerHist: { seq: number; mx: number; my: number }[] = [];
  private setRemote(f: InputFrame | null): void {
    const inp = heldOf(f);
    if (f) {
      const l = this.peerHist[this.peerHist.length - 1];
      if (!l || l.mx !== f[1] || l.my !== f[2]) { this.peerHist.push({ seq: f[0], mx: f[1], my: f[2] }); if (this.peerHist.length > 24) this.peerHist.shift(); }
      const P = this.peerSmooth, h = this.peerHist, now = f[0];
      let changes = 0; for (const e of h) if (e.seq > now - P.span) changes++;
      if (changes >= P.minChanges) {
        const w0 = now - P.window, end = now + P.hold; let sx = 0, sy = 0, sw = 0;
        for (let k = 0; k < h.length; k++) {
          const a = Math.max(h[k]!.seq, w0), b = Math.min(k + 1 < h.length ? h[k + 1]!.seq : end, end);
          if (b > a) { sx += h[k]!.mx * (b - a); sy += h[k]!.my * (b - a); sw += b - a; }
        }
        if (sw > 0) { inp.mx = sx / sw; inp.my = sy / sw; }
      }
    }
    this.remote = inp;
  }

  /** Corrección del servidor. Devuelve sólo los eventos NUEVOS (los que ya se mostraron por predicción no se repiten). */
  onSnapshot(m: Extract<ServerMsg, { t: 'snap' }>): SimEvent[] {
    if (m.k < this.lastK) { this.stats.stale++; return []; }
    this.lastK = m.k;
    const out: SimEvent[] = [];
    const before = this.core.fighters.map(f => ({ x: f.x, y: f.y, px: f.px, py: f.py, cd: { ...f.cd } }));
    this.core.importState(m.c ? expandState(m.st, this.base) : m.st);
    const pl = m.last[1 - this.side];
    if (!pl) { if (this.peerSeq === 0) this.setRemote(null); }
    else if (pl[0] >= this.peerSeq) { this.peerSeq = pl[0]; this.setRemote(pl); }   // si un `pin` trajo algo más nuevo, se conserva
    this.frozen = m.pausedFor !== undefined;
    this.stats.snaps++;
    const ack = m.ack[this.side];
    const r0 = this.metrics ? performance.now() : 0;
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
    if (this.metrics) this.metrics.replayMs.push(performance.now() - r0);
    // suavizado: la partida queda en el estado corregido, pero lo que se VE sigue desde donde estaba y el error se absorbe de a poco en cada paso
    // (antes se mezclaba una fracción por cada estado recibido: la velocidad de corrección dependía de los estados por segundo y se veía a saltos)
    this.core.fighters.forEach((f, i) => {
      const b = before[i]!, ex = f.x - b.x, ey = f.y - b.y, err = Math.hypot(ex, ey);
      this.stats.maxErr = Math.max(this.stats.maxErr, err); this.stats.sumErr += err;
      if (this.metrics) (i === this.side ? this.metrics.errSelf : this.metrics.errPeer).push(err);
      const r = this.resid[i]!;
      if (err > 0 && err < this.smooth.snapAt && this.core.state !== 'ended') {
        f.x = b.x; f.y = b.y; f.px = b.px; f.py = b.py;   // lo visible no se mueve de golpe
        r.x = ex; r.y = ey;
      } else {
        r.x = 0; r.y = 0;
        if (err >= this.smooth.snapAt) { this.stats.snapped++; if (this.metrics) {
          this.metrics.snaps.push(err); if (i === this.side) this.metrics.selfSnaps++;
          // causa probable: si algún recargo de habilidad SUBIÓ de golpe, fue una habilidad de desplazamiento (parpadeo, embestida, salto) y no la carrera
          const used = (Object.keys(f.cd) as (keyof typeof f.cd)[]).find(s => (f.cd[s] ?? 0) > (b.cd[s] ?? 0) + 0.5);
          this.metrics.lastJump = { err: Math.round(err), who: i === this.side ? 'yo' : 'rival', k: m.k, cause: used ? `habilidad ${String(used)}` : 'corrección grande sin habilidad (red/reinicio)' };
        } f.px = f.x; f.py = f.y; }
      }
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
