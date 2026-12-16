import { ARENA_IDS, ArenaId, Difficulty, FIGHTER_IDS } from '../sim/config';
import { ClassId, KV, Outcome, PendingMatch, Profile, clearPending, loadProfile, newProfile, resolvePending, savePending, saveProfile } from './profile';
import { Progress, Report, applyMatch, cleanName, loadProgress, newProgress, saveProgress } from '../meta/progress';
import { exportBackup } from '../meta/backup';
import type { MatchSummary } from '../meta/types';
import { backupBodyOf } from './backupIO';
import { Lang, detectLang, isLang, setLang } from '../i18n';
import { CATALOG, ITEM_BY_ID, itemExists, itemFits } from '../shop/catalog';
import { RewardLine, applyLines, planMatchRewards, retroactive, syncRewardItems } from '../shop/rewards';
import { LocalShopService } from '../shop/service';
import { ShopState, loadShop, newShop, sanitizeShop, saveShop } from '../shop/state';

/** Preferencias y estadísticas locales (LocalStorage). Nada sale del navegador. */
/** Acciones que se pueden reasignar. */
export type Action = 'up' | 'down' | 'left' | 'right' | 'basic' | 'a1' | 'a2' | 'a3' | 'a4' | 'ult' | 'dodge' | 'lock';
export const ACTIONS: Action[] = ['up', 'down', 'left', 'right', 'basic', 'a1', 'a2', 'a3', 'a4', 'ult', 'dodge', 'lock'];
export const DEFAULT_KEYS: Record<Action, string> = {
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  basic: 'KeyA', a1: 'KeyS', a2: 'KeyD', a3: 'KeyF', a4: 'KeyQ', ult: 'KeyR', dodge: 'Space', lock: 'Tab',
};
/** Teclas que no se pueden asignar: ESC, ENTER y las de navegación del sistema. */
export const RESERVED_KEYS = ['Escape', 'Enter', 'NumpadEnter', 'F5', 'F11', 'F12'];

export interface Settings {
  master: number; music: number; sfx: number;
  shake: boolean; flashes: boolean; damageNumbers: boolean; hitPause: boolean;
  /** Intensidad de partículas (0.25 a 1) y calidad gráfica. */
  particles: number; quality: 'high' | 'medium' | 'low';
  /** Sombras bajo los luchadores y brillos aditivos (más trabajo de GPU). */
  shadows: boolean;
  /** 'keyboard' (predeterminado): sólo teclado. 'mouse': apunta y ataca con el ratón. */
  controlMode: 'keyboard' | 'mouse';
  /** Controles táctiles en pantalla: automático (se muestran en pantallas táctiles), siempre o nunca. */
  touch: 'auto' | 'on' | 'off';
  touchLayout: 'arc' | 'compact';
  /** Escala de los botones táctiles (0,8 a 1,3) y su opacidad (0,35 a 1). */
  touchScale: number; touchOpacity: number;
  /** Diagnóstico táctil (desactivado por defecto): muestra dedos, centro del joystick, vector y botones apretados. */
  touchDebug: boolean;
  /** Joystick táctil: sensibilidad (0,6–1,6) y zona muerta (0–0,4). */
  joySens: number; joyDead: number;
  /** Idioma elegido ('' = todavía no se eligió: se detecta del navegador). */
  lang: Lang | '';
  /** Accesibilidad: indicadores de equipo extra (más grandes y con texto), menos efectos intensos y texto grande. */
  teamBig: boolean; reduceEffects: boolean; textSize: 'normal' | 'large';
  keys: Record<Action, string>;
  difficulty: Difficulty;
  playerClass: ClassId; rivalClass: ClassId; arena: ArenaId;
}
/**
 * Perfiles de prueba: con `?profile=nombre` en la URL TODO se guarda con otro prefijo y el perfil real no se toca.
 * Las pruebas automáticas usan siempre este modo. Sin el parámetro se usan las claves normales.
 */
export const TEST_NS: string | null = (() => {
  try { const v = new URLSearchParams(location.search).get('profile'); return v && /^[a-z0-9_-]{1,24}$/i.test(v) ? v : null; } catch { return null; }
})();
export const storageKey = (k: string): string => (TEST_NS ? k.replace('arenaLegends.', `arenaLegends.test.${TEST_NS}.`) : k);
const SK = storageKey('arenaLegends.settings.v1');

