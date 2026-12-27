import type { ArenaId } from '../sim/config';

/** Tablas puras (sin Phaser ni DOM) del arte de arenas: qué pieza dibuja cada obstáculo y qué piezas compartidas usa cada arena. */
/** Piezas sueltas por arena (radio del obstáculo físico → nombre de la pieza). La geometría jugable sale siempre de `ARENAS`; aquí sólo se elige el dibujo. */
export const PIECE_BY_RADIUS: Record<ArenaId, Record<number, string>> = {
  coliseum: { 30: 'column' },
  ruins: { 34: 'wall_l', 24: 'wall_m', 20: 'wall_s', 26: 'pillar' },
  sanctuary: { 52: 'crystal', 24: 'spike_a', 22: 'spike_b' },
};
export const SHARED_BY_ARENA: Record<ArenaId, string[]> = {
  coliseum: ['torch', 'brazier', 'banner_red', 'banner_blue'],
  ruins: ['brazier', 'torch'],
  sanctuary: [],
};
export const arenaKey = (id: ArenaId, part: string): string => `arena:${id}:${part}`;
export const sharedKey = (name: string): string => `arena:shared:${name}`;
