-- ARENA LEGENDS v0.8 · migración 3/3 · funciones de negocio (atómicas, idempotentes). SÓLO las puede ejecutar el servidor (service_role).
-- El navegador NO puede llamarlas: se revoca EXECUTE a anon/authenticated/public.

-- ───────── monedas: única puerta de entrada de cambios de saldo ─────────
create or replace function public._wallet_apply(p_user uuid, p_op text, p_reason text, p_dc bigint, p_dg bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare w public.player_wallets; nc bigint; ng bigint; tid bigint;
begin
  select * into w from public.player_wallets where user_id = p_user for update;
  if not found then raise exception 'no_wallet'; end if;
  if exists (select 1 from public.wallet_transactions where user_id = p_user and op_id = p_op) then return false; end if;  -- operación repetida: no se aplica dos veces
  nc := w.coins + p_dc; ng := w.gems + p_dg;
  if nc < 0 or ng < 0 then raise exception 'insufficient_funds'; end if;
  update public.player_wallets set coins = nc, gems = ng, updated_at = now() where user_id = p_user;
  insert into public.wallet_transactions (user_id, op_id, reason, d_coins, d_gems, coins_after, gems_after) values (p_user, p_op, p_reason, p_dc, p_dg, nc, ng);
  return true;
end $$;

-- ───────── cuenta completa (para sincronizar entre dispositivos) ─────────
create or replace function public.app_get_account(p_user uuid) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'profile',   (select to_jsonb(p) - 'last_seen_at' from public.profiles p where p.id = p_user),
    'progress',  (select to_jsonb(g) - 'user_id' from public.player_progress g where g.user_id = p_user),
    'wallet',    (select jsonb_build_object('coins', w.coins, 'gems', w.gems, 'welcome_claimed', w.welcome_claimed) from public.player_wallets w where w.user_id = p_user),
    'inventory', coalesce((select jsonb_agg(i.item_id order by i.item_id) from public.player_inventory i where i.user_id = p_user), '[]'::jsonb),
    'loadout',   coalesce((select l.loadout from public.player_loadouts l where l.user_id = p_user), '{}'::jsonb),
    'mastery',   coalesce((select jsonb_object_agg(m.class, jsonb_build_object('xp', m.xp, 'matches', m.matches, 'wins', m.wins)) from public.character_mastery m where m.user_id = p_user), '{}'::jsonb),
    'achievements', coalesce((select jsonb_agg(a.achievement_id) from public.player_achievements a where a.user_id = p_user), '[]'::jsonb),
    'rating',    (select jsonb_build_object('rating', r.rating, 'games', r.games, 'wins', r.wins, 'losses', r.losses, 'peak', r.peak) from public.ranked_ratings r where r.user_id = p_user and r.season = 1));
$$;

-- ───────── perfil: nombre validado (único, sin nombres reservados), avatar, país, privacidad ─────────
create or replace function public.app_set_profile(p_user uuid, p_name text, p_avatar text, p_country text, p_fav text, p_presence boolean, p_requests boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); flat text;
begin
  if char_length(n) < 3 or char_length(n) > 16 or n !~ '^[A-Za-z0-9_ .-]+$' or n ~ '  ' then return jsonb_build_object('ok', false, 'code', 'bad_name'); end if;
  flat := lower(regexp_replace(n, '[ _.-]', '', 'g'));
  if flat ~ '(admin|moderador|moderator|soporte|support|staff|sistema|system|arenalegends|oficial|official|claude|anthropic)' then return jsonb_build_object('ok', false, 'code', 'reserved_name'); end if;
  if exists (select 1 from public.profiles where lower(display_name) = lower(n) and id <> p_user) then return jsonb_build_object('ok', false, 'code', 'name_taken'); end if;
  if p_country is not null and p_country !~ '^[A-Z]{2}$' then return jsonb_build_object('ok', false, 'code', 'bad_country'); end if;
  update public.profiles set display_name = n, avatar = coalesce(nullif(left(p_avatar, 32), ''), avatar), country = p_country,
    favorite_class = p_fav, show_presence = coalesce(p_presence, show_presence), accept_friend_requests = coalesce(p_requests, accept_friend_requests)
    where id = p_user;
  return jsonb_build_object('ok', true);
exception when check_violation then return jsonb_build_object('ok', false, 'code', 'bad_name');
end $$;

