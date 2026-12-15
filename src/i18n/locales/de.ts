import { SIM_ES } from './es.sim';
import { simColumn } from '../simTr';
import { column } from '../ui';
/** Idioma: de. Clases, habilidades y arenas desde `simTr`; interfaz desde `ui/`. */
export const DE = { ...SIM_ES, ...simColumn(4), ...column(5) } as const;
