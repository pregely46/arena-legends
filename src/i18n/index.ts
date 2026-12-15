import { ES } from './locales/es';
import { EN } from './locales/en';
import { PT } from './locales/pt';
import { FR } from './locales/fr';
import { IT } from './locales/it';
import { DE } from './locales/de';

/**
 * Internacionalización centralizada. Las claves son estables (`menu.play`, `ab.mage.a1.d`…); el español es la lengua de
 * referencia (define las claves) y el inglés el respaldo. Añadir un idioma = un archivo en `locales/` + una línea en `LANGS`.
 * Sin dependencias del motor ni del navegador: se prueba en Node.
 */
export type Key = keyof typeof ES;
export type Dict = Record<Key, string>;
export type Lang = 'es' | 'en' | 'pt' | 'fr' | 'it' | 'de';
/** Idiomas con su nombre nativo (se muestran así, no sólo con banderas). `html` es el valor de `<html lang>`. */
export const LANGS: readonly { id: Lang; native: string; html: string }[] = [
  { id: 'es', native: 'Español', html: 'es' }, { id: 'en', native: 'English', html: 'en' }, { id: 'pt', native: 'Português', html: 'pt-BR' },
  { id: 'fr', native: 'Français', html: 'fr' }, { id: 'it', native: 'Italiano', html: 'it' }, { id: 'de', native: 'Deutsch', html: 'de' },
];
export const FALLBACK_LANG: Lang = 'en';
export const DICTS: Record<Lang, Dict> = { es: ES, en: EN, pt: PT, fr: FR, it: IT, de: DE };
export const isLang = (v: unknown): v is Lang => LANGS.some(l => l.id === v);

/** Elige el idioma a partir de las preferencias del navegador (`navigator.languages`). Sin coincidencia → inglés. */
export function detectLang(prefs: readonly string[] | undefined | null): Lang {
  for (const p of prefs ?? []) {
    const base = String(p).toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return FALLBACK_LANG;
}

let cur: Lang = FALLBACK_LANG;
const listeners = new Set<(l: Lang) => void>();
export const getLang = (): Lang => cur;
export function setLang(l: Lang): void {
  if (!isLang(l) || l === cur) return;
  cur = l;
  try { document.documentElement.lang = LANGS.find(x => x.id === l)!.html; } catch { /* sin DOM */ }
  for (const f of listeners) f(l);
}
/** Avisa cuando cambia el idioma; devuelve la función para dejar de escuchar. */
export function onLang(f: (l: Lang) => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }

/** Texto de una clave con parámetros `{nombre}`. Si falta en el idioma actual cae al inglés y, por último, al español (nunca devuelve vacío). */
export function t(key: Key, params?: Record<string, string | number>): string {
  let s: string | undefined = DICTS[cur][key] ?? DICTS[FALLBACK_LANG][key] ?? ES[key];
  if (s === undefined) s = String(key);
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
  return s;
}
/** Igual que `t` pero para claves construidas en tiempo de ejecución (p. ej. `ab.${cls}.${slot}.n`). */
export const tk = (key: string, params?: Record<string, string | number>): string => t(key as Key, params);
/** Número con la coma decimal del idioma actual. */
export const num = (n: number, digits = 0): string => n.toLocaleString(cur === 'pt' ? 'pt-BR' : cur, { minimumFractionDigits: digits, maximumFractionDigits: digits });
