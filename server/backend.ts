/**
 * Fuente de identidad y de datos persistentes. Interfaz única: hoy hay invitados (sin base de datos); la implementación de
 * Supabase (cuentas, inventario verificado, resultados) se conecta aquí sin tocar las salas ni la simulación.
 */
import type { ClassId } from '../src/sim/config';
import type { ApiError, ApiOp, Loadout, MatchEnd } from '../src/net/protocol';
import { LOADOUT_KEYS } from '../src/net/protocol';
import { ITEM_BY_ID, itemFits } from '../src/shop/catalog';
import { COS_BY_ID, DEFAULTS } from '../src/meta/cosmetics';
import type { EquipSlot } from '../src/shop/types';

export interface Identity { userId: string; name: string; rank?: string | null; points?: number | null; owned: Set<string> | null }

export type ApiResult = { ok: true; d?: unknown } | { ok: false; code: ApiError };

export interface Backend {
  readonly accounts: boolean;
  /** Verifica un token de sesión con el proveedor oficial. null = inválido. Nunca confía en datos del cliente. */
  verify(token: string): Promise<Identity | null>;
  /** Guarda el resultado de una partida contada. Devuelve la recompensa CONFIRMADA o null si no se pudo guardar. */
  saveMatch(end: MatchEnd, ids: [string | null, string | null], kind: 'casual' | 'ranked'): Promise<MatchEnd['reward'][] | null>;
  /** Operaciones de cuenta (perfil, tienda, ranking, amigos) de un usuario ya verificado. Nunca lanza: los fallos son 'unavailable'. */
  api(userId: string, op: ApiOp, a: Record<string, unknown>): Promise<ApiResult>;
}

export class GuestBackend implements Backend {
  readonly accounts = false;
  async verify(): Promise<Identity | null> { return null; }
  async saveMatch(): Promise<null> { return null; }
  async api(): Promise<ApiResult> { return { ok: false, code: 'auth_required' }; }
}

const EQUIP: EquipSlot[] = ['look', 'weapon', 'offhand', 'cape', 'back'];
const KIND: Record<string, string> = { ring: 'ring', avatar: 'avatar', frame: 'frame', title: 'title' };

/**
 * Normaliza los cosméticos de un jugador: sólo quedan ids que existen, caben en su clase y que realmente posee
 * (cuentas: inventario verificado; invitados: sólo lo básico, salvo GUEST_COSMETICS=any para pruebas visuales).
 * Los cosméticos son sólo visuales: aquí no hay nada que toque las estadísticas.
 */
export function sanitizeLoadout(cls: ClassId, l: Loadout | undefined, owned: Set<string> | null, guestAny: boolean): Loadout {
  const out: Loadout = {};
  if (!l) return out;
  for (const k of LOADOUT_KEYS) {
    const id = l[k]; if (!id) continue;
    if ((EQUIP as string[]).includes(k)) {
      const classic = id === `look_${cls}_classic`;
      const it = ITEM_BY_ID[id];
      if (!classic && !(it && itemFits(id, cls as never, k))) continue;
      const ok = classic || (owned ? owned.has(id) : (guestAny || it?.acquire.how === 'starter'));
      if (ok) out[k] = id;
    } else {
      const c = COS_BY_ID[id];
      if (!c || c.kind !== KIND[k]) continue;
      const ok = id === (DEFAULTS as Record<string, string>)[c.kind] || (owned ? owned.has(id) : guestAny);
      if (ok) out[k] = id;
    }
  }
  return out;
}
