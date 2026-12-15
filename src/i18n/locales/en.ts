import { SIM_ES } from './es.sim';
import { simColumn } from '../simTr';
import { column } from '../ui';
/** Idioma: en. Clases, habilidades y arenas desde `simTr`; interfaz desde `ui/`. */
export const EN = { ...SIM_ES, ...simColumn(0), ...column(1) } as const;