create or replace function public.app_set_loadout(p_user uuid, p_loadout jsonb) returns void
language sql security definer set search_path = public as $$
  update public.player_loadouts set loadout = coalesce(p_loadout, '{}'::jsonb), updated_at = now() where user_id = p_user;
$$;

-- ───────── regalo de bienvenida: una sola vez por cuenta ─────────
create or replace function public.app_claim_welcome(p_user uuid, p_coins integer) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_coins < 0 or p_coins > 1000 then raise exception 'bad_amount'; end if;
  if (select welcome_claimed from public.player_wallets where user_id = p_user for update) then return jsonb_build_object('ok', false, 'code', 'already_claimed'); end if;
  perform public._wallet_apply(p_user, 'welcome', 'welcome', p_coins, 0);
  update public.player_wallets set welcome_claimed = true where user_id = p_user;
  return jsonb_build_object('ok', true, 'coins', p_coins);
end $$;

-- ───────── compra: precio/moneda los decide el CATÁLOGO del servidor; aquí se garantiza saldo, atomicidad e idempotencia ─────────
create or replace function public.app_purchase(p_user uuid, p_item text, p_currency text, p_price integer, p_op text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.player_wallets;
begin
  if p_currency not in ('coins','gems') or p_price < 0 or p_price > 1000000 or coalesce(p_op, '') = '' then return jsonb_build_object('ok', false, 'code', 'bad_request'); end if;
  if exists (select 1 from public.wallet_transactions where user_id = p_user and op_id = p_op) then
    select * into w from public.player_wallets where user_id = p_user;
    return jsonb_build_object('ok', true, 'duplicate', true, 'coins', w.coins, 'gems', w.gems);   -- reintento de la misma operación: no cobra otra vez
  end if;
  if exists (select 1 from public.player_inventory where user_id = p_user and item_id = p_item) then return jsonb_build_object('ok', false, 'code', 'already_owned'); end if;
  begin
    perform public._wallet_apply(p_user, p_op, 'purchase:' || p_item, case when p_currency = 'coins' then -p_price else 0 end, case when p_currency = 'gems' then -p_price else 0 end);
  exception when others then
    if sqlerrm = 'insufficient_funds' then return jsonb_build_object('ok', false, 'code', 'insufficient_funds'); end if;
    raise;
  end;
  insert into public.player_inventory (user_id, item_id, source) values (p_user, p_item, 'purchase');
  select * into w from public.player_wallets where user_id = p_user;
  return jsonb_build_object('ok', true, 'coins', w.coins, 'gems', w.gems);
end $$;

create or replace function public.app_unlock_achievement(p_user uuid, p_id text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.player_achievements (user_id, achievement_id) values (p_user, left(p_id, 40)) on conflict do nothing;
  return found;
end $$;

-- ───────── registrar una partida terminada (idempotente por id de partida) ─────────
-- p = { match_id, mode, arena, duration_ms, reason, counted, players:[{user_id, side, class, outcome, damage_dealt, damage_taken, xp, coins}] }
create or replace function public.app_record_match(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  mid uuid := (p->>'match_id')::uuid; md text := p->>'mode'; cnt boolean := coalesce((p->>'counted')::boolean, false);
  pl jsonb; rows jsonb[] := array[]::jsonb[]; r jsonb; n int; ins int;
  ua uuid; ub uuid; ra int; rb int; ga int; gb int; ea numeric; sa numeric; ka int; kb int; da int; db int;
  pair_recent int; res jsonb := '[]'::jsonb; v_xp int; v_coins int; o text; ba boolean;
begin
  n := jsonb_array_length(p->'players');
  if n <> 2 or md not in ('private','casual','ranked') then return jsonb_build_object('ok', false, 'code', 'bad_match'); end if;
  if (p->'players'->0->>'user_id') is null or (p->'players'->0->>'user_id') = (p->'players'->1->>'user_id') then return jsonb_build_object('ok', false, 'code', 'bad_match'); end if;
  insert into public.matches (id, mode, arena, duration_ms, reason, counted) values (mid, md, left(p->>'arena', 20), greatest(0, (p->>'duration_ms')::int), left(p->>'reason', 20), cnt) on conflict (id) do nothing;
  get diagnostics ins = row_count;
  if ins = 0 then return jsonb_build_object('ok', true, 'duplicate', true); end if;     -- ya registrada: no se repiten recompensas

  -- Elo sólo en clasificatoria contada y con resultado decisivo; anti «win trading»: más de 5 partidas clasificatorias contra el mismo rival en 24 h no mueven puntos
  ua := (p->'players'->0->>'user_id')::uuid; ub := (p->'players'->1->>'user_id')::uuid;
  select r1.rating, r1.games into ra, ga from public.ranked_ratings r1 where r1.user_id = ua and r1.season = 1 for update;
  select r2.rating, r2.games into rb, gb from public.ranked_ratings r2 where r2.user_id = ub and r2.season = 1 for update;
  select count(*) into pair_recent from public.match_participants a join public.match_participants b on a.match_id = b.match_id and a.user_id = ua and b.user_id = ub
    join public.matches m on m.id = a.match_id where m.mode = 'ranked' and m.ended_at > now() - interval '24 hours';
  ba := md = 'ranked' and cnt and pair_recent < 5;
  da := 0; db := 0;
  if ba then
    ka := case when ga < 10 then 40 else 24 end; kb := case when gb < 10 then 40 else 24 end;
    ea := 1.0 / (1.0 + power(10.0, (rb - ra) / 400.0));
    sa := case p->'players'->0->>'outcome' when 'win' then 1.0 when 'loss' then 0.0 else 0.5 end;
    da := round(ka * (sa - ea));  db := round(kb * ((1 - sa) - (1 - ea)));
  end if;

  for i in 0..1 loop
    pl := p->'players'->i; o := pl->>'outcome';
    v_xp := least(greatest(coalesce((pl->>'xp')::int, 0), 0), 1000); v_coins := least(greatest(coalesce((pl->>'coins')::int, 0), 0), 500);
    if not cnt then v_xp := 0; v_coins := 0; end if;
    insert into public.match_participants (match_id, user_id, side, class, outcome, damage_dealt, damage_taken, rating_before, rating_after, xp_gained, coins_gained)
      values (mid, (pl->>'user_id')::uuid, (pl->>'side')::smallint, pl->>'class', o, greatest(0, coalesce((pl->>'damage_dealt')::int, 0)), greatest(0, coalesce((pl->>'damage_taken')::int, 0)),
        case when md = 'ranked' then case i when 0 then ra else rb end end,
        case when md = 'ranked' then case i when 0 then greatest(0, ra + da) else greatest(0, rb + db) end end, v_xp, v_coins);
    if cnt then
      update public.player_progress g set xp = g.xp + v_xp, matches = g.matches + 1,
        wins = g.wins + (o = 'win')::int, losses = g.losses + (o = 'loss')::int,
        win_streak = case o when 'win' then g.win_streak + 1 else 0 end, best_streak = greatest(g.best_streak, case o when 'win' then g.win_streak + 1 else 0 end),
        damage_dealt = g.damage_dealt + greatest(0, coalesce((pl->>'damage_dealt')::int, 0)), updated_at = now() where g.user_id = (pl->>'user_id')::uuid;
      insert into public.character_mastery (user_id, class, xp, matches, wins) values ((pl->>'user_id')::uuid, pl->>'class', v_xp, 1, (o = 'win')::int)
        on conflict (user_id, class) do update set xp = public.character_mastery.xp + excluded.xp, matches = public.character_mastery.matches + 1, wins = public.character_mastery.wins + excluded.wins;
      if v_coins > 0 then perform public._wallet_apply((pl->>'user_id')::uuid, 'match:' || mid::text, 'match', v_coins, 0); end if;
    end if;
    res := res || jsonb_build_object('user_id', pl->>'user_id', 'xp', v_xp, 'coins', v_coins,
      'rating_before', case when md = 'ranked' then case i when 0 then ra else rb end end,
      'rating_delta', case when md = 'ranked' then case i when 0 then da else db end end);
  end loop;

  if ba then
    update public.ranked_ratings set rating = greatest(0, rating + da), peak = greatest(peak, greatest(0, rating + da)), games = games + 1,
      wins = wins + (p->'players'->0->>'outcome' = 'win')::int, losses = losses + (p->'players'->0->>'outcome' = 'loss')::int, updated_at = now() where user_id = ua and season = 1;
    update public.ranked_ratings set rating = greatest(0, rating + db), peak = greatest(peak, greatest(0, rating + db)), games = games + 1,
      wins = wins + (p->'players'->1->>'outcome' = 'win')::int, losses = losses + (p->'players'->1->>'outcome' = 'loss')::int, updated_at = now() where user_id = ub and season = 1;
  end if;
  return jsonb_build_object('ok', true, 'players', res, 'rating_moved', ba);
end $$;

-- ───────── ranking mundial / país / amigos / personaje ─────────
-- p_scope: world | country | friends | class ; devuelve filas ordenadas + la posición propia. Sin jugadores inventados: sólo cuentas reales con partidas clasificatorias.
create or replace function public.app_leaderboard(p_scope text, p_user uuid, p_country text, p_class text, p_limit integer, p_offset integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rows jsonb; me jsonb; lim int := least(greatest(coalesce(p_limit, 25), 1), 50); off int := greatest(coalesce(p_offset, 0), 0); cc text;
begin
  if p_scope not in ('world','country','friends','class') then return jsonb_build_object('ok', false, 'code', 'bad_scope'); end if;
  if p_scope = 'class' and p_class not in ('warrior','mage','assassin','archer','barbarian','rogue') then return jsonb_build_object('ok', false, 'code', 'bad_class'); end if;
  cc := coalesce(p_country, (select country from public.profiles where id = p_user));
  if p_scope = 'class' then
    with base as (
      select m.user_id, m.xp as score, m.wins, m.matches as games, row_number() over (order by m.wins desc, m.xp desc, m.user_id) as pos
      from public.character_mastery m where m.class = p_class and m.matches > 0)
    select coalesce(jsonb_agg(x order by (x->>'pos')::int), '[]'::jsonb) into rows from (
      select jsonb_build_object('pos', b.pos, 'user_id', b.user_id, 'name', p.display_name, 'avatar', p.avatar, 'country', p.country, 'score', b.score, 'wins', b.wins, 'games', b.games,
        'winrate', round(100.0 * b.wins / nullif(b.games, 0)), 'class', p_class) as x
      from base b join public.profiles p on p.id = b.user_id order by b.pos offset off limit lim) q;
    select jsonb_build_object('pos', b.pos, 'wins', b.wins, 'games', b.games) into me from (
      select m.user_id, m.wins, m.matches as games, row_number() over (order by m.wins desc, m.xp desc, m.user_id) as pos from public.character_mastery m where m.class = p_class and m.matches > 0) b where b.user_id = p_user;
  else
    with base as (
      select r.user_id, r.rating as score, r.wins, r.games, row_number() over (order by r.rating desc, r.wins desc, r.user_id) as pos
      from public.ranked_ratings r join public.profiles p on p.id = r.user_id
      where r.season = 1 and r.games > 0
        and (p_scope <> 'country' or p.country = cc)
        and (p_scope <> 'friends' or r.user_id = p_user or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.user_a = p_user and f.user_b = r.user_id) or (f.user_b = p_user and f.user_a = r.user_id)))))
    select coalesce(jsonb_agg(x order by (x->>'pos')::int), '[]'::jsonb) into rows from (
      select jsonb_build_object('pos', b.pos, 'user_id', b.user_id, 'name', p.display_name, 'avatar', p.avatar, 'country', p.country, 'score', b.score, 'wins', b.wins, 'games', b.games,
        'winrate', round(100.0 * b.wins / nullif(b.games, 0)), 'class', p.favorite_class) as x
      from base b join public.profiles p on p.id = b.user_id order by b.pos offset off limit lim) q;
    select jsonb_build_object('pos', b.pos, 'score', b.score, 'wins', b.wins, 'games', b.games) into me from (
      select r.user_id, r.rating as score, r.wins, r.games, row_number() over (order by r.rating desc, r.wins desc, r.user_id) as pos
      from public.ranked_ratings r join public.profiles p on p.id = r.user_id
      where r.season = 1 and r.games > 0 and (p_scope <> 'country' or p.country = cc)
        and (p_scope <> 'friends' or r.user_id = p_user or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.user_a = p_user and f.user_b = r.user_id) or (f.user_b = p_user and f.user_a = r.user_id))))) b
      where b.user_id = p_user;
  end if;
  return jsonb_build_object('ok', true, 'rows', rows, 'me', me);
