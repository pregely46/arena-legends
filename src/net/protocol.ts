/**
 * Protocolo de red de ARENA LEGENDS (v0.8). Código compartido por el cliente y el servidor: sin Phaser ni DOM.
 * Mensajes JSON de texto por WebSocket. Los errores viajan como CÓDIGOS ESTABLES (`ErrorCode`) que el cliente traduce.
 */
import { ArenaId, ARENA_IDS, ClassId, FIGHTER_IDS, SLOTS } from '../sim/config';
import { Input, MatchResult, MatchSnapshot, emptyInput } from '../sim/match';

export const PROTOCOL_VERSION = 1;

/** Frecuencias: la simulación es fija (60 Hz); las entradas viajan en lotes y el estado se corrige a ritmo menor. */
export const NET = {
  simHz: 60,
  /** Cada cuántos pasos el servidor envía una corrección de estado (4 → 15 por segundo). */
  snapshotEvery: 4,
  /** Cada cuántos pasos locales el cliente envía su lote de entradas. */
  inputBatch: 2,
  /** Máximo de mensajes por segundo y de tramas de entrada por segundo aceptadas de un cliente. */
  maxMsgPerSec: 90,
  maxFramesPerSec: 80,
  /** Ráfaga tolerada (fichas del cubo): un móvil que se queda sin red 5–8 s entrega de golpe todo lo que tenía en cola; la tasa sostenida NO cambia. */
  burstMsgs: 450,
  burstFrames: 640,
  /** Tope de una trama de entrada en cola y tamaño máximo de un mensaje (bytes). */
  maxQueue: 24,
  maxMsgBytes: 4096,
} as const;

export type ErrorCode =
  | 'bad_message' | 'bad_version' | 'rate_limited' | 'server_full' | 'too_many_connections' | 'origin_not_allowed'
  | 'not_in_room' | 'room_not_found' | 'room_full' | 'room_expired' | 'room_started' | 'already_in_room' | 'bad_code'
  | 'bad_class' | 'bad_arena' | 'bad_name' | 'bad_cosmetics' | 'not_ready' | 'busy' | 'auth_required' | 'auth_invalid'
  | 'match_limit' | 'queue_unavailable' | 'resume_failed' | 'maintenance' | 'internal' | 'auth_unavailable';

export const ERROR_CODES: ErrorCode[] = ['bad_message', 'bad_version', 'rate_limited', 'server_full', 'too_many_connections', 'origin_not_allowed', 'not_in_room', 'room_not_found', 'room_full', 'room_expired', 'room_started', 'already_in_room', 'bad_code', 'bad_class', 'bad_arena', 'bad_name', 'bad_cosmetics', 'not_ready', 'busy', 'auth_required', 'auth_invalid', 'match_limit', 'queue_unavailable', 'resume_failed', 'maintenance', 'internal', 'auth_unavailable'];

/** Cosméticos elegidos (ids del catálogo compartido). Nunca modifican estadísticas. */
/** Piezas visuales (casillas de equipamiento de la tienda v0.7) + identidad (anillo de equipo, avatar, marco, título). */
export interface Loadout { look?: string; weapon?: string; offhand?: string; cape?: string; back?: string; ring?: string; avatar?: string; frame?: string; title?: string }
export const LOADOUT_KEYS: (keyof Loadout)[] = ['look', 'weapon', 'offhand', 'cape', 'back', 'ring', 'avatar', 'frame', 'title'];

export interface PlayerPublic {
  id: string; name: string; guest: boolean; cls: ClassId | null; ready: boolean; connected: boolean; pingMs: number | null;
  loadout: Loadout; rank?: string | null; points?: number | null;
}

export interface RoomState {
  code: string; kind: 'private' | 'casual' | 'ranked'; arena: ArenaId; phase: 'lobby' | 'playing' | 'ended'; host: string;
  players: PlayerPublic[]; /** segundos hasta que la sala vacía expire */ ttl: number;
}

