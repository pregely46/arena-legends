import { FIGHTER_IDS } from '../sim/config';
import type { ClassId } from '../meta/profile';
import { LayerSet, LOOKS, addLook, defaultLookId, resolveLook, ResolvedLook } from './looks';
import { CLASS_ITEMS } from './catalogData';
import { COMMON_ITEMS } from './catalogCommon';
import type { ClassEquip } from './state';
import type { Item, Rarity } from './types';

/**
 * Catálogo de la tienda (datos). Para añadir contenido basta una entrada en catalogData.ts (por clase) o catalogCommon.ts
 * (avatares, marcos, títulos, celebraciones, efectos) y su texto `item.<id>` en los idiomas: no hay que tocar el motor.
 * Nada del catálogo modifica la simulación: sólo cambia lo que se ve.
 */
export const CATALOG: readonly Item[] = [...CLASS_ITEMS, ...COMMON_ITEMS];
export const ITEM_BY_ID: Readonly<Record<string, Item>> = Object.fromEntries(CATALOG.map(i => [i.id, i]));
for (const i of CATALOG) if (i.look && !LOOKS[i.look]) throw new Error('apariencia sin datos visuales: ' + i.id);

export const itemsOfClass = (c: ClassId): Item[] => CATALOG.filter(i => i.cls === c);
export const classicLook = (c: ClassId): string => defaultLookId(c);
export const itemExists = (id: string): boolean => !!ITEM_BY_ID[id] || FIGHTER_IDS.some(c => defaultLookId(c) === id);
/** ¿Cabe ese objeto en esa casilla de esa clase? (compatibilidad) */
export function itemFits(id: string, cls: ClassId, slot: string): boolean {
  const it = ITEM_BY_ID[id]; if (!it) return false;
  if (it.cls && it.cls !== cls) return false;
  return (it.category === 'appearance' ? 'look' : it.slot) === slot;
}

/** Capas que ponen los objetos equipados (arma, mano secundaria, capa, carcaj), ya listas para combinarse con la apariencia. */
export function equipLayers(eq: ClassEquip): LayerSet {
  const out: LayerSet = {};
  for (const slot of ['weapon', 'offhand', 'cape', 'back'] as const) {
    const it = eq[slot] ? ITEM_BY_ID[eq[slot]!] : undefined;
    for (const [k, v] of Object.entries(it?.layers ?? {})) out[k as keyof LayerSet] = v;
  }
  return out;
}
/** Lo que se dibuja de una clase con su equipamiento actual. */
export const resolveEquipped = (cls: ClassId, eq: ClassEquip | undefined): ResolvedLook => resolveLook(cls, eq?.look, eq ? equipLayers(eq) : {});

/** Apariencia de un rival de la IA: coherente con su clase, configurable y sin relación con la dificultad. Devuelve null = clásica. */
export const AI_LOOK_CHANCE = 0.5;
export function aiLook(cls: ClassId, rnd: () => number = Math.random): ResolvedLook | null {
  if (rnd() >= AI_LOOK_CHANCE) return null;
  const pool = CATALOG.filter(i => i.category === 'appearance' && i.cls === cls && i.available);
  if (!pool.length) return null;
  return resolveLook(cls, pool[Math.floor(rnd() * pool.length)].look!);
}
export const rarityRank = (r: Rarity): number => ['common', 'uncommon', 'rare', 'epic', 'legendary'].indexOf(r);
export { addLook };
