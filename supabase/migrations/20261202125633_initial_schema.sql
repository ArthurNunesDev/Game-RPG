-- Game RPG: perfis e personagens com aparência modular.
-- A validação de `appearance` espelha src/game/character/catalog.ts; ao adicionar peças lá,
-- crie uma nova migration atualizando private.is_valid_character_appearance.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Perfis
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_name text;
begin
  candidate_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Aventureiro'
  );

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    'player_' || left(replace(new.id::text, '-', ''), 12),
    left(candidate_name, 50)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created_game_rpg
  after insert on auth.users
  for each row execute function private.handle_new_user();

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Por enquanto cada usuário só enxerga o próprio perfil; a visibilidade entre membros
-- de um grupo entra junto com as salas de jogo.
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Validação da aparência
-- ---------------------------------------------------------------------------

create or replace function private.is_hex_color(value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(value) = 'string' and (value #>> '{}') ~ '^#[0-9a-f]{6}$';
$$;

create or replace function private.is_number_between(value jsonb, min_value numeric, max_value numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(value) = 'number' and (value #>> '{}')::numeric between min_value and max_value;
$$;

create or replace function private.has_exact_keys(value jsonb, expected text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(value) = 'object'
    and (select coalesce(array_agg(k order by k), '{}') from jsonb_object_keys(value) as k)
      = (select array_agg(e order by e) from unnest(expected) as e);
$$;

create or replace function private.is_valid_character_appearance(appearance jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  body_sources constant text[] := array['knight', 'mage', 'barbarian', 'rogue'];
  head_sources constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'rogue_hooded'];
  headwear_options constant text[] := array['none', 'knight_helmet', 'mage_hat', 'barbarian_hat'];
  cape_options constant text[] := array['none', 'knight', 'mage', 'barbarian', 'rogue'];
  main_hand_options constant text[] := array[
    'none', 'sword_1h', 'sword_2h', 'axe_1h', 'axe_2h', 'mug', 'wand', 'staff',
    'knife', 'crossbow_1h', 'crossbow_2h', 'throwable'
  ];
  two_handed constant text[] := array['sword_2h', 'axe_2h', 'staff', 'crossbow_2h'];
  off_hand_options constant text[] := array[
    'none', 'sword_offhand', 'axe_offhand', 'knife_offhand', 'shield_badge', 'shield_rectangle',
    'shield_round', 'shield_spike', 'shield_barbarian', 'spellbook', 'spellbook_open'
  ];
  regions constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape'];
  parts jsonb;
  equipment jsonb;
  tints jsonb;
  proportions jsonb;
  region text;
begin
  if not private.has_exact_keys(appearance, array['version', 'parts', 'equipment', 'tints', 'proportions']) then
    return false;
  end if;
  if appearance -> 'version' <> '1'::jsonb then
    return false;
  end if;

  parts := appearance -> 'parts';
  equipment := appearance -> 'equipment';
  tints := appearance -> 'tints';
  proportions := appearance -> 'proportions';

  if not private.has_exact_keys(parts, regions)
    or not private.has_exact_keys(equipment, array['mainHand', 'offHand'])
    or not private.has_exact_keys(tints, regions)
    or not private.has_exact_keys(proportions, array['height', 'build', 'headSize']) then
    return false;
  end if;

  if not (
    (parts ->> 'head') = any(head_sources)
    and (parts ->> 'body') = any(body_sources)
    and (parts ->> 'arms') = any(body_sources)
    and (parts ->> 'legs') = any(body_sources)
    and (parts ->> 'headwear') = any(headwear_options)
    and (parts ->> 'cape') = any(cape_options)
    and (equipment ->> 'mainHand') = any(main_hand_options)
    and (equipment ->> 'offHand') = any(off_hand_options)
  ) then
    return false;
  end if;

  if (equipment ->> 'mainHand') = any(two_handed) and (equipment ->> 'offHand') <> 'none' then
    return false;
  end if;

  foreach region in array regions loop
    if not private.is_hex_color(tints -> region) then
      return false;
    end if;
  end loop;

  return private.is_number_between(proportions -> 'height', 0.85, 1.15)
    and private.is_number_between(proportions -> 'build', 0.85, 1.2)
    and private.is_number_between(proportions -> 'headSize', 0.8, 1.25);
end;
$$;

-- ---------------------------------------------------------------------------
-- Personagens
-- ---------------------------------------------------------------------------

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null
    check (char_length(btrim(name)) between 2 and 32 and name = btrim(name)),
  appearance jsonb not null
    check (private.is_valid_character_appearance(appearance)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index characters_owner_id_idx on public.characters (owner_id, created_at desc);

create trigger characters_set_updated_at
  before update on public.characters
  for each row execute function private.set_updated_at();

create or replace function private.enforce_character_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  max_characters constant integer := 12;
begin
  -- Serializa inserções do mesmo dono para a contagem não sofrer corrida.
  perform pg_advisory_xact_lock(hashtextextended('characters:' || new.owner_id::text, 0));
  if (select count(*) from public.characters where owner_id = new.owner_id) >= max_characters then
    raise exception 'Limite de % personagens por conta atingido.', max_characters
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger characters_enforce_limit
  before insert on public.characters
  for each row execute function private.enforce_character_limit();

alter table public.characters enable row level security;

revoke all on public.characters from anon, authenticated;
grant select, delete on public.characters to authenticated;
grant insert (name, appearance) on public.characters to authenticated;
grant update (name, appearance) on public.characters to authenticated;

create policy "characters_select_own"
  on public.characters for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "characters_insert_own"
  on public.characters for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "characters_update_own"
  on public.characters for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "characters_delete_own"
  on public.characters for delete
  to authenticated
  using (owner_id = (select auth.uid()));
