-- Papéis de conta, ficha do personagem, NPCs do mestre, campanhas com PIN e sessões.
-- Segue a lógica do REALMS: o papel preferido do perfil define a interface e como a pessoa entra
-- nas campanhas (mestre cria; jogador e observador entram pelo PIN fixo da campanha).

-- ---------------------------------------------------------------------------
-- Papel preferido
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column preferred_role text check (preferred_role in ('gm', 'player', 'observer'));

grant update (preferred_role) on public.profiles to authenticated;

create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select preferred_role from public.profiles where id = (select auth.uid());
$$;

revoke all on function private.current_role() from public, anon;
grant execute on function private.current_role() to authenticated;

-- ---------------------------------------------------------------------------
-- Ficha e NPCs
-- ---------------------------------------------------------------------------

create or replace function private.is_valid_character_sheet(sheet jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(sheet) = 'object'
    and pg_column_size(sheet) <= 65536
    and (not sheet ? 'abilities' or (jsonb_typeof(sheet -> 'abilities') = 'array' and jsonb_array_length(sheet -> 'abilities') <= 40))
    and (not sheet ? 'inventory' or (jsonb_typeof(sheet -> 'inventory') = 'array' and jsonb_array_length(sheet -> 'inventory') <= 100));
$$;

alter table public.characters
  add column kind text not null default 'hero' check (kind in ('hero', 'npc')),
  add column disposition text check (disposition in ('enemy', 'ally', 'neutral')),
  add column sheet jsonb not null default '{}'::jsonb,
  add constraint characters_disposition_matches_kind check ((kind = 'npc') = (disposition is not null)),
  add constraint characters_sheet_valid check (private.is_valid_character_sheet(sheet));

grant insert (kind, disposition, sheet) on public.characters to authenticated;
grant update (disposition, sheet) on public.characters to authenticated;

-- Heróis: 12 por conta. NPCs (bestiário do mestre): 150.
create or replace function private.enforce_character_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  max_characters integer := case when new.kind = 'npc' then 150 else 12 end;
begin
  perform pg_advisory_xact_lock(hashtextextended('characters:' || new.owner_id::text, 0));
  if (select count(*) from public.characters where owner_id = new.owner_id and kind = new.kind) >= max_characters then
    raise exception 'Limite de % personagens por conta atingido.', max_characters
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop policy "characters_insert_own" on public.characters;
create policy "characters_insert_own"
  on public.characters for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and (
      (kind = 'hero' and (select private.current_role()) in ('gm', 'player'))
      or (kind = 'npc' and (select private.current_role()) = 'gm')
    )
  );

-- ---------------------------------------------------------------------------
-- Campanhas
-- ---------------------------------------------------------------------------

create or replace function private.generate_campaign_pin()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  -- Sem caracteres ambíguos (0/O, 1/I). 32 símbolos: cada byte mod 32 é uniforme.
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(md5(gen_random_uuid()::text || clock_timestamp()::text), 'hex');
  result text := '';
begin
  for i in 0 .. 7 loop
    result := result || substr(alphabet, 1 + (get_byte(bytes, i) % 32), 1);
  end loop;
  return result;
end;
$$;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 60 and title = btrim(title)),
  description text not null default '' check (char_length(description) <= 1000),
  map_id text check (map_id ~ '^[a-z0-9_]{2,40}$'),
  pin text not null unique default private.generate_campaign_pin() check (pin ~ '^[A-Z2-9]{8}$'),
  session_status text not null default 'idle' check (session_status in ('idle', 'live')),
  session_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index campaigns_owner_id_idx on public.campaigns (owner_id, updated_at desc);

create trigger campaigns_set_updated_at
  before update on public.campaigns
  for each row execute function private.set_updated_at();

create or replace function private.track_session_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.session_status is distinct from old.session_status then
    new.session_started_at := case when new.session_status = 'live' then now() else null end;
  end if;
  return new;
end;
$$;

create trigger campaigns_track_session_status
  before update on public.campaigns
  for each row execute function private.track_session_status();

create table public.campaign_members (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('gm', 'player', 'observer')),
  character_id uuid references public.characters(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

create index campaign_members_user_id_idx on public.campaign_members (user_id);
create index campaign_members_character_id_idx on public.campaign_members (character_id) where character_id is not null;

create or replace function private.add_campaign_owner_as_gm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.owner_id, 'gm')
  on conflict (campaign_id, user_id) do nothing;
  return new;
end;
$$;

revoke all on function private.add_campaign_owner_as_gm() from public, anon, authenticated;

create trigger campaigns_add_owner_as_gm
  after insert on public.campaigns
  for each row execute function private.add_campaign_owner_as_gm();

-- Só o próprio herói (de jogador ou mestre) pode ser levado para a campanha; observador não leva.
create or replace function private.validate_member_character()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.character_id is null then
    return new;
  end if;
  if new.role = 'observer' then
    raise exception 'Observadores não levam personagens.' using errcode = 'check_violation';
  end if;
  if not exists (
    select 1 from public.characters c
    where c.id = new.character_id and c.owner_id = new.user_id and c.kind = 'hero'
  ) then
    raise exception 'Personagem inválido para esta campanha.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function private.validate_member_character() from public, anon, authenticated;

