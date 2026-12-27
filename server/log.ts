/** Registro mínimo en una línea. Nunca recibe tokens, correos ni direcciones IP. */
let level: 'silent' | 'info' | 'debug' = 'info';
export const setLogLevel = (l: typeof level): void => { level = l; };
const out = (kind: string, args: unknown[]): void => { console.log(`${new Date().toISOString()} ${kind} ${args.map(String).join(' ')}`); };
export const log = {
  info: (...a: unknown[]): void => { if (level !== 'silent') out('INFO', a); },
  debug: (...a: unknown[]): void => { if (level === 'debug') out('DEBUG', a); },
  error: (...a: unknown[]): void => { if (level !== 'silent') out('ERROR', a); },
};