export type ClientMsg =
  | { t: 'hello'; v: number; name?: string; token?: string; resume?: string; lang?: string; /** capacidades del cliente: bit 0 = entiende el estado compacto, bit 1 = acepta `pin` (entrada del rival al instante) */ caps?: number }
  | { t: 'ping'; c: number }
  | { t: 'room.create'; cls: ClassId; arena?: ArenaId; loadout?: Loadout }
  | { t: 'room.join'; code: string; cls: ClassId; loadout?: Loadout }
  | { t: 'room.set'; cls?: ClassId; arena?: ArenaId; ready?: boolean; loadout?: Loadout }
  | { t: 'room.leave' }
  | { t: 'queue.join'; mode: 'casual' | 'ranked'; cls: ClassId; loadout?: Loadout }
  | { t: 'queue.cancel' }
  | { t: 'in'; f: InputFrame[] }
  | { t: 'rematch'; want: boolean }
  | { t: 'forfeit' }
  | { t: 'api'; id: number; op: ApiOp; a: Record<string, unknown> }
  | { t: 'invite'; to: string };

/** Operaciones de cuenta (perfil, tienda, ranking, amigos). Todas las decide el SERVIDOR; el cliente sólo pide. */
export type ApiOp = 'account' | 'profile.set' | 'welcome.claim' | 'shop.buy' | 'loadout.save' | 'lb' | 'history' | 'friends' | 'friend.search' | 'friend.add' | 'friend.respond';
export const API_OPS: ApiOp[] = ['account', 'profile.set', 'welcome.claim', 'shop.buy', 'loadout.save', 'lb', 'history', 'friends', 'friend.search', 'friend.add', 'friend.respond'];
/** Códigos de error de las operaciones de cuenta (traducidos en el cliente como err.<código>). */
export type ApiError = 'unavailable' | 'auth_required' | 'bad_request' | 'bad_name' | 'reserved_name' | 'name_taken' | 'bad_country' | 'insufficient_funds' | 'already_owned'
  | 'not_for_sale' | 'unknown_item' | 'already_claimed' | 'bad_scope' | 'bad_class' | 'self' | 'not_found' | 'already_friends' | 'already_requested' | 'requests_closed' | 'too_many' | 'rate_limited' | 'friend_offline' | 'bad_message';

export interface MatchStartInfo {
  id: string; side: 0 | 1; arena: ArenaId; kind: RoomState['kind'];
  players: [{ name: string; cls: ClassId; loadout: Loadout; id: string }, { name: string; cls: ClassId; loadout: Loadout; id: string }];
  /** Segundos de gracia para reconectar y tope de pausa por desconexión (informativo para la interfaz). */
  grace: number;
}

export interface MatchEnd {
  id: string; result: MatchResult; time: number;
  players: [{ name: string; cls: ClassId; damageDealt: number; damageTaken: number; hpFrac: number }, { name: string; cls: ClassId; damageDealt: number; damageTaken: number; hpFrac: number }];
  stats: [Record<string, number>, Record<string, number>];
  reason: 'finished' | 'forfeit' | 'disconnect' | 'cancelled';
  /** true si el resultado cuenta para clasificación/recompensas (nunca en privadas). */
  counted: boolean;
  /** Recompensas confirmadas por el servidor (sólo con cuenta). Ausente si no hay cuenta o la base no confirmó. */
  reward?: { points?: number; xp?: number; coins?: number; saved: boolean };
}

