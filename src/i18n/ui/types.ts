/** Seis traducciones por clave, en este orden: es, en, pt (Brasil), fr, it, de. */
export type Row = readonly [string, string, string, string, string, string];
export const rows = <T extends Record<string, Row>>(x: T): T => x;
export const LANG_ORDER = ['es', 'en', 'pt', 'fr', 'it', 'de'] as const;
