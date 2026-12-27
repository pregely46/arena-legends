/**
 * Concentrador: conexiones, identidad, salas privadas, cola casual, revancha y reconexión.
 * Todo en memoria del servidor (las partidas activas no se escriben en la base de datos).
 */
import { randomBytes } from 'node:crypto';
import type WebSocket from 'ws';
import { ClassId } from '../src/sim/config';
import { whyBad, ApiError, CODE_ALPHABET, CODE_LEN, ClientMsg, ErrorCode, Loadout, MatchEnd, NET, PROTOCOL_VERSION, PlayerPublic, RoomState, ServerMsg, parseClientMsg, validName } from '../src/net/protocol';
import { Backend, Identity, sanitizeLoadout } from './backend';
import { ITEM_BY_ID } from '../src/shop/catalog';
import type { ServerConfig } from './config';
import { MatchHost } from './host';
import { Conn, Player, bucket, take } from './types';
import { log } from './log';

type Kind = RoomState['kind'];
interface Room {
  code: string; kind: Kind; arena: RoomState['arena']; phase: RoomState['phase']; host: string; players: Player[];
  match: MatchHost | null; rematch: Set<string>; touched: number; createdAt: number;
}

/** Latidos seguidos (cada 5 s) sin ningún tráfico antes de cortar una conexión: 3 → entre 15 y 20 s de silencio total. */
const HEARTBEAT_MISSES = 3;
const rid = (n: number): string => randomBytes(n).toString('base64url');

export class Hub {
  readonly conns = new Set<Conn>();
  readonly players = new Map<string, Player>();      // por sesión
  readonly rooms = new Map<string, Room>();
  readonly hosts = new Set<MatchHost>();
  private queue: Player[] = [];
  private perIp = new Map<string, number>();
  closing = false;
  counters = { msgs: 0, rejected: 0, matches: 0, matchesCancelled: 0, bytesOut: 0, snapsOut: 0, snapsOmitted: 0 };

  constructor(readonly cfg: ServerConfig, readonly backend: Backend) {}

  // ---------------------------------------------------------------- conexiones
  accept(ws: WebSocket, ip: string): void {
    if (this.closing) { ws.close(1013, 'maintenance'); return; }
    if (this.conns.size >= this.cfg.maxConnections) { this.sendRaw(ws, { t: 'err', code: 'server_full' }); ws.close(1013, 'full'); return; }
    const n = this.perIp.get(ip) ?? 0;
    if (n >= this.cfg.maxConnPerIp) { log.info('cierre 1008 ip', n, 'conexiones desde la misma IP'); this.sendRaw(ws, { t: 'err', code: 'too_many_connections' }); ws.close(1008, 'ip'); return; }
    this.perIp.set(ip, n + 1);
    const c: Conn = { id: rid(4), ws, ip, player: null, alive: true, missed: 0, pingSentAt: 0, caps: 0, msgs: bucket(NET.maxMsgPerSec, NET.burstMsgs), frames: bucket(NET.maxFramesPerSec, NET.burstFrames), api: bucket(4, 20), strikes: 0, lastStrike: 0, openedAt: Date.now() };
    this.conns.add(c);
    ws.on('message', (data, isBinary) => {
      c.alive = true;   // cualquier tráfico (entradas, ping de la aplicación) prueba que la conexión vive, aunque el pong del protocolo se demore
      if (isBinary) { this.violation(c, 'bad_message'); return; }
      const raw = typeof data === 'string' ? data : Buffer.isBuffer(data) ? data.toString('utf8') : Buffer.concat(data as Buffer[]).toString('utf8');
      void this.onMessage(c, raw).catch(e => { log.error('msg', c.id, e instanceof Error ? e.message : 'error'); this.sendConn(c, { t: 'err', code: 'internal' }); });
    });
    ws.on('pong', () => { c.alive = true; if (c.pingSentAt && c.player) { const rtt = Date.now() - c.pingSentAt; c.player.pingMs = c.player.pingMs === null ? rtt : Math.round(c.player.pingMs * 0.6 + rtt * 0.4); } });
    ws.on('close', (code, reason) => { if (c.player?.roomCode) log.info('conexión cerrada', c.id, 'código', code, reason.toString('utf8').slice(0, 24), 'tras', Math.round((Date.now() - c.openedAt) / 1000), 's'); this.onClose(c, ip); });
    ws.on('error', () => { /* el cierre se gestiona en 'close' */ });
  }

