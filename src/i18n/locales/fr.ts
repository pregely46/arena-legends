import { SIM_ES } from './es.sim';
import { simColumn } from '../simTr';
import { column } from '../ui';
/** Idioma: fr. Clases, habilidades y arenas desde `simTr`; interfaz desde `ui/`. */
export const FR = { ...SIM_ES, ...simColumn(2), ...column(3) } as const;
