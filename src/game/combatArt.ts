import Phaser from 'phaser';
import { ArenaId } from '../sim/config';
import { artEntry, artTex, ensureArt, hasArt } from './artpacks';
import { dummyReady } from './dummyArt';
import { PIECE_BY_RADIUS, SHARED_BY_ARENA, arenaKey, sharedKey } from './arenaPieces';
export { PIECE_BY_RADIUS, arenaKey, sharedKey };

/**
 * Carga del arte de COMBATE (v0.10, paquetes 06 y 07): capas de cada arena, atlas de VFX y marcos del HUD.
 * Se carga SÓLO lo que necesita la partida (una arena, sin las otras dos) con el caché LRU de `artpacks`. Todo es opcional:
 * si algo falta o falla, el combate sigue con el arte procedural anterior (respaldo) y la simulación ni se entera.
 */
const failed = new Set<string>();

/** Claves que se piden para una arena (base obligatoria; el resto, si existe, se carga también). */
export function arenaKeys(id: ArenaId): string[] {
  const ks = [arenaKey(id, 'base'), arenaKey(id, 'light'), arenaKey(id, 'decal'), ...Object.values(PIECE_BY_RADIUS[id]).map(p => arenaKey(id, p)), ...SHARED_BY_ARENA[id].map(sharedKey)];
  return ks.filter(hasArt);
}
/** ¿Hay arte nuevo de esta arena que todavía no se cargó (y no se sabe que falle)? */
export function arenaNeedsLoad(scene: Phaser.Scene, id: ArenaId): boolean {
  return hasArt(arenaKey(id, 'base')) && !failed.has(id) && !scene.textures.exists(artTex(arenaKey(id, 'base')));
}
/** Carga las capas de la arena. Resuelve true si la base y todas las piezas de obstáculos están listas. */
export async function ensureArena(scene: Phaser.Scene, id: ArenaId): Promise<boolean> {
  if (!hasArt(arenaKey(id, 'base'))) return false;
  const ks = arenaKeys(id), r = await Promise.all(ks.map(k => ensureArt(scene, k)));
  const ok = r[ks.indexOf(arenaKey(id, 'base'))] === true && Object.values(PIECE_BY_RADIUS[id]).every(p => !hasArt(arenaKey(id, p)) || scene.textures.exists(artTex(arenaKey(id, p))));
  if (!ok) failed.add(id); else failed.delete(id);
  return ok;
}
/** ¿Está completo el arte de la arena como para dibujarla con él (si no, se usa el escenario procedural)? */
export function arenaReady(scene: Phaser.Scene, id: ArenaId): boolean {
  if (failed.has(id) || !scene.textures.exists(artTex(arenaKey(id, 'base')))) return false;
  return Object.values(PIECE_BY_RADIUS[id]).every(p => scene.textures.exists(artTex(arenaKey(id, p))));
}

// ------------------------------------------------------------------ atlas de VFX
let fxFailed = false;
/** Atlas de efectos (`art:fx`, fotogramas: fireball, arcane_orb, frost_nova, ring, crescent, smoke, glow, ember, spark, arrow, dagger, ice). */
export async function ensureFx(scene: Phaser.Scene): Promise<boolean> {
  const e = artEntry('fx') as unknown as { frames?: Record<string, number[]> } | undefined;
  if (!e?.frames || fxFailed) return false;
  const ok = await ensureArt(scene, 'fx');
  if (!ok) { fxFailed = true; return false; }
  const tx = scene.textures.get(artTex('fx'));
  for (const [n, [x, y, w, h]] of Object.entries(e.frames)) if (!tx.has(n)) tx.add(n, 0, x, y, w, h);
  return true;
}
export const fxReady = (scene: Phaser.Scene): boolean => scene.textures.exists(artTex('fx')) && scene.textures.get(artTex('fx')).has('glow');
/** Fotograma del atlas de VFX o, si no hay, la textura procedural de respaldo con ese nombre. */
const FX_FALLBACK: Record<string, string> = { ember: 'spark', fireball: 'glow', arcane_orb: 'glow', frost_nova: 'ring' };
export function fxTex(scene: Phaser.Scene, name: string): { key: string; frame?: string } {
  return fxReady(scene) ? { key: artTex('fx'), frame: name } : { key: FX_FALLBACK[name] ?? name };
}
/** ¿Falta cargar el atlas de VFX (y no se sabe que falle)? */
export const fxNeedsLoad = (scene: Phaser.Scene): boolean => hasArt('fx') && !fxFailed && !fxReady(scene);

// ------------------------------------------------------------------ muñeco de entrenamiento (pack 08)
let dummyFailed = false;
/** Atlas del muñeco (`art:dummy`, 8 vistas de 224 px: N, NE, E, SE, S, SW, W, NW; pivote en los pies). Sólo presentación. */
export async function ensureDummy(scene: Phaser.Scene): Promise<boolean> {
  const e = artEntry('dummy') as unknown as { frames?: Record<string, number[]> } | undefined;
  if (!e?.frames || dummyFailed) return false;
  const ok = await ensureArt(scene, 'dummy');
  if (!ok) { dummyFailed = true; return false; }
  const tx = scene.textures.get(artTex('dummy'));
  for (const [n, [x, y, w, h]] of Object.entries(e.frames)) if (!tx.has('d' + n)) tx.add('d' + n, 0, x, y, w, h);
  return true;
}

export const dummyNeedsLoad = (scene: Phaser.Scene): boolean => hasArt('dummy') && !dummyFailed && !dummyReady(scene);
