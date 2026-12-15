import type { ArenaId, Difficulty, SlotId } from '../sim/config';
import type { ClassId } from '../meta/profile';
import { tk, t } from './index';

/** Ayudantes para los textos que antes vivían en la simulación (clases, habilidades, arenas). */
export const className = (id: string): string => tk(`cls.${id}.name`);
export const classTag = (id: string): string => tk(`cls.${id}.tag`);
export const abilityName = (cls: ClassId, slot: SlotId): string => (slot === 'dodge' ? t('ab.dodge.n') : tk(`ab.${cls}.${slot}.n`));
export const abilityDesc = (cls: ClassId, slot: SlotId): string => (slot === 'dodge' ? t('ab.dodge.d') : tk(`ab.${cls}.${slot}.d`));
export const arenaName = (id: ArenaId): string => tk(`arena.${id}.n`);
export const arenaTag = (id: ArenaId): string => tk(`arena.${id}.tag`);
export const diffName = (d: Difficulty): string => tk(`diff.${d}`);
/** Nombre de rango con división: «Oro II» (Maestro y Leyenda no llevan división). */
export const rankLabel = (rankId: string, division: number): string => (division > 0 ? `${tk(`rank.${rankId}`)} ${['', 'I', 'II', 'III'][division]}` : tk(`rank.${rankId}`));
