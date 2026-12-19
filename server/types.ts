import type WebSocket from 'ws';
import type { ClassId } from '../src/sim/config';
import type { Loadout, ServerMsg } from '../src/net/protocol';

export interface Bucket { tokens: number; last: number; cap: number; rate: number }
export const bucket = (rate: number, cap = rate): Bucket => ({ tokens: cap, last: Date.now(), cap, rate });
/** Cubo de fichas: true si todavía hay cupo. */
export function take(b: Bucket, n = 1, now = Date.now()): boolean {
  b.tokens = Math.min(b.cap, b.tokens + ((now - b.last) / 1000) * b.rate); b.last = now;
  if (b.tokens < n) return false;
  b.tokens -= n; return true;
}

export interface Conn {
  id: string; ws: WebSocket; ip: string; player: Player | null; alive: boolean; missed: number; pingSentAt: number;
  /** capacidades que declaró el cliente en el hello (bit 0: estado compacto) */ caps: number;
  msgs: Bucket; frames: Bucket; api: Bucket; strikes: number; lastStrike: number; openedAt: number;
}

export interface Player {
  id: string; name: string; guest: boolean; userId: string | null; session: string;
  conn: Conn | null; discAt: number | null;
  roomCode: string | null; cls: ClassId | null; ready: boolean; loadout: Loadout; pingMs: number | null;
  queue: { mode: 'casual' | 'ranked'; since: number; cls: ClassId; loadout: Loadout } | null;
  rank?: string | null; points?: number | null;
  /** Marcas de tiempo de intentos fallidos de unirse a una sala (freno contra adivinar códigos). */
  joinFails?: number[];
}

export type Send = (p: Player, m: ServerMsg) => void;
