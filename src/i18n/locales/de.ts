import { SIM_ES } from './es.sim';
import { column } from '../ui';
/** Textos de clases y arenas: pendientes de traducir (por ahora, español). */
export const DE = { ...SIM_ES, ...column(5) } as const;
