/** Configuración pública del modo online (inyectada al compilar desde online.config.json; sin secretos). */
declare const __ONLINE_CONFIG__: { serverUrl: string; supabaseUrl: string; supabasePublishableKey: string } | undefined;
export interface OnlineConfig { serverUrl: string; supabaseUrl: string; supabasePublishableKey: string }
export function onlineConfig(): OnlineConfig {
  const base: OnlineConfig = typeof __ONLINE_CONFIG__ !== 'undefined' && __ONLINE_CONFIG__ ? { ...__ONLINE_CONFIG__ } : { serverUrl: '', supabaseUrl: '', supabasePublishableKey: '' };
  // un servidor de desarrollo local puede indicarse con ?server=ws://127.0.0.1:8787, pero SÓLO si la página corre en local:
  // aceptar un servidor cualquiera desde un enlace permitiría robar la sesión de una cuenta
  try {
    const l = location, q = new URLSearchParams(l.search).get('server');
    const local = l.protocol === 'file:' || l.hostname === 'localhost' || l.hostname === '127.0.0.1';
    if (q && local && /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(q)) base.serverUrl = q;
  } catch { /* sin DOM */ }
  return base;
}
