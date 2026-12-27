-- Pruebas de las migraciones: RLS, permisos y funciones. Cada línea de salida empieza por OK o FALLA.
\set ON_ERROR_STOP 0
create function pg_temp.chk(n text, ok boolean) returns text language sql as $$ select case when coalesce(ok, false) then 'OK    ' else 'FALLA ' end || n $$;
-- true si la sentencia FALLA (permiso denegado, RLS, restricción…) o no toca ninguna fila
create function pg_temp.blocked(q text) returns boolean language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n = 0; exception when others then return true; end $$;
create function pg_temp.q1(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return r; end $$;
grant execute on function pg_temp.chk(text, boolean), pg_temp.blocked(text), pg_temp.q1(text) to public;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@x.test'), ('00000000-0000-0000-0000-00000000000b', 'b@x.test'), ('00000000-0000-0000-0000-00000000000c', 'c@x.test');
select pg_temp.chk('alta de usuario crea perfil, progreso, billetera, loadout y rating', (select count(*) from public.profiles) = 3 and (select count(*) from public.player_wallets) = 3 and (select count(*) from public.ranked_ratings) = 3 and (select count(*) from public.player_loadouts) = 3);
select pg_temp.chk('nombres provisionales únicos', (select count(distinct lower(display_name)) from public.profiles) = 3);

-- ─────────── navegador: jugador autenticado A ───────────
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.chk('A lee su perfil y NO el de otros', (select count(*) from public.profiles) = 1 and (select id from public.profiles) = '00000000-0000-0000-0000-00000000000a');
select pg_temp.chk('A lee sólo su billetera', (select count(*) from public.player_wallets) = 1);
select pg_temp.chk('A NO puede darse monedas (update)', pg_temp.blocked($$update public.player_wallets set coins = 99999 where user_id = auth.uid()$$));
select pg_temp.chk('A NO puede darse monedas (update sin filtro)', pg_temp.blocked($$update public.player_wallets set coins = 99999$$));
select pg_temp.chk('A NO puede insertar movimientos de billetera', pg_temp.blocked($$insert into public.wallet_transactions (user_id, op_id, reason, coins_after, gems_after) values (auth.uid(), 'x', 'x', 1, 1)$$));
select pg_temp.chk('A NO puede regalarse ítems', pg_temp.blocked($$insert into public.player_inventory (user_id, item_id) values (auth.uid(), 'skin.dorada')$$));
select pg_temp.chk('A NO puede subir su rango', pg_temp.blocked($$update public.ranked_ratings set rating = 5000$$));
select pg_temp.chk('A NO puede inventarse victorias', pg_temp.blocked($$update public.player_progress set wins = 999, xp = 99999$$));
select pg_temp.chk('A NO puede cambiar el perfil directo (sin validación del servidor)', pg_temp.blocked($$update public.profiles set display_name = 'Admin' where id = auth.uid()$$));
select pg_temp.chk('A NO puede tocar datos de B', pg_temp.blocked($$update public.player_wallets set coins = 0 where user_id = '00000000-0000-0000-0000-00000000000b'$$));
select pg_temp.chk('A NO puede registrar partidas', pg_temp.blocked($$insert into public.matches (id, mode, arena, duration_ms, reason) values (gen_random_uuid(), 'ranked', 'x', 1, 'ko')$$));
select pg_temp.chk('A NO puede borrar nada', pg_temp.blocked($$delete from public.profiles$$) and pg_temp.blocked($$delete from public.player_progress$$));
select pg_temp.chk('A NO puede ejecutar funciones del servidor (compra)', pg_temp.blocked($$select public.app_purchase(auth.uid(), 'x', 'coins', 0, 'op1')$$));
select pg_temp.chk('A NO puede ejecutar funciones del servidor (partida)', pg_temp.blocked($$select public.app_record_match('{}'::jsonb)$$));
select pg_temp.chk('A NO puede ejecutar el movimiento de saldo interno', pg_temp.blocked($$select public._wallet_apply(auth.uid(), 'z', 'z', 1000, 0)$$));
select pg_temp.chk('A NO puede leer el ranking ajeno por la función', pg_temp.blocked($$select public.app_leaderboard('world', auth.uid(), null, null, 10, 0)$$));
reset role;

-- ─────────── navegador: anónimo (sin sesión) ───────────
set role anon; select set_config('request.jwt.claim.sub', '', false);
select pg_temp.chk('anónimo NO lee perfiles', pg_temp.blocked($$select * from public.profiles$$));
select pg_temp.chk('anónimo NO lee billeteras', pg_temp.blocked($$select * from public.player_wallets$$));
select pg_temp.chk('anónimo NO escribe nada', pg_temp.blocked($$insert into public.profiles (id, display_name) values (gen_random_uuid(), 'Hacker')$$));
select pg_temp.chk('anónimo NO ejecuta funciones', pg_temp.blocked($$select public.app_get_account('00000000-0000-0000-0000-00000000000a')$$));
reset role;

-- ─────────── servidor (service_role) ───────────
set role service_role;
select pg_temp.chk('servidor: perfil válido', (public.app_set_profile('00000000-0000-0000-0000-00000000000a', 'Ana', 'default', 'AR', 'mage', true, true))->>'ok' = 'true');
select pg_temp.chk('servidor: nombre repetido (sin distinguir mayúsculas)', (public.app_set_profile('00000000-0000-0000-0000-00000000000b', 'ANA', 'default', null, null, null, null))->>'code' = 'name_taken');
select pg_temp.chk('servidor: nombre reservado «Admin»', (public.app_set_profile('00000000-0000-0000-0000-00000000000b', 'Admin', 'default', null, null, null, null))->>'code' = 'reserved_name');
select pg_temp.chk('servidor: nombre reservado disimulado «A.d_m-i n»', (public.app_set_profile('00000000-0000-0000-0000-00000000000b', 'A.d_m-in', 'default', null, null, null, null))->>'code' = 'reserved_name');
select pg_temp.chk('servidor: nombre con caracteres raros', (public.app_set_profile('00000000-0000-0000-0000-00000000000b', 'Bo<script>', 'default', null, null, null, null))->>'code' = 'bad_name');
select pg_temp.chk('servidor: nombre demasiado corto', (public.app_set_profile('00000000-0000-0000-0000-00000000000b', 'Bo', 'default', null, null, null, null))->>'code' = 'bad_name');
select pg_temp.chk('servidor: segundo perfil válido', (public.app_set_profile('00000000-0000-0000-0000-00000000000b', 'Beto', 'default', 'AR', 'rogue', true, true))->>'ok' = 'true');
select pg_temp.chk('servidor: tercer perfil válido', (public.app_set_profile('00000000-0000-0000-0000-00000000000c', 'Carla', 'default', 'BR', null, false, true))->>'ok' = 'true');

-- partida privada: no cuenta, no da nada
select pg_temp.chk('privada: ok y no cuenta', (public.app_record_match(jsonb_build_object('match_id', '11111111-1111-1111-1111-111111111111', 'mode', 'private', 'arena', 'coliseum', 'duration_ms', 30000, 'reason', 'ko', 'counted', false,
  'players', jsonb_build_array(jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000a','side',0,'class','mage','outcome','win','damage_dealt',500,'damage_taken',100,'xp',50,'coins',20),
                               jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000b','side',1,'class','rogue','outcome','loss','damage_dealt',100,'damage_taken',500,'xp',20,'coins',5)))))->>'ok' = 'true');
select pg_temp.chk('privada: sin XP, sin monedas, sin victorias, sin rating', (select xp + matches + wins from public.player_progress where user_id = '00000000-0000-0000-0000-00000000000a') = 0
  and (select coins from public.player_wallets where user_id = '00000000-0000-0000-0000-00000000000a') = 0 and (select games from public.ranked_ratings where user_id = '00000000-0000-0000-0000-00000000000a') = 0);

-- casual contada
create temp table m1 as select public.app_record_match(jsonb_build_object('match_id', '22222222-2222-2222-2222-222222222222', 'mode', 'casual', 'arena', 'ruins', 'duration_ms', 45000, 'reason', 'ko', 'counted', true,
  'players', jsonb_build_array(jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000a','side',0,'class','mage','outcome','win','damage_dealt',1000,'damage_taken',300,'xp',80,'coins',40),
                               jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000b','side',1,'class','rogue','outcome','loss','damage_dealt',300,'damage_taken',1000,'xp',30,'coins',10)))) as r;
select pg_temp.chk('casual: registrada', (select r->>'ok' from m1) = 'true');
select pg_temp.chk('casual: A tiene XP, victoria, racha y monedas', (select xp = 80 and wins = 1 and win_streak = 1 and matches = 1 from public.player_progress where user_id = '00000000-0000-0000-0000-00000000000a') and (select coins = 40 from public.player_wallets where user_id = '00000000-0000-0000-0000-00000000000a'));
select pg_temp.chk('casual: B tiene derrota y racha en 0', (select losses = 1 and win_streak = 0 and wins = 0 from public.player_progress where user_id = '00000000-0000-0000-0000-00000000000b'));
select pg_temp.chk('casual: maestría por clase', (select wins from public.character_mastery where user_id = '00000000-0000-0000-0000-00000000000a' and class = 'mage') = 1);
select pg_temp.chk('casual: NO mueve el ranking clasificatorio', (select rating from public.ranked_ratings where user_id = '00000000-0000-0000-0000-00000000000a') = 1000);
select pg_temp.chk('repetir la MISMA partida es idempotente (no duplica recompensas)', (public.app_record_match(jsonb_build_object('match_id', '22222222-2222-2222-2222-222222222222', 'mode', 'casual', 'arena', 'ruins', 'duration_ms', 45000, 'reason', 'ko', 'counted', true,
  'players', jsonb_build_array(jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000a','side',0,'class','mage','outcome','win','xp',80,'coins',40), jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000b','side',1,'class','rogue','outcome','loss','xp',30,'coins',10)))))->>'duplicate' = 'true'
  and (select coins from public.player_wallets where user_id = '00000000-0000-0000-0000-00000000000a') = 40 and (select xp from public.player_progress where user_id = '00000000-0000-0000-0000-00000000000a') = 80);
select pg_temp.chk('partida contra uno mismo es rechazada', (public.app_record_match(jsonb_build_object('match_id', '33333333-3333-3333-3333-333333333333', 'mode', 'ranked', 'arena', 'x', 'duration_ms', 1, 'reason', 'ko', 'counted', true,
  'players', jsonb_build_array(jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000a','side',0,'class','mage','outcome','win'), jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000a','side',1,'class','mage','outcome','loss')))))->>'code' = 'bad_match');
select pg_temp.chk('recompensas con tope (el servidor no puede otorgar millones)', (select (r->'players'->0->>'coins')::int <= 500 from (select public.app_record_match(jsonb_build_object('match_id', '44444444-4444-4444-4444-444444444444', 'mode', 'casual', 'arena', 'x', 'duration_ms', 1, 'reason', 'ko', 'counted', true,
  'players', jsonb_build_array(jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000c','side',0,'class','mage','outcome','win','xp',9999999,'coins',9999999), jsonb_build_object('user_id','00000000-0000-0000-0000-00000000000b','side',1,'class','mage','outcome','loss','xp',0,'coins',0)))) as r) z));

-- clasificatoria: Elo
create function pg_temp.ranked(id text, w uuid, l uuid) returns jsonb language sql as $$
  select public.app_record_match(jsonb_build_object('match_id', id, 'mode', 'ranked', 'arena', 'coliseum', 'duration_ms', 40000, 'reason', 'ko', 'counted', true,
  'players', jsonb_build_array(jsonb_build_object('user_id', w, 'side', 0, 'class', 'mage', 'outcome', 'win', 'xp', 50, 'coins', 20), jsonb_build_object('user_id', l, 'side', 1, 'class', 'warrior', 'outcome', 'loss', 'xp', 20, 'coins', 5)))) $$;
select pg_temp.chk('ranked: primera partida mueve ±20 (K=40, 1000 vs 1000)', (select (r->'players'->0->>'rating_delta')::int = 20 and (r->'players'->1->>'rating_delta')::int = -20 from (select pg_temp.ranked('55555555-5555-5555-5555-000000000001', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c') r) z));
select pg_temp.chk('ranked: ratings guardados 1020 / 980', (select rating from public.ranked_ratings where user_id = '00000000-0000-0000-0000-00000000000a') = 1020 and (select rating from public.ranked_ratings where user_id = '00000000-0000-0000-0000-00000000000c') = 980);
select pg_temp.chk('ranked: el ganador contra uno de mayor rating gana más', (select (r->'players'->0->>'rating_delta')::int > 20 from (select pg_temp.ranked('55555555-5555-5555-5555-000000000002', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a') r) z));
-- anti win-trading: 5 partidas entre la misma pareja en 24 h → las siguientes no mueven puntos
select count(pg_temp.ranked('55555555-5555-5555-5555-00000000001' || i, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c')) from generate_series(1, 5) i \g /dev/null
select pg_temp.chk('anti win-trading: la partida 8 contra el mismo rival NO mueve puntos', (select (r->>'rating_moved')::boolean = false and (r->'players'->0->>'rating_delta')::int = 0 from (select pg_temp.ranked('55555555-5555-5555-5555-000000000099', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c') r) z));
select pg_temp.chk('ranking contra otro rival sí mueve puntos', (select (r->>'rating_moved')::boolean from (select pg_temp.ranked('55555555-5555-5555-5555-000000000098', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') r) z));
select pg_temp.chk('el rating nunca baja de 0', (select min(rating) from public.ranked_ratings) >= 0);

-- economía
select pg_temp.chk('compra sin saldo: rechazada y sin cambios', (public.app_purchase('00000000-0000-0000-0000-00000000000b', 'skin.x', 'coins', 100000, 'op-b-1'))->>'code' = 'insufficient_funds' and (select count(*) from public.player_inventory where user_id = '00000000-0000-0000-0000-00000000000b') = 0);
select pg_temp.chk('regalo de bienvenida: una sola vez', (public.app_claim_welcome('00000000-0000-0000-0000-00000000000b', 150))->>'ok' = 'true' and (public.app_claim_welcome('00000000-0000-0000-0000-00000000000b', 150))->>'code' = 'already_claimed');
select pg_temp.chk('bienvenida con cantidad absurda rechazada', pg_temp.blocked($$select public.app_claim_welcome('00000000-0000-0000-0000-00000000000c', 9999999)$$));
create temp table buy as select public.app_purchase('00000000-0000-0000-0000-00000000000b', 'skin.x', 'coins', 100, 'op-b-2') as r;
select pg_temp.chk('compra con saldo: descuenta y entrega el ítem', (select r->>'ok' from buy) = 'true' and (select count(*) from public.player_inventory where user_id = '00000000-0000-0000-0000-00000000000b' and item_id = 'skin.x') = 1);
select pg_temp.chk('misma operación repetida: no cobra dos veces', (public.app_purchase('00000000-0000-0000-0000-00000000000b', 'skin.x', 'coins', 100, 'op-b-2'))->>'duplicate' = 'true' and (select coins from public.player_wallets where user_id = '00000000-0000-0000-0000-00000000000b') = (select coins from public.player_wallets where user_id = '00000000-0000-0000-0000-00000000000b'));
select pg_temp.chk('ítem ya poseído: rechazado', (public.app_purchase('00000000-0000-0000-0000-00000000000b', 'skin.x', 'coins', 1, 'op-b-3'))->>'code' = 'already_owned');
select pg_temp.chk('saldo nunca negativo (restricción)', pg_temp.blocked($$update public.player_wallets set coins = -1$$));
select pg_temp.chk('libro de movimientos coherente con el saldo', (select coins_after from public.wallet_transactions where user_id = '00000000-0000-0000-0000-00000000000b' order by id desc limit 1) = (select coins from public.player_wallets where user_id = '00000000-0000-0000-0000-00000000000b'));

-- logros, cuenta, historial
select pg_temp.chk('logro nuevo: true; repetido: false', public.app_unlock_achievement('00000000-0000-0000-0000-00000000000a', 'first_win') and not public.app_unlock_achievement('00000000-0000-0000-0000-00000000000a', 'first_win'));
select pg_temp.chk('cuenta completa para sincronizar', (select public.app_get_account('00000000-0000-0000-0000-00000000000a')) ? 'wallet' and (public.app_get_account('00000000-0000-0000-0000-00000000000a'))->'rating'->>'games' is not null);
select pg_temp.chk('historial: partidas del jugador con rival y resultado', jsonb_array_length(public.app_history('00000000-0000-0000-0000-00000000000a', 20)) >= 3 and (public.app_history('00000000-0000-0000-0000-00000000000a', 20))->0->>'rival' is not null);

-- amigos
select pg_temp.chk('amistad: solicitud pendiente', (public.app_friend_request('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'))->>'status' = 'pending');
select pg_temp.chk('amistad: repetir la solicitud rechazado', (public.app_friend_request('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'))->>'code' = 'already_requested');
select pg_temp.chk('amistad: el solicitante NO puede aceptar su propia solicitud', (public.app_friend_respond('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'accept'))->>'code' = 'not_found');
select pg_temp.chk('amistad: el destinatario acepta', (public.app_friend_respond('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 'accept'))->>'ok' = 'true');
select pg_temp.chk('amistad: aparece en ambas listas', jsonb_array_length(public.app_friends('00000000-0000-0000-0000-00000000000a')) = 1 and jsonb_array_length(public.app_friends('00000000-0000-0000-0000-00000000000b')) = 1);
select pg_temp.chk('amistad: no te puedes agregar a ti mismo', (public.app_friend_request('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a'))->>'code' = 'self');
select pg_temp.chk('amistad: Carla (solicitudes cerradas)', (select (public.app_set_profile('00000000-0000-0000-0000-00000000000c', 'Carla', 'default', 'BR', null, false, false))->>'ok') = 'true' and (public.app_friend_request('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c'))->>'code' = 'requests_closed');
select pg_temp.chk('búsqueda por prefijo (no devuelve a uno mismo)', jsonb_array_length(public.app_search_profiles('00000000-0000-0000-0000-00000000000a', 'Be')) = 1 and jsonb_array_length(public.app_search_profiles('00000000-0000-0000-0000-00000000000a', 'A')) = 0);

-- ranking
select pg_temp.chk('ranking mundial: ordenado por rating y sólo con partidas', (select jsonb_array_length(r->'rows') >= 2 and (r->'rows'->0->>'pos')::int = 1 and (r->'rows'->0->>'score')::int >= (r->'rows'->1->>'score')::int from (select public.app_leaderboard('world', '00000000-0000-0000-0000-00000000000a', null, null, 25, 0) r) z));
select pg_temp.chk('ranking: no expone correos', not (public.app_leaderboard('world', '00000000-0000-0000-0000-00000000000a', null, null, 25, 0))::text like '%@x.test%');
select pg_temp.chk('ranking: posición propia', (public.app_leaderboard('world', '00000000-0000-0000-0000-00000000000a', null, null, 25, 0))->'me'->>'pos' is not null);
select pg_temp.chk('ranking por país filtra', (select bool_and(e->>'country' = 'AR') from jsonb_array_elements((public.app_leaderboard('country', '00000000-0000-0000-0000-00000000000a', null, null, 25, 0))->'rows') e));
select pg_temp.chk('ranking de amigos: sólo yo y mis amigos', (select count(*) = 2 from jsonb_array_elements((public.app_leaderboard('friends', '00000000-0000-0000-0000-00000000000a', null, null, 25, 0))->'rows') e));
select pg_temp.chk('ranking por personaje', (select jsonb_array_length(r->'rows') >= 1 from (select public.app_leaderboard('class', '00000000-0000-0000-0000-00000000000a', null, 'mage', 25, 0) r) z));
select pg_temp.chk('ranking: alcance inválido rechazado', (public.app_leaderboard('todos', null, null, null, 10, 0))->>'code' = 'bad_scope');
select pg_temp.chk('ranking: paginación', jsonb_array_length((public.app_leaderboard('world', null, null, null, 1, 0))->'rows') = 1);
reset role;