  private onClose(c: Conn, ip: string): void {
    this.conns.delete(c);
    const n = (this.perIp.get(ip) ?? 1) - 1; if (n <= 0) this.perIp.delete(ip); else this.perIp.set(ip, n);
    const p = c.player;
    if (p && p.conn === c) {
      p.conn = null; p.discAt = Date.now();
      this.dequeue(p);
      if (p.roomCode) { const r = this.rooms.get(p.roomCode); if (r) this.pushRoom(r); }
    }
  }

  /** Latidos nativos de WebSocket: mide la latencia y corta conexiones muertas (Safari suspendido, cambio de red). */
  heartbeat(): void {
    for (const c of this.conns) {
      if (!c.alive) {
        // tolerante: con la CPU de Render Free (≈0,1) o un móvil con red inestable un pong puede tardar; se corta recién tras varios latidos seguidos sin NADA de tráfico
        if (++c.missed >= HEARTBEAT_MISSES) { log.info('latido: se corta la conexión', c.id, 'sin tráfico', c.missed * 5, 's', c.player?.roomCode ? '(en sala)' : ''); c.ws.terminate(); continue; }
      } else c.missed = 0;
      c.alive = false; c.pingSentAt = Date.now();
      try { c.ws.ping(); } catch { /* ya cerrada */ }
    }
  }

  private violation(c: Conn, code: ErrorCode, why = ''): void {
    this.counters.rejected++;
    const now = Date.now();
    if (now - c.lastStrike > 10000) c.strikes = 0;
    c.strikes++; c.lastStrike = now;
    // diagnóstico (sin datos personales): qué se rechazó y con cuánto cupo quedaba, para ver la causa real en los logs
    log.info('violación', c.id, code, 'strike', c.strikes + '/8', 'cupo mensajes', Math.round(c.msgs.tokens), 'cupo tramas', Math.round(c.frames.tokens), 'conectado', Math.round((now - c.openedAt) / 1000) + 's', c.player?.roomCode ? '(en sala)' : '', why ? 'motivo: ' + why : '');
    this.sendConn(c, { t: 'err', code });
    if (c.strikes >= 8) { log.info('cierre 1008 abuse', c.id, 'último motivo', code); c.ws.close(1008, 'abuse'); }
  }

  // ---------------------------------------------------------------- envío
  private sendRaw(ws: WebSocket, m: ServerMsg): void { try { ws.send(JSON.stringify(m)); } catch { /* cerrada */ } }
  private sendConn(c: Conn, m: ServerMsg): void {
    if (c.ws.readyState !== 1) return;
    if (c.ws.bufferedAmount > 256 * 1024 && m.t === 'snap') { this.counters.snapsOmitted++; return; }   // cliente lento: se omiten correcciones, nunca se acumula memoria
    // una difusión envía el MISMO objeto a ambos jugadores: se serializa una sola vez (JSON.stringify es lo más caro del envío)
    const s = m === this.lastMsg ? this.lastStr : (this.lastStr = JSON.stringify(m), this.lastMsg = m, this.lastStr);
    this.counters.bytesOut += s.length; if (m.t === 'snap') this.counters.snapsOut++; c.ws.send(s);
  }
  private lastMsg: ServerMsg | null = null; private lastStr = '';
  send = (p: Player, m: ServerMsg): void => { if (p.conn) this.sendConn(p.conn, m); };

  // ---------------------------------------------------------------- mensajes
  private async onMessage(c: Conn, raw: string): Promise<void> {
    this.counters.msgs++;
    if (!take(c.msgs)) { this.violation(c, 'rate_limited'); return; }
    const m = parseClientMsg(raw);
    if (typeof m === 'string') { this.violation(c, m, whyBad(raw)); return; }
    if (m.t === 'hello') { await this.onHello(c, m); return; }
    if (m.t === 'ping') { this.sendConn(c, { t: 'pong', c: m.c, s: Date.now() }); return; }
    const p = c.player;
    if (!p) { this.violation(c, 'bad_message', `t=${m.t} sin hello previo`); return; }
    switch (m.t) {
      case 'in': this.onInput(c, p, m); return;
      case 'room.create': this.createRoom(p, m.cls, m.arena ?? 'coliseum', m.loadout); return;
      case 'room.join': this.joinRoom(p, m.code, m.cls, m.loadout); return;
      case 'room.set': this.roomSet(p, m); return;
      case 'room.leave': this.leaveRoom(p); return;
      case 'queue.join': await this.joinQueue(p, m.mode, m.cls, m.loadout); return;
      case 'queue.cancel': this.dequeue(p, true); return;
      case 'rematch': this.onRematch(p, m.want); return;
      case 'api': await this.onApi(c, p, m); return;
      case 'invite': await this.onInvite(c, p, m.to); return;
      case 'forfeit': { const r = p.roomCode ? this.rooms.get(p.roomCode) : undefined; if (r?.match && !r.match.ended) r.match.forfeit(r.players.indexOf(p) as 0 | 1); return; }
    }
  }

