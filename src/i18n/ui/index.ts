import { COMMON } from './common';
import { MENU } from './menu';
import { CHALLENGES } from './challenges';
import { ACHIEVEMENTS_TXT } from './achievements';
import { COSMETICS_TXT } from './cosmetics';
import { SELECT } from './select';
import { FIGHT } from './fight';
import { RESULTS } from './results';
import { SETTINGS_TXT } from './settings';
import { SCREENS } from './screens';
import { SHOP_ITEMS } from './shopItems';
import { SHOP_UI } from './shopUi';
import { ONLINE_UI } from './online';
import { ACCOUNT_UI } from './account';
import { PWA_UI } from './pwa';
import { LOBBY_UI } from './lobby';
import { PILOT_UI } from './pilot';
import type { Row } from './types';

/** Todas las cadenas de la interfaz, con las seis traducciones lado a lado. */
export const UI = { ...COMMON, ...MENU, ...CHALLENGES, ...ACHIEVEMENTS_TXT, ...COSMETICS_TXT, ...SELECT, ...FIGHT, ...RESULTS, ...SETTINGS_TXT, ...SCREENS, ...SHOP_ITEMS, ...SHOP_UI, ...ONLINE_UI, ...ACCOUNT_UI, ...PWA_UI, ...LOBBY_UI, ...PILOT_UI } as const;
export type UiKey = keyof typeof UI;
/** Diccionario de un idioma (0 = es, 1 = en, 2 = pt, 3 = fr, 4 = it, 5 = de). */
export const column = (i: number): Record<UiKey, string> =>
  Object.fromEntries(Object.entries(UI as Record<string, Row>).map(([k, v]) => [k, v[i]])) as Record<UiKey, string>;
