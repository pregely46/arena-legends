import { FIGHTER_IDS } from '../sim/config';
import type { ClassId } from '../meta/profile';
import { LayerSet, addLook } from './looks';
import type { Category, EquipSlot, Item, Rarity } from './types';

/**
 * Objetos por clase: apariencias completas, armas, y equipamiento suelto (capa, escudo, carcaj, libro).
 * Las variantes de color usan recoloreos de GPU (TINTS en looks.ts); las de forma usan su propia capa horneada (assets/sprites/<clase>/layers).
 * Todos los recursos gráficos derivan de modelos KayKit (CC0) renderizados por este proyecto: ver ASSET_LICENSES.md.
 * Los precios caen dentro de la banda de cada rareza (types.ts · PRICE_BAND).
 */
type Pick = { layer: string; tint?: string };
const P = (layer: string, tint?: string): Pick => ({ layer, ...(tint ? { tint } : {}) });
const items: Item[] = [];
const mk = (id: string, category: Category, cls: ClassId, rarity: Rarity, price: number, extra: Partial<Item> = {}): void => {
  items.push({ id, category, cls, rarity, acquire: { how: 'shop', currency: 'coins', price }, license: 'kaykit-cc0', available: true, ...extra });
};
/** Apariencia completa: capas (sobre las de la clase) + recoloreo del cuerpo. */
const look = (cls: ClassId, name: string, rarity: Rarity, price: number, layers: LayerSet, body?: string): void => {
  const id = `look_${cls}_${name}`; addLook({ id, cls, layers, ...(body ? { body } : {}) }); mk(id, 'appearance', cls, rarity, price, { look: id });
};
const weapon = (cls: ClassId, name: string, rarity: Rarity, price: number, layers: { main: Pick; off?: Pick }): void => mk(`wp_${cls}_${name}`, 'weapon', cls, rarity, price, { slot: 'weapon' as EquipSlot, layers });
const gear = (cls: ClassId, name: string, rarity: Rarity, price: number, slot: 'offhand' | 'cape' | 'back', layer: Pick): void => {
  const k = slot === 'offhand' ? 'off' : slot; mk(`eq_${cls}_${name}`, 'equipment', cls, rarity, price, { slot, layers: { [k]: layer } });
};

// ───────────── Guerrero
look('warrior', 'royal', 'uncommon', 650, { cape: P('cape.red', 'cloth-violet'), main: P('main.sword', 'metal-gold') });
look('warrior', 'dark', 'rare', 1300, { cape: P('cape.red', 'cloth-black'), main: P('main.sword', 'metal-dark'), off: P('off.round', 'metal-dark') }, 'metal-dark');
look('warrior', 'golden', 'legendary', 6500, { cape: P('cape.red', 'cloth-cream'), main: P('main.sword', 'metal-gold'), off: P('off.round', 'metal-gold') }, 'metal-gold');
weapon('warrior', 'axe', 'common', 250, { main: P('main.axe') });
weapon('warrior', 'gold', 'uncommon', 500, { main: P('main.sword', 'metal-gold') });
weapon('warrior', 'night', 'uncommon', 520, { main: P('main.sword', 'metal-dark') });
gear('warrior', 'round', 'common', 200, 'offhand', P('off.round'));
gear('warrior', 'cape_black', 'common', 220, 'cape', P('cape.red', 'cloth-black'));
gear('warrior', 'cape_violet', 'common', 220, 'cape', P('cape.red', 'cloth-violet'));
gear('warrior', 'cape_gold', 'uncommon', 450, 'cape', P('cape.red', 'cloth-gold'));

// ───────────── Mago
look('mage', 'glacial', 'uncommon', 650, { cape: P('cape.violet', 'cloth-ice'), main: P('main.staff', 'gem-ice'), off: P('off.book', 'cloth-ice') }, 'orange-ice');
look('mage', 'pyro', 'rare', 1300, { cape: P('cape.violet', 'cloth-ember'), main: P('main.staff', 'gem-ember'), off: P('off.book', 'cloth-ember') }, 'orange-crimson');
look('mage', 'archmage', 'epic', 3200, { cape: P('cape.violet', 'cloth-white'), main: P('main.staff', 'gem-violet'), off: P('off.book_open', 'cloth-gold') }, 'orange-gold');
weapon('mage', 'wand', 'common', 250, { main: P('main.wand') });
weapon('mage', 'ice', 'uncommon', 450, { main: P('main.staff', 'gem-ice') });
weapon('mage', 'ember', 'uncommon', 450, { main: P('main.staff', 'gem-ember') });
gear('mage', 'book_open', 'common', 280, 'offhand', P('off.book_open'));
gear('mage', 'cape_ice', 'common', 220, 'cape', P('cape.violet', 'cloth-ice'));
gear('mage', 'cape_white', 'uncommon', 400, 'cape', P('cape.violet', 'cloth-white'));

