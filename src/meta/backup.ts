import { Profile, sanitizeProfile } from './profile';
import { Progress, sanitizeProgress } from './progress';

/**
 * Copia de seguridad de la partida en un archivo JSON (exportar/importar). Es la única forma de llevar el progreso a otro
 * navegador o dispositivo: NO hay sincronización ni cuentas. El checksum sólo detecta archivos dañados o editados a medias.
 */
export const BACKUP_APP = 'arena-legends';
export const BACKUP_FORMAT = 1;
export const BACKUP_MAX = 2_000_000;

export interface BackupBody { profile: Profile; progress: Progress; settings: unknown; /** v0.7: estado de la tienda (se valida al importar con el catálogo vigente) */ shop?: unknown }
export interface BackupFile { app: string; format: number; exportedAt: number; checksum: string; body: BackupBody }

/** FNV-1a de 32 bits en hexadecimal (suficiente para detectar corrupción, no es una firma). */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
export function exportBackup(body: BackupBody, now = Date.now()): string {
  const f: BackupFile = { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now, checksum: checksum(JSON.stringify(body)), body };
  return JSON.stringify(f, null, 1);
}
export type BackupError = 'size' | 'json' | 'app' | 'format' | 'checksum' | 'empty';
export type BackupResult = { ok: true; body: BackupBody; exportedAt: number } | { ok: false; error: BackupError };

/** Valida un archivo de copia de seguridad. Nada se aplica hasta que esto devuelve ok; todo se limpia con los validadores normales. */
export function parseBackup(text: string, now = Date.now()): BackupResult {
  if (typeof text !== 'string' || text.length > BACKUP_MAX) return { ok: false, error: 'size' };
  let f: Partial<BackupFile>;
  try { f = JSON.parse(text); } catch { return { ok: false, error: 'json' }; }
  if (!f || typeof f !== 'object' || f.app !== BACKUP_APP) return { ok: false, error: 'app' };
  if (f.format !== BACKUP_FORMAT) return { ok: false, error: 'format' };
  if (!f.body || typeof f.body !== 'object' || !f.body.profile || !f.body.progress) return { ok: false, error: 'empty' };
  if (f.checksum !== checksum(JSON.stringify(f.body))) return { ok: false, error: 'checksum' };
  const profile = sanitizeProfile(f.body.profile);
  const progress = sanitizeProgress(f.body.progress, now);
  return { ok: true, exportedAt: typeof f.exportedAt === 'number' ? f.exportedAt : 0, body: { profile, progress, settings: f.body.settings, ...(f.body.shop !== undefined ? { shop: f.body.shop } : {}) } };
}
