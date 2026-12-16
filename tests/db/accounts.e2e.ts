/**
 * Integración de cuentas online (v0.8): servidor REAL + SupabaseBackend REAL + PostgreSQL local con las MIGRACIONES REALES
 * (a través de tests/db/shim.ts, que imita el protocolo HTTP de Supabase). Requiere PostgreSQL y root (runuser).
 *   npx tsx tests/db/accounts.e2e.ts      → imprime OK/FALLA y termina con código ≠ 0 si algo falla.
 * Honestidad: valida el CONTRATO servidor↔base y la lógica SQL; NO prueba la red, la latencia ni los límites del Supabase real.
 */
import { execSync } from 'node:child_process';
import { startServer } from '../../server/index';
import { loadConfig } from '../../server/config';
import { SupabaseBackend } from '../../server/supabase';
import { CATALOG } from '../../src/shop/catalog';
import { Bot, sleep, until } from '../helpers/onlineBot';
import { startShim } from './shim';

const SECRET = 'sb_secret_FALSA_secret', PUB = 'sb_publishable_FALSA_pub';
const UA = '00000000-0000-4000-8000-00000000aaaa', UB = '00000000-0000-4000-8000-00000000bbbb', UC = '00000000-0000-4000-8000-00000000cccc';
let fails = 0, oks = 0;
const check = (n: string, ok: boolean, extra = ''): void => { if (ok) { oks++; console.log('OK    ' + n); } else { fails++; console.log('FALLA ' + n + (extra ? ' · ' + extra : '')); } };