// ───────────── Asesino
look('assassin', 'night', 'uncommon', 700, { cape: P('cape.dusk', 'cloth-black'), main: P('main.dagger', 'metal-dark'), off: P('off.dagger', 'metal-dark') });
look('assassin', 'crimson', 'rare', 1400, { cape: P('cape.dusk', 'cloth-crimson'), main: P('main.sword', 'metal-ember'), off: P('off.dagger', 'metal-ember') }, 'brown-ember');
look('assassin', 'spectral', 'epic', 3000, { cape: P('cape.dusk', 'cloth-white'), main: P('main.dagger', 'metal-ice'), off: P('off.dagger', 'metal-ice') }, 'brown-ice');
weapon('assassin', 'sword', 'common', 300, { main: P('main.sword') });
weapon('assassin', 'ice', 'uncommon', 480, { main: P('main.dagger', 'metal-ice'), off: P('off.dagger', 'metal-ice') });
weapon('assassin', 'gold', 'uncommon', 520, { main: P('main.dagger', 'metal-gold'), off: P('off.dagger', 'metal-gold') });
gear('assassin', 'cape_black', 'common', 220, 'cape', P('cape.dusk', 'cloth-black'));
gear('assassin', 'cape_crimson', 'common', 240, 'cape', P('cape.dusk', 'cloth-crimson'));
gear('assassin', 'cape_white', 'uncommon', 420, 'cape', P('cape.dusk', 'cloth-white'));

// ───────────── Arquero
look('archer', 'ranger', 'uncommon', 600, { cape: P('cape.azure', 'cloth-green'), back: P('back.quiver', 'brown-black') });
look('archer', 'winter', 'rare', 1250, { cape: P('cape.azure', 'cloth-white'), back: P('back.quiver', 'brown-ice'), main: P('main.bow', 'brown-ice') }, 'brown-ash');
look('archer', 'imperial', 'legendary', 6000, { cape: P('cape.azure', 'cloth-violet'), back: P('back.quiver', 'brown-gold'), main: P('main.bow', 'brown-gold') }, 'brown-gold');
weapon('archer', 'xbow', 'common', 300, { main: P('main.xbow') });
weapon('archer', 'gold', 'uncommon', 520, { main: P('main.bow', 'brown-gold') });
weapon('archer', 'ice', 'uncommon', 480, { main: P('main.bow', 'brown-ice') });
gear('archer', 'cape_green', 'common', 220, 'cape', P('cape.azure', 'cloth-green'));
gear('archer', 'cape_black', 'common', 220, 'cape', P('cape.azure', 'cloth-black'));
gear('archer', 'quiver_dark', 'common', 200, 'back', P('back.quiver', 'brown-black'));

// ───────────── Bárbaro
look('barbarian', 'north', 'uncommon', 650, { main: P('main.axe2', 'metal-ice') }, 'brown-ash');
look('barbarian', 'iron', 'rare', 1300, { main: P('main.axe2', 'metal-dark') }, 'brown-black');
look('barbarian', 'warlord', 'epic', 3300, { cape: P('cape.warlord', 'cloth-black'), main: P('main.sword2', 'metal-gold') }, 'brown-black');
weapon('barbarian', 'greatsword', 'common', 300, { main: P('main.sword2') });
weapon('barbarian', 'axe_dark', 'uncommon', 480, { main: P('main.axe2', 'metal-dark') });
weapon('barbarian', 'axe_gold', 'uncommon', 520, { main: P('main.axe2', 'metal-gold') });
gear('barbarian', 'cape_red', 'common', 260, 'cape', P('cape.warlord'));
gear('barbarian', 'cape_black', 'common', 280, 'cape', P('cape.warlord', 'cloth-black'));
gear('barbarian', 'cape_gold', 'uncommon', 450, 'cape', P('cape.warlord', 'cloth-gold'));

