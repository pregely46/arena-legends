import { SIM_ES } from './es.sim';
import { simColumn } from '../simTr';
import { column } from '../ui';
/** Idioma: pt. Clases, habilidades y arenas desde `simTr`; interfaz desde `ui/`. */
export const PT = { ...SIM_ES, ...simColumn(1), ...column(2) } as const;
