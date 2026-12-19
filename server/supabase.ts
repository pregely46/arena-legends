/**
 * Implementación de Backend con Supabase, SIN librerías: sólo fetch a los endpoints oficiales.
 *  - Identidad: el navegador inicia sesión con Supabase Auth (clave PÚBLICA) y manda su token; aquí se verifica llamando a
 *    GET /auth/v1/user (nunca se confía en datos del cliente).
 *  - Datos: todas las lecturas/escrituras pasan por funciones SQL (supabase/migrations) con la clave SECRETA, que sólo existe
 *    en las variables de entorno del servidor.
 * Si Supabase no responde, las operaciones devuelven 'unavailable' y NO se inventa ningún resultado guardado.
 */
import type { ApiError, ApiOp, MatchEnd } from '../src/net/protocol';
import { ITEM_BY_ID } from '../src/shop/catalog';
import { COSMETICS, DEFAULTS } from '../src/meta/cosmetics';
import { validLoadout, LOADOUT_KEYS } from '../src/net/protocol';
import { sanitizeLoadout, type Backend, type ApiResult, type Identity } from './backend';
import { FIGHTER_IDS, type ClassId } from '../src/sim/config';
import { MIN_COUNTED_SEC, WELCOME_COINS, outcomeOf, rewardFor } from './rewards';
import { log } from './log';

type Fetch = typeof fetch;
export interface SupabaseOpts { url: string; publishableKey: string; secretKey: string; fetchImpl?: Fetch; timeoutMs?: number }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RESERVED_STARTERS = new Set<string>();   // ids base gratuitos (se calculan una vez)