export const DEFAULT_SETTINGS: Settings = {
  master: 0.9, music: 0.5, sfx: 0.8, shake: true, flashes: true, damageNumbers: true, hitPause: true,
  particles: 1, quality: 'high', shadows: true, controlMode: 'keyboard', touch: 'auto', touchLayout: 'arc', touchScale: 1, touchOpacity: 0.7, touchDebug: false, joySens: 1, joyDead: 0.12, lang: '', teamBig: false, reduceEffects: false, textSize: 'normal', keys: { ...DEFAULT_KEYS },
  difficulty: 'normal', playerClass: 'warrior', rivalClass: 'mage', arena: 'coliseum',
};
function load<T>(key: string, def: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return def;
    const v = JSON.parse(raw);
    return typeof v === 'object' && v && !Array.isArray(v) ? { ...def, ...v } : def;
  } catch { return def; }
}
/** Valida preferencias leídas: cualquier valor dañado vuelve a su valor por defecto. */
export function sanitizeSettings(s: Settings): Settings {
  const d = DEFAULT_SETTINGS;
  const num = (v: unknown, def: number, lo = 0, hi = 1): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
  const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
  s.master = num(s.master, d.master); s.music = num(s.music, d.music); s.sfx = num(s.sfx, d.sfx); s.particles = num(s.particles, d.particles, 0.25, 1);
  s.touchDebug = bool(s.touchDebug, d.touchDebug);
  s.shake = bool(s.shake, d.shake); s.flashes = bool(s.flashes, d.flashes); s.damageNumbers = bool(s.damageNumbers, d.damageNumbers); s.hitPause = bool(s.hitPause, d.hitPause);
  if (s.quality !== 'high' && s.quality !== 'medium' && s.quality !== 'low') s.quality = d.quality;
  s.shadows = bool(s.shadows, d.shadows); s.teamBig = bool(s.teamBig, d.teamBig); s.reduceEffects = bool(s.reduceEffects, d.reduceEffects);
  s.joySens = num(s.joySens, d.joySens, 0.6, 1.6); s.joyDead = num(s.joyDead, d.joyDead, 0, 0.4);
  if (s.textSize !== 'normal' && s.textSize !== 'large') s.textSize = d.textSize;
  if (s.lang !== '' && !isLang(s.lang)) s.lang = '';
  if (s.controlMode !== 'keyboard' && s.controlMode !== 'mouse') s.controlMode = d.controlMode;
  if (!['auto', 'on', 'off'].includes(s.touch)) s.touch = d.touch;
  if (s.touchLayout !== 'arc' && s.touchLayout !== 'compact') s.touchLayout = d.touchLayout;
  s.touchScale = num(s.touchScale, d.touchScale, 0.8, 1.3); s.touchOpacity = num(s.touchOpacity, d.touchOpacity, 0.35, 1);
  if (!['easy', 'normal', 'hard'].includes(s.difficulty)) s.difficulty = d.difficulty;
  if (!(FIGHTER_IDS as readonly string[]).includes(s.playerClass)) s.playerClass = d.playerClass;
  if (!(FIGHTER_IDS as readonly string[]).includes(s.rivalClass)) s.rivalClass = d.rivalClass;
  if (!(ARENA_IDS as readonly string[]).includes(s.arena)) s.arena = d.arena;
  const keys = { ...DEFAULT_KEYS };
  const raw = (s.keys ?? {}) as Record<string, unknown>;
  for (const a of ACTIONS) { const k = raw[a]; if (typeof k === 'string' && k.length > 0 && k.length < 24 && !RESERVED_KEYS.includes(k)) keys[a] = k; }
  // si el guardado tiene teclas repetidas, se restauran las de fábrica
  if (new Set(Object.values(keys)).size !== ACTIONS.length) Object.assign(keys, DEFAULT_KEYS);
  s.keys = keys;
  return s;
}

/** Acción que ya usa esa tecla (para evitar conflictos al reasignar). */
export function findConflict(keys: Record<Action, string>, action: Action, code: string): Action | null {
  for (const a of ACTIONS) if (a !== action && keys[a] === code) return a;
  return null;
}
export function keyLabel(code: string): string {
  const map: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'ESPACIO', Tab: 'TAB', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL', Enter: 'ENTER', Escape: 'ESC', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\' };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM' + code.slice(6);
  return code.toUpperCase();
}
function save(key: string, v: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* sin almacenamiento: se sigue funcionando */ }
}

export const settings: Settings = sanitizeSettings(load(SK, { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }));
const store: KV | null = (() => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const ls = localStorage;
    return { getItem: (k: string) => ls.getItem(storageKey(k)), setItem: (k: string, v: string) => ls.setItem(storageKey(k), v) };
  } catch { return null; }
})();
/** Perfil local (ranking + estadísticas). */
export let profile: Profile = loadProfile(store);

/** Progresión (XP, maestría, logros, retos, cosméticos, nombre). */
export let progress: Progress = loadProgress(store, profile);