end $$;

-- ───────── historial online ─────────
create or replace function public.app_history(p_user uuid, p_limit integer) returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(h order by (h->>'t') desc), '[]'::jsonb) from (
    select jsonb_build_object('match_id', m.id, 't', m.ended_at, 'mode', m.mode, 'arena', m.arena, 'duration_ms', m.duration_ms, 'reason', m.reason, 'counted', m.counted,
      'outcome', me.outcome, 'class', me.class, 'rival_class', ot.class, 'rival', op.display_name, 'damage_dealt', me.damage_dealt, 'damage_taken', me.damage_taken,
      'rating_delta', me.rating_after - me.rating_before, 'xp', me.xp_gained, 'coins', me.coins_gained) as h
    from public.match_participants me join public.matches m on m.id = me.match_id
    join public.match_participants ot on ot.match_id = me.match_id and ot.user_id <> me.user_id
    join public.profiles op on op.id = ot.user_id
    where me.user_id = p_user order by m.ended_at desc limit least(greatest(coalesce(p_limit, 20), 1), 50)) q;
$$;

-- ───────── amigos ─────────
create or replace function public.app_search_profiles(p_user uuid, p_query text) returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'name', p.display_name, 'avatar', p.avatar, 'country', p.country) order by p.display_name), '[]'::jsonb) from (
    select * from public.profiles where lower(display_name) like lower(replace(replace(left(coalesce(p_query, ''), 16), '%', ''), '_', '')) || '%' and id <> p_user
      and char_length(btrim(coalesce(p_query, ''))) >= 2 order by display_name limit 10) p;
