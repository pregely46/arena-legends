import { FIGHTER_IDS } from '../sim/config';
import type { Profile, ClassId } from './profile';
import type { Progress } from './progress';
import { levelInfo, masteryInfo } from './xp';
import { RANKS } from './ranks';

/**
 * Cosméticos: sólo cambian la apariencia (retrato, marco, título, insignia, anillo, tono de equipo, efecto de victoria).
 * Nunca dan ventajas de combate, no se compran y no hay cajas de botín. Se desbloquean jugando.
 * Estructura de datos: para añadir uno basta una entrada aquí + su texto `cos.<id>` en los idiomas.
 */
export type CosKind = 'avatar' | 'frame' | 'title' | 'badge' | 'ring' | 'tone' | 'fx';
export type Unlock =
  | { t: 'default' }
  /** Se compra en la tienda (v0.7): no se desbloquea por progreso; al comprarlo la tienda lo añade a `owned`. */
  | { t: 'shop' }
  | { t: 'level'; n: number }
  | { t: 'ach'; id: string }
  | { t: 'rank'; idx: number }
  | { t: 'mastery'; cls: ClassId; n: number }
  | { t: 'wins'; n: number }
  | { t: 'streak'; n: number };
export interface CosDef {
  id: string; kind: CosKind; unlock: Unlock;
  /** Parámetros de dibujo: glifo, colores… (los usa la presentación; la lógica no los mira). */
  art: { glyph?: string; c1?: number; c2?: number; hue?: number; /** estilo de la celebración de victoria (fx) */ style?: 'sparks' | 'confetti' | 'fireworks' | 'gold' };
}
const def = (id: string, kind: CosKind, unlock: Unlock, art: CosDef['art'] = {}): CosDef => ({ id, kind, unlock, art });
const D: Unlock = { t: 'default' };
const S: Unlock = { t: 'shop' };

