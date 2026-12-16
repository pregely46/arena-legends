import type { ClassId } from '../meta/profile';

/**
 * Tienda y personalización (v0.7). Capa PURA (sin Phaser ni DOM): catálogo, monedas, inventario, equipamiento y recompensas.
 * Principio: pagar permite personalizar, nunca aumenta las posibilidades de ganar. Ningún objeto toca la simulación.
 */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
/** Rango de precios orientativo por rareza, en Monedas de Arena (la rareza es prestigio, no poder). */
export const PRICE_BAND: Record<Rarity, [number, number]> = { common: [150, 300], uncommon: [400, 750], rare: [1000, 1500], epic: [2000, 3500], legendary: [5000, 8000] };

export type Currency = 'coins' | 'gems';
/** Categorías de la tienda. «equipment» = capa, carcaj y escudo/mano secundaria; «weapon» = arma principal. */
export type Category = 'appearance' | 'weapon' | 'equipment' | 'effect' | 'celebration' | 'avatar' | 'frame' | 'title' | 'banner';
export const CATEGORIES: readonly Category[] = ['appearance', 'weapon', 'equipment', 'effect', 'celebration', 'avatar', 'frame', 'title', 'banner'];

/** Casillas de equipamiento visual de cada clase (no existen más: lo que no funciona no se ofrece). */
export type EquipSlot = 'look' | 'weapon' | 'offhand' | 'cape' | 'back';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['look', 'weapon', 'offhand', 'cape', 'back'];

/** Cómo se consigue un objeto. 'shop' = se compra; 'reward' = sólo por progresión (no se compra); 'starter' = ya lo tienes. */
export type Acquire =
  | { how: 'starter' }
  | { how: 'shop'; currency: Currency; price: number }
  | { how: 'reward'; unlock: RewardUnlock };
/** Condiciones de recompensa (reutilizan las de los cosméticos de v0.6: no hay un segundo sistema). */
export type RewardUnlock =
  | { t: 'level'; n: number } | { t: 'rank'; idx: number } | { t: 'ach'; id: string } | { t: 'mastery'; cls: ClassId; n: number } | { t: 'wins'; n: number };

export interface Item {
  id: string; category: Category; rarity: Rarity; acquire: Acquire;
  /** Clase compatible (sin valor: sirve a todas). */
  cls?: ClassId;
  /** Casilla que ocupa al equiparse (los objetos de categoría 'appearance' ocupan 'look'). */
  slot?: EquipSlot;
  /** Cosmético de v0.6 que se concede al obtener este objeto (avatar, marco, título, efecto…). */
  cos?: string;
  /** Datos visuales: ver looks.ts (apariencias) y los atlas por capas (armas, capas, escudos). */
  look?: string;
  /** Capas que pone (por casilla visual: main, off, cape, back) y teñido opcional (id de TINTS en looks.ts). */
  layers?: Partial<Record<'main' | 'off' | 'cape' | 'back', { layer: string; tint?: string }>>;
  /** Origen del recurso gráfico (se documenta en ASSET_LICENSES.md). */
  license: 'kaykit-cc0' | 'original';
  /** false: aún no se ofrece (reservado para futuras temporadas). */
  available: boolean;
}

export type TxKind = 'earn' | 'spend' | 'grant';
export interface Tx { id: string; t: number; kind: TxKind; reason: string; coins: number; gems: number; item?: string }