// ───────────── Pícaro
look('rogue', 'desert', 'uncommon', 600, { cape: P('cape.moss', 'cloth-sand'), main: P('main.dagger', 'metal-bronze') }, 'brown-gold');
look('rogue', 'venom', 'rare', 1350, { cape: P('cape.moss', 'cloth-violet'), main: P('main.dagger', 'metal-jade') });
look('rogue', 'trickster', 'epic', 2900, { cape: P('cape.moss', 'cloth-gold'), main: P('main.sword', 'metal-gold') }, 'brown-black');
weapon('rogue', 'sword', 'common', 300, { main: P('main.sword') });
weapon('rogue', 'jade', 'uncommon', 480, { main: P('main.dagger', 'metal-jade') });
weapon('rogue', 'gold', 'uncommon', 520, { main: P('main.dagger', 'metal-gold') });
gear('rogue', 'cape_sand', 'common', 220, 'cape', P('cape.moss', 'cloth-sand'));
gear('rogue', 'cape_violet', 'common', 220, 'cape', P('cape.moss', 'cloth-violet'));
gear('rogue', 'cape_black', 'common', 220, 'cape', P('cape.moss', 'cloth-black'));

// ───────────── Recompensas de maestría (no se compran: se ganan jugando con esa clase)
const reward = (id: string, category: Category, cls: ClassId, rarity: Rarity, unlock: Extract<import('./types').Acquire, { how: 'reward' }>['unlock'], extra: Partial<Item>): void => {
  items.push({ id, category, cls, rarity, acquire: { how: 'reward', unlock }, license: 'kaykit-cc0', available: true, ...extra });
};
const champion = (cls: ClassId, layers: LayerSet, body: string): void => {
  const id = `look_${cls}_champion`; addLook({ id, cls, layers, body }); reward(id, 'appearance', cls, 'rare', { t: 'mastery', cls, n: 10 }, { look: id });
};
const mastery = (cls: ClassId, layers: { main: Pick; off?: Pick }): void => reward(`wp_${cls}_mastery`, 'weapon', cls, 'uncommon', { t: 'mastery', cls, n: 5 }, { slot: 'weapon', layers });
champion('warrior', { cape: P('cape.red', 'cloth-gold'), main: P('main.sword', 'metal-royal'), off: P('off.badge', 'orange-gold') }, 'metal-royal');
champion('mage', { cape: P('cape.violet', 'cloth-teal'), main: P('main.staff', 'gem-gold'), off: P('off.book_open', 'cloth-teal') }, 'orange-jade');
champion('assassin', { cape: P('cape.dusk', 'cloth-gold'), main: P('main.dagger', 'metal-gold'), off: P('off.dagger', 'metal-gold') }, 'brown-gold');
champion('archer', { cape: P('cape.azure', 'cloth-crimson'), back: P('back.quiver', 'brown-ember'), main: P('main.bow', 'brown-ember') }, 'brown-ember');
champion('barbarian', { main: P('main.axe2', 'metal-gold') }, 'brown-ash');
champion('rogue', { cape: P('cape.moss', 'cloth-teal'), main: P('main.sword', 'metal-jade') }, 'brown-ash');
mastery('warrior', { main: P('main.sword', 'metal-royal') });
mastery('mage', { main: P('main.wand', 'gem-gold') });
mastery('assassin', { main: P('main.dagger', 'metal-ember'), off: P('off.dagger', 'metal-ember') });
mastery('archer', { main: P('main.xbow', 'brown-black') });
mastery('barbarian', { main: P('main.sword2', 'metal-ember') });
mastery('rogue', { main: P('main.dagger', 'metal-ice') });

// el aspecto original de cada clase (siempre poseído; sirve para volver a él desde el guardarropa)
for (const c of FIGHTER_IDS) items.unshift({ id: `look_${c}_classic`, category: 'appearance', cls: c, rarity: 'common', acquire: { how: 'starter' }, look: `look_${c}_classic`, license: 'kaykit-cc0', available: true });

export const CLASS_ITEMS: Item[] = items;
