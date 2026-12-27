/** Cliente automático para pruebas: usa el MISMO NetClient y el MISMO Predictor que el juego, con sockets reales y retardo opcional. */
import { NetClient, NetOpts } from '../../src/net/client';
import { Predictor } from '../../src/net/predict';
import { ApiOp, ClientMsg, Loadout, MatchEnd, MatchStartInfo, RoomState, ServerMsg } from '../../src/net/protocol';
import { Input, SimEvent, emptyInput } from '../../src/sim/match';
import { ClassId, SLOTS } from '../../src/sim/config';

export const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
export async function until(f: () => boolean, ms = 10000, step = 20): Promise<boolean> { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await sleep(step); } return f(); }

export interface BotOpts { token?: string; name?: string; delayMs?: number; jitterMs?: number; seed?: number; kv?: NetOpts['kv']; skill?: 'idle' | 'random' }

export class Bot {
  net: NetClient;
  room: RoomState | null = null;
  start: MatchStartInfo | null = null;
  end: MatchEnd | null = null;
  pred: Predictor | null = null;
  errors: string[] = [];
  rematch: string | null = null;
  peer: string | null = null;
  invited: { from: string; code: string } | null = null;
  private nextApi = 1; private pending = new Map<number, (m: Extract<ServerMsg, { t: 'api.r' }>) => void>();
  events: SimEvent[] = [];
  bytesIn = 0; bytesOut = 0; snaps = 0; frozenSnaps = 0;
  private rng: () => number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0; private acc = 0; private sent = 0;
  private resumedFlag = false;
  private offMsg: (() => void) | null = null;
  constructor(url: string, readonly o: BotOpts = {}) {
    let s = (o.seed ?? 1) >>> 0;
    this.rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    this.net = new NetClient({ url, name: o.name, token: o.token, kv: o.kv ?? null });
    this.offMsg = this.net.onMessage(m => this.deliver(m));
  }
  get resumed(): boolean { return this.resumedFlag; }
  private deliver(m: ServerMsg): void {
    const raw = JSON.stringify(m); this.bytesIn += raw.length;
    const d = (this.o.delayMs ?? 0) + (this.o.jitterMs ? this.rng() * this.o.jitterMs : 0);
    if (d > 0) setTimeout(() => this.handle(m), d); else this.handle(m);
  }
  private handle(m: ServerMsg): void {
    switch (m.t) {
      case 'room': this.room = m.room; break;
      case 'err': this.errors.push(m.code); break;
      case 'match.start': this.start = m.m; this.end = null; this.pred = new Predictor(m.m); this.events = []; this.run(); break;
      case 'resumed': this.resumedFlag = true; if (!this.pred) { this.start = m.m; this.pred = new Predictor(m.m); this.run(); } break;
      case 'pin': this.pred?.onPeerInput(m.f); break;
      case 'snap': { this.snaps++; if (m.pausedFor !== undefined) this.frozenSnaps++; if (this.pred) this.events.push(...this.pred.onSnapshot(m)); break; }
      case 'end': this.end = m.e; this.stop(); break;
      case 'peer': if (m.side !== this.pred?.side) this.peer = m.status; break;   // como el cliente real: sólo importa el estado del RIVAL
      case 'rematch': this.rematch = m.state; break;
      case 'invited': this.invited = { from: m.from, code: m.code }; break;
      case 'api.r': { const f = this.pending.get(m.id); if (f) { this.pending.delete(m.id); f(m); } break; }
    }
  }
  send(m: ClientMsg): void {
    const raw = JSON.stringify(m); this.bytesOut += raw.length;
    const d = (this.o.delayMs ?? 0) + (this.o.jitterMs ? this.rng() * this.o.jitterMs : 0);
    if (d > 0) setTimeout(() => this.net.send(m), d); else this.net.send(m);
  }
  async connect(): Promise<void> { await this.net.connect(); }
  /** Operación de cuenta: devuelve la respuesta del servidor (o null si no contesta a tiempo). */
  api(op: ApiOp, a: Record<string, unknown> = {}): Promise<Extract<ServerMsg, { t: 'api.r' }> | null> {
    const id = this.nextApi++;
    return new Promise(res => { const to = setTimeout(() => { this.pending.delete(id); res(null); }, 8000); this.pending.set(id, m => { clearTimeout(to); res(m); }); this.send({ t: 'api', id, op, a }); });
  }
  create(cls: ClassId, arena: 'coliseum' | 'ruins' | 'sanctuary' = 'coliseum', loadout?: Loadout): void { this.send({ t: 'room.create', cls, arena, loadout }); }
  join(code: string, cls: ClassId, loadout?: Loadout): void { this.send({ t: 'room.join', code, cls, loadout }); }
  ready(v = true): void { this.send({ t: 'room.set', ready: v }); }

  /** Genera entradas razonables: acercarse al rival, golpear y lanzar habilidades al azar. */
  private input(): Input {
    const i = emptyInput();
    if (this.o.skill === 'idle' || !this.pred) return i;
    const c = this.pred.core, me = c.fighters[this.pred.side], foe = c.fighters[1 - this.pred.side];
    const dx = foe.x - me.x, dy = foe.y - me.y, d = Math.hypot(dx, dy);
    const toward = d > 150 ? 1 : d < 80 ? -1 : (this.rng() < 0.5 ? 0 : 1);
    i.mx = Math.sign(Math.round(dx / 40)) * toward; i.my = Math.sign(Math.round(dy / 40)) * toward;
    if (this.rng() < 0.05) { i.mx = Math.floor(this.rng() * 3) - 1; i.my = Math.floor(this.rng() * 3) - 1; }
    i.basic = d < 200 && this.rng() < 0.5;
    if (this.rng() < 0.07) i.press[SLOTS[1 + Math.floor(this.rng() * 6)]!] = true;
    return i;
  }
  private run(): void {
    this.stop(); this.last = Date.now(); this.acc = 0;
    this.timer = setInterval(() => {
      const now = Date.now(); this.acc += Math.min(0.1, (now - this.last) / 1000); this.last = now;
      while (this.acc >= 1 / 60 && this.pred) {
        this.acc -= 1 / 60;
        this.events.push(...this.pred.step(this.input()));
        if (++this.sent % 2 === 0) { const f = this.pred.takeOutbox(); if (f.length) this.send({ t: 'in', f }); }
      }
    }, 8);
  }
  /** Se da de baja de los mensajes de red. Imprescindible si OTRO objeto (p. ej. un OnlineRunner) pasa a manejar el mismo Predictor: si no, cada estado se procesaría dos veces. */
  detach(): void { this.stop(); this.offMsg?.(); this.offMsg = null; }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  close(): void { this.stop(); this.net.close(); }
}
