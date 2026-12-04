-- Mais classes: 19 novas, em cinco grupos (Combate, Precisão, Arcano, Fé e natureza,
-- Mortos-vivos). As bases espelham CLASSES em src/game/character/classes.ts: cada uma soma 50,
-- com atributos entre 6 e 16. Classes antigas ficam iguais, então nenhuma ficha deixa de valer.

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
    when 'gladiator' then array[13, 11, 12, 6, 8]
    when 'guardian' then array[11, 8, 14, 7, 10]
    when 'duelist' then array[9, 15, 10, 9, 7]
    when 'monk' then array[9, 13, 10, 7, 11]
    when 'rogue' then array[8, 14, 10, 10, 8]
    when 'ranger' then array[9, 14, 10, 8, 9]
    when 'assassin' then array[8, 16, 9, 10, 7]
    when 'hunter' then array[10, 14, 11, 6, 9]
    when 'corsair' then array[11, 13, 11, 8, 7]
    when 'alchemist' then array[7, 12, 10, 14, 7]
    when 'mage' then array[6, 9, 9, 16, 10]
    when 'necromancer' then array[6, 9, 10, 15, 10]
    when 'sorcerer' then array[6, 10, 10, 16, 8]
    when 'illusionist' then array[6, 11, 9, 15, 9]
    when 'spellblade' then array[11, 10, 11, 12, 6]
    when 'warlock' then array[7, 9, 11, 14, 9]
    when 'cleric' then array[9, 8, 11, 9, 13]
    when 'paladin' then array[12, 8, 11, 8, 11]
    when 'druid' then array[8, 9, 11, 8, 14]
    when 'shaman' then array[10, 8, 11, 8, 13]
    when 'bard' then array[7, 13, 9, 10, 11]
    when 'inquisitor' then array[10, 11, 10, 8, 11]
    when 'death_knight' then array[13, 9, 13, 7, 8]
    when 'lich' then array[6, 8, 10, 16, 10]
    when 'wraith' then array[8, 15, 9, 9, 9]
    when 'ghoul' then array[13, 12, 13, 6, 6]
  end;
$$;
