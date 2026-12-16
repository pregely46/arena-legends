import type Phaser from 'phaser';
import type { ClassId } from '../meta/profile';
import { aiLook, resolveEquipped } from '../shop/catalog';
import { ResolvedLook, resolveLook } from '../shop/looks';
import { shop } from './settings';
import { makeLookPortrait } from './lookArt';
import { ensureLayers, layersReady, setLayerResolver } from './spritePacks';

/** Puente entre la tienda (equipamiento elegido) y el dibujo: qué luchador lleva qué, y la carga de las capas que hacen falta. */
export const equippedLook = (cls: ClassId): ResolvedLook => resolveEquipped(cls, shop.equip[cls]);
// capas que siempre se mantienen cargadas de una clase: lo equipado + las originales (el rival, la selección y el aspecto clásico las necesitan)
setLayerResolver(cls => [...new Set([...equippedLook(cls as ClassId).layers, ...resolveLook(cls as ClassId, undefined).layers].map(l => l.layer))]);

/**
 * Aspectos de una partida: el jugador lleva lo que tiene equipado; el rival de la IA, a veces, una apariencia compatible con su clase
 * (sin relación con la dificultad ni con el rango). El maniquí del entrenamiento no lleva nada.
 */
export function chooseLooks(player: ClassId, rival: ClassId | 'dummy', rnd: () => number = Math.random): [ResolvedLook, ResolvedLook | null] {
  return [equippedLook(player), rival === 'dummy' ? null : aiLook(rival, rnd) ?? resolveLook(rival, undefined)];
}
/** Capas que piden los aspectos de una partida, por clase. */
function wanted(looks: readonly (ResolvedLook | null)[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const l of looks) if (l) m.set(l.cls, [...(m.get(l.cls) ?? []), ...l.layers.map(x => x.layer)]);
  return m;
}
export const looksReady = (looks: readonly (ResolvedLook | null)[]): boolean => [...wanted(looks)].every(([c, ids]) => layersReady(c, ids));
export async function ensureLooks(scene: Phaser.Scene, looks: readonly (ResolvedLook | null)[]): Promise<void> {
  for (const [c, ids] of wanted(looks)) await ensureLayers(scene, c, ids);
  for (const l of looks) if (l) await makeLookPortrait(scene, l).catch(() => null);
}