  private async onHello(c: Conn, m: Extract<ClientMsg, { t: 'hello' }>): Promise<void> {
    c.caps = m.caps ?? 0;
    if (c.player) { this.welcome(c, c.player); return; }   // hello repetido en una conexión ya autenticada: se responde welcome, sin strike
    if (m.v !== PROTOCOL_VERSION) { log.info('cierre 1008 version', m.v); this.sendConn(c, { t: 'err', code: 'bad_version' }); c.ws.close(1008, 'version'); return; }
    // reanudar una sesión (caída de red, Safari suspendido, cambio de Wi-Fi a datos)
    if (m.resume) {
      const old = this.players.get(m.resume);
      if (old) {
        if (old.conn && old.conn !== c) { old.conn.player = null; old.conn.ws.close(4001, 'replaced'); }
        old.conn = c; old.discAt = null; c.player = old; old.pingMs = null;
        this.welcome(c, old);
        const r = old.roomCode ? this.rooms.get(old.roomCode) : undefined;
        if (r) {
          this.pushRoom(r);
          if (r.match && !r.match.ended) { const side = r.players.indexOf(old) as 0 | 1; this.send(old, { t: 'resumed', m: r.match.info(side) }); r.match.peerStateTo(old); r.match.snapshot(undefined, old); }
        }
        return;
      }
      this.sendConn(c, { t: 'err', code: 'resume_failed' });   // el servidor se reinició o la sesión venció: se sigue como nuevo
    }
    let ident: Identity | null = null;
    if (m.token) {
      if (!this.backend.accounts) { this.sendConn(c, { t: 'err', code: 'auth_invalid' }); return; }
      try { ident = await this.backend.verify(m.token); }
      catch { this.sendConn(c, { t: 'err', code: 'auth_unavailable' }); return; }          // Supabase caído: se dice la verdad, no se entra como invitado en silencio
      if (!ident) { this.sendConn(c, { t: 'err', code: 'auth_invalid' }); return; }
      for (const q of this.players.values()) if (q.userId === ident.userId && q.conn) { q.conn.ws.close(4002, 'other session'); }
    }
    if (c.player) return;
    if (c.ws.readyState !== 1) return;
    const guestName = m.name && validName(m.name) ? m.name.trim() : `Invitado-${Math.floor(1000 + Math.random() * 9000)}`;
    const p: Player = {
      id: ident ? 'u_' + ident.userId.slice(0, 8) : 'g_' + rid(5), name: ident ? ident.name : guestName, guest: !ident, userId: ident?.userId ?? null,
      session: rid(24), conn: c, discAt: null, roomCode: null, cls: null, ready: false, loadout: {}, pingMs: null, queue: null, rank: ident?.rank ?? null, points: ident?.points ?? null,
    };
    (p as Player & { owned?: Set<string> | null }).owned = ident?.owned ?? null;
    c.player = p; this.players.set(p.session, p);
    this.welcome(c, p);
  }

  private welcome(c: Conn, p: Player): void {
    this.sendConn(c, { t: 'welcome', v: PROTOCOL_VERSION, id: p.id, name: p.name, guest: p.guest, session: p.session,
      cfg: { snapshotEvery: this.cfg.snapshotEvery, grace: this.cfg.reconnectGraceSec, online: { rooms: true, casual: true, ranked: this.backend.accounts, accounts: this.backend.accounts } } });
  }

  private onInput(c: Conn, p: Player, m: Extract<ClientMsg, { t: 'in' }>): void {
    if (!take(c.frames, m.f.length)) { this.violation(c, 'rate_limited'); return; }
    const r = p.roomCode ? this.rooms.get(p.roomCode) : undefined;
    if (!r?.match || r.match.ended) return;
    const side = r.players.indexOf(p);
    if (side < 0) return;
    r.match.receive(side as 0 | 1, m.f);
  }

