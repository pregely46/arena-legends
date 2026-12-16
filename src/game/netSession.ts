/**
 * Sesión online única de la aplicación (v0.8). Guarda la conexión y el estado que las escenas necesitan (sala, cola, partida, resultado)
 * para que los mensajes del servidor no se pierdan entre un cambio de escena y otro. Sin Phaser.
 */
import { NetClient, NetError, NetState } from '../net/client';
import { onlineConfig } from '../net/config';
import { Predictor } from '../net/predict';
import { ClassId } from '../sim/config';
import { ErrorCode, Loadout, MatchEnd, MatchStartInfo, RoomState, ServerMsg } from '../net/protocol';
import { ResolvedLook } from '../shop/looks';
import { resolveEquipped } from '../shop/catalog';
import { progress, shop } from './settings';

export type Link = 'unconfigured' | 'idle' | 'waking' | 'connecting' | 'open' | 'reconnecting' | 'unreachable';
export interface Wake { link: Link; elapsed: number; error?: ErrorCode | 'unreachable' | 'timeout' | 'cancelled' }

/** Lo que este jugador lleva puesto (se envía al servidor, que lo valida; nunca modifica estadísticas). */
export function myLoadout(cls: ClassId): Loadout {
  const eq = shop.equip[cls as never] as Record<string, string> | undefined;
  const o: Loadout = {};
  if (eq) for (const k of ['look', 'weapon', 'offhand', 'cape', 'back'] as const) if (eq[k]) o[k] = eq[k];
  const e = progress.equipped;
  o.ring = e.ring; o.avatar = e.avatar; o.frame = e.frame; o.title = e.title;
  return o;
}
/** Aspecto visual a partir de lo que el SERVIDOR aceptó (así ambos jugadores ven lo mismo). */
export function looksOf(cls: ClassId, l: Loadout): ResolvedLook {
  const eq = { look: l.look ?? `look_${cls}_classic`, weapon: l.weapon, offhand: l.offhand, cape: l.cape, back: l.back } as never;
  return resolveEquipped(cls as never, eq);
}

type Listener = () => void;
class OnlineSession {
  net: NetClient | null = null;
  link: Link = 'idle';
  wakeElapsed = 0;
  error: Wake['error'] | null = null;
  room: RoomState | null = null;
  queue: { elapsed: number; waiting: number; mode: string } | null = null;
  start: { info: MatchStartInfo; pred: Predictor } | null = null;
  end: MatchEnd | null = null;
  rematch: 'asked' | 'waiting' | 'declined' | 'start' | null = null;
  lastError: { code: ErrorCode; at: number } | null = null;
  private cbs = new Set<Listener>();
  private starts = new Set<(s: { info: MatchStartInfo; pred: Predictor }) => void>();
  private connecting: Promise<boolean> | null = null;
  /** Recuerda (sólo en esta pestaña) que hay una partida en curso, para retomarla si Safari la recarga o la suspende. */
  private mark(id: string | null): void { try { if (id) sessionStorage.setItem('arenaLegends.net.match', id); else sessionStorage.removeItem('arenaLegends.net.match'); } catch { /* sin almacenamiento */ } }
  get resumable(): boolean { try { return this.configured && !!sessionStorage.getItem('arenaLegends.net.match') && !!sessionStorage.getItem('arenaLegends.net.session'); } catch { return false; } }

  get configured(): boolean { return !!onlineConfig().serverUrl; }
  get url(): string { return onlineConfig().serverUrl; }
  get rtt(): number | null { return this.net?.rtt ?? null; }
  get me(): { id: string; name: string; guest: boolean } | null { const w = this.net?.welcome; return w ? { id: w.id, name: w.name, guest: w.guest } : null; }
  get cfg(): NonNullable<NetClient['welcome']>['cfg'] | null { return this.net?.welcome?.cfg ?? null; }

  subscribe(cb: Listener): () => void { this.cbs.add(cb); return () => { this.cbs.delete(cb); }; }
  onStart(cb: (s: { info: MatchStartInfo; pred: Predictor }) => void): () => void { this.starts.add(cb); return () => { this.starts.delete(cb); }; }
  private emit(): void { for (const c of [...this.cbs]) c(); }