export type ServerMsg =
  | { t: 'welcome'; v: number; id: string; name: string; guest: boolean; session: string; cfg: { snapshotEvery: number; grace: number; online: { rooms: boolean; casual: boolean; ranked: boolean; accounts: boolean } } }
  | { t: 'err'; code: ErrorCode; ref?: string }
  | { t: 'pong'; c: number; s: number }
  | { t: 'room'; room: RoomState | null }
  | { t: 'queue'; state: 'searching' | 'cancelled'; elapsed: number; mode?: 'casual' | 'ranked'; waiting?: number }
  | { t: 'match.start'; m: MatchStartInfo }
  | { t: 'snap'; k: number; ack: [number, number]; last: [InputFrame | null, InputFrame | null]; st: MatchSnapshot; pausedFor?: number; /** 1 = `st.f` viene compacto (ver snapshot.ts) */ c?: 1 }
  | { t: 'peer'; status: 'dc' | 'back'; side: 0 | 1; left?: number }
  /** v0.8.5 (caps bit 1): la última entrada del RIVAL apenas cambió de dirección/acción, sin esperar al próximo estado */
  | { t: 'pin'; f: InputFrame }
  | { t: 'end'; e: MatchEnd }
  | { t: 'rematch'; state: 'asked' | 'waiting' | 'declined' | 'start' }
  | { t: 'resumed'; m: MatchStartInfo }
  | { t: 'api.r'; id: number; ok: boolean; code?: ApiError; d?: unknown }
  | { t: 'invited'; from: string; code: string };

/** Trama de entrada: [seq, mx, my, banderas, pulsaciones(máscara), ax, ay]. banderas: 1 libre · 2 fijar objetivo · 4 ataque básico. */
export type InputFrame = [number, number, number, number, number, number, number];