create trigger campaign_members_validate_character
  before insert or update of character_id on public.campaign_members
  for each row execute function private.validate_member_character();

-- Helpers em security definer: evitam recursão de RLS entre campaigns e campaign_members.
create or replace function private.is_campaign_member(target_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = target_campaign and user_id = (select auth.uid())
  );
$$;

create or replace function private.is_campaign_gm(target_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaigns
    where id = target_campaign and owner_id = (select auth.uid())
  );
$$;

create or replace function private.shares_campaign_with(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaign_members mine
    join public.campaign_members theirs on theirs.campaign_id = mine.campaign_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = target_user
  );
$$;

create or replace function private.is_party_character(target_character uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaign_members holder
    join public.campaign_members viewer on viewer.campaign_id = holder.campaign_id
    where holder.character_id = target_character and viewer.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_campaign_member(uuid) from public, anon;
revoke all on function private.is_campaign_gm(uuid) from public, anon;
revoke all on function private.shares_campaign_with(uuid) from public, anon;
revoke all on function private.is_party_character(uuid) from public, anon;
grant execute on function private.is_campaign_member(uuid) to authenticated;
grant execute on function private.is_campaign_gm(uuid) to authenticated;
grant execute on function private.shares_campaign_with(uuid) to authenticated;
grant execute on function private.is_party_character(uuid) to authenticated;

-- RLS: campanhas ----------------------------------------------------------------

alter table public.campaigns enable row level security;
revoke all on public.campaigns from anon, authenticated;
grant select, delete on public.campaigns to authenticated;
grant insert (title, description, map_id) on public.campaigns to authenticated;
grant update (title, description, map_id, session_status) on public.campaigns to authenticated;

-- O dono entra na condição porque o INSERT ... RETURNING é checado antes do gatilho que o torna membro.
create policy "campaigns_select_members"
  on public.campaigns for select to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_campaign_member(id)));

create policy "campaigns_insert_gm"
  on public.campaigns for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.current_role()) = 'gm');

create policy "campaigns_update_owner"
  on public.campaigns for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "campaigns_delete_owner"
  on public.campaigns for delete to authenticated
  using (owner_id = (select auth.uid()));

-- RLS: membros --------------------------------------------------------------------

alter table public.campaign_members enable row level security;
revoke all on public.campaign_members from anon, authenticated;
grant select, delete on public.campaign_members to authenticated;
grant update (character_id) on public.campaign_members to authenticated;

create policy "members_select_same_campaign"
  on public.campaign_members for select to authenticated
  using ((select private.is_campaign_member(campaign_id)));

create policy "members_update_own_character"
  on public.campaign_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Sair da campanha (exceto o mestre dono) ou o mestre remover alguém.
create policy "members_delete_leave_or_kick"
  on public.campaign_members for delete to authenticated
  using (role <> 'gm' and (user_id = (select auth.uid()) or (select private.is_campaign_gm(campaign_id))));

-- Perfis e heróis visíveis para quem divide campanha ------------------------------------

create policy "profiles_select_co_members"
  on public.profiles for select to authenticated
  using ((select private.shares_campaign_with(id)));

create policy "characters_select_party"
  on public.characters for select to authenticated
  using (kind = 'hero' and (select private.is_party_character(id)));

-- ---------------------------------------------------------------------------
-- Entrar por PIN (com limite de tentativas)
-- ---------------------------------------------------------------------------

create table private.campaign_join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index campaign_join_attempts_user_idx on private.campaign_join_attempts (user_id, attempted_at desc);
alter table private.campaign_join_attempts enable row level security;
revoke all on private.campaign_join_attempts from public, anon, authenticated;

-- Retorna o id da campanha, ou null se o PIN não existir.
create or replace function public.join_campaign(p_pin text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  caller_role text;
  target public.campaigns%rowtype;
begin
  if caller is null then
    raise exception 'Entre na sua conta para participar.' using errcode = '42501';
  end if;

  select preferred_role into caller_role from public.profiles where id = caller;
  if caller_role is null then
    raise exception 'Escolha seu papel antes de entrar em uma campanha.' using errcode = 'check_violation';
  end if;

  delete from private.campaign_join_attempts where user_id = caller and attempted_at < now() - interval '1 hour';
  if (select count(*) from private.campaign_join_attempts where user_id = caller and attempted_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Muitas tentativas. Aguarde alguns minutos.' using errcode = 'check_violation';
  end if;
  insert into private.campaign_join_attempts (user_id) values (caller);

  select * into target from public.campaigns where pin = upper(btrim(coalesce(p_pin, '')));
  -- PIN errado retorna null em vez de erro: um raise desfaria o registro da tentativa acima.
  if not found then
    return null;
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (target.id, caller, case when caller_role = 'observer' then 'observer' else 'player' end)
  on conflict (campaign_id, user_id) do nothing;

  return target.id;
end;
$$;

revoke all on function public.join_campaign(text) from public, anon;
grant execute on function public.join_campaign(text) to authenticated;

-- Atualizações em tempo real do lobby da sessão.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.campaigns, public.campaign_members;
  end if;
end;
$$;
