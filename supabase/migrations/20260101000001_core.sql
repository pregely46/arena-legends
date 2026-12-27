-- ARENA LEGENDS v0.8 · migración 1/3 · tablas centrales de la cuenta online.
-- Se ejecuta UNA vez en Supabase → SQL Editor, en orden (1, 2, 3). No borra nada existente.
-- Principio: el navegador sólo LEE lo suyo. TODA escritura la hace el servidor (clave secreta) mediante las funciones de la migración 3.

create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null,
  avatar        text not null default 'default',
  country       text,                                  -- código ISO de 2 letras, opcional
  favorite_class text,
  show_presence boolean not null default true,         -- aparecer «en línea» ante amigos
  accept_friend_requests boolean not null default true,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  constraint profiles_name_len check (char_length(display_name) between 3 and 16),
  constraint profiles_name_chars check (display_name ~ '^[A-Za-z0-9_ .-]+$'),
  constraint profiles_country check (country is null or country ~ '^[A-Z]{2}$'),
  constraint profiles_class check (favorite_class is null or favorite_class in ('warrior','mage','assassin','archer','barbarian','rogue'))
);
-- nombre único sin distinguir mayúsculas
create unique index if not exists profiles_name_ci on public.profiles (lower(display_name));

create table if not exists public.player_progress (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  xp           bigint not null default 0 check (xp >= 0),
  matches      integer not null default 0 check (matches >= 0),
  wins         integer not null default 0 check (wins >= 0),
  losses       integer not null default 0 check (losses >= 0),
  win_streak   integer not null default 0 check (win_streak >= 0),
  best_streak  integer not null default 0 check (best_streak >= 0),
  damage_dealt bigint not null default 0 check (damage_dealt >= 0),
  updated_at   timestamptz not null default now()
);

create table if not exists public.player_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  coins   bigint not null default 0 check (coins >= 0),
  gems    bigint not null default 0 check (gems >= 0),
  welcome_claimed boolean not null default false,
  updated_at timestamptz not null default now()
);

-- libro de movimientos: cada cambio de saldo deja una fila; (user_id, op_id) único = operación idempotente
create table if not exists public.wallet_transactions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  op_id      text not null,
  reason     text not null,                                   -- 'match' | 'purchase' | 'welcome' | …
  d_coins    bigint not null default 0,
  d_gems     bigint not null default 0,
  coins_after bigint not null,
  gems_after  bigint not null,
  created_at timestamptz not null default now(),
  unique (user_id, op_id)
);
create index if not exists wallet_tx_user on public.wallet_transactions (user_id, id desc);

create table if not exists public.player_inventory (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  item_id     text not null,
  source      text not null default 'purchase',
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists public.player_loadouts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  loadout    jsonb not null default '{}'::jsonb,              -- por clase; el servidor valida la propiedad al empezar cada partida
  updated_at timestamptz not null default now()
);

create table if not exists public.character_mastery (
  user_id uuid not null references public.profiles(id) on delete cascade,
  class   text not null check (class in ('warrior','mage','assassin','archer','barbarian','rogue')),
  xp      bigint not null default 0 check (xp >= 0),
  matches integer not null default 0 check (matches >= 0),
  wins    integer not null default 0 check (wins >= 0),
  primary key (user_id, class)
);

create table if not exists public.player_achievements (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null,
  unlocked_at    timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- Clasificatoria online: independiente de la clasificatoria offline. season = 1 (preparado para temporadas, sin reinicios todavía).
create table if not exists public.ranked_ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  season  integer not null default 1,
  rating  integer not null default 1000 check (rating >= 0),
  games   integer not null default 0 check (games >= 0),
  wins    integer not null default 0 check (wins >= 0),
  losses  integer not null default 0 check (losses >= 0),
  peak    integer not null default 1000,
  updated_at timestamptz not null default now(),
  primary key (user_id, season)
);
create index if not exists ranked_ratings_rank on public.ranked_ratings (season, rating desc, wins desc);

-- Sólo el RESULTADO (nunca los movimientos). El id es el de la partida del servidor → registrar dos veces no duplica nada.
create table if not exists public.matches (
  id          uuid primary key,
  mode        text not null check (mode in ('private','casual','ranked')),
  arena       text not null,
  duration_ms integer not null check (duration_ms >= 0),
  reason      text not null,                                    -- 'ko' | 'time' | 'forfeit' | 'disconnect'
  counted     boolean not null default true,                    -- false: no suma a estadísticas/ranking (salas privadas, abandonos al inicio…)
  ended_at    timestamptz not null default now()
);
create table if not exists public.match_participants (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  side     smallint not null check (side in (0,1)),
  class    text not null,
  outcome  text not null check (outcome in ('win','loss','draw')),
  damage_dealt integer not null default 0,
  damage_taken integer not null default 0,
  rating_before integer, rating_after integer,
  xp_gained integer not null default 0, coins_gained integer not null default 0,
  primary key (match_id, user_id)
);
create index if not exists participants_user on public.match_participants (user_id, match_id);

-- Amistades: una fila por pareja (a < b), estado y quién la pidió.
create table if not exists public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending','accepted')),
  requested_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by in (user_a, user_b))
);
create index if not exists friendships_b on public.friendships (user_b);

-- Perfil + filas vacías al registrarse (nombre provisional único; el jugador lo cambia después con validación del servidor)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text; tries int := 0;
begin
  loop
    nm := 'Luchador' || lpad((floor(random()*100000))::int::text, 5, '0');
    exit when not exists (select 1 from public.profiles where lower(display_name) = lower(nm)) or tries > 20;
    tries := tries + 1;
  end loop;
  insert into public.profiles (id, display_name) values (new.id, nm);
  insert into public.player_progress (user_id) values (new.id);
  insert into public.player_wallets (user_id) values (new.id);
  insert into public.player_loadouts (user_id) values (new.id);
  insert into public.ranked_ratings (user_id) values (new.id);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
