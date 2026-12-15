import { SIM_ES } from './es.sim';
import { column } from '../ui';
export const ES = { ...SIM_ES, ...column(0) } as const;