  // ---------------------------------------------------------------- cuenta (perfil, tienda, ranking, amigos)
  private async onApi(c: Conn, p: Player, m: Extract<ClientMsg, { t: 'api' }>): Promise<void> {
    const reply = (ok: boolean, code?: ApiError, d?: unknown): void => this.sendConn(c, { t: 'api.r', id: m.id, ok, code, d });
    if (!take(c.api)) { reply(false, 'rate_limited'); return; }
    if (p.guest || !p.userId) { reply(false, 'auth_required'); return; }
    const r = await this.backend.api(p.userId, m.op, m.a);
    if (!r.ok) { reply(false, r.code); return; }
    let d = r.d;
    // efectos en la sesión en vivo
    if (m.op === 'profile.set' && d && typeof (d as { name?: string }).name === 'string') p.name = (d as { name: string }).name;
    if (m.op === 'shop.buy') { const o = (p as Player & { owned?: Set<string> | null }).owned; const id = (d as { item: string }).item; if (o) { o.add(id); const cos = ITEM_BY_ID[id]?.cos; if (cos) o.add(cos); } }
    if (m.op === 'loadout.save') p.loadout = {};
    if (m.op === 'friends' && Array.isArray(d)) d = (d as { user_id: string; show_presence: boolean; status: string }[]).map(f => ({ ...f, presence: f.status === 'accepted' && f.show_presence ? this.presenceOf(f.user_id) : null }));
    reply(true, undefined, d);
  }

  /** Estado en vivo de un jugador (sólo si él permite mostrarlo; el filtro lo aplica quien llama). */
  private presenceOf(userId: string): 'online' | 'room' | 'match' | 'offline' {
    for (const q of this.players.values()) if (q.userId === userId && q.conn) { const r = q.roomCode ? this.rooms.get(q.roomCode) : undefined; return r?.match && !r.match.ended ? 'match' : r ? 'room' : 'online'; }
    return 'offline';
  }

  /** Invitar a un amigo conectado a la sala privada propia. Sólo entre amigos aceptados; el amigo decide si entra. */
  private async onInvite(c: Conn, p: Player, to: string): Promise<void> {
    if (!take(c.api)) { this.sendConn(c, { t: 'err', code: 'rate_limited' }); return; }
    if (p.guest || !p.userId) { this.err(p, 'auth_required'); return; }
    const room = p.roomCode ? this.rooms.get(p.roomCode) : undefined;
    if (!room || room.kind !== 'private' || room.phase === 'playing' || room.players.length >= 2) { this.err(p, 'not_in_room'); return; }
    const fr = await this.backend.api(p.userId, 'friends', {});
    const ok = fr.ok && Array.isArray(fr.d) && (fr.d as { user_id: string; status: string }[]).some(f => f.user_id === to && f.status === 'accepted');
    if (!ok) { this.sendConn(c, { t: 'api.r', id: 0, ok: false, code: 'not_found' }); return; }
    const target = [...this.players.values()].find(q => q.userId === to && q.conn && !q.roomCode);
    if (!target) { this.sendConn(c, { t: 'api.r', id: 0, ok: false, code: 'friend_offline' }); return; }
    this.send(target, { t: 'invited', from: p.name, code: room.code });
    this.sendConn(c, { t: 'api.r', id: 0, ok: true });
  }

  // ---------------------------------------------------------------- salas
  private newCode(): string {
    for (let k = 0; k < 50; k++) {
      let s = ''; const b = randomBytes(CODE_LEN);
      for (let i = 0; i < CODE_LEN; i++) s += CODE_ALPHABET[b[i]! % CODE_ALPHABET.length];
      if (!this.rooms.has(s)) return s;
    }
    throw new Error('sin códigos libres');
  }

  private clean(p: Player, cls: ClassId, l: Loadout | undefined): Loadout {
    return sanitizeLoadout(cls, l, (p as Player & { owned?: Set<string> | null }).owned ?? null, this.cfg.guestCosmetics === 'any');
  }

  private err(p: Player, code: ErrorCode): void { this.send(p, { t: 'err', code }); }