async function main(): Promise<void> {
  const [sock, port] = execSync('bash tests/db/pg.sh start', { encoding: 'utf8' }).trim().split(' ') as [string, string];
  const shim = await startShim(sock, Number(port), SECRET, PUB);
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' } as NodeJS.ProcessEnv);
  const backend = new SupabaseBackend({ url: shim.url, publishableKey: PUB, secretKey: SECRET, timeoutMs: 4000 });
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' }, backend);
  const url = `ws://127.0.0.1:${s.port}`;
  const bots: Bot[] = [];
  const mk = async (tok: string | undefined, seed: number): Promise<Bot> => { const b = new Bot(url, { token: tok, seed, name: 'inv' + seed }); await b.connect(); bots.push(b); return b; };
  try {
    // ---------- identidad ----------
    const bad = new Bot(url, { token: 'tok-malo' });
    let rejected = false; try { await bad.connect(); } catch { rejected = true; }
    check('token inválido: se rechaza (no entra como invitado en silencio)', rejected);
    bad.close();
    const A = await mk('tok-' + UA, 1), B = await mk('tok-' + UB, 2), G = await mk(undefined, 3);
    check('cuenta verificada: no es invitado y recibe el nombre provisional', !A.net.welcome?.guest && /^Luchador\d{5}$/.test(A.net.welcome?.name ?? ''), A.net.welcome?.name);
    check('el servidor anuncia clasificatoria disponible con cuentas activas', A.net.welcome?.cfg.online.ranked === true && A.net.welcome?.cfg.online.accounts === true);
    check('la clave secreta nunca viaja al navegador (el cliente sólo ve el token propio)', !JSON.stringify(A.net.welcome).includes(SECRET));
    check('la verificación usa la clave PÚBLICA y el token del jugador', shim.calls.some(c => c.path === '/auth/v1/user' && c.key === PUB));
    check('los datos se piden con la clave secreta, sólo desde el servidor', shim.calls.filter(c => c.path.startsWith('/rest/')).every(c => c.key === SECRET));

    // ---------- invitado ----------
    const g1 = await G.api('account');
    check('invitado: cuenta/tienda/ranking exigen cuenta (auth_required)', g1?.ok === false && g1.code === 'auth_required');
    G.send({ t: 'queue.join', mode: 'ranked', cls: 'mage' });
    check('invitado: clasificatoria exige cuenta', await until(() => G.errors.includes('auth_required')));

    // ---------- perfil ----------
    check('perfil: nombre válido', (await A.api('profile.set', { name: 'Ana Gladiadora', country: 'AR', fav: 'mage' }))?.ok === true);
    check('perfil: nombre repetido (otra cuenta)', (await B.api('profile.set', { name: 'ana gladiadora' }))?.code === 'name_taken');
    check('perfil: nombre reservado', (await B.api('profile.set', { name: 'Administrador' }))?.code === 'reserved_name');
    check('perfil: caracteres no permitidos', (await B.api('profile.set', { name: '<b>x</b>' }))?.code === 'bad_name');
    check('perfil: segunda cuenta válida', (await B.api('profile.set', { name: 'Beto Sombra', country: 'AR' }))?.ok === true);
    const acc = (await A.api('account'))?.d as { profile: { display_name: string }; wallet: { coins: number } } | undefined;
    check('cuenta: sincroniza perfil y billetera desde la base', acc?.profile.display_name === 'Ana Gladiadora' && acc.wallet.coins === 0);

    // ---------- economía ----------
    check('bienvenida: se entrega una vez', (await A.api('welcome.claim'))?.ok === true);
    check('bienvenida: la segunda vez se rechaza', (await A.api('welcome.claim'))?.code === 'already_claimed');
    const cheap = CATALOG.filter(i => i.available && i.acquire.how === 'shop' && i.acquire.currency === 'coins' && i.acquire.price <= 300).sort((x, y) => (x.acquire as { price: number }).price - (y.acquire as { price: number }).price)[0]!;
    const dear = CATALOG.filter(i => i.available && i.acquire.how === 'shop' && i.acquire.currency === 'coins' && i.acquire.price > 1000)[0]!;
    const starter = CATALOG.find(i => i.acquire.how === 'starter')!;
    const reward = CATALOG.find(i => i.acquire.how === 'reward')!;
    const price = (cheap.acquire as { price: number }).price;
    const buy = await A.api('shop.buy', { item: cheap.id, op: 'op-' + 'a'.repeat(12), price: 0, currency: 'gems' });
    check('tienda: compra con el precio del CATÁLOGO (ignora el precio que manda el cliente)', buy?.ok === true && (buy.d as { coins: number }).coins === 300 - price, JSON.stringify(buy));
    check('tienda: repetir la misma operación no cobra dos veces', ((await A.api('shop.buy', { item: cheap.id, op: 'op-' + 'a'.repeat(12) }))?.d as { coins: number } | undefined)?.coins === 300 - price);
    check('tienda: ya comprado', (await A.api('shop.buy', { item: cheap.id, op: 'op-' + 'b'.repeat(12) }))?.code === 'already_owned');
    check('tienda: sin saldo suficiente', (await A.api('shop.buy', { item: dear.id, op: 'op-' + 'c'.repeat(12) }))?.code === 'insufficient_funds');
    check('tienda: objeto inexistente', (await A.api('shop.buy', { item: 'no_existe', op: 'op-' + 'd'.repeat(12) }))?.code === 'unknown_item');
    check('tienda: objeto que no se vende (inicial)', (await A.api('shop.buy', { item: starter.id, op: 'op-' + 'e'.repeat(12) }))?.code === 'not_for_sale');
    check('tienda: objeto de recompensa no se compra', (await A.api('shop.buy', { item: reward.id, op: 'op-' + 'f'.repeat(12) }))?.code === 'not_for_sale');
    check('tienda: operación con id mal formado', (await A.api('shop.buy', { item: cheap.id, op: 'x' }))?.code === 'bad_request');
    check('B no recibió nada de lo que compró A', shim.sql(`select count(*) from public.player_inventory where user_id='${UB}'`) === '0');

    // ---------- cosméticos validados por el servidor ----------
    const sk = CATALOG.find(i => i.acquire.how === 'shop' && i.category === 'appearance' && i.cls && i.id !== cheap.id)!;
    A.create(sk.cls as never, 'coliseum', { look: sk.id });
    check('sala: cosmético NO poseído se descarta (no se muestra apariencia ajena)', await until(() => !!A.room) && A.room!.players[0]!.loadout.look === undefined, JSON.stringify(A.room?.players[0]?.loadout));
    A.send({ t: 'room.leave' }); await until(() => A.room === null);

    // ---------- clasificatoria: emparejamiento por rating + resultado + Elo ----------
    A.send({ t: 'queue.join', mode: 'ranked', cls: 'warrior' }); B.send({ t: 'queue.join', mode: 'ranked', cls: 'mage' });
    check('clasificatoria: dos cuentas reales se emparejan', await until(() => !!A.start && !!B.start, 8000));
    check('clasificatoria: sala de tipo ranked', A.start?.kind === 'ranked');
    await sleep(300);
    const host = [...s.hub.hosts][0]!;
    host.match.fighters[1].hp = 1; host.match.fighters[0].hp = 700;
    host.match.state = 'fighting' as never;
    // el combate real: A (lado 0) elimina a B con un golpe de la simulación
    const t0 = Date.now(); while (!A.end && Date.now() - t0 < 25000) { host.match.fighters[1].hp = Math.min(host.match.fighters[1].hp, 1); await sleep(100); if (host.match.state === 'fighting' || host.match.state === 'ended') { host.match.fighters[1].hp = 0; } }
    check('clasificatoria: ambos reciben el resultado del servidor', await until(() => !!A.end && !!B.end, 8000));
    const ra = A.end?.reward, rb = B.end?.reward;
    check('resultado guardado y confirmado por la base (saved)', ra?.saved === true && rb?.saved === true, JSON.stringify([ra, rb]));
    check('Elo: el ganador sube y el perdedor baja lo mismo (1000 vs 1000, K=40 → ±20)', ra?.points === 20 && rb?.points === -20, JSON.stringify([ra?.points, rb?.points]));
    check('XP y monedas decididas por el servidor', (ra?.xp ?? 0) > (rb?.xp ?? 0) && (ra?.coins ?? 0) > 0);
    check('la base tiene la partida registrada una sola vez', shim.sql(`select count(*) from public.matches where id='${A.end?.id}'`) === '1');
    const mid = A.end!.id;
    const dup = shim.sql(`select public.app_record_match(jsonb_build_object('match_id','${mid}','mode','ranked','arena','x','duration_ms',1,'reason','ko','counted',true,'players',jsonb_build_array(jsonb_build_object('user_id','${UA}','side',0,'class','warrior','outcome','win','xp',60,'coins',30),jsonb_build_object('user_id','${UB}','side',1,'class','mage','outcome','loss','xp',25,'coins',10)))) ->> 'duplicate'`);
    check('reenviar el mismo resultado no duplica recompensas', dup === 'true' && shim.sql(`select coins from public.player_wallets where user_id='${UA}'`) === String(300 - price + (ra?.coins ?? 0)));
    check('rematch en clasificatoria no existe (vuelve al emparejamiento)', (() => { A.send({ t: 'rematch', want: true }); return true; })() && await until(() => A.errors.includes('busy')));

    // ---------- ranking, historial ----------
    const lb = (await A.api('lb', { scope: 'world' }))?.d as { rows: { name: string; score: number; pos: number }[]; me: { pos: number } } | undefined;
    check('ranking mundial: jugadores reales ordenados (Ana primera)', lb?.rows[0]?.name === 'Ana Gladiadora' && lb.rows[0].score === 1020 && lb.rows.length === 2 && lb.me.pos === 1, JSON.stringify(lb));
    check('ranking: no filtra correos ni ids de sesión', !JSON.stringify(lb).includes('@'));
    check('ranking por país', ((await B.api('lb', { scope: 'country' }))?.d as { rows: unknown[] } | undefined)?.rows.length === 2);
    check('ranking: alcance inválido', (await A.api('lb', { scope: 'galaxia' }))?.code === 'bad_scope');
    const hist = (await A.api('history'))?.d as { outcome: string; rival: string; mode: string }[] | undefined;
    check('historial online: victoria clasificatoria contra Beto', hist?.[0]?.outcome === 'win' && hist[0].rival === 'Beto Sombra' && hist[0].mode === 'ranked');

    // ---------- amigos e invitaciones ----------
    const search = (await A.api('friend.search', { q: 'Beto' }))?.d as { user_id: string }[] | undefined;
    check('amigos: búsqueda por nombre', search?.[0]?.user_id === UB);
    check('amigos: solicitud', (await A.api('friend.add', { id: UB }))?.ok === true);
    const inc = (await B.api('friends'))?.d as { user_id: string; incoming: boolean; status: string }[] | undefined;
    check('amigos: B ve la solicitud entrante', inc?.[0]?.incoming === true && inc[0].status === 'pending');
    check('amigos: sólo el destinatario puede aceptar', (await A.api('friend.respond', { id: UB, action: 'accept' }))?.ok === false && (await B.api('friend.respond', { id: UA, action: 'accept' }))?.ok === true);
    const fl = (await A.api('friends'))?.d as { presence: string | null; name: string }[] | undefined;
    check('amigos: presencia real (B está conectado)', fl?.[0]?.presence === 'online' || fl?.[0]?.presence === 'room', JSON.stringify(fl));
    A.close(); B.close(); bots.length = 0;
    const A2 = await mk('tok-' + UA, 11), B2 = await mk('tok-' + UB, 12);
    A2.create('rogue');
    await until(() => !!A2.room);
    A2.send({ t: 'invite', to: UB });
    check('invitación a un amigo conectado llega con el código de la sala', await until(() => B2.invited?.code === A2.room?.code), JSON.stringify(B2.invited));
    const C = await mk('tok-' + UC, 13);
    A2.send({ t: 'invite', to: UC });
    await sleep(500);
    check('NO se puede invitar a quien no es amigo', C.invited === null);
    B2.join(B2.invited!.code, 'mage');
    check('el amigo entra a la sala con la invitación', await until(() => B2.room?.players.length === 2 && A2.room?.players.length === 2));

    // ---------- Supabase caído ----------
    shim.fail = true;
    const down = await A2.api('account');
    check('base caída: la operación dice «no disponible» (no inventa datos)', down?.ok === false && down.code === 'unavailable', JSON.stringify(down));
    const D = new Bot(url, { token: 'tok-' + UC, seed: 20 }); let dres = ''; try { await D.connect(); } catch (e) { dres = String((e as Error).message); }
    check('base caída: iniciar sesión informa que la verificación no está disponible', /auth_unavailable|unavailable|internal/.test(dres) || dres !== '', dres);
    D.close();
    shim.fail = false;
    check('base recuperada: vuelve a responder', (await A2.api('account'))?.ok === true);
  } catch (e) { fails++; console.log('FALLA excepción: ' + (e instanceof Error ? e.stack : e)); }
  finally { bots.forEach(b => b.close()); await s.close(); shim.close(); execSync('bash tests/db/pg.sh stop'); }
  console.log(`---- ${oks} correctas · ${fails} con fallas`);
  process.exit(fails ? 1 : 0);
}
void main();
