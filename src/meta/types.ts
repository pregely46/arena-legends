import type { ArenaId, Difficulty } from '../sim/config';
import type { ClassId } from './profile';

/**
 * Tipos de identidad y de resultado, separados de la IA y de las pantallas (preparación para un futuro multijugador;
 * hoy no hay servidor, cuentas ni emparejamiento).
 */
export type TeamId = 0 | 1 | 2 | 3;
/** Quién controla a un luchador. Hoy sólo existen «humano local» e «IA»; las demás se añadirán con el multijugador. */
export type ControllerKind = 'local' | 'ai';
export interface PlayerIdentity { id: string; name: string; avatar: string; frame: string; title: string }
export interface FighterSetup { slot: number; team: TeamId; cls: ClassId; controller: ControllerKind; identity?: PlayerIdentity }
export type MatchMode = 'casual' | 'ranked' | 'training';

/** Resumen de una partida terminada: lo único que necesita el sistema de progresión (no depende de Phaser ni de la IA). */
export interface MatchSummary {
  id: string; mode: Exclude<MatchMode, 'training'>; ranked: boolean;
  player: ClassId; rival: ClassId; diff: Difficulty; arena: ArenaId;
  /** 0 = ganó el jugador, 1 = ganó el rival, −1 = empate. */
  winner: number; time: number; abandoned?: boolean; t?: number;
  dealt: number; taken: number; interrupts: number; ultInterrupts: number; dodges: number; bigDodges: number;
  projFired: number; projHit: number; meleeThrown: number; meleeHit: number;
  /** Vida del jugador al terminar (0..1). */
  hpFrac: number;
}