  createRoom(p: Player, cls: ClassId, arena: RoomState['arena'], loadout?: Loadout, kind: Kind = 'private'): Room | null {
    if (p.roomCode) { this.err(p, 'already_in_room'); return null; }
    if (this.rooms.size >= this.cfg.maxRooms) { this.err(p, 'server_full'); return null; }
    p.queue = null; this.queue = this.queue.filter(q => q !== p);
    const room: Room = { code: this.newCode(), kind, arena, phase: 'lobby', host: p.id, players: [p], match: null, rematch: new Set(), touched: Date.now(), createdAt: Date.now() };
    this.rooms.set(room.code, room);
    p.roomCode = room.code; p.cls = cls; p.ready = false; p.loadout = this.clean(p, cls, loadout);
    this.pushRoom(room);
    return room;
  }

  joinRoom(p: Player, code: string, cls: ClassId, loadout?: Loadout): void {
    if (p.roomCode) { this.err(p, 'already_in_room'); return; }
    // contra la adivinación de códigos: 8 intentos fallidos por minuto y jugador, luego se frena
    const now = Date.now(), fails = (p.joinFails = (p.joinFails ?? []).filter(t => now - t < 60000));
    if (fails.length >= 8) { this.err(p, 'rate_limited'); return; }
    if (!/^[A-Z0-9]{4,12}$/.test(code)) { fails.push(now); this.err(p, 'bad_code'); return; }
    const room = this.rooms.get(code);
    if (!room || room.kind !== 'private') { fails.push(now); this.err(p, 'room_not_found'); return; }
    if (room.phase !== 'lobby' && room.match && !room.match.ended) { this.err(p, 'room_started'); return; }
    if (room.players.length >= 2) { this.err(p, 'room_full'); return; }
    p.queue = null; this.queue = this.queue.filter(q => q !== p);
    room.players.push(p); room.touched = Date.now();
    p.roomCode = code; p.cls = cls; p.ready = false; p.loadout = this.clean(p, cls, loadout);
    this.pushRoom(room);
  }

  private roomSet(p: Player, m: Extract<ClientMsg, { t: 'room.set' }>): void {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : undefined;
    if (!room) { this.err(p, 'not_in_room'); return; }
    if (room.match && !room.match.ended) { this.err(p, 'room_started'); return; }
    if (room.kind !== 'private' && room.phase === 'lobby') { /* casual/ranked: la clase ya está elegida */ }
    if (room.phase === 'ended') { room.phase = 'lobby'; room.rematch.clear(); for (const q of room.players) q.ready = false; }
    room.touched = Date.now();
    if (m.cls) { p.cls = m.cls; p.ready = false; p.loadout = this.clean(p, m.cls, m.loadout ?? p.loadout); }
    else if (m.loadout) p.loadout = this.clean(p, p.cls!, m.loadout);
    if (m.arena) { if (room.host !== p.id || room.kind !== 'private') { this.err(p, 'busy'); } else { room.arena = m.arena; for (const q of room.players) q.ready = false; } }
    if (m.ready !== undefined) {
      if (m.ready && !p.cls) { this.err(p, 'not_ready'); return; }
      p.ready = m.ready;
    }
    this.pushRoom(room);
    if (room.players.length === 2 && room.players.every(q => q.ready && q.conn)) this.startMatch(room);
  }

  leaveRoom(p: Player): void {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : undefined;
    p.roomCode = null; p.ready = false;
    if (!room) { this.send(p, { t: 'room', room: null }); return; }
    if (room.match && !room.match.ended) room.match.forfeit(room.players.indexOf(p) as 0 | 1);   // abandono voluntario
    room.players = room.players.filter(q => q !== p);
    room.rematch.delete(p.id);
    this.send(p, { t: 'room', room: null });
    if (room.players.length === 0) { this.dropRoom(room); return; }
    if (room.host === p.id) room.host = room.players[0]!.id;
    if (room.phase === 'ended') { for (const q of room.players) this.send(q, { t: 'rematch', state: 'declined' }); }
    room.phase = room.match && !room.match.ended ? room.phase : 'lobby'; room.match = room.match?.ended ? null : room.match;
    for (const q of room.players) q.ready = false;
    room.touched = Date.now();
    this.pushRoom(room);
  }

  private dropRoom(room: Room): void {
    if (room.match && !room.match.ended) room.match.cancel();
    if (room.match) this.hosts.delete(room.match);
    for (const q of room.players) if (q.roomCode === room.code) q.roomCode = null;
    this.rooms.delete(room.code);
  }

