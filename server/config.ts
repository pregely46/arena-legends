/** Configuración del servidor desde variables de entorno (validada al arrancar; nunca imprime valores secretos). */
export interface ServerConfig {
  port: number; host: string; env: 'development' | 'production' | 'test';
  allowedOrigins: string[]; allowNoOrigin: boolean; trustProxy: boolean;
  maxConnections: number; maxConnPerIp: number; maxConcurrentMatches: number; maxRooms: number;
  reconnectGraceSec: number; pauseBudgetSec: number; roomTtlSec: number; endedRoomTtlSec: number;
  snapshotEvery: number; guestCosmetics: 'starter' | 'any'; logLevel: 'silent' | 'info' | 'debug';
  supabaseUrl: string | null; supabasePublishableKey: string | null; supabaseSecretKey: string | null;
}

const num = (e: NodeJS.ProcessEnv, k: string, d: number, lo: number, hi: number, errs: string[]): number => {
  const raw = e[k];
  if (raw === undefined || raw === '') return d;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < lo || n > hi) { errs.push(`${k} debe ser un número entre ${lo} y ${hi}`); return d; }
  return n;
};

export function loadConfig(e: NodeJS.ProcessEnv = process.env): { cfg: ServerConfig; errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  const env = (e.NODE_ENV === 'production' ? 'production' : e.NODE_ENV === 'test' ? 'test' : 'development');
  const origins = (e.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  for (const o of origins) if (!/^https?:\/\/[^\s/]+$/.test(o)) errors.push(`ALLOWED_ORIGINS: «${o}» no es un origen válido (ej.: https://usuario.github.io, sin barra final)`);
  if (env === 'production' && origins.length === 0) errors.push('ALLOWED_ORIGINS es obligatorio en producción (ej.: https://pregely46.github.io)');
  const url = e.SUPABASE_URL?.trim() || null;
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) errors.push('SUPABASE_URL no parece una URL de proyecto de Supabase (https://<id>.supabase.co)');
  const pub = e.SUPABASE_PUBLISHABLE_KEY?.trim() || null, sec = e.SUPABASE_SECRET_KEY?.trim() || null;
  if (url && (!pub || !sec)) warnings.push('SUPABASE_URL está definida pero faltan SUPABASE_PUBLISHABLE_KEY y/o SUPABASE_SECRET_KEY: las cuentas online quedan desactivadas');
  if (!url && (pub || sec)) warnings.push('Hay claves de Supabase pero falta SUPABASE_URL: las cuentas online quedan desactivadas');
  const cfg: ServerConfig = {
    port: num(e, 'PORT', 8787, 1, 65535, errors), host: '0.0.0.0', env,
    allowedOrigins: origins, allowNoOrigin: env !== 'production' || e.ALLOW_NO_ORIGIN === '1', trustProxy: e.TRUST_PROXY ? e.TRUST_PROXY === '1' : env === 'production',
    maxConnections: num(e, 'MAX_CONNECTIONS', 40, 2, 2000, errors), maxConnPerIp: num(e, 'MAX_CONN_PER_IP', 6, 1, 100, errors),
    maxConcurrentMatches: num(e, 'MAX_CONCURRENT_MATCHES', 6, 1, 200, errors), maxRooms: num(e, 'MAX_ROOMS', 60, 1, 1000, errors),
    reconnectGraceSec: num(e, 'RECONNECT_GRACE_SEC', 25, 5, 120, errors), pauseBudgetSec: num(e, 'PAUSE_BUDGET_SEC', 12, 0, 60, errors),
    roomTtlSec: num(e, 'ROOM_TTL_SEC', 600, 30, 7200, errors), endedRoomTtlSec: num(e, 'ENDED_ROOM_TTL_SEC', 300, 10, 3600, errors),
    snapshotEvery: num(e, 'SNAPSHOT_EVERY', 3, 1, 12, errors),
    guestCosmetics: e.GUEST_COSMETICS === 'any' ? 'any' : 'starter', logLevel: e.LOG_LEVEL === 'debug' ? 'debug' : e.LOG_LEVEL === 'silent' ? 'silent' : 'info',
    supabaseUrl: url, supabasePublishableKey: pub, supabaseSecretKey: sec,
  };
  return { cfg, errors, warnings };
}
