import { COSMETICS, CosKind } from '../meta/cosmetics';
import type { Category, Currency, Item, Rarity } from './types';

/**
 * Objetos de identidad y presentación (no ligados a una clase): avatares, marcos, títulos, anillos y celebraciones de victoria.
 * Se apoyan en los cosméticos de v0.6 (un solo sistema): lo que se compra se añade a la progresión como cualquier cosmético.
 * Los títulos de prestigio competitivo (campeón, leyenda…) siguen siendo sólo por rango y NO se pueden comprar.
 */
const KIND: Partial<Record<CosKind, Category>> = { avatar: 'avatar', frame: 'frame', title: 'title', ring: 'effect', fx: 'celebration' };
/** id de cosmético → [rareza, precio, moneda]. */
const SHOP: Record<string, [Rarity, number, Currency?]> = {
  av_bolt: ['common', 250], av_tower: ['uncommon', 450], av_trophy: ['uncommon', 600], av_gem: ['rare', 1100],
  fr_rose: ['uncommon', 600], fr_emerald: ['rare', 1200], fr_obsidian: ['epic', 2400], fr_sun: ['legendary', 5200],
  ti_dusk: ['uncommon', 500], ti_royal: ['uncommon', 650], ti_imperial: ['rare', 1000], ti_trickster_royal: ['rare', 1100], ti_warlord: ['epic', 2200],
  rg_frost: ['common', 280], rg_thorns: ['uncommon', 450], rg_sun: ['rare', 1100],
  fx_confetti: ['uncommon', 500], fx_fireworks: ['rare', 1100], fx_gold: ['legendary', 60, 'gems'],
};
export const COMMON_ITEMS: Item[] = COSMETICS.filter(c => c.unlock.t === 'shop').map((c): Item => {
  const [rarity, price, currency = 'coins'] = SHOP[c.id] ?? ['common', 300];
  return { id: `cs_${c.id}`, category: KIND[c.kind] ?? 'avatar', rarity, acquire: { how: 'shop', currency, price }, cos: c.id, license: 'original', available: true };
});