$$;

create or replace function public.app_friend_request(p_user uuid, p_other uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a uuid := least(p_user, p_other); b uuid := greatest(p_user, p_other); f public.friendships;
begin
  if p_user = p_other then return jsonb_build_object('ok', false, 'code', 'self'); end if;
  if not exists (select 1 from public.profiles where id = p_other) then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  select * into f from public.friendships where user_a = a and user_b = b;
  if found then
    if f.status = 'accepted' then return jsonb_build_object('ok', false, 'code', 'already_friends'); end if;
    if f.requested_by = p_user then return jsonb_build_object('ok', false, 'code', 'already_requested'); end if;
    update public.friendships set status = 'accepted' where user_a = a and user_b = b;          -- solicitud cruzada: se aceptan solas
    return jsonb_build_object('ok', true, 'status', 'accepted');
  end if;
  if not (select accept_friend_requests from public.profiles where id = p_other) then return jsonb_build_object('ok', false, 'code', 'requests_closed'); end if;
  if (select count(*) from public.friendships where requested_by = p_user and status = 'pending') >= 30 then return jsonb_build_object('ok', false, 'code', 'too_many'); end if;
  insert into public.friendships (user_a, user_b, status, requested_by) values (a, b, 'pending', p_user);
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;

-- p_action: accept | reject (rechazar o cancelar una pendiente) | remove (quitar amigo)
create or replace function public.app_friend_respond(p_user uuid, p_other uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a uuid := least(p_user, p_other); b uuid := greatest(p_user, p_other); f public.friendships;
begin
  select * into f from public.friendships where user_a = a and user_b = b for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if p_action = 'accept' then
    if f.status <> 'pending' or f.requested_by = p_user then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    update public.friendships set status = 'accepted' where user_a = a and user_b = b;
  elsif p_action in ('reject','remove') then
    delete from public.friendships where user_a = a and user_b = b;
  else return jsonb_build_object('ok', false, 'code', 'bad_request'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_friends(p_user uuid) returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', o.id, 'name', o.display_name, 'avatar', o.avatar, 'country', o.country, 'status', f.status,
      'incoming', f.status = 'pending' and f.requested_by <> p_user, 'show_presence', o.show_presence,
      'rating', (select r.rating from public.ranked_ratings r where r.user_id = o.id and r.season = 1)) order by o.display_name), '[]'::jsonb)
  from public.friendships f join public.profiles o on o.id = case when f.user_a = p_user then f.user_b else f.user_a end
  where p_user in (f.user_a, f.user_b);
$$;

-- ───────── permisos: sólo el servidor ─────────
do $$ declare fn record; begin
  for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'app\_%' or p.proname like '\_wallet%' or p.proname = 'handle_new_user') loop
    execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    execute format('grant execute on function %s to service_role', fn.sig);
  end loop;
end $$;
