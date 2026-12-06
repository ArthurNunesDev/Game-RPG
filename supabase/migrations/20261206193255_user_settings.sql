-- Configurações do jogo por conta (tema, fontes, câmera...). O app guarda a cópia principal no
-- aparelho e sincroniza a parte "da conta" com esta tabela; só o dono lê e escreve a própria
-- linha. O conteúdo é validado no app (src/settings/model.ts); aqui só limitamos forma e tamanho.

create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 16384),
  updated_at timestamptz not null default now()
);

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function private.set_updated_at();

alter table public.user_settings enable row level security;

revoke all on public.user_settings from anon, authenticated;
grant select, insert, update on public.user_settings to authenticated;

create policy "user_settings_select_own"
  on public.user_settings for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "user_settings_insert_own"
  on public.user_settings for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "user_settings_update_own"
  on public.user_settings for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
