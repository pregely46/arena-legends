import { FIGHTER_IDS } from '../sim/config';
import { ClassId, KV, readJson, writeJson } from '../meta/profile';
import { ECON } from './config';
import { EQUIP_SLOTS, EquipSlot, Tx } from './types';

/**
 * Estado local de la tienda (v0.7): monedas, gemas, inventario, equipamiento por clase, recompensas ya entregadas y registro de
 * operaciones. Se guarda en su propia clave (`arenaLegends.shop.v1`): la progresión de v0.6 no se toca ni se migra (no se pierde nada).
 * AVISO: el almacenamiento local se puede editar. Esto NO es una economía segura; sirve para personalizar offline y está pensado para
 * que un servidor lo sustituya más adelante (ver service.ts). No debe usarse para dinero real tal como está.
 */
export type ClassEquip = Partial<Record<EquipSlot, string>> & { look: string };
export interface ShopState {
  v: 1;
  coins: number; gems: number;
  /** Objetos permanentes poseídos (ids del catálogo). */
  owned: string[];
  equip: Record<ClassId, ClassEquip>;
  /** Recompensas ya entregadas (ids deterministas: «match:<id>», «level:5», «ach:<id>», «item:<id>»…): impiden cobrar dos veces. */
  claimed: string[];
  /** Registro de movimientos (los más recientes) y de operaciones de compra procesadas (idempotencia). */
  tx: Tx[]; ops: string[];
  /** Objetos ya vistos (aviso «nuevo») y preferencias de presentación. */
  seen: string[];
  prefs: { favorite: ClassId | ''; banner: string };
  /** El regalo inicial ya se entregó. */
  starterDone: boolean;
  created: number;
}
export const SHOP_KEY = 'arenaLegends.shop.v1';

export const defaultLook = (c: ClassId): string => `look_${c}_classic`;
export function newShop(now = Date.now()): ShopState {
  return {
    v: 1, coins: 0, gems: 0, owned: [], equip: Object.fromEntries(FIGHTER_IDS.map(c => [c, { look: defaultLook(c) }])) as Record<ClassId, ClassEquip>,
    claimed: [], tx: [], ops: [], seen: [], prefs: { favorite: '', banner: '' }, starterDone: false, created: now,
  };
}

const num = (v: unknown, hi = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0);
const strs = (a: unknown, max: number, len = 60): string[] => (Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= len).slice(-max) : []);

/**
 * Valida el estado leído (nunca fiarse del almacenamiento): números finitos y no negativos, ids como cadenas, sin duplicados.
 * `known(id)` dice si un objeto existe en el catálogo actual; los desconocidos se descartan. El equipamiento sólo admite objetos
 * poseídos y compatibles (si no, vuelve a la apariencia clásica).
 */
export function sanitizeShop(raw: unknown, known: (id: string) => boolean, fits: (id: string, cls: ClassId, slot: EquipSlot) => boolean, now = Date.now()): ShopState {
  const s = newShop(now);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return s;
  s.coins = num(r.coins); s.gems = num(r.gems, 1e6);
  s.owned = [...new Set(strs(r.owned, 2000))].filter(known);
  s.claimed = [...new Set(strs(r.claimed, ECON.claimedMax))];
  s.ops = strs(r.ops, ECON.opsMax);
  s.seen = [...new Set(strs(r.seen, 2000))].filter(known);
  s.starterDone = r.starterDone === true;
  s.created = typeof r.created === 'number' && Number.isFinite(r.created) ? r.created : now;
  if (Array.isArray(r.tx)) {
    for (const t of r.tx.slice(-ECON.historyMax)) {
      if (!t || typeof t !== 'object') continue; const x = t as Record<string, unknown>;
      if (typeof x.id !== 'string' || typeof x.reason !== 'string' || !['earn', 'spend', 'grant'].includes(x.kind as string)) continue;
      const tx: Tx = { id: x.id.slice(0, 60), t: num(x.t, 4e12), kind: x.kind as Tx['kind'], reason: x.reason.slice(0, 40), coins: typeof x.coins === 'number' && Number.isFinite(x.coins) ? Math.trunc(x.coins) : 0, gems: typeof x.gems === 'number' && Number.isFinite(x.gems) ? Math.trunc(x.gems) : 0 };
      if (typeof x.item === 'string') tx.item = x.item.slice(0, 60);
      s.tx.push(tx);
    }
  }
  const pf = (r.prefs ?? {}) as Record<string, unknown>;
  s.prefs.favorite = (FIGHTER_IDS as readonly string[]).includes(pf.favorite as string) ? (pf.favorite as ClassId) : '';
  s.prefs.banner = typeof pf.banner === 'string' && s.owned.includes(pf.banner) ? pf.banner : '';
  const eq = (r.equip ?? {}) as Record<string, Record<string, unknown>>;
  for (const c of FIGHTER_IDS) {
    const e = eq[c]; if (!e || typeof e !== 'object') continue;
    const look = e.look;
    if (typeof look === 'string' && (look === defaultLook(c) || (s.owned.includes(look) && fits(look, c, 'look')))) s.equip[c].look = look;
    for (const slot of EQUIP_SLOTS) {
      if (slot === 'look') continue;
      const id = e[slot];
      if (typeof id === 'string' && s.owned.includes(id) && fits(id, c, slot)) s.equip[c][slot] = id;
    }
  }
  return s;
}

export function loadShop(store: KV | null, known: (id: string) => boolean, fits: (id: string, cls: ClassId, slot: EquipSlot) => boolean, now = Date.now()): ShopState {
  if (store) for (const key of [SHOP_KEY, SHOP_KEY + '.bak']) {
    const raw = readJson(store, key);
    if (raw !== undefined && (raw as { v?: unknown }).v === 1) return sanitizeShop(raw, known, fits, now);
  }
  return newShop(now);
}
export const saveShop = (store: KV | null, s: ShopState): boolean => writeJson(store, SHOP_KEY, s);
