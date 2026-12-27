/**
 * Cuentas online (v0.8): inicio de sesión con Supabase Auth mediante fetch a sus endpoints oficiales (sin librerías).
 * Sólo usa la clave PÚBLICA (publishable). No guarda contraseñas: se envían una vez por HTTPS y se descartan; en el dispositivo
 * sólo quedan los tokens de sesión (revocables cerrando sesión). La contraseña nunca pasa por nuestro servidor de partidas.
 */
import type { KV } from './client';

export interface AuthSession { access: string; refresh: string; exp: number; uid: string }
export type AuthErr = 'invalid_credentials' | 'email_not_confirmed' | 'user_already_exists' | 'weak_password' | 'bad_email' | 'rate_limit' | 'network' | 'disabled' | 'unknown';
export type AuthRes<T = void> = { ok: true; d: T } | { ok: false; code: AuthErr };
export interface AuthOpts { url: string; key: string; kv: KV | null; fetchImpl?: typeof fetch; now?: () => number }

const KEY = 'arenaLegends.auth';

function mapError(status: number, body: { error_code?: string; code?: string | number; msg?: string; error_description?: string; message?: string } | null): AuthErr {
  const c = String(body?.error_code ?? body?.code ?? '');
  const m = String(body?.msg ?? body?.error_description ?? body?.message ?? '').toLowerCase();
  if (c === 'invalid_credentials' || m.includes('invalid login')) return 'invalid_credentials';
  if (c === 'email_not_confirmed' || m.includes('not confirmed')) return 'email_not_confirmed';
  if (c === 'user_already_exists' || c === 'email_exists' || m.includes('already registered')) return 'user_already_exists';
  if (c === 'weak_password' || m.includes('password should')) return 'weak_password';
  if (c === 'validation_failed' || m.includes('valid email') || m.includes('invalid format')) return 'bad_email';
  if (status === 429 || c.includes('rate_limit')) return 'rate_limit';
  if (c === 'signup_disabled' || c === 'email_provider_disabled') return 'disabled';
  return 'unknown';
}

export const validEmail = (e: string): boolean => e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
/** Misma regla que el servidor de Supabase por defecto (mínimo 6): pedimos 8 para jugadores nuevos. */
export const validPassword = (p: string): boolean => p.length >= 8 && p.length <= 72;

export class Auth {
  private f: typeof fetch; private now: () => number;
  session: AuthSession | null = null;
  constructor(private o: AuthOpts) {
    this.f = o.fetchImpl ?? fetch.bind(globalThis); this.now = o.now ?? Date.now;
    try { const raw = o.kv?.getItem(KEY); if (raw) { const s = JSON.parse(raw) as AuthSession; if (s && typeof s.access === 'string' && typeof s.refresh === 'string' && typeof s.uid === 'string') this.session = s; } } catch { /* sesión ilegible: se ignora */ }
  }
  get signedIn(): boolean { return !!this.session; }

  private store(s: AuthSession | null): void { this.session = s; try { if (s) this.o.kv?.setItem(KEY, JSON.stringify(s)); else this.o.kv?.removeItem(KEY); } catch { /* sin almacenamiento */ } }
  private async call(path: string, body: unknown, bearer?: string): Promise<{ status: number; json: Record<string, unknown> | null }> {
    const h: Record<string, string> = { apikey: this.o.key, 'content-type': 'application/json' };
    if (bearer) h.authorization = 'Bearer ' + bearer;
    const r = await this.f(this.o.url + path, { method: 'POST', headers: h, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(12000) });
    let json: Record<string, unknown> | null = null; try { json = await r.json() as Record<string, unknown>; } catch { /* sin cuerpo */ }
    return { status: r.status, json };
  }
  private fromToken(j: Record<string, unknown>): AuthSession | null {
    const u = j.user as { id?: string } | undefined;
    if (typeof j.access_token !== 'string' || typeof j.refresh_token !== 'string' || !u?.id) return null;
    const ttl = typeof j.expires_in === 'number' ? j.expires_in : 3600;
    return { access: j.access_token, refresh: j.refresh_token, exp: this.now() + ttl * 1000, uid: u.id };
  }

  async signIn(email: string, password: string): Promise<AuthRes<AuthSession>> {
    if (!validEmail(email)) return { ok: false, code: 'bad_email' };
    try {
      const { status, json } = await this.call('/auth/v1/token?grant_type=password', { email, password });
      if (status === 200 && json) { const s = this.fromToken(json); if (s) { this.store(s); return { ok: true, d: s }; } }
      return { ok: false, code: mapError(status, json) };
    } catch { return { ok: false, code: 'network' }; }
  }

  /** Registro. Si el proyecto exige confirmar el correo no hay sesión todavía: `d` es null y el jugador debe revisar su correo. */
  async signUp(email: string, password: string): Promise<AuthRes<AuthSession | null>> {
    if (!validEmail(email)) return { ok: false, code: 'bad_email' };
    if (!validPassword(password)) return { ok: false, code: 'weak_password' };
    try {
      const { status, json } = await this.call('/auth/v1/signup', { email, password });
      if (status === 200 && json) {
        const s = this.fromToken(json); if (s) { this.store(s); return { ok: true, d: s }; }
        // Supabase devuelve un usuario sin identidades cuando el correo ya existe (para no revelar cuentas): lo tratamos como éxito neutro
        return { ok: true, d: null };
      }
      return { ok: false, code: mapError(status, json) };
    } catch { return { ok: false, code: 'network' }; }
  }

  async recover(email: string): Promise<AuthRes> {
    if (!validEmail(email)) return { ok: false, code: 'bad_email' };
    try {
      const { status, json } = await this.call('/auth/v1/recover', { email });
      return status === 200 ? { ok: true, d: undefined } : { ok: false, code: mapError(status, json) };
    } catch { return { ok: false, code: 'network' }; }
  }

  /** Token válido para el servidor de partidas (renueva si falta menos de 1 minuto). null = hay que iniciar sesión de nuevo. */
  async token(): Promise<string | null> {
    const s = this.session; if (!s) return null;
    if (s.exp - this.now() > 60000) return s.access;
    try {
      const { status, json } = await this.call('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh });
      if (status === 200 && json) { const n = this.fromToken(json); if (n) { this.store(n); return n.access; } }
      if (status === 400 || status === 401 || status === 403) this.store(null);   // sesión revocada o vencida
    } catch { /* sin red: se reintenta; se devuelve el token actual si aún no venció del todo */ if (s.exp > this.now()) return s.access; }
    return null;
  }

  async signOut(): Promise<void> {
    const s = this.session; this.store(null);
    if (s) { try { await this.call('/auth/v1/logout', {}, s.access); } catch { /* la sesión local ya se borró */ } }
  }
}