export const COSMETICS: readonly CosDef[] = [
  // avatares: los seis retratos + emblemas
  ...FIGHTER_IDS.map(c => def(`av_${c}`, 'avatar', D, { glyph: `port_${c}` })),
  def('av_sword', 'avatar', { t: 'level', n: 5 }, { glyph: 'sword', c1: 0xd9b45a }),
  def('av_shield', 'avatar', { t: 'level', n: 12 }, { glyph: 'shield', c1: 0x7ab0ff }),
  def('av_crown', 'avatar', { t: 'rank', idx: 2 }, { glyph: 'crown', c1: 0xffd25a }),
  def('av_skull', 'avatar', { t: 'ach', id: 'hardWins10' }, { glyph: 'skull', c1: 0xd8d8d8 }),
  def('av_flame', 'avatar', { t: 'ach', id: 'streak10' }, { glyph: 'flame', c1: 0xff8a3a }),
  def('av_laurel', 'avatar', { t: 'wins', n: 100 }, { glyph: 'laurel', c1: 0x8fe09a }),
  // v0.7 · de tienda (sólo apariencia)
  def('av_gem', 'avatar', S, { glyph: 'gem', c1: 0x7ae0ff }), def('av_tower', 'avatar', S, { glyph: 'tower', c1: 0xd9b45a }),
  def('av_bolt', 'avatar', S, { glyph: 'bolt', c1: 0xffe45a }), def('av_trophy', 'avatar', S, { glyph: 'trophy', c1: 0xffc83a }),
  // marcos
  def('fr_plain', 'frame', D, { c1: 0xd9b45a }),
  def('fr_bronze', 'frame', { t: 'level', n: 3 }, { c1: 0xb87333, c2: 0xe0a070 }),
  def('fr_silver', 'frame', { t: 'rank', idx: 1 }, { c1: 0xc4ccd6, c2: 0xffffff }),
  def('fr_gold', 'frame', { t: 'rank', idx: 2 }, { c1: 0xf2c24a, c2: 0xfff0a0 }),
  def('fr_arcane', 'frame', { t: 'mastery', cls: 'mage', n: 8 }, { c1: 0x7a8aff, c2: 0xc0d0ff }),
  def('fr_thorn', 'frame', { t: 'mastery', cls: 'rogue', n: 8 }, { c1: 0x7acb2a, c2: 0xc4f58a }),
  def('fr_legend', 'frame', { t: 'rank', idx: 6 }, { c1: 0xff5a3a, c2: 0xffd0a0 }),
  def('fr_rose', 'frame', S, { c1: 0xe0708a, c2: 0xffc0d0 }), def('fr_emerald', 'frame', S, { c1: 0x2fbf6a, c2: 0xb0ffd0 }),
  def('fr_obsidian', 'frame', S, { c1: 0x6a5a8a, c2: 0xe0d0ff }), def('fr_sun', 'frame', S, { c1: 0xffb020, c2: 0xfff4b0 }),
  // títulos
  def('ti_rookie', 'title', D),
  def('ti_gladiator', 'title', { t: 'level', n: 5 }),
  def('ti_veteran', 'title', { t: 'wins', n: 50 }),
  def('ti_champion', 'title', { t: 'rank', idx: 4 }),
  def('ti_legend', 'title', { t: 'rank', idx: 6 }),
  def('ti_guardian', 'title', { t: 'mastery', cls: 'warrior', n: 10 }),
  def('ti_archmage', 'title', { t: 'mastery', cls: 'mage', n: 10 }),
  def('ti_shadow', 'title', { t: 'mastery', cls: 'assassin', n: 10 }),
  def('ti_elite', 'title', { t: 'mastery', cls: 'archer', n: 10 }),
  def('ti_breaker', 'title', { t: 'mastery', cls: 'barbarian', n: 10 }),
  def('ti_trickster', 'title', { t: 'mastery', cls: 'rogue', n: 10 }),
  def('ti_unstoppable', 'title', { t: 'streak', n: 10 }),
  // v0.7 · títulos de tienda (los de prestigio competitivo —campeón, leyenda— no se pueden comprar)
  def('ti_royal', 'title', S), def('ti_imperial', 'title', S), def('ti_warlord', 'title', S), def('ti_trickster_royal', 'title', S), def('ti_dusk', 'title', S),
  // insignias especiales (junto al nombre)
  def('bd_none', 'badge', D),
  def('bd_first', 'badge', { t: 'ach', id: 'firstWin' }, { glyph: 'sword', c1: 0xd9b45a }),
  def('bd_ranked', 'badge', { t: 'ach', id: 'firstRankUp' }, { glyph: 'arrowUp', c1: 0x8fe09a }),
  def('bd_flawless', 'badge', { t: 'ach', id: 'flawless' }, { glyph: 'shield', c1: 0x7ab0ff }),
  def('bd_scholar', 'badge', { t: 'ach', id: 'challenges25' }, { glyph: 'scroll', c1: 0xe9d6a6 }),
  def('bd_all', 'badge', { t: 'ach', id: 'allClasses' }, { glyph: 'masks', c1: 0xc9a0ff }),
  // anillos bajo los pies (el azul del jugador se conserva siempre)
  def('rg_plain', 'ring', D),
  def('rg_runes', 'ring', { t: 'level', n: 15 }),
  def('rg_embers', 'ring', { t: 'level', n: 30 }),
  def('rg_crown', 'ring', { t: 'rank', idx: 5 }),
  def('rg_frost', 'ring', S), def('rg_thorns', 'ring', S), def('rg_sun', 'ring', S),
  // tonos del azul del equipo (siguen siendo azules: nunca se confunden con el rival)
  def('tn_azure', 'tone', D, { hue: 214 }),
  def('tn_cobalt', 'tone', { t: 'level', n: 20 }, { hue: 226 }),
  def('tn_cyan', 'tone', { t: 'level', n: 40 }, { hue: 198 }),
  def('tn_indigo', 'tone', { t: 'level', n: 60 }, { hue: 238 }),
  // efectos de presentación de la victoria
  def('fx_sparks', 'fx', D, { c1: 0xffe08a }),
  def('fx_aurora', 'fx', { t: 'level', n: 25 }, { c1: 0x7affd8, c2: 0x9a8aff }),
  def('fx_ember', 'fx', { t: 'wins', n: 25 }, { c1: 0xff9a4a, c2: 0xff5a3a }),
  // v0.7 · celebraciones de victoria de tienda
  def('fx_confetti', 'fx', S, { c1: 0xff6a6a, c2: 0x6ad0ff, style: 'confetti' }), def('fx_fireworks', 'fx', S, { c1: 0xffd25a, c2: 0xff7ad0, style: 'fireworks' }), def('fx_gold', 'fx', S, { c1: 0xffd040, c2: 0xfff0a0, style: 'gold' }),
];
export const COS_BY_ID: Record<string, CosDef> = Object.fromEntries(COSMETICS.map(c => [c.id, c]));
export const DEFAULTS: Record<CosKind, string> = { avatar: 'av_warrior', frame: 'fr_plain', title: 'ti_rookie', badge: 'bd_none', ring: 'rg_plain', tone: 'tn_azure', fx: 'fx_sparks' };
export const byKind = (k: CosKind): CosDef[] => COSMETICS.filter(c => c.kind === k);

export function unlockMet(u: Unlock, p: Profile, g: Progress): boolean {
  switch (u.t) {
    case 'default': return true;
    case 'shop': return false;
    case 'level': return levelInfo(g.xp).level >= u.n;
    case 'ach': return (g.ach[u.id] ?? 0) > 0;
    case 'rank': return p.bestPoints >= RANKS[u.idx].min;
    case 'mastery': return masteryInfo(g.mastery[u.cls].xp).level >= u.n;
    case 'wins': return p.wins >= u.n;
    case 'streak': return p.bestStreak >= u.n;
  }
}
/** Ids de cosméticos cuya condición se cumple (el conjunto sólo crece: un cosmético ganado no se pierde). */
export const metUnlocks = (p: Profile, g: Progress): string[] => COSMETICS.filter(c => unlockMet(c.unlock, p, g)).map(c => c.id);