  private publicOf(p: Player): PlayerPublic {
    return { id: p.id, name: p.name, guest: p.guest, cls: p.cls, ready: p.ready, connected: !!p.conn, pingMs: p.pingMs, loadout: p.loadout, rank: p.rank ?? null, points: p.points ?? null };
  }
  roomState(room: Room): RoomState {
    const ttl = Math.max(0, Math.round(((room.phase === 'ended' ? this.cfg.endedRoomTtlSec : this.cfg.roomTtlSec) * 1000 - (Date.now() - room.touched)) / 1000));
    return { code: room.code, kind: room.kind, arena: room.arena, phase: room.phase, host: room.host, players: room.players.map(q => this.publicOf(q)), ttl };
  }
  private pushRoom(room: Room): void { const st = this.roomState(room); for (const q of room.players) this.send(q, { t: 'room', room: st }); }

  // ---------------------------------------------------------------- partidas
  private startMatch(room: Room): void {
    if (this.hosts.size >= this.cfg.maxConcurrentMatches) { for (const q of room.players) { this.err(q, 'match_limit'); q.ready = false; } this.pushRoom(room); return; }
    const [a, b] = room.players as [Player, Player];
    room.phase = 'playing'; room.rematch.clear(); room.touched = Date.now();
    const host = new MatchHost([a, b], room.kind, room.arena, this.cfg, this.send, (h, e) => this.onMatchEnd(room, h, e));
    room.match = host; this.hosts.add(host); this.counters.matches++;
    log.info('match.start', host.id, room.kind, a.cls, b.cls);
    this.send(a, { t: 'match.start', m: host.info(0) });
    this.send(b, { t: 'match.start', m: host.info(1) });
    this.pushRoom(room);
  }

  private onMatchEnd(room: Room, host: MatchHost, e: MatchEnd): void {
    this.hosts.delete(host);
    if (e.reason === 'cancelled') this.counters.matchesCancelled++;
    room.phase = 'ended'; room.touched = Date.now();
    for (const q of room.players) q.ready = false;
    log.info('match.end', host.id, e.reason, e.result.winner);
    const finish = (rewards: MatchEnd['reward'][] | null): void => {
      if (room.kind === 'ranked') room.players.forEach((q, i) => { const d = rewards?.[i]?.points; if (typeof d === 'number') q.points = Math.max(0, (q.points ?? 1000) + d); });
      room.players.forEach((q, i) => this.send(q, { t: 'end', e: { ...e, reward: rewards?.[i] ?? undefined } }));
      this.pushRoom(room);
    };
    if (e.counted && room.kind !== 'private') {
      // sólo partidas contadas con cuentas llegan a la base; si no se confirma, no se inventa ninguna recompensa
      this.backend.saveMatch(e, [room.players[0]!.userId, room.players[1]!.userId], room.kind as 'casual' | 'ranked').then(finish, () => finish(null));
    } else finish(null);
  }

  private onRematch(p: Player, want: boolean): void {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : undefined;
    if (!room || room.phase !== 'ended') { this.err(p, 'not_in_room'); return; }
    const other = room.players.find(q => q !== p);
    if (!want) { room.rematch.delete(p.id); if (other) this.send(other, { t: 'rematch', state: 'declined' }); return; }
    // las clasificatorias vuelven al emparejamiento normal: la revancha directa facilitaría pactar resultados
    if (room.kind === 'ranked' || !other) { this.err(p, 'busy'); return; }
    room.rematch.add(p.id); room.touched = Date.now();
    if (room.rematch.size === 2 && room.players.every(q => q.conn)) { this.startMatch(room); this.send(p, { t: 'rematch', state: 'start' }); this.send(other, { t: 'rematch', state: 'start' }); }
    else { this.send(p, { t: 'rematch', state: 'waiting' }); this.send(other, { t: 'rematch', state: 'asked' }); }
  }

  // ---------------------------------------------------------------- cola casual
  private async joinQueue(p: Player, mode: 'casual' | 'ranked', cls: ClassId, loadout?: Loadout): Promise<void> {
    if (p.roomCode) { this.err(p, 'already_in_room'); return; }
    if (mode === 'ranked' && (p.guest || !p.userId)) { this.err(p, 'auth_required'); return; }
    if (mode === 'ranked' && !this.backend.accounts) { this.err(p, 'queue_unavailable'); return; }
    if (this.queue.includes(p)) return;
    p.queue = { mode, since: Date.now(), cls, loadout: this.clean(p, cls, loadout) };
    this.queue.push(p);
    this.sendQueue(p);
    this.pairQueue();
  }

