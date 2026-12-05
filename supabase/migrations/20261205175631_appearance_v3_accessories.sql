-- Aparência versão 3: acessórios no criador de personagem.
--   * Slots novos (todos aceitam 'none'): beard, face, horns, shoulders, back, waist.
--   * Chapéus novos em headwear (tricórnio, coroas, turbante...).
--   * Regiões de tinta novas: adornments (máscaras, óculos, chifres) e accessories (ombreiras,
--     costas, cintura).
-- A versão 2 continua válida: fichas antigas não precisam ser regravadas (o cliente converte ao ler).
-- As listas espelham src/game/character/catalog.ts.

create or replace function private.is_valid_character_appearance(appearance jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  head_options constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'rogue_hooded', 'skeleton_warrior', 'skeleton_mage', 'skeleton_rogue', 'skeleton_minion'];
  body_options constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'skeleton_warrior', 'skeleton_mage', 'skeleton_rogue', 'skeleton_minion'];
  arms_options constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'skeleton_warrior', 'skeleton_mage', 'skeleton_rogue', 'skeleton_minion'];
  legs_options constant text[] := array['knight', 'mage', 'barbarian', 'rogue', 'skeleton_warrior', 'skeleton_mage', 'skeleton_rogue', 'skeleton_minion'];
  headwear_options constant text[] := array['none', 'knight_helmet', 'mage_hat', 'barbarian_hat', 'skeleton_warrior_helmet', 'skeleton_mage_hat', 'skeleton_rogue_hood', 'winged_helm', 'tricorn', 'hunter_hat', 'wide_hat', 'bandana', 'turban', 'crown', 'dark_crown', 'circlet', 'laurel'];
  cape_options constant text[] := array['none', 'knight', 'mage', 'barbarian', 'rogue', 'skeleton_rogue', 'skeleton_warrior_cloak', 'skeleton_minion_cloak'];
  main_hand_options constant text[] := array['none', 'sword_1h', 'axe_1h', 'knife', 'wand', 'crossbow_1h', 'bone_axe', 'bone_blade', 'throwable', 'mug', 'sword_2h', 'axe_2h', 'staff', 'crossbow_2h', 'bone_staff', 'bone_crossbow'];
  off_hand_options constant text[] := array['none', 'sword_offhand', 'axe_offhand', 'knife_offhand', 'shield_badge', 'shield_rectangle', 'shield_round', 'shield_spike', 'shield_barbarian', 'bone_shield_large_a', 'bone_shield_large_b', 'bone_shield_small_a', 'bone_shield_small_b', 'spellbook', 'spellbook_open'];
  beard_options constant text[] := array['none', 'mustache', 'goatee', 'short', 'full', 'long', 'braided'];
  face_options constant text[] := array['none', 'eyepatch', 'mask', 'goggles', 'monocle', 'earrings'];
  horns_options constant text[] := array['none', 'elf_ears', 'beast_ears', 'small', 'demon', 'ram', 'bull', 'antlers', 'halo'];
  shoulders_options constant text[] := array['none', 'leather', 'plate', 'spiked', 'gold', 'bone', 'gladiator', 'fur'];
  back_options constant text[] := array['none', 'quiver', 'backpack', 'bat_wings', 'feather_wings', 'crossed_swords', 'greatsword', 'greataxe', 'staff', 'bone_staff', 'crossbow', 'round_shield', 'barbarian_shield', 'bone_shield'];
  waist_options constant text[] := array['none', 'pouches', 'sash', 'potions', 'sword', 'bone_blade', 'knives', 'axe', 'wand', 'spellbook', 'bombs', 'mug'];
  two_handed constant text[] := array['sword_2h', 'axe_2h', 'staff', 'crossbow_2h', 'bone_staff', 'bone_crossbow'];
  v2_slots constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape', 'mainHand', 'offHand'];
  v3_slots constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape', 'mainHand', 'offHand', 'beard', 'face', 'horns', 'shoulders', 'back', 'waist'];
  v2_tints constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape', 'equipment'];
  v3_tints constant text[] := array['head', 'body', 'arms', 'legs', 'headwear', 'cape', 'equipment', 'adornments', 'accessories'];
  palette constant text[] := array['skin', 'hair', 'eyes'];
  slots text[];
  tint_regions text[];
  parts jsonb;
  colors jsonb;
  tints jsonb;
  proportions jsonb;
  key text;
begin
  if not private.has_exact_keys(appearance, array['version', 'parts', 'colors', 'tints', 'proportions']) then
    return false;
  end if;
  if appearance -> 'version' = '2'::jsonb then
    slots := v2_slots;
    tint_regions := v2_tints;
  elsif appearance -> 'version' = '3'::jsonb then
    slots := v3_slots;
    tint_regions := v3_tints;
  else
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
    and (parts ->> 'arms') = any(arms_options)
    and (parts ->> 'legs') = any(legs_options)
    and (parts ->> 'headwear') = any(headwear_options)
    and (parts ->> 'cape') = any(cape_options)
    and (parts ->> 'mainHand') = any(main_hand_options)
    and (parts ->> 'offHand') = any(off_hand_options)
  ) then
    return false;
  end if;

  if appearance -> 'version' = '3'::jsonb and not (
    (parts ->> 'beard') = any(beard_options)
    and (parts ->> 'face') = any(face_options)
    and (parts ->> 'horns') = any(horns_options)
    and (parts ->> 'shoulders') = any(shoulders_options)
    and (parts ->> 'back') = any(back_options)
    and (parts ->> 'waist') = any(waist_options)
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