/**
 * Tienda (v0.7): monedas, gemas, inventario y equipamiento. Estado propio (`arenaLegends.shop.v1`); se muta siempre EN SITIO para que
 * el servicio y la interfaz compartan la misma referencia. Aviso: el almacenamiento local es editable; no es una economía segura.
 */
export const shop: ShopState = loadShop(store, itemExists, itemFits);
const persistShop = (): boolean => saveShop(store, shop);
export const saveShopNow = persistShop;
export const shopSvc = new LocalShopService({ state: shop, items: CATALOG, persist: persistShop, onOwned: it => { if (it.cos) giveCosmetic(it.cos); } });
function giveCosmetic(id: string): void { if (!progress.owned.includes(id)) { progress.owned.push(id); saveProgressNow(); } }
/** Regalo inicial y recompensas retroactivas (una sola vez), objetos de recompensa ya merecidos y cosméticos de v0.6 comprados. */
export function syncShop(): string[] {
  retroactive(shop, profile, progress);
  const got = syncRewardItems(shop, profile, progress, CATALOG);
  for (const id of shop.owned) { const c = ITEM_BY_ID[id]?.cos; if (c) giveCosmetic(c); }
  persistShop();
  return got;
}
const replaceShop = (next: ShopState): void => { const o = shop as unknown as Record<string, unknown>; for (const k of Object.keys(o)) delete o[k]; Object.assign(o, next); };
syncShop();

export const saveSettings = (): void => save(SK, settings);
export const restoreKeys = (): void => { settings.keys = { ...DEFAULT_KEYS }; saveSettings(); };
export const saveProgressNow = (): void => { saveProgress(store, progress); };
/** Borra el perfil y la progresión (los ajustes y el idioma se conservan). Sólo se llama tras una confirmación explícita. */
export const resetProfile = (): void => {
  profile = newProfile(); progress = newProgress(); saveProfile(store, profile); saveProgress(store, progress);
  replaceShop(newShop()); syncShop();
};
/** Sustituye perfil y progresión (importar copia de seguridad ya validada). */
export const replaceAll = (p: Profile, g: Progress, shopRaw?: unknown): void => {
  profile = p; progress = g; saveProfile(store, profile); saveProgress(store, progress);
  // una copia de v0.6 no trae tienda: se conserva la actual (las recompensas ya cobradas no se repiten)
  if (shopRaw !== undefined) replaceShop(sanitizeShop(shopRaw, itemExists, itemFits));
  syncShop();
};
/** Copia de seguridad actual (perfil + progresión; los ajustes de este dispositivo no viajan) y un nombre de archivo con la fecha. */
export const currentBackup = (): { name: string; text: string } => {
  const d = new Date(), p2 = (n: number): string => String(n).padStart(2, '0');
  return { name: `arena-legends-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.json`, text: exportBackup(backupBodyOf(profile, progress, {}, shop)) };
};
/** Cambia el nombre del jugador (se limpia y se guarda). */
export const setPlayerName = (v: string): void => { progress.name = cleanName(v); saveProgressNow(); };
/**
 * Registra una partida (casual o clasificatoria): estadísticas, puntos, XP, maestría, retos, logros y cosméticos, una sola vez
 * por `id`. El entrenamiento no se registra: no da puntos ni XP.
 */
export interface MatchGain { coins: number; gems: number; lines: RewardLine[]; items: string[] }
export function recordMatch(m: MatchSummary): Report & { shop: MatchGain } {
  const r = applyMatch(profile, progress, m);
  const gain: MatchGain = { coins: 0, gems: 0, lines: [], items: [] };
  if (!r.duplicate) {
    saveProfile(store, profile); saveProgress(store, progress);
    // monedas y gemas por la partida (ids deterministas: nunca se cobra dos veces) y objetos de recompensa que se acaban de merecer
    const a = applyLines(shop, planMatchRewards(m, r, progress));
    gain.coins = a.coins; gain.gems = a.gems; gain.lines = a.lines; gain.items = syncShop();
  }
  return Object.assign(r, { shop: gain });
}
/** Una clasificatoria empezó a jugarse: si no termina bien, contará como derrota. */
export const markRankedStarted = (p: PendingMatch): void => savePending(store, p);
export const clearRankedPending = (): void => clearPending(store);
/** Resultado de una clasificatoria que quedó sin terminar en la sesión anterior (se muestra una vez en el menú). */
export let staleRankedNotice: Outcome | null = resolvePending(store, profile);
export const takeStaleNotice = (): Outcome | null => { const o = staleRankedNotice; staleRankedNotice = null; return o; };

// idioma: el elegido, o el del navegador la primera vez (sin coincidencia → inglés)
if (settings.lang === '') { settings.lang = detectLang(typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : []); saveSettings(); }
setLang(settings.lang as Lang);
export { newProgress };
