import { SIM_TR1 } from './simTr1';
import { SIM_TR2 } from './simTr2';
import type { SIM_ES } from './locales/es.sim';
/** Traducciones de clases/habilidades/arenas, por clave: [en, pt, fr, it, de]. */
export const SIM_TR = { ...SIM_TR1, ...SIM_TR2 };
/** Diccionario de un idioma (0 = en, 1 = pt, 2 = fr, 3 = it, 4 = de). */
export const simColumn = (i: number): { [K in keyof typeof SIM_ES]: string } =>
  Object.fromEntries(Object.entries(SIM_TR).map(([k, v]) => [k, v[i]])) as { [K in keyof typeof SIM_ES]: string };