  /** «Preparando el servidor online…» → conectando → listo. Devuelve true si quedó conectado. Se puede cancelar con `cancel()`. */
  connect(): Promise<boolean> {
    if (!this.configured) { this.link = 'unconfigured'; this.emit(); return Promise.resolve(false); }
    if (this.net?.isOpen) return Promise.resolve(true);
    if (this.connecting) return this.connecting;
    this.error = null;
    const kv = (() => { try { return sessionStorage; } catch { return null; } })();
    const net = new NetClient({ url: this.url, name: progress.name || undefined, kv, lang: undefined });
    this.net = net;
    net.onState(s => this.onNetState(s, net));
    net.onMessage(m => this.onMsg(m));
    this.connecting = (async () => {
      try {
        const awake = await net.wake();
        if (!awake) { this.link = 'unreachable'; this.error = 'timeout'; return false; }
        await net.connect();
        return true;
      } catch (e) {
        this.link = 'unreachable'; this.error = e instanceof NetError ? e.code : 'unreachable';
        if (this.error === 'cancelled') this.link = 'idle';
        return false;
      } finally { this.connecting = null; this.emit(); }
    })();
    return this.connecting;
  }

  private onNetState(s: NetState, net: NetClient): void {
    if (net !== this.net) return;
    this.wakeElapsed = net.wakeElapsed;
    this.link = s === 'open' ? 'open' : s === 'waking' ? 'waking' : s === 'connecting' ? 'connecting' : s === 'reconnecting' ? 'reconnecting' : s === 'failed' ? 'unreachable' : this.link;
    if (s === 'failed') this.error = 'unreachable';
    this.emit();
  }

  cancel(): void { this.net?.abort(); }
  disconnect(): void { this.net?.close(); this.net = null; this.link = 'idle'; this.room = null; this.queue = null; this.start = null; this.end = null; this.emit(); }

  private onMsg(m: ServerMsg): void {
    switch (m.t) {
      case 'room': this.room = m.room; if (!m.room) this.queue = this.queue; break;
      case 'queue': this.queue = m.state === 'searching' ? { elapsed: m.elapsed, waiting: m.waiting ?? 0, mode: m.mode ?? 'casual' } : null; break;
      case 'err': this.lastError = { code: m.code, at: Date.now() }; if (m.code === 'auth_invalid') this.error = m.code; break;
      case 'match.start': {
        this.queue = null; this.end = null; this.rematch = null; this.mark(m.m.id);
        const pred = new Predictor(m.m);
        this.start = { info: m.m, pred };
        for (const f of [...this.starts]) f(this.start);
        break;
      }
      case 'resumed': {
        this.mark(m.m.id);
        if (!this.start || this.start.info.id !== m.m.id) { const pred = new Predictor(m.m); this.start = { info: m.m, pred }; for (const f of [...this.starts]) f(this.start); }
        break;
      }
      case 'end': this.end = m.e; this.mark(null); break;
      case 'rematch': this.rematch = m.state; break;
    }
    this.emit();
  }

  send(m: Parameters<NetClient['send']>[0]): boolean { return this.net?.send(m) ?? false; }
  createRoom(cls: ClassId, arena?: 'coliseum' | 'ruins' | 'sanctuary'): boolean { return this.send({ t: 'room.create', cls, arena, loadout: myLoadout(cls) }); }
  joinRoom(code: string, cls: ClassId): boolean { return this.send({ t: 'room.join', code, cls, loadout: myLoadout(cls) }); }
  setRoom(p: { cls?: ClassId; arena?: 'coliseum' | 'ruins' | 'sanctuary'; ready?: boolean }): boolean { return this.send({ t: 'room.set', ...p, loadout: p.cls ? myLoadout(p.cls) : undefined }); }
  leaveRoom(): void { this.send({ t: 'room.leave' }); this.room = null; this.end = null; this.start = null; this.rematch = null; this.emit(); }
  joinQueue(cls: ClassId): boolean { return this.send({ t: 'queue.join', mode: 'casual', cls, loadout: myLoadout(cls) }); }
  cancelQueue(): void { this.send({ t: 'queue.cancel' }); this.queue = null; this.emit(); }
  /** El código de la sala vuelve a empezar de cero (tras cerrar la partida). */
  clearMatch(): void { this.start = null; this.end = null; this.rematch = null; this.emit(); }
}
export const online = new OnlineSession();

try { if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __ONLINE: OnlineSession }).__ONLINE = online; } catch { /* sin DOM */ }
