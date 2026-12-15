import { SIM_ES } from './es.sim';
import { simColumn } from '../simTr';
import { column } from '../ui';
/** Idioma: it. Clases, habilidades y arenas desde `simTr`; interfaz desde `ui/`. */
export const IT = { ...SIM_ES, ...simColumn(3), ...column(4) } as const;