  dequeue(p: Player, notify = false): void {
    const was = !!p.queue; p.queue = null; this.queue = this.queue.filter(q => q !== p);
    if (notify && was) this.send(p, { t: 'queue', state: 'cancelled', elapsed: 0 });
  }

  private sendQueue(p: Player): void {
    if (!p.queue) return;
    this.send(p, { t: 'queue', state: 'searching', mode: p.queue.mode, elapsed: Math.round((Date.now() - p.queue.since) / 1000), waiting: this.queue.length });
  }

  /** Ventana de rating aceptada según la espera: empieza estrecha y se ensancha (100 + 20 por segundo, tope 1000). */
  private ratingWindow(p: Player, now: number): number { return Math.min(1000, 100 + 20 * Math.floor((now - (p.queue?.since ?? now)) / 1000)); }

  private makeQueuedRoom(kind: 'casual' | 'ranked', a: Player, b: Player): void {
    const room: Room = { code: this.newCode(), kind, arena: (['coliseum', 'ruins', 'sanctuary'] as const)[Math.floor(Math.random() * 3)]!, phase: 'lobby', host: a.id, players: [a, b], match: null, rematch: new Set(), touched: Date.now(), createdAt: Date.now() };
    for (const q of [a, b]) { q.roomCode = room.code; q.cls = q.queue!.cls; q.loadout = q.queue!.loadout; q.ready = true; q.queue = null; }
    this.rooms.set(room.code, room);
    this.startMatch(room);
  }

  /**
   * Casual: por orden de llegada. Clasificatoria: parejas con rating parecido (ventana que se ensancha con la espera) y nunca consigo mismo.
   * El rival es siempre una persona real: nunca se sustituye por un bot.
   */
  pairQueue(now = Date.now()): void {
    this.queue = this.queue.filter(q => q.conn && q.queue);
    const casual = this.queue.filter(q => q.queue!.mode === 'casual');
    while (casual.length >= 2) this.makeQueuedRoom('casual', casual.shift()!, casual.shift()!);
    const ranked = this.queue.filter(q => q.queue?.mode === 'ranked').sort((x, y) => x.queue!.since - y.queue!.since);
    for (const a of ranked) {
      if (!a.queue) continue;
      const b = ranked.find(x => x !== a && x.queue && x.userId !== a.userId && Math.abs((x.points ?? 1000) - (a.points ?? 1000)) <= Math.max(this.ratingWindow(a, now), this.ratingWindow(x, now)));
      if (b) this.makeQueuedRoom('ranked', a, b);
    }
    this.queue = this.queue.filter(q => q.queue);
  }

  // ---------------------------------------------------------------- mantenimiento
  sweep(now = Date.now()): void {
    for (const room of [...this.rooms.values()]) {
      const ttl = (room.phase === 'ended' ? this.cfg.endedRoomTtlSec : this.cfg.roomTtlSec) * 1000;
      const live = room.match && !room.match.ended;
      if (!live && now - room.touched > ttl) {
        for (const q of room.players) this.send(q, { t: 'err', code: 'room_expired' });
        for (const q of room.players) this.send(q, { t: 'room', room: null });
        this.dropRoom(room); continue;
      }
      if (!live) {   // jugadores desconectados en la sala de espera: 30 s de gracia
        for (const q of [...room.players]) if (!q.conn && q.discAt && now - q.discAt > 30000) { this.leaveRoom(q); }
      }
    }
    for (const [k, p] of this.players) {
      if (!p.conn && p.discAt && now - p.discAt > Math.max(60000, this.cfg.reconnectGraceSec * 1000 + 5000) && !p.roomCode) this.players.delete(k);
    }
    this.pairQueue(now);
    for (const q of this.queue) this.sendQueue(q);
  }

  stats(): { conns: number; players: number; rooms: number; matches: number; queue: number } {
    return { conns: this.conns.size, players: this.players.size, rooms: this.rooms.size, matches: this.hosts.size, queue: this.queue.length };
  }

  /** Cierre ordenado: las partidas en curso se cancelan SIN ganador ni recompensas (nunca derrotas injustas). */
  shutdown(): void {
    this.closing = true;
    for (const h of [...this.hosts]) h.cancel();
    for (const c of this.conns) { try { c.ws.close(1001, 'shutdown'); } catch { /* */ } }
  }
}