/** El protocolo (y la simulación en línea) sólo admite movimiento de 8 direcciones: el stick analógico táctil (p. ej. 0,7) se cuantiza. */
export const quant = (v: number): number => (Number.isFinite(v) ? (v >= 0.4 ? 1 : v <= -0.4 ? -1 : 0) : 0);
/** Histéresis del stick táctil: una dirección ya activa se mantiene hasta que la lectura baja de `off`, así un dedo que tiembla sobre el umbral no alterna entre direcciones vecinas (el protocolo sigue siendo de 8 direcciones: sólo cambia CUÁNDO se cruza el límite). `on` es el umbral de siempre. */
export const STICK = { on: 0.4, off: 0.28 };
export const quantH = (v: number, prev: number): number => (prev !== 0 && Number.isFinite(v) && Math.sign(v) === prev && Math.abs(v) >= STICK.off ? prev : quant(v));
export function packInput(seq: number, i: Input, prev?: InputFrame | null): InputFrame {
  let press = 0;
  SLOTS.forEach((s, k) => { if (i.press[s]) press |= 1 << k; });
  return [seq, prev ? quantH(i.mx, prev[1]) : quant(i.mx), prev ? quantH(i.my, prev[2]) : quant(i.my), (i.free ? 1 : 0) | (i.lockToggle ? 2 : 0) | (i.basic ? 4 : 0), press, Math.round(Number.isFinite(i.ax) ? i.ax : 0), Math.round(Number.isFinite(i.ay) ? i.ay : 0)];
}
export function unpackInput(f: InputFrame): Input {
  const i = emptyInput();
  i.mx = f[1]; i.my = f[2]; i.free = (f[3] & 1) !== 0; i.lockToggle = (f[3] & 2) !== 0; i.basic = (f[3] & 4) !== 0; i.ax = f[5]; i.ay = f[6];
  SLOTS.forEach((s, k) => { if (f[4] & (1 << k)) i.press[s] = true; });
  return i;
}
/** Entrada «mantenida» para predecir al rival: se conserva el movimiento y la mira, se descartan las pulsaciones. */
export function heldOf(f: InputFrame | null): Input {
  if (!f) return emptyInput();
  const i = unpackInput(f); i.press = {}; i.lockToggle = false; return i;
}

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,15}$/u;
/** Nombres reservados (administración) que ningún jugador puede usar. */
const RESERVED = /^(admin|administrator|root|system|moderator|mod|staff|support|soporte|arenalegends|arena legends|server|servidor|null|undefined|anonymous)$/i;
const BAD = /(nazi|hitler|puta|mierda|fuck|shit|nigg|cunt|pendej|cabron|pija|verga)/i;
export function validName(n: unknown): n is string {
  return typeof n === 'string' && NAME_RE.test(n.trim()) && !RESERVED.test(n.trim()) && !BAD.test(n.replace(/[ _.\-]/g, ''));
}
export const validClass = (c: unknown): c is ClassId => typeof c === 'string' && (FIGHTER_IDS as string[]).includes(c);
export const validArena = (a: unknown): a is ArenaId => typeof a === 'string' && (ARENA_IDS as string[]).includes(a);
/** Alfabeto sin caracteres ambiguos (0/O, 1/I/L): fácil de dictar por WhatsApp. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 6;
export const normalizeCode = (c: string): string => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
export const validCode = (c: unknown): c is string => typeof c === 'string' && new RegExp(`^[${CODE_ALPHABET}]{${CODE_LEN}}$`).test(c);

export function validLoadout(l: unknown): l is Loadout {
  if (l === undefined) return true;
  if (!l || typeof l !== 'object' || Array.isArray(l)) return false;
  for (const [k, v] of Object.entries(l as Record<string, unknown>)) {
    if (!(LOADOUT_KEYS as string[]).includes(k)) return false;
    if (typeof v !== 'string' || !/^[a-z0-9_]{1,40}$/.test(v)) return false;
  }
  return true;
}

export function validFrame(f: unknown): f is InputFrame {
  if (!Array.isArray(f) || f.length !== 7) return false;
  const [seq, mx, my, fl, pr, ax, ay] = f as unknown[];
  return isInt(seq, 1, 1e9) && isInt(mx, -1, 1) && isInt(my, -1, 1) && isInt(fl, 0, 7) && isInt(pr, 0, (1 << SLOTS.length) - 1)
    && typeof ax === 'number' && typeof ay === 'number' && Math.abs(ax) <= 4000 && Math.abs(ay) <= 4000 && Number.isFinite(ax) && Number.isFinite(ay);
}

/** Sólo para el log del servidor: por qué `parseClientMsg` rechazó el mensaje (tipo, largo y primer campo inválido). Nunca incluye el contenido. */
export function whyBad(raw: string): string {
  const head = `largo ${raw.length}`;
  if (raw.length > NET.maxMsgBytes) return `${head}: excede ${NET.maxMsgBytes} bytes`;
  let o: Record<string, unknown>;
  try { const m = JSON.parse(raw) as unknown; if (!m || typeof m !== 'object' || Array.isArray(m)) return `${head}: no es un objeto`; o = m as Record<string, unknown>; } catch { return `${head}: JSON inválido`; }
  const t = typeof o.t === 'string' ? o.t.slice(0, 16) : typeof o.t;
  if (o.t === 'in') {
    if (!Array.isArray(o.f)) return `t=in ${head}: f no es lista`;
    if (o.f.length < 1 || o.f.length > 12) return `t=in ${head}: ${o.f.length} tramas (1–12)`;
    const names = ['seq', 'mx', 'my', 'flags', 'press', 'ax', 'ay'];
    for (let k = 0; k < o.f.length; k++) {
      const f = o.f[k] as unknown;
      if (validFrame(f)) continue;
      if (!Array.isArray(f) || f.length !== 7) return `t=in ${head}: trama ${k} sin 7 campos`;
      for (let j = 0; j < 7; j++) { const probe = f.slice(); const ok = validFrame(probe.map((v: unknown, q: number) => (q === j ? v : [1, 0, 0, 0, 0, 0, 0][q]))); if (!ok) return `t=in ${head}: trama ${k} campo ${names[j]} inválido (${typeof f[j] === 'number' ? 'valor ' + Math.round(Number(f[j]) * 100) / 100 : typeof f[j]})`; }
      return `t=in ${head}: trama ${k} inválida`;
    }
  }
  return `t=${t} ${head}`;
}