/** Ids que todo jugador posee sin comprar: objetos 'starter' del catálogo y los cosméticos por defecto/gratuitos. */
function freeIds(): Set<string> {
  if (RESERVED_STARTERS.size) return RESERVED_STARTERS;
  for (const it of Object.values(ITEM_BY_ID)) if (it.acquire.how === 'starter') RESERVED_STARTERS.add(it.id);
  for (const id of Object.values(DEFAULTS)) RESERVED_STARTERS.add(id);
  for (const c of COSMETICS) if (c.unlock.t === 'default') RESERVED_STARTERS.add(c.id);
  return RESERVED_STARTERS;
}
/** Todo lo que posee una cuenta = gratis + inventario comprado + cosméticos que acompañan a lo comprado. */
export function ownedSet(inventory: string[]): Set<string> {
  const s = new Set(freeIds());
  for (const id of inventory) { s.add(id); const c = ITEM_BY_ID[id]?.cos; if (c) s.add(c); }
  return s;
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

export class SupabaseBackend implements Backend {
  readonly accounts = true;
  private f: Fetch; private timeout: number;
  constructor(private o: SupabaseOpts) { this.f = o.fetchImpl ?? fetch; this.timeout = o.timeoutMs ?? 8000; }

  private headers(key: string, bearer?: string): Record<string, string> {
    const h: Record<string, string> = { apikey: key, 'content-type': 'application/json' };
    // las claves nuevas (sb_…) NO son JWT: sólo van en «apikey». Las antiguas (eyJ…) también como Bearer.
    if (bearer) h.authorization = 'Bearer ' + bearer; else if (key.startsWith('eyJ')) h.authorization = 'Bearer ' + key;
    return h;
  }
  private async rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
    const r = await this.f(`${this.o.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: this.headers(this.o.secretKey), body: JSON.stringify(args), signal: AbortSignal.timeout(this.timeout) });
    if (!r.ok) throw new Error(`rpc ${fn}: HTTP ${r.status}`);       // sin cuerpo: nunca se filtran detalles internos
    return await r.json() as T;
  }

  async verify(token: string): Promise<Identity | null> {
    let uid: string;
    try {
      const r = await this.f(`${this.o.url}/auth/v1/user`, { headers: this.headers(this.o.publishableKey, token), signal: AbortSignal.timeout(this.timeout) });
      if (r.status === 401 || r.status === 403) return null;
      if (!r.ok) throw new Error('auth HTTP ' + r.status);
      const u = await r.json() as { id?: string };
      if (!u.id || !UUID.test(u.id)) return null;
      uid = u.id;
    } catch (e) { log.error('auth.verify', (e as Error).message); throw e; }
    const acc = await this.account(uid);
    if (!acc) return null;
    const rating = (acc.rating as { rating?: number } | null)?.rating ?? null;
    return { userId: uid, name: (acc.profile as { display_name: string }).display_name, rank: null, points: rating, owned: ownedSet((acc.inventory as string[]) ?? []) };
  }

  private async account(uid: string): Promise<Record<string, unknown> | null> {
    const a = await this.rpc<Record<string, unknown> | null>('app_get_account', { p_user: uid });
    return a && a.profile ? a : null;
  }

  async saveMatch(end: MatchEnd, ids: [string | null, string | null], kind: 'casual' | 'ranked'): Promise<MatchEnd['reward'][] | null> {
    if (!ids[0] || !ids[1] || ids[0] === ids[1]) return null;      // una partida con invitado o consigo mismo no se guarda
    const counted = end.counted && (end.reason === 'finished' || end.time >= MIN_COUNTED_SEC);
    const players = [0, 1].map(i => {
      const side = i as 0 | 1, o = outcomeOf(end.result.winner, side), r = rewardFor(o, kind);
      return { user_id: ids[i], side, class: end.players[i]!.cls, outcome: o, damage_dealt: end.players[i]!.damageDealt, damage_taken: end.players[i]!.damageTaken, xp: r.xp, coins: r.coins };
    });
    try {
      const res = await this.rpc<{ ok: boolean; duplicate?: boolean; players?: { rating_delta: number | null; xp: number; coins: number }[] }>('app_record_match',
        { p: { match_id: end.id, mode: kind, arena: 'n/d', duration_ms: Math.round(end.time * 1000), reason: end.reason, counted, players } });
      if (!res.ok) return null;
      if (res.duplicate || !res.players) return [{ saved: true }, { saved: true }];
      return res.players.map(p => ({ saved: true, xp: p.xp, coins: p.coins, points: p.rating_delta ?? undefined }));
    } catch (e) { log.error('saveMatch', (e as Error).message); return null; }       // sin confirmación de la base: NO se afirma que se guardó
  }

  async api(uid: string, op: ApiOp, a: Record<string, unknown>): Promise<ApiResult> {
    try { return await this.dispatch(uid, op, a); }
    catch (e) { log.error('api', op, (e as Error).message); return { ok: false, code: 'unavailable' }; }
  }

  private async dispatch(uid: string, op: ApiOp, a: Record<string, unknown>): Promise<ApiResult> {
    const bad = (code: ApiError = 'bad_request'): ApiResult => ({ ok: false, code });
    switch (op) {
      case 'account': { const acc = await this.account(uid); return acc ? { ok: true, d: acc } : bad('not_found'); }
      case 'profile.set': {
        const name = str(a.name, 40), avatar = str(a.avatar, 32) ?? 'default';
        const country = a.country === null || a.country === undefined || a.country === '' ? null : str(a.country, 2);
        const fav = a.fav === null || a.fav === undefined ? null : str(a.fav, 12);
        if (!name) return bad('bad_name');
        const r = await this.rpc<{ ok: boolean; code?: ApiError }>('app_set_profile', { p_user: uid, p_name: name, p_avatar: avatar, p_country: country, p_fav: fav,
          p_presence: typeof a.presence === 'boolean' ? a.presence : null, p_requests: typeof a.requests === 'boolean' ? a.requests : null });
        return r.ok ? { ok: true, d: { name: name.trim() } } : bad(r.code ?? 'bad_request');
      }
      case 'welcome.claim': {
        const r = await this.rpc<{ ok: boolean; code?: ApiError; coins?: number }>('app_claim_welcome', { p_user: uid, p_coins: WELCOME_COINS });
        return r.ok ? { ok: true, d: { coins: r.coins } } : bad(r.code ?? 'already_claimed');
      }
      case 'shop.buy': {
        const id = str(a.item, 60), op = str(a.op, 64);
        if (!id || !op || !/^[A-Za-z0-9_.:-]{8,64}$/.test(op)) return bad();
        const it = ITEM_BY_ID[id];
        if (!it) return bad('unknown_item');
        // El PRECIO, la MONEDA y la DISPONIBILIDAD salen del catálogo del servidor, jamás del cliente.
        if (!it.available || it.acquire.how !== 'shop') return bad('not_for_sale');
        const r = await this.rpc<{ ok: boolean; code?: ApiError; coins?: number; gems?: number; duplicate?: boolean }>('app_purchase',
          { p_user: uid, p_item: id, p_currency: it.acquire.currency, p_price: it.acquire.price, p_op: op });
        return r.ok ? { ok: true, d: { coins: r.coins, gems: r.gems, item: id } } : bad(r.code ?? 'bad_request');
      }
      case 'loadout.save': {
        // guarda lo que lleva puesto: por clase (apariencia, arma…) o «common» (anillo, avatar, marco, título). Sólo lo que realmente posee.
        const slot = str(a.cls, 12), l = a.loadout;
        if (!slot || !(slot === 'common' || (FIGHTER_IDS as string[]).includes(slot)) || !validLoadout(l) || !l) return bad();
        const acc = await this.account(uid); if (!acc) return bad('not_found');
        const owned = ownedSet((acc.inventory as string[]) ?? []);
        const full = sanitizeLoadout((slot === 'common' ? 'warrior' : slot) as ClassId, l, owned, false);
        const IDENT = ['ring', 'avatar', 'frame', 'title'] as const;
        const clean: Record<string, string> = {};
        for (const k of LOADOUT_KEYS) { const v = full[k]; if (!v) continue; if ((slot === 'common') === (IDENT as readonly string[]).includes(k)) clean[k] = v; }
        const stored = { ...((acc.loadout as Record<string, unknown>) ?? {}), [slot]: clean };
        await this.rpc('app_set_loadout', { p_user: uid, p_loadout: stored });
        return { ok: true, d: { loadout: stored } };
      }
      case 'lb': {
        const scope = str(a.scope, 10) ?? 'world';
        const off = typeof a.offset === 'number' ? Math.max(0, Math.min(500, Math.floor(a.offset))) : 0;
        const r = await this.rpc<{ ok: boolean; code?: ApiError }>('app_leaderboard', { p_scope: scope, p_user: uid, p_country: str(a.country, 2), p_class: str(a.cls, 12), p_limit: 15, p_offset: off });
        return r.ok ? { ok: true, d: r } : bad(r.code ?? 'bad_scope');
      }
      case 'history': return { ok: true, d: await this.rpc('app_history', { p_user: uid, p_limit: 20 }) };
      case 'friends': return { ok: true, d: await this.rpc('app_friends', { p_user: uid }) };
      case 'friend.search': { const q = str(a.q, 16); if (!q || q.trim().length < 2) return bad(); return { ok: true, d: await this.rpc('app_search_profiles', { p_user: uid, p_query: q.trim() }) }; }
      case 'friend.add': {
        const other = str(a.id, 36); if (!other || !UUID.test(other)) return bad();
        const r = await this.rpc<{ ok: boolean; code?: ApiError; status?: string }>('app_friend_request', { p_user: uid, p_other: other });
        return r.ok ? { ok: true, d: { status: r.status } } : bad(r.code);
      }
      case 'friend.respond': {
        const other = str(a.id, 36), act = str(a.action, 8);
        if (!other || !UUID.test(other) || !act || !['accept', 'reject', 'remove'].includes(act)) return bad();
        const r = await this.rpc<{ ok: boolean; code?: ApiError }>('app_friend_respond', { p_user: uid, p_other: other, p_action: act });
        return r.ok ? { ok: true } : bad(r.code);
      }
    }
  }
}
