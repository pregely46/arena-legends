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
    if (q === 'none' && local) base.serverUrl = '';   // pruebas: simula una compilación sin servidor configurado
    if (q && local && /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(q)) base.serverUrl = q;
    const sb = new URLSearchParams(l.search).get('supabase'), pk = new URLSearchParams(l.search).get('pubkey');
    if (local && sb && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(sb)) { base.supabaseUrl = sb; if (pk && /^[A-Za-z0-9_.-]{8,200}$/.test(pk)) base.supabasePublishableKey = pk; }   // simulador local de pruebas
  } catch { /* sin DOM */ }
  return base;
}