/** Valida un mensaje del cliente. Devuelve el mensaje o un código de error estable. Nunca lanza. */
export function parseClientMsg(raw: string): ClientMsg | ErrorCode {
  if (raw.length > NET.maxMsgBytes) return 'bad_message';
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return 'bad_message'; }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'bad_message';
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'hello':
      if (!isInt(o.v, 0, 1000)) return 'bad_message';
      if (o.name !== undefined && typeof o.name !== 'string') return 'bad_message';
      if (o.token !== undefined && (typeof o.token !== 'string' || o.token.length > 3000)) return 'bad_message';
      if (o.resume !== undefined && (typeof o.resume !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(o.resume))) return 'bad_message';
      if (o.caps !== undefined && !isInt(o.caps, 0, 255)) return 'bad_message';
      return { t: 'hello', v: o.v as number, name: o.name as string | undefined, token: o.token as string | undefined, resume: o.resume as string | undefined, lang: typeof o.lang === 'string' ? o.lang.slice(0, 8) : undefined, caps: o.caps as number | undefined };
    case 'ping': return isInt(o.c, 0, 2 ** 31) ? { t: 'ping', c: o.c } : 'bad_message';
    case 'room.create':
      if (!validClass(o.cls)) return 'bad_class';
      if (o.arena !== undefined && !validArena(o.arena)) return 'bad_arena';
      if (!validLoadout(o.loadout)) return 'bad_cosmetics';
      return { t: 'room.create', cls: o.cls, arena: o.arena as ArenaId | undefined, loadout: o.loadout as Loadout | undefined };
    case 'room.join':
      if (typeof o.code !== 'string') return 'bad_code';
      if (!validClass(o.cls)) return 'bad_class';
      if (!validLoadout(o.loadout)) return 'bad_cosmetics';
      return { t: 'room.join', code: normalizeCode(o.code), cls: o.cls, loadout: o.loadout as Loadout | undefined };
    case 'room.set':
      if (o.cls !== undefined && !validClass(o.cls)) return 'bad_class';
      if (o.arena !== undefined && !validArena(o.arena)) return 'bad_arena';
      if (o.ready !== undefined && typeof o.ready !== 'boolean') return 'bad_message';
      if (!validLoadout(o.loadout)) return 'bad_cosmetics';
      return { t: 'room.set', cls: o.cls as ClassId | undefined, arena: o.arena as ArenaId | undefined, ready: o.ready as boolean | undefined, loadout: o.loadout as Loadout | undefined };
    case 'room.leave': return { t: 'room.leave' };
    case 'queue.join':
      if (o.mode !== 'casual' && o.mode !== 'ranked') return 'bad_message';
      if (!validClass(o.cls)) return 'bad_class';
      if (!validLoadout(o.loadout)) return 'bad_cosmetics';
      return { t: 'queue.join', mode: o.mode, cls: o.cls, loadout: o.loadout as Loadout | undefined };
    case 'queue.cancel': return { t: 'queue.cancel' };
    case 'in':
      if (!Array.isArray(o.f) || o.f.length < 1 || o.f.length > 12) return 'bad_message';
      for (const f of o.f) if (!validFrame(f)) return 'bad_message';
      return { t: 'in', f: o.f as InputFrame[] };
    case 'rematch': return typeof o.want === 'boolean' ? { t: 'rematch', want: o.want } : 'bad_message';
    case 'forfeit': return { t: 'forfeit' };
    case 'api': {
      if (!isInt(o.id, 0, 2 ** 31) || typeof o.op !== 'string' || !(API_OPS as string[]).includes(o.op)) return 'bad_message';
      const a = o.a === undefined ? {} : o.a;
      if (!a || typeof a !== 'object' || Array.isArray(a)) return 'bad_message';
      for (const v of Object.values(a as Record<string, unknown>)) if (v !== null && typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean' && (typeof v !== 'object' || JSON.stringify(v).length > 600)) return 'bad_message';
      return { t: 'api', id: o.id as number, op: o.op as ApiOp, a: a as Record<string, unknown> };
    }
    case 'invite': return typeof o.to === 'string' && /^[0-9a-f-]{36}$/.test(o.to) ? { t: 'invite', to: o.to } : 'bad_message';
    default: return 'bad_message';
  }
}
