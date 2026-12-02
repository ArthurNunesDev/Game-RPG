-- Aparência v2 (pack Skeletons, recolor de pele/cabelo/olhos, braços/pernas), classes e atributos.
-- Espelha src/game/character/catalog.ts e src/game/character/classes.ts.
-- A tabela characters ainda não tem linhas em produção, então a troca de versão é direta.

-- ---------------------------------------------------------------------------
-- Aparência v2
-- ---------------------------------------------------------------------------

create or replace function private.is_hex_color_or_null(value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value = 'null'::jsonb or private.is_hex_color(value);
$$;

create or replace function private.is_valid_character_appearance(appearance jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  head_options constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'rogue_hooded', 'skeleton_warrior', 'skeleton_mage', 'skeleton_rogue', 'skeleton_minion'];
  body_options constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'skeleton_warrior', 'skeleton_mage', 'skeleton_rogue', 'skeleton_minion'];
  headwear_options constant text[] := array['none', 'knight_helmet', 'mage_hat', 'barbarian_hat', 'skeleton_warrior_helmet', 'skeleton_mage_hat', 'skeleton_rogue_hood'];
  cape_options constant text[] := array['none', 'knight', 'mage', 'barbarian', 'rogue', 'skeleton_rogue', 'skeleton_warrior_cloak', 'skeleton_minion_cloak'];
  main_hand_options constant text[] := array['none', 'sword_1h', 'axe_1h', 'knife', 'wand', 'crossbow_1h', 'bone_axe', 'bone_blade', 'throwable', 'mug', 'sword_2h', 'axe_2h', 'staff', 'crossbow_2h', 'bone_staff', 'bone_crossbow'];
  two_handed constant text[] := array['sword_2h', 'axe_2h', 'staff', 'crossbow_2h', 'bone_staff', 'bone_crossbow'];
  off_hand_options constant text[] := array['none', 'sword_offhand', 'axe_offhand', 'knife_offhand', 'shield_badge', 'shield_rectangle', 'shield_round', 'shield_spike', 'shield_barbarian', 'bone_shield_large_a', 'bone_shield_large_b', 'bone_shield_small_a', 'bone_shield_small_b', 'spellbook', 'spellbook_open'];
  slots constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape', 'mainHand', 'offHand'];
  palette constant text[] := array['skin', 'hair', 'eyes'];
  tint_regions constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape', 'equipment'];
  parts jsonb;
  colors jsonb;
  tints jsonb;
  proportions jsonb;
  key text;
begin
  if not private.has_exact_keys(appearance, array['version', 'parts', 'colors', 'tints', 'proportions']) then
    return false;
  end if;
  if appearance -> 'version' <> '2'::jsonb then
    return false;
  end if;

  parts := appearance -> 'parts';
  colors := appearance -> 'colors';
  tints := appearance -> 'tints';
  proportions := appearance -> 'proportions';

  if not private.has_exact_keys(parts, slots)
    or not private.has_exact_keys(colors, palette)
    or not private.has_exact_keys(tints, tint_regions)
    or not private.has_exact_keys(proportions, array['height', 'build', 'headSize', 'arms', 'legs']) then
    return false;
  end if;

  if not (
    (parts ->> 'head') = any(head_options)
    and (parts ->> 'body') = any(body_options)
    and (parts ->> 'arms') = any(body_options)
    and (parts ->> 'legs') = any(body_options)
    and (parts ->> 'headwear') = any(headwear_options)
    and (parts ->> 'cape') = any(cape_options)
    and (parts ->> 'mainHand') = any(main_hand_options)
    and (parts ->> 'offHand') = any(off_hand_options)
  ) then
    return false;
  end if;

  if (parts ->> 'mainHand') = any(two_handed) and (parts ->> 'offHand') <> 'none' then
    return false;
  end if;

  foreach key in array palette loop
    if not private.is_hex_color_or_null(colors -> key) then
      return false;
    end if;
  end loop;

  foreach key in array tint_regions loop
    if not private.is_hex_color(tints -> key) then
      return false;
    end if;
  end loop;

  return private.is_number_between(proportions -> 'height', 0.85, 1.15)
    and private.is_number_between(proportions -> 'build', 0.85, 1.2)
    and private.is_number_between(proportions -> 'headSize', 0.8, 1.25)
    and private.is_number_between(proportions -> 'arms', 0.85, 1.2)
    and private.is_number_between(proportions -> 'legs', 0.85, 1.25);
end;
$$;

-- ---------------------------------------------------------------------------
-- Classes e atributos
-- ---------------------------------------------------------------------------

-- Ordem: strength, dexterity, constitution, intelligence, wisdom.
create or replace function private.class_base_attributes(class_id text)
returns integer[]
language sql
immutable
set search_path = ''
as $$
  select case class_id
    when 'warrior' then array[12, 10, 12, 8, 8]
    when 'barbarian' then array[14, 10, 13, 6, 7]
    when 'paladin' then array[12, 8, 11, 8, 11]
    when 'rogue' then array[8, 14, 10, 10, 8]
    when 'ranger' then array[9, 14, 10, 8, 9]
    when 'mage' then array[6, 9, 9, 16, 10]
    when 'necromancer' then array[6, 9, 10, 15, 10]
    when 'cleric' then array[9, 8, 11, 9, 13]
    when 'death_knight' then array[13, 9, 13, 7, 8]
  end;
$$;

create or replace function private.is_valid_character_attributes(class_id text, attributes jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  bonus_points constant integer := 6;
  keys constant text[] := array['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom'];
  base integer[];
  value jsonb;
  amount numeric;
  spent integer := 0;
begin
  base := private.class_base_attributes(class_id);
  if base is null or not private.has_exact_keys(attributes, keys) then
    return false;
  end if;

  for i in 1 .. array_length(keys, 1) loop
    value := attributes -> keys[i];
    if jsonb_typeof(value) <> 'number' then
      return false;
    end if;
    amount := (value #>> '{}')::numeric;
    if amount <> trunc(amount) or amount < base[i] or amount > base[i] + bonus_points then
      return false;
    end if;
    spent := spent + (amount::integer - base[i]);
  end loop;

  return spent <= bonus_points;
end;
$$;

-- ---------------------------------------------------------------------------
-- Colunas novas
-- ---------------------------------------------------------------------------

alter table public.characters
  add column class_id text not null default 'warrior'
    check (private.class_base_attributes(class_id) is not null),
  add column attributes jsonb not null default '{"strength": 12, "dexterity": 10, "constitution": 12, "intelligence": 8, "wisdom": 8}'::jsonb;

-- Os defaults só existem para a coluna nascer NOT NULL; o cliente sempre envia os dois.
alter table public.characters
  alter column class_id drop default,
  alter column attributes drop default,
  add constraint characters_attributes_valid
    check (private.is_valid_character_attributes(class_id, attributes));

grant insert (class_id, attributes) on public.characters to authenticated;
grant update (class_id, attributes) on public.characters to authenticated;
