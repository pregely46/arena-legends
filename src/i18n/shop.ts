import { t, tk } from './index';
import { ITEM_BY_ID } from '../shop/catalog';
import type { Item } from '../shop/types';
import type { Rarity, Category, EquipSlot } from '../shop/types';
import { className } from './game';
import { cosName } from './meta';

/** Textos de la tienda por objeto. Los objetos de perfil (avatar, marco, título…) usan el nombre de su cosmético de v0.6. */
export const itemName = (i: Item | string): string => {
  const it = typeof i === 'string' ? ITEM_BY_ID[i] : i;
  if (!it) return String(i);
  if (it.cos) return cosName(it.cos);
  return it.acquire.how === 'starter' ? tk('item.classic') : tk(`item.${it.id}`);
};
export const rarityName = (r: Rarity): string => tk(`rar.${r}`);
export const categoryName = (c: Category | 'featured' | 'owned'): string => tk(c === 'featured' ? 'shopcat.featured' : `shopcat.${c}`);
export const slotName = (s: EquipSlot): string => tk(`slot.${s}`);
export const forClassText = (cls?: string): string => (cls ? t('shop.forClass', { cls: className(cls) }) : t('shop.forAll'));
