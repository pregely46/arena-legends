/**
 * Sesión online única de la aplicación (v0.8). Guarda la conexión y el estado que las escenas necesitan (sala, cola, partida, resultado)
 * para que los mensajes del servidor no se pierdan entre un cambio de escena y otro. Sin Phaser.
 */
import { NetClient, NetError, NetState } from '../net/client';
import { onlineConfig } from '../net/config';
import { Predictor } from '../net/predict';
import { Auth } from '../net/auth';
import { ClassId } from '../sim/config';
import { ApiError, ApiOp, ErrorCode, Loadout, MatchEnd, MatchStartInfo, RoomState, ServerMsg } from '../net/protocol';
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
export interface AccountData {
  profile: { display_name: string; avatar: string; country: string | null; favorite_class: string | null; show_presence: boolean; accept_friend_requests: boolean };
  progress: { xp: number; matches: number; wins: number; losses: number; win_streak: number; best_streak: number };
  wallet: { coins: number; gems: number; welcome_claimed: boolean };
  inventory: string[]; loadout: Record<string, Loadout>; mastery: Record<string, { xp: number; matches: number; wins: number }>; achievements: string[];
  rating: { rating: number; games: number; wins: number; losses: number; peak: number } | null;
}
export type ApiReply<T = unknown> = { ok: true; d: T } | { ok: false; code: ApiError | 'timeout' | 'offline' };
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
  /** Cuenta online: sesión de Supabase Auth (si la config pública lo permite) y datos sincronizados desde el servidor. */
  auth: Auth | null = null;
  account: AccountData | null = null;
  invite: { from: string; code: string } | null = null;
  private pending = new Map<number, (m: Extract<ServerMsg, { t: 'api.r' }>) => void>();
  private apiSeq = 1;
  private cbs = new Set<Listener>();
  private starts = new Set<(s: { info: MatchStartInfo; pred: Predictor }) => void>();
  private connecting: Promise<boolean> | null = null;
  /** Recuerda (sólo en esta pestaña) que hay una partida en curso, para retomarla si Safari la recarga o la suspende. */
  private mark(id: string | null): void { try { if (id) sessionStorage.setItem('arenaLegends.net.match', id); else sessionStorage.removeItem('arenaLegends.net.match'); } catch { /* sin almacenamiento */ } }
  get resumable(): boolean { try { return this.configured && !!sessionStorage.getItem('arenaLegends.net.match') && !!sessionStorage.getItem('arenaLegends.net.session'); } catch { return false; } }

  /** ¿Se pueden crear cuentas? Hace falta la URL y la clave PÚBLICA de Supabase en la configuración (sin ellas se ocultan, no se simulan). */
  get accountsConfigured(): boolean { const c = onlineConfig(); return !!(c.supabaseUrl && c.supabasePublishableKey); }
  getAuth(): Auth | null {
    if (!this.accountsConfigured) return null;
    if (!this.auth) { const c = onlineConfig(); this.auth = new Auth({ url: c.supabaseUrl, key: c.supabasePublishableKey, kv: (() => { try { return localStorage; } catch { return null; } })() }); }
    return this.auth;
  }
  get signedIn(): boolean { return !!this.getAuth()?.signedIn; }
  get isAccount(): boolean { return !!this.net?.welcome && !this.net.welcome.guest; }
  get rankedAvailable(): boolean { return !!this.cfg?.online.ranked && this.isAccount; }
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
    this.net = null;
    this.connecting = this.open(kv);
    return this.connecting;
  }

  private open(kv: Storage | null): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      let token: string | undefined;
      const auth = this.getAuth();
      if (auth?.signedIn) {
        token = (await auth.token()) ?? undefined;
        if (!token) { this.link = 'idle'; this.error = 'auth_invalid'; this.account = null; this.emit(); return false; }     // sesión vencida: se pide iniciar sesión (nunca se entra como invitado en silencio)
      }
      return this.openWith(kv, token);
    };
    return run().finally(() => { this.connecting = null; });
  }

  private openWith(kv: Storage | null, token: string | undefined): Promise<boolean> {
    const net = new NetClient({ url: this.url, name: progress.name || undefined, token, kv, lang: undefined });
    this.net = net;
    net.onState(s => this.onNetState(s, net));
    net.onMessage(m => this.onMsg(m));
    return (async () => {
      try {
        const awake = await net.wake();
        if (!awake) { this.link = 'unreachable'; this.error = 'timeout'; return false; }
        await net.connect();
        if (!net.welcome?.guest) void this.refreshAccount();
        return true;
      } catch (e) {
        this.link = 'unreachable'; this.error = e instanceof NetError ? e.code : 'unreachable';
        if (this.error === 'cancelled') this.link = 'idle';
        return false;
      } finally { this.emit(); }
    })();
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
      case 'err': this.lastError = { code: m.code, at: Date.now() }; if (m.code === 'auth_invalid' || m.code === 'auth_unavailable') this.error = m.code; break;
      case 'api.r': { const f = this.pending.get(m.id); if (f) { this.pending.delete(m.id); f(m); } return; }
      case 'invited': this.invite = { from: m.from, code: m.code }; break;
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
  createRoom(cls: ClassId, arena?: 'coliseum' | 'ruins' | 'sanctuary'): boolean { return this.send({ t: 'room.create', cls, arena, loadout: this.loadoutFor(cls) }); }
  joinRoom(code: string, cls: ClassId): boolean { return this.send({ t: 'room.join', code, cls, loadout: this.loadoutFor(cls) }); }
  setRoom(p: { cls?: ClassId; arena?: 'coliseum' | 'ruins' | 'sanctuary'; ready?: boolean }): boolean { return this.send({ t: 'room.set', ...p, loadout: p.cls ? this.loadoutFor(p.cls) : undefined }); }
  leaveRoom(): void { this.send({ t: 'room.leave' }); this.room = null; this.end = null; this.start = null; this.rematch = null; this.emit(); }
  joinQueue(cls: ClassId, mode: 'casual' | 'ranked' = 'casual'): boolean { return this.send({ t: 'queue.join', mode, cls, loadout: this.loadoutFor(cls) }); }
  /** Con cuenta se usa lo guardado EN LA CUENTA (el servidor lo valida contra el inventario online); sin cuenta, lo equipado localmente. */
  loadoutFor(cls: ClassId): Loadout { if (!this.isAccount) return myLoadout(cls); const L = this.account?.loadout ?? {}; return { ...(L.common ?? {}), ...(L[cls] ?? {}) }; }
  cancelQueue(): void { this.send({ t: 'queue.cancel' }); this.queue = null; this.emit(); }
  /** Operación de cuenta (perfil, tienda, ranking, amigos). Siempre pasa por el servidor, que decide y valida. */
  api<T = unknown>(op: ApiOp, a: Record<string, unknown> = {}): Promise<ApiReply<T>> {
    if (!this.net?.isOpen) return Promise.resolve({ ok: false, code: 'offline' });
    const id = this.apiSeq++;
    return new Promise(res => {
      const to = setTimeout(() => { this.pending.delete(id); res({ ok: false, code: 'timeout' }); }, 12000);
      this.pending.set(id, m => { clearTimeout(to); res(m.ok ? { ok: true, d: m.d as T } : { ok: false, code: m.code ?? 'unavailable' }); });
      this.send({ t: 'api', id, op, a });
    });
  }
  async refreshAccount(): Promise<AccountData | null> {
    const r = await this.api<AccountData>('account');
    if (r.ok) { this.account = r.d; this.emit(); return r.d; }
    return null;
  }
  /** Cerrar sesión: borra los tokens locales, corta la conexión y olvida los datos de la cuenta (el juego offline no se toca). */
  async signOut(): Promise<void> { const a = this.getAuth(); this.disconnect(); this.account = null; this.invite = null; if (a) await a.signOut(); this.emit(); }
  /** El código de la sala vuelve a empezar de cero (tras cerrar la partida). */
  clearMatch(): void { this.start = null; this.end = null; this.rematch = null; this.emit(); }
}
export const online = new OnlineSession();

try { if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __ONLINE: OnlineSession }).__ONLINE = online; } catch { /* sin DOM */ }
