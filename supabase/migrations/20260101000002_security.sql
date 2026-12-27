-- ARENA LEGENDS v0.8 · migración 2/3 · seguridad: RLS + permisos explícitos.
-- Resultado: con la clave PÚBLICA (la del navegador) un jugador sólo puede LEER sus propios datos y los datos públicos de ranking.
-- Nadie puede escribir monedas, gemas, rango, victorias, inventario ni resultados desde el navegador: sólo el servidor (clave secreta).

alter table public.profiles            enable row level security;
alter table public.player_progress     enable row level security;
alter table public.player_wallets      enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.player_inventory    enable row level security;
alter table public.player_loadouts     enable row level security;
alter table public.character_mastery   enable row level security;
alter table public.player_achievements enable row level security;
alter table public.ranked_ratings      enable row level security;
alter table public.matches             enable row level security;
alter table public.match_participants  enable row level security;
alter table public.friendships         enable row level security;

-- 1) Quitar TODO lo que Supabase concede por defecto y volver a conceder lo mínimo.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

-- 2) Lectura de lo propio (sólo rol «authenticated»; «anon» no lee nada).
grant select on public.profiles, public.player_progress, public.player_wallets, public.wallet_transactions,
                public.player_inventory, public.player_loadouts, public.character_mastery, public.player_achievements,
                public.ranked_ratings, public.match_participants, public.matches, public.friendships to authenticated;

create policy profiles_read_own      on public.profiles            for select to authenticated using (id = (select auth.uid()));
create policy progress_read_own      on public.player_progress     for select to authenticated using (user_id = (select auth.uid()));
create policy wallet_read_own        on public.player_wallets      for select to authenticated using (user_id = (select auth.uid()));
create policy wallet_tx_read_own     on public.wallet_transactions for select to authenticated using (user_id = (select auth.uid()));
create policy inventory_read_own     on public.player_inventory    for select to authenticated using (user_id = (select auth.uid()));
create policy loadouts_read_own      on public.player_loadouts     for select to authenticated using (user_id = (select auth.uid()));
create policy mastery_read_own       on public.character_mastery   for select to authenticated using (user_id = (select auth.uid()));
create policy achievements_read_own  on public.player_achievements for select to authenticated using (user_id = (select auth.uid()));
create policy ratings_read_own       on public.ranked_ratings      for select to authenticated using (user_id = (select auth.uid()));
create policy participants_read_own  on public.match_participants  for select to authenticated using (user_id = (select auth.uid()));
create policy matches_read_own       on public.matches             for select to authenticated using (
  exists (select 1 from public.match_participants p where p.match_id = matches.id and p.user_id = (select auth.uid())));
create policy friendships_read_own   on public.friendships         for select to authenticated using ((select auth.uid()) in (user_a, user_b));

-- 3) NO hay políticas ni permisos de insert/update/delete para anon/authenticated: cualquier intento falla.
--    El rol service_role (clave secreta, sólo en el servidor) ignora RLS y es quien escribe.
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
