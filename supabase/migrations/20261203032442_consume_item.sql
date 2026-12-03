-- Itens gastos numa sessão de campanha saem da ficha no banco, um de cada vez e sem
-- sobrescrever o resto da ficha (a página da ficha pode estar aberta em outra aba).
--
-- security invoker: valem as permissões e a RLS de characters (só o dono atualiza a própria
-- ficha). A linha fica travada durante a conta, então dois usos simultâneos não gastam o
-- mesmo item duas vezes.

create or replace function public.consume_item(p_character_id uuid, p_item_id text, p_amount integer default 1)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_sheet jsonb;
  item_position integer;
  item_quantity integer;
begin
  if p_amount is null or p_amount < 1 or p_amount > 99 then
    raise exception 'Quantidade inválida.' using errcode = '22023';
  end if;
  if p_item_id is null or char_length(p_item_id) = 0 or char_length(p_item_id) > 80 then
    raise exception 'Item inválido.' using errcode = '22023';
  end if;

  select c.sheet into current_sheet
    from public.characters c
   where c.id = p_character_id
     and c.owner_id = (select auth.uid())
   for update;
  if not found then
    raise exception 'Personagem não encontrado.' using errcode = 'P0002';
  end if;
  if jsonb_typeof(current_sheet -> 'inventory') is distinct from 'array' then
    raise exception 'O item não está na ficha.' using errcode = 'P0002';
  end if;

  select (entry.position - 1)::integer,
         case
           when jsonb_typeof(entry.item -> 'quantity') = 'number' then floor((entry.item ->> 'quantity')::numeric)::integer
           else 0
         end
    into item_position, item_quantity
    from jsonb_array_elements(current_sheet -> 'inventory') with ordinality as entry(item, position)
   where entry.item ->> 'id' = p_item_id
   limit 1;

  if item_position is null then
    raise exception 'O item não está na ficha.' using errcode = 'P0002';
  end if;
  if item_quantity < p_amount then
    raise exception 'Quantidade insuficiente na ficha.' using errcode = 'check_violation';
  end if;

  update public.characters
     set sheet = jsonb_set(current_sheet, array['inventory', item_position::text, 'quantity'], to_jsonb(item_quantity - p_amount))
   where id = p_character_id;

  return item_quantity - p_amount;
end;
$$;

revoke all on function public.consume_item(uuid, text, integer) from public, anon;
grant execute on function public.consume_item(uuid, text, integer) to authenticated;
