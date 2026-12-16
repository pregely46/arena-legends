import { FIGHTER_IDS } from '../sim/config';
import type { ClassId } from '../meta/profile';
import { ECON } from './config';
import type { ShopState } from './state';
import { defaultLook } from './state';
import type { EquipSlot, Item } from './types';

/**
 * Reglas económicas puras. Cada función modifica el estado recibido y devuelve el resultado; el servicio (service.ts) las llama
 * sobre una copia y sólo conserva el cambio si se pudo guardar (nunca se pierden monedas sin recibir el objeto).
 */
const push = <T>(a: T[], v: T, max: number): void => { a.push(v); if (a.length > max) a.splice(0, a.length - max); };

/** Concede una recompensa UNA sola vez (por id). Devuelve true si se entregó ahora. Nunca deja saldos negativos. */
export function grant(s: ShopState, id: string, coins: number, gems: number, reason: string, now = Date.now(), item?: string): boolean {
  if (s.claimed.includes(id)) return false;
  coins = Math.max(0, Math.floor(coins)); gems = Math.max(0, Math.floor(gems));
  push(s.claimed, id, ECON.claimedMax);
  if (coins === 0 && gems === 0 && !item) return true;
  s.coins += coins; s.gems += gems;
  push(s.tx, { id, t: now, kind: 'earn', reason, coins, gems, ...(item ? { item } : {}) }, ECON.historyMax);
  return true;
}
/** Regalo inicial (una sola vez; también para quien viene de v0.6). */
export function grantStarter(s: ShopState, now = Date.now()): boolean {
  if (s.starterDone) return false;
  s.starterDone = true; grant(s, 'starter', ECON.starter.coins, ECON.starter.gems, 'starter', now); return true;
}

export type BuyError = 'unknown' | 'unavailable' | 'notForSale' | 'owned' | 'funds' | 'duplicate';
export type BuyResult = { ok: true; item: string; coins: number; gems: number } | { ok: false; error: BuyError; missing?: number; currency?: 'coins' | 'gems' };

/** El aspecto original de cada clase es de todos desde el principio (nunca se compra ni se pierde). */
const isClassic = (id: string): boolean => FIGHTER_IDS.some(c => defaultLook(c) === id);
export const owns = (s: ShopState, id: string): boolean => s.owned.includes(id) || isClassic(id);

/** Compra de un objeto permanente: valida todo antes de tocar nada, descuenta y lo añade al inventario en un solo paso. */
export function purchase(s: ShopState, item: Item | undefined, opId: string, now = Date.now()): BuyResult {
  if (!item) return { ok: false, error: 'unknown' };
  if (s.ops.includes(opId)) return { ok: false, error: 'duplicate' };
  if (!item.available) return { ok: false, error: 'unavailable' };
  if (item.acquire.how !== 'shop') return { ok: false, error: 'notForSale' };
  if (owns(s, item.id)) return { ok: false, error: 'owned' };
  const { currency, price } = item.acquire;
  const have = currency === 'coins' ? s.coins : s.gems;
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: 'unknown' };
  if (have < price) return { ok: false, error: 'funds', missing: price - have, currency };
  if (currency === 'coins') s.coins -= price; else s.gems -= price;
  s.owned.push(item.id);
  push(s.ops, opId, ECON.opsMax);
  push(s.tx, { id: opId, t: now, kind: 'spend', reason: 'purchase', coins: currency === 'coins' ? -price : 0, gems: currency === 'gems' ? -price : 0, item: item.id }, ECON.historyMax);
  return { ok: true, item: item.id, coins: currency === 'coins' ? price : 0, gems: currency === 'gems' ? price : 0 };
}
/** Entrega un objeto de recompensa (progresión) sin coste: queda en el inventario aunque luego baje el rango. */
export function awardItem(s: ShopState, item: Item, now = Date.now()): boolean {
  if (owns(s, item.id)) return false;
  s.owned.push(item.id);
  push(s.tx, { id: `item:${item.id}`, t: now, kind: 'grant', reason: 'reward', coins: 0, gems: 0, item: item.id }, ECON.historyMax);
  push(s.claimed, `item:${item.id}`, ECON.claimedMax);
  return true;
}

// ------------------------------------------------------------------ equipamiento
export type EquipError = 'notOwned' | 'wrongClass' | 'unknown' | 'badSlot';
/** ¿Puede ese objeto ocuparse en esa casilla de esa clase? (compatibilidad, no posesión) */
export function fitsSlot(item: Item | undefined, cls: ClassId, slot: EquipSlot): boolean {
  if (!item || item.cls && item.cls !== cls) return false;
  return (item.category === 'appearance' ? 'look' : item.slot) === slot;
}
export function equipItem(s: ShopState, item: Item | undefined, cls: ClassId): { ok: true } | { ok: false; error: EquipError } {
  if (!item) return { ok: false, error: 'unknown' };
  const slot: EquipSlot | undefined = item.category === 'appearance' ? 'look' : item.slot;
  if (!slot) return { ok: false, error: 'badSlot' };
  if (item.cls && item.cls !== cls) return { ok: false, error: 'wrongClass' };
  if (!owns(s, item.id) && item.id !== defaultLook(cls)) return { ok: false, error: 'notOwned' };
  s.equip[cls][slot] = item.id;
  return { ok: true };
}
export function unequipSlot(s: ShopState, cls: ClassId, slot: EquipSlot): void {
  if (slot === 'look') s.equip[cls].look = defaultLook(cls); else delete s.equip[cls][slot];
}
/** Vuelve a la apariencia original de la clase (sin armas ni accesorios cosméticos). */
export function restoreClass(s: ShopState, cls: ClassId): void { s.equip[cls] = { look: defaultLook(cls) }; }
